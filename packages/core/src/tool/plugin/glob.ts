export * as GlobTool from "./glob.js"

import { ToolFailure } from "@opencode/ai/effect"
import type { Context } from "@opencode/plugin/effect/plugin"
import { Effect, Option, Schema } from "effect"
import path from "path"
import { FSUtil } from "@opencode/util/fs-util"
import type { ProjectWorkspace } from "@opencode/schema/project-workspace"
import { Environment } from "../../environment/index.js"
import { toolFailure } from "../runtime.js"
import { ToolSearch } from "../search.js"
import { FileSystem } from "../../filesystem.js"
import { Location } from "../../location.js"
import { FileAccess } from "../../file-access.js"
import { Ripgrep } from "../../ripgrep.js"
import { RelativePath } from "../../schema.js"
import { Permission } from "../../permission.js"
import { MultiFolderWorkspace } from "../../workspace-manager/multi-folder.js"

export const name = "glob"

export const Input = Schema.Struct({
  pattern: FileSystem.GlobInput.fields.pattern.annotate({ description: "Glob pattern to match files against" }),
  path: Schema.optionalKey(RelativePath).annotate({
    description: "Directory to search. Defaults to the current working directory.",
  }),
  hidden: FileSystem.GlobInput.fields.hidden.annotate({
    description: "Include hidden files and directories (default: false).",
  }),
  limit: FileSystem.GlobInput.fields.limit.annotate({
    description: `Maximum number of matching files to return (default: ${FileSystem.DEFAULT_SEARCH_LIMIT})`,
  }),
})

export const Output = Schema.Array(FileSystem.Entry)
type EncodedOutput = typeof Output.Encoded



/** Format raw search results into the concise line-oriented output models expect. */
export const toModelContent = (entries: EncodedOutput, truncated = false) => {
  const lines = entries.length === 0 ? ["No files found"] : entries.map((item) => item.path)
  if (truncated)
    lines.push(
      "",
      `(Results are truncated: showing first ${entries.length} results. Consider using a more specific path or pattern.)`,
    )
  return lines.join("\n")
}

/** Glob leaf that defaults its filesystem root to the active Location. */
export const Plugin = {
  id: "opencode.tool.glob",
  effect: Effect.fn("GlobTool.Plugin")(function* (ctx: Context) {
    const ripgrep = yield* Ripgrep.Service
    const location = yield* Location.Service
    const environment = yield* Environment.Service
    const access = yield* FileAccess.Service
    const permission = yield* Permission.Service
    const mfwOption = yield* Effect.serviceOption(MultiFolderWorkspace.Service)

    yield* ctx.tool
      .transform((editor) =>
        editor.add({
          name,
          options: { codemode: false },
          description: 'Search file paths using a glob pattern (examples: "**/*.ts", "src/**/*.tsx").',
          input: Input,
          output: Output,
          execute: (input, context) =>
            Effect.gen(function* () {
              const searchPath = input.path
              const isWorkspaceRoot = searchPath === undefined || searchPath === "."
              const preFolders =
                isWorkspaceRoot && environment.local && Option.isSome(mfwOption)
                  ? yield* mfwOption.value.listFolders(location.project.id).pipe(Effect.orElseSucceed(() => []))
                  : []
              const target =
                isWorkspaceRoot && preFolders.length > 1
                  ? undefined
                  : yield* access.resolve({ path: searchPath ?? ".", kind: "directory" })
              const searchEnv = target ? target.environment : environment
              yield* ToolSearch.available(searchEnv)
              if (target) yield* access.authorizeExternal([target], context)
              yield* permission.assert({
                action: name,
                resources: [input.pattern],
                save: ["*"],
                metadata: {
                  root: searchPath ?? ".",
                  path: input.path,
                  hidden: input.hidden,
                  limit: input.limit,
                },
                ...Permission.invocation(context),
              })
              const folders = preFolders
              const limit = input.limit ?? FileSystem.DEFAULT_SEARCH_LIMIT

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
                const collectedEntries: FileSystem.Entry[] = []
                const collectedModelEntries: Array<EncodedOutput[number]> = []
                let truncated = false
                for (const folder of searchRoots) {
                  if (collectedEntries.length >= limit) {
                    truncated = true
                    break
                  }
                  const remainingLimit = limit - collectedEntries.length
                  const result = yield* ToolSearch.bounded(remainingLimit, (boundedLimit) =>
                    ripgrep.glob({
                      environment: searchEnv,
                      cwd: folder.path,
                      pattern: input.pattern,
                      hidden: input.hidden,
                      limit: boundedLimit,
                    }),
                  ).pipe(
                    Effect.orElseSucceed(() => ({ items: [] as typeof FileSystem.Entry.Type[], truncated: false })),
                  )
                  if (result.truncated) truncated = true
                  for (const entry of result.items) {
                    const full = path.resolve(folder.path, entry.path)
                    const rel = folder.isPrimary
                      ? path.relative(folder.path, full)
                      : path.join(folder.name, path.relative(folder.path, full))
                    collectedEntries.push(FileSystem.Entry.make({ ...entry, path: RelativePath.make(rel) }))
                    collectedModelEntries.push({ ...entry, path: full })
                  }
                }
                return {
                  entries: collectedEntries.slice(0, limit),
                  modelEntries: collectedModelEntries.slice(0, limit),
                  truncated,
                }
              }

              const activeTarget = target!
              const type = yield* ToolSearch.pathType(activeTarget.environment.files, activeTarget.absolute, searchPath ?? ".")
              if (type !== "directory")
                return yield* Effect.fail(
                  new ToolFailure({ message: `Search path is not a directory: ${searchPath ?? "."}` }),
                )
              const root = activeTarget.absolute
              const result = yield* ToolSearch.bounded(limit, (boundedLimit) =>
                ripgrep.glob({
                  environment: activeTarget.environment,
                  cwd: root,
                  pattern: input.pattern,
                  hidden: input.hidden,
                  limit: boundedLimit,
                }),
              )
              return {
                entries: result.items.map((entry) => {
                  const full = path.resolve(root, entry.path)
                  const rel =
                    activeTarget.folder && !activeTarget.folder.isPrimary
                      ? path.join(activeTarget.folder.name, path.relative(activeTarget.folder.path, full))
                      : path.relative(location.directory, full)
                  return FileSystem.Entry.make({
                    ...entry,
                    path: RelativePath.make(rel),
                  })
                }),
                modelEntries: result.items.map((entry) => ({
                  ...entry,
                  path: path.resolve(root, entry.path),
                })),
                truncated: result.truncated,
              }
            }).pipe(
              Effect.map((result) => ({
                output: result.entries,
                content: toModelContent(result.modelEntries, result.truncated),
                metadata: { count: result.entries.length, truncated: result.truncated },
              })),
              Effect.mapError((error) =>
                error instanceof Ripgrep.InvalidGlobError
                  ? new ToolFailure({ message: `Invalid glob in pattern ${error.message}` })
                  : toolFailure(`Unable to find files matching ${input.pattern}`)(error),
              ),
            ),
        }),
      )
      .pipe(Effect.orDie)
  }),
}
