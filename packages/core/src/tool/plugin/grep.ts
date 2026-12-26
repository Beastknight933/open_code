export * as GrepTool from "./grep.js"

import type { Context } from "@opencode/plugin/effect/plugin"
import { ToolFailure } from "@opencode/ai/effect"
import { Effect, Option, Schema } from "effect"
import path from "path"
import { FSUtil } from "@opencode/util/fs-util"
import type { ProjectWorkspace } from "@opencode/schema/project-workspace"
import { Environment } from "../../environment/index.js"
import { Config } from "../../config.js"
import { FileSystem } from "../../filesystem.js"
import { Location } from "../../location.js"
import { FileAccess } from "../../file-access.js"
import { Permission } from "../../permission.js"
import { Ripgrep } from "../../ripgrep.js"
import { ToolOutput } from "../../tool-output.js"
import { RelativePath } from "../../schema.js"
import { MultiFolderWorkspace } from "../../workspace-manager/multi-folder.js"
import { ToolSearch } from "../search.js"

export const name = "grep"

export const Input = Schema.Struct({
  pattern: FileSystem.GrepInput.fields.pattern
    .check(Schema.isMinLength(1, { message: "Pattern must not be empty" }))
    .annotate({
      description: "Regular expression or literal text to match in file contents.",
    }),
  path: Schema.optionalKey(RelativePath).annotate({
    description: "File or directory to search. Defaults to the current working directory.",
  }),
  include: FileSystem.GrepInput.fields.include.annotate({
    description: 'Glob pattern to filter files (for example, "*.js" or "*.{ts,tsx}")',
  }),
  literal: FileSystem.GrepInput.fields.literal.annotate({
    description:
      "Treat `pattern` as exact text instead of a regular expression (default: false). When true, alternation (`|`) and other regex operators are matched literally; omit `literal` for regex searches.",
  }),
  caseSensitive: FileSystem.GrepInput.fields.caseSensitive.annotate({
    description: "Use case-sensitive matching (default: true).",
  }),
  limit: FileSystem.GrepInput.fields.limit.annotate({
    description: `Maximum number of matching lines to return (default: ${FileSystem.DEFAULT_SEARCH_LIMIT})`,
  }),
})

export const Output = Schema.Array(FileSystem.Match)
type EncodedOutput = typeof Output.Encoded

// A line longer than the limit is previewed as a window around its first match, which can hide the others.
const note = (match: EncodedOutput[number]) => {
  const count = match.submatches.length
  if (count < 2 || match.text.length <= Ripgrep.MAX_LINE_CHARS) return ""
  return ` (${count < Ripgrep.MAX_SUBMATCHES ? count : `${count}+`} matches, showing the first)`
}

const notice = (shown: number) =>
  `(Results are truncated: showing first ${shown} results. Consider using a more specific path or pattern.)`

// Shows whole matches up to the tool output byte limit, leaving room for the truncation notice.
const render = (matches: EncodedOutput, truncated: boolean, maxBytes = ToolOutput.MAX_BYTES) => {
  const lines = matches.length === 0 ? ["No matches found"] : [`Found ${matches.length} matches`]
  const budget = maxBytes - Buffer.byteLength(`\n\n${notice(matches.length)}`)
  let bytes = Buffer.byteLength(lines[0]!)
  let current = ""
  let shown = 0
  for (const match of matches) {
    const next = current === match.entry.path ? [] : [...(current ? [""] : []), `${match.entry.path}:`]
    next.push(`  Line ${match.line}${note(match)}: ${match.text}`)
    const size = next.reduce((total, line) => total + Buffer.byteLength(line) + 1, 0)
    if (bytes + size > budget) break
    bytes += size
    lines.push(...next)
    current = match.entry.path
    shown++
  }
  const cut = truncated || shown < matches.length
  if (cut) lines.push("", notice(shown))
  return { content: lines.join("\n"), truncated: cut }
}

/** Format raw search matches into concise model content. */
export const toModelContent = (matches: EncodedOutput, truncated = false) => render(matches, truncated).content

/** Grep leaf that defaults its filesystem root to the active Location. */
export const Plugin = {
  id: "opencode.tool.grep",
  effect: Effect.fn("GrepTool.Plugin")(function* (ctx: Context) {
    const ripgrep = yield* Ripgrep.Service
    const location = yield* Location.Service
    const environment = yield* Environment.Service
    const access = yield* FileAccess.Service
    const permission = yield* Permission.Service
    const mfwOption = yield* Effect.serviceOption(MultiFolderWorkspace.Service)
    const config = yield* Config.Service

    yield* ctx.tool
      .transform((editor) =>
        editor.add({
          name,
          options: { codemode: false },
          description:
            "Search file contents using ripgrep's regular expression syntax or literal text matching. Use it to locate specific code, symbols, or text patterns, and narrow searches with `path` or `include`. Returns matching file paths, line numbers, and line previews.",
          input: Input,
          output: Output,
          execute: (input, context) =>
            Effect.gen(function* () {
              const isWorkspaceRoot = input.path === undefined || input.path === "."
              const preFolders =
                isWorkspaceRoot && environment.local && Option.isSome(mfwOption)
                  ? yield* mfwOption.value.listFolders(location.project.id).pipe(Effect.orElseSucceed(() => []))
                  : []
              const target =
                isWorkspaceRoot && preFolders.length > 1
                  ? undefined
                  : yield* access.resolve({ path: input.path ?? "." })
              const searchEnv = target ? target.environment : environment
              yield* ToolSearch.available(searchEnv)
              if (target) yield* access.authorizeExternal([target], context)
              yield* permission.assert({
                action: name,
                resources: [input.pattern],
                save: ["*"],
                metadata: {
                  root: ".",
                  path: input.path,
                  include: input.include,
                  literal: input.literal,
                  caseSensitive: input.caseSensitive,
                  limit: input.limit,
                },
                ...Permission.invocation(context),
              })
              const folders = preFolders
              const limit = input.limit ?? FileSystem.DEFAULT_SEARCH_LIMIT
              const maxBytes = Config.latest(yield* config.entries(), "tool_output")?.max_bytes

              if (folders.length > 1) {
                const activeFolders: ProjectWorkspace.WorkspaceFolder[] = []
                const seenPaths = new Set<string>()
                for (const folder of folders) {
                  if (folder.status !== "active") continue
                  const resolved = FSUtil.resolve(folder.path)
                  if (seenPaths.has(resolved)) continue
                  seenPaths.add(resolved)
                  const folderExists = yield* Environment.exists(searchEnv.files, folder.path).pipe(
                    Effect.orElseSucceed(() => false),
                  )
                  if (folderExists) activeFolders.push(folder)
                }
                const searchRoots = activeFolders.filter(
                  (candidate) =>
                    !activeFolders.some(
                      (other) => other !== candidate && FSUtil.contains(other.path, candidate.path),
                    ),
                )
                const collectedMatches: FileSystem.Match[] = []
                const collectedModelMatches: Array<EncodedOutput[number]> = []
                let truncated = false
                for (const folder of searchRoots) {
                  if (collectedMatches.length >= limit) {
                    truncated = true
                    break
                  }
                  const remainingLimit = limit - collectedMatches.length
                  const result = yield* ToolSearch.bounded(remainingLimit, (boundedLimit) =>
                    ripgrep.grep({
                      environment: searchEnv,
                      cwd: folder.path,
                      pattern: input.pattern,
                      include: input.include,
                      literal: input.literal,
                      caseSensitive: input.caseSensitive,
                      limit: boundedLimit,
                    }),
                  ).pipe(
                    Effect.orElseSucceed(() => ({ items: [] as typeof FileSystem.Match.Type[], truncated: false })),
                  )
                  if (result.truncated) truncated = true
                  for (const match of result.items) {
                    const full = path.resolve(folder.path, match.entry.path)
                    const rel = folder.isPrimary
                      ? path.relative(folder.path, full)
                      : path.join(folder.name, path.relative(folder.path, full))
                    collectedMatches.push(
                      FileSystem.Match.make({
                        ...match,
                        entry: FileSystem.Entry.make({ ...match.entry, path: RelativePath.make(rel) }),
                      }),
                    )
                    collectedModelMatches.push({ ...match, entry: { ...match.entry, path: full } })
                  }
                }
                return {
                  matches: collectedMatches.slice(0, limit),
                  modelMatches: collectedModelMatches.slice(0, limit),
                  truncated,
                  maxBytes,
                }
              }

              const activeTarget = target!
              const root = activeTarget.absolute
              const type = yield* ToolSearch.pathType(activeTarget.environment.files, root, input.path ?? ".")
              const cwd = type === "directory" ? root : path.dirname(root)
              const result = yield* ToolSearch.bounded(limit, (boundedLimit) =>
                ripgrep.grep({
                  environment: activeTarget.environment,
                  cwd,
                  pattern: input.pattern,
                  file: type === "file" ? path.basename(root) : undefined,
                  include: input.include,
                  literal: input.literal,
                  caseSensitive: input.caseSensitive,
                  limit: boundedLimit,
                }),
              )
              return {
                matches: result.items.map((match) => {
                  const full = path.resolve(cwd, match.entry.path)
                  const rel =
                    activeTarget.folder && !activeTarget.folder.isPrimary
                      ? path.join(activeTarget.folder.name, path.relative(activeTarget.folder.path, full))
                      : path.relative(location.directory, full)
                  return FileSystem.Match.make({
                    ...match,
                    entry: FileSystem.Entry.make({
                      ...match.entry,
                      path: RelativePath.make(rel),
                    }),
                  })
                }),
                modelMatches: result.items.map((match) => ({
                  ...match,
                  entry: { ...match.entry, path: path.resolve(cwd, match.entry.path) },
                })),
                truncated: result.truncated,
                maxBytes,
              }
            }).pipe(
              Effect.map((result) => {
                const rendered = render(result.modelMatches, result.truncated, result.maxBytes)
                return {
                  output: result.matches,
                  content: rendered.content,
                  metadata: { matches: result.matches.length, truncated: rendered.truncated },
                }
              }),
              Effect.mapError((error) => {
                if (error instanceof ToolFailure) return error
                if (error instanceof Ripgrep.InvalidGlobError)
                  return new ToolFailure({ message: `Invalid glob in include ${error.message}` })
                if (error instanceof Ripgrep.InvalidPatternError)
                  return new ToolFailure({ message: `Invalid regex pattern: ${error.message}` })
                return new ToolFailure({ message: `Unable to grep for ${input.pattern}`, error })
              }),
            ),
        }),
      )
      .pipe(Effect.orDie)
  }),
}
