export * as FileAccess from "./file-access.js"

import { makeLocationNode } from "@opencode/util/effect/app-node"
import { FSUtil } from "@opencode/util/fs-util"
import { Global } from "@opencode/util/global"
import { Array, Context, Effect, Layer, Option, Schema } from "effect"
import path from "path"
import { ToolFailure } from "@opencode/ai/effect"
import type { ProjectWorkspace } from "@opencode/schema/project-workspace"
import { Environments } from "./environments.js"
import { Environment } from "./environment/index.js"
import { EnvironmentPath } from "./environment/path.js"
import { Flag } from "./flag.js"
import { Location } from "./location.js"
import { Permission } from "./permission.js"
import { Project } from "./project.js"
import { AbsolutePath } from "./schema.js"
import type { SessionErrors } from "./session/error.js"
import type { Tool } from "./tool.js"
import { MultiFolderWorkspace } from "./workspace-manager/multi-folder.js"

export const Kind = Schema.Literals(["file", "directory"])
export type Kind = typeof Kind.Type

export const ResolveInput = Schema.Struct({
  path: Schema.String,
  /** Selects the external approval boundary; it does not validate the target type. */
  kind: Kind.pipe(Schema.optional),
  /** The directory and machine the text was written in, for a path derived from an existing target. */
  base: Environment.Place.pipe(Schema.optional),
})
export type ResolveInput = typeof ResolveInput.Type

export class AmbiguousPathError extends Schema.TaggedError<AmbiguousPathError>()("FileAccess.AmbiguousPathError", {
  path: Schema.String,
  candidates: Schema.Array(
    Schema.Struct({
      folderName: Schema.String,
      folderId: Schema.String,
      path: Schema.String,
    }),
  ),
}) {
  override get message() {
    const formatted = this.candidates.map((c) => `"${c.folderName}/${this.path}" (${c.path})`).join(", ")
    return `Ambiguous path "${this.path}" matches multiple workspace folders. Please specify the folder name as a prefix: ${formatted}`
  }
}

export class PathTraversalError extends Schema.TaggedError<PathTraversalError>()("FileAccess.PathTraversalError", {
  path: Schema.String,
  reason: Schema.String,
}) {
  override get message() {
    return `Access denied for path "${this.path}": ${this.reason}`
  }
}

export interface ExternalDirectoryAuthorization {
  readonly action: "external_directory"
  /** Lexical directory used as the external approval boundary. */
  readonly directory: AbsolutePath
  readonly resource: string
  readonly save?: string
}

export interface Target {
  readonly absolute: AbsolutePath
  /** Location-relative for internal paths, absolute for external paths. */
  readonly resource: string
  readonly externalDirectory?: ExternalDirectoryAuthorization
  readonly externalDirectory?: ExternalDirectoryAuthorization
  /** The workspace folder this target belongs to, if resolved within a multi-folder workspace */
  readonly folder?: ProjectWorkspace.WorkspaceFolder
  /** Where the target lives. Tools act on the target through this, not through a captured Environment. */
  readonly environment: Environment.Interface
  /** The machine the file is on, when it is not on this server. */
  readonly machine?: Environment.ID
}

const hasSave = (
  item: ExternalDirectoryAuthorization,
): item is ExternalDirectoryAuthorization & { readonly save: string } => item.save !== undefined

export function externalDirectoryRequest(targets: readonly Target[]) {
  const external = Array.dedupeWith(
    targets.flatMap((target) => (target.externalDirectory ? [target.externalDirectory] : [])),
    (left, right) => left.resource === right.resource,
  )
  if (external.length === 0) return
  return {
    action: "external_directory",
    resources: external.map((item) => item.resource),
    save: external.every(hasSave) ? external.map((item) => item.save) : undefined,
  }
}

/**
 * Identifies a target's file: the same path in two environments is two files. The id's length comes first so no
 * id and path can read as another pair's key, and the keys of one environment sort as its paths do.
 */
export const key = (target: { readonly absolute: string; readonly environment: { readonly id: Environment.ID } }) =>
  `${target.environment.id.length}:${target.environment.id}:${target.absolute}`

/** The rule "always" saves for a file action: every file on the target's machine. */
export const always = (target: Target) => (target.machine ? EnvironmentPath.format(target.machine, "*") : "*")

/** The parent directory of a resolved target, as a `Place` for resolving sibling paths in the same environment. */
export const parent = (target: {
  readonly absolute: string
  readonly environment: { readonly id: Environment.ID; readonly path: path.PlatformPath }
}): Environment.Place => ({
  absolute: AbsolutePath.make(target.environment.path.dirname(target.absolute)),
  environment: { id: target.environment.id },
})

export type Invocation = Pick<Tool.Context, "sessionID" | "agent" | "messageID" | "id">

export interface ReadOptions {
  /** A target already authorized by this invocation, used for filename recovery. */
  readonly siblingOf: Target
}

export interface Interface {
  /**
   * Where a typed path points, from its text: no disk is touched and no machine is called. A path on a machine follows
   * the path rules of that machine's live hello, held in memory, and one that starts at its home takes the home from
   * it. It fails when the machine is offline, when the path is not absolute by those rules, and for a home path on an
   * unknown machine.
   */
  readonly locate: (path: string, base?: Environment.Place) => Effect.Effect<Environment.Place, Environment.Failed>
  /** Resolve a lexical path and its permission resources, without requesting approval. */
  readonly resolve: (input: ResolveInput) => Effect.Effect<Target, Environment.Failed | ToolFailure>
  /** Approve external directories in one batch, preserving first-seen resource order. */
  readonly authorizeExternal: (
    targets: readonly Target[],
    context: Invocation,
    metadata?: Permission.AssertInput["metadata"],
  ) => Effect.Effect<void, Environment.Failed | Permission.Error | SessionErrors.NotFoundError>
  /** Resolve a read target and obtain external-directory approval before read approval. */
  readonly authorizeRead: (
    file: string,
    context: Invocation,
    options?: ReadOptions,
  ) => Effect.Effect<Target, Environment.Failed | Permission.Error | SessionErrors.NotFoundError | ToolFailure>
}

export class Service extends Context.Service<Service, Interface>()("@opencode/FileAccess") {}

/** Expand a leading ~ and normalize Windows shell paths before lexical resolution. */
export const resolvePath = (directory: string, input: string, home = Global.Path.home) => {
  const normalized = FSUtil.windowsPath(input)
  return path.resolve(
    directory,
    normalized === "~"
      ? home
      : normalized.startsWith("~/") || (process.platform === "win32" && normalized.startsWith("~\\"))
        ? path.join(home, normalized.slice(2))
        : normalized,
  )
}

interface Placed {
  readonly place: Environment.Place
  readonly target?: Environment.Interface
  readonly ready?: boolean
}

const slash = (value: string) => value.replaceAll("\\", "/")

const layer = Layer.effect(
  Service,
  Effect.gen(function* () {
    const environment = yield* Environment.Service
    const exists = (file: string) => Environment.exists(environment.files, file)
    const location = yield* Location.Service
    const currentWorkingDirectory = yield* Environment.workingDirectoryResolver
    const permission = yield* Permission.Service
    const mfwOption = yield* Effect.serviceOption(MultiFolderWorkspace.Service)
    const flags = yield* Flag.Service
    const environments = yield* Environments.Service
    // Checks `id === Environment.localID` rather than `environment.local` so bare server Locations on runtimes without
    // a host OS (such as workerd) can still address remote workspaces and paired machines, while sandboxed workspace
    // Locations (`wrk_...`) stay confined to their own environment.
    const isServerLocation = environment.id === Environment.localID

    const checkSymlinkEscape = (
      candidate: AbsolutePath,
      inputPath: string,
      folders: ReadonlyArray<ProjectWorkspace.WorkspaceFolder>,
      worktree: string,
      isWorktreeValid: boolean,
    ) =>
      Effect.gen(function* () {
        let existing: string = candidate
        while (existing !== path.parse(existing).root && !(yield* exists(existing))) {
          const nextParent = path.dirname(existing)
          if (nextParent === existing) break
          existing = nextParent
        }

        const real = FSUtil.resolve(existing)
        const isAuthorized =
          folders.some(
            (f) =>
              f.status === "active" &&
              (FSUtil.contains(f.path, real) || FSUtil.contains(FSUtil.resolve(f.path), real)),
          ) ||
          (isWorktreeValid && (FSUtil.contains(worktree, real) || FSUtil.contains(FSUtil.resolve(worktree), real)))

        if (!isAuthorized) {
          return yield* Effect.fail(
            new ToolFailure({
              message: `Access denied: path "${inputPath}" resolves through symlink to "${real}", which is outside all authorized workspace roots.`,
            }),
          )
        }
      })

    const resolveMultiFolder = Effect.fnUntraced(function* (
      inputPath: string,
      kind: Kind | undefined,
      enabled: boolean,
      folders: ReadonlyArray<ProjectWorkspace.WorkspaceFolder>,
    ): Effect.fn.Return<Target, Environment.Failed | ToolFailure> {
      const worktree = path.resolve(location.project.directory)
      const isWorktreeValid = worktree !== path.parse(worktree).root
      const primaryFolder = folders.find((f) => f.isPrimary) ?? {
        id: "primary",
        projectID: location.project.id,
        path: location.directory,
        name: path.basename(location.directory) || "primary",
        isPrimary: true,
        status: "active" as const,
        addedAt: 0,
      }
      const makeLocalResource = (value: string) =>
        EnvironmentPath.local(slash(value), { reservedOnly: !enabled })

      const raw = FSUtil.windowsPath(inputPath)
      const isHome = raw === "~" || raw.startsWith("~/") || (process.platform === "win32" && raw.startsWith("~\\"))
      const isAbsolute =
        !isHome && (path.isAbsolute(raw) || (process.platform === "win32" && /^[a-zA-Z]:[\\/]/.test(raw)))

      // Case 1: Absolute path or home-relative path
      if (isAbsolute || isHome) {
        const absolute = AbsolutePath.make(resolvePath(location.directory, inputPath))
        const matchingFolder = folders.find((f) => f.status === "active" && FSUtil.contains(f.path, absolute))
        const inWorktree = isWorktreeValid && FSUtil.contains(worktree, absolute)

        if (matchingFolder || inWorktree) {
          yield* checkSymlinkEscape(absolute, inputPath, folders, worktree, isWorktreeValid)
          const activeFolder = matchingFolder ?? primaryFolder
          const resource = activeFolder.isPrimary
            ? makeLocalResource(path.relative(activeFolder.path, absolute) || ".")
            : makeLocalResource(path.join(activeFolder.name, path.relative(activeFolder.path, absolute)))
          return { absolute, resource, folder: activeFolder, environment } satisfies Target
        }

        return {
          absolute,
          resource: slash(absolute),
          externalDirectory: yield* externalBoundary({
            absolute,
            targetEnvironment: environment,
            kind,
            ready: environment.available,
          }),
          environment,
        } satisfies Target
      }

      // Case 2: Relative path starting with lexical escape (e.g. "../outside.txt")
      if (raw === ".." || raw.startsWith("../") || (process.platform === "win32" && raw.startsWith("..\\"))) {
        const lexicallyResolved = AbsolutePath.make(path.resolve(location.directory, raw))
        const matchingFolder = folders.find(
          (f) => f.status === "active" && FSUtil.contains(f.path, lexicallyResolved),
        )
        const inWorktree = isWorktreeValid && FSUtil.contains(worktree, lexicallyResolved)

        if (matchingFolder || inWorktree) {
          yield* checkSymlinkEscape(lexicallyResolved, inputPath, folders, worktree, isWorktreeValid)
          const activeFolder = matchingFolder ?? primaryFolder
          const resource = activeFolder.isPrimary
            ? makeLocalResource(path.relative(activeFolder.path, lexicallyResolved) || ".")
            : makeLocalResource(path.join(activeFolder.name, path.relative(activeFolder.path, lexicallyResolved)))
          return { absolute: lexicallyResolved, resource, folder: activeFolder, environment } satisfies Target
        }

        return {
          absolute: lexicallyResolved,
          resource: slash(lexicallyResolved),
          externalDirectory: yield* externalBoundary({
            absolute: lexicallyResolved,
            targetEnvironment: environment,
            kind,
            ready: environment.available,
          }),
          environment,
        } satisfies Target
      }

      // Case 3: Relative path - check root-qualified prefix
      const normalized = raw.replaceAll("\\", "/").replace(/^\.\//, "")
      const segments = normalized.split("/")
      const firstSegment = segments[0]
      const subpath = segments.slice(1).join("/")

      const matchFolder = (f: ProjectWorkspace.WorkspaceFolder) => {
        if (process.platform === "win32") {
          return (
            f.name.toLowerCase() === firstSegment.toLowerCase() ||
            f.id.toLowerCase() === firstSegment.toLowerCase()
          )
        }
        return f.name === firstSegment || f.id === firstSegment
      }
      const matchingFolders = folders.filter(matchFolder)
      if (matchingFolders.length > 1) {
        return yield* Effect.fail(
          new ToolFailure({
            message: `Ambiguous folder name "${firstSegment}" matches multiple workspace folders: ${matchingFolders
              .map((f) => `"${f.name}" (${f.path}, id: ${f.id})`)
              .join(", ")}. Please use the folder ID as a prefix (e.g. "${matchingFolders[0].id}/${subpath || "."}").`,
          }),
        )
      }
      const rootQualifiedFolder = matchingFolders[0]

      if (rootQualifiedFolder) {
        const targetSubpath = subpath === "" ? "." : subpath
        const candidate = AbsolutePath.make(path.resolve(rootQualifiedFolder.path, targetSubpath))

        if (!FSUtil.contains(rootQualifiedFolder.path, candidate)) {
          return yield* Effect.fail(
            new ToolFailure({
              message: `Path traversal detected: "${inputPath}" escapes workspace folder "${rootQualifiedFolder.name}".`,
            }),
          )
        }

        if (rootQualifiedFolder.status === "missing" || !(yield* exists(rootQualifiedFolder.path))) {
          return yield* Effect.fail(
            new ToolFailure({
              message: `Workspace folder "${rootQualifiedFolder.name}" (${rootQualifiedFolder.path}) is missing or inaccessible.`,
            }),
          )
        }

        if (!rootQualifiedFolder.isPrimary) {
          const primaryCandidate = AbsolutePath.make(path.resolve(primaryFolder.path, normalized))
          const primaryPrefixCandidate = AbsolutePath.make(path.resolve(primaryFolder.path, firstSegment))
          const primaryCandidateExists =
            FSUtil.contains(primaryFolder.path, primaryCandidate) && (yield* exists(primaryCandidate))
          const secondaryCandidateExists = yield* exists(candidate)

          if (primaryCandidateExists && secondaryCandidateExists) {
            return yield* Effect.fail(
              new ToolFailure({
                message: `Ambiguous path "${inputPath}" matches both folder "${rootQualifiedFolder.name}" and file/directory in "${primaryFolder.name}". Please qualify explicitly using "${primaryFolder.name}/${normalized}" for primary or "${rootQualifiedFolder.id}/${subpath || "."}" for secondary.`,
              }),
            )
          }

          const primaryPrefixExists =
            FSUtil.contains(primaryFolder.path, primaryPrefixCandidate) && (yield* exists(primaryPrefixCandidate))
          const isNameMatch =
            process.platform === "win32"
              ? rootQualifiedFolder.name.toLowerCase() === firstSegment.toLowerCase()
              : rootQualifiedFolder.name === firstSegment

          if (primaryPrefixExists && isNameMatch) {
            return yield* Effect.fail(
              new ToolFailure({
                message: `Ambiguous path "${inputPath}" matches both secondary workspace folder "${rootQualifiedFolder.name}" and existing directory in primary folder "${primaryFolder.name}". Please qualify explicitly using "${primaryFolder.name}/${normalized}" for primary or "${rootQualifiedFolder.id}/${subpath || "."}" for secondary.`,
              }),
            )
          }
        }

        yield* checkSymlinkEscape(candidate, inputPath, folders, worktree, isWorktreeValid)
        const resource = rootQualifiedFolder.isPrimary
          ? makeLocalResource(path.relative(rootQualifiedFolder.path, candidate) || ".")
          : makeLocalResource(
              path.relative(rootQualifiedFolder.path, candidate)
                ? path.join(rootQualifiedFolder.name, path.relative(rootQualifiedFolder.path, candidate))
                : rootQualifiedFolder.name,
            )

        return { absolute: candidate, resource, folder: rootQualifiedFolder, environment } satisfies Target
      }

      // Case 4: Unqualified relative path - search across active folders
      const activeFolders = folders.filter((f) => f.status === "active")
      const existingMatches: Array<{ folder: ProjectWorkspace.WorkspaceFolder; absolute: AbsolutePath }> = []

      for (const folder of activeFolders) {
        const candidate = AbsolutePath.make(path.resolve(folder.path, normalized))
        if (FSUtil.contains(folder.path, candidate) && (yield* exists(candidate))) {
          existingMatches.push({ folder, absolute: candidate })
        }
      }

      if (existingMatches.length > 1) {
        return yield* Effect.fail(
          new ToolFailure({
            message: `Ambiguous path "${inputPath}" exists in multiple workspace folders: ${existingMatches
              .map((m) => `"${m.folder.name}/${normalized}" (${m.absolute})`)
              .join(", ")}. Please specify the folder name as a prefix (e.g. "${existingMatches[0].folder.name}/${normalized}").`,
          }),
        )
      }

      if (existingMatches.length === 1) {
        const match = existingMatches[0]
        yield* checkSymlinkEscape(match.absolute, inputPath, folders, worktree, isWorktreeValid)
        const resource = match.folder.isPrimary
          ? makeLocalResource(path.relative(match.folder.path, match.absolute) || ".")
          : makeLocalResource(path.join(match.folder.name, path.relative(match.folder.path, match.absolute)))
        return { absolute: match.absolute, resource, folder: match.folder, environment } satisfies Target
      }

      // File does not exist anywhere - check containment against primary folder
      const candidate = AbsolutePath.make(path.resolve(primaryFolder.path, normalized))
      if (!FSUtil.contains(primaryFolder.path, candidate)) {
        const matchingFolder = folders.find((f) => f.status === "active" && FSUtil.contains(f.path, candidate))
        const inWorktree = isWorktreeValid && FSUtil.contains(worktree, candidate)
        if (matchingFolder || inWorktree) {
          const activeFolder = matchingFolder ?? primaryFolder
          yield* checkSymlinkEscape(candidate, inputPath, folders, worktree, isWorktreeValid)
          return {
            absolute: candidate,
            resource: activeFolder.isPrimary
              ? makeLocalResource(path.relative(activeFolder.path, candidate) || ".")
              : makeLocalResource(path.join(activeFolder.name, path.relative(activeFolder.path, candidate))),
            folder: activeFolder,
            environment,
          } satisfies Target
        }
        return yield* Effect.fail(
          new ToolFailure({
            message: `Path traversal detected: "${inputPath}" escapes authorized workspace roots.`,
          }),
        )
      }

      yield* checkSymlinkEscape(candidate, inputPath, folders, worktree, isWorktreeValid)
      return {
        absolute: candidate,
        resource: makeLocalResource(path.relative(primaryFolder.path, candidate) || "."),
        folder: primaryFolder,
        environment,
      } satisfies Target
    })

    // Nothing on an offline machine is resolved or asked for: its files wait on its worker, and its path rules on the
    // worker's next hello. A cold workspace sandbox is not offline, it wakes on its first operation.
    const reachable = Effect.fnUntraced(function* (id: Environment.ID, text: string) {
      const availability = yield* environments.availability(id)
      if (availability._tag === "Unavailable")
        return yield* new Environment.Failed({ path: text, cause: availability.error })
      return availability._tag === "Ready"
    })

    // The flag and the working directory are read once per operation by `locate` and `resolve`, which both call this.
    const place = Effect.fnUntraced(function* (
      text: string,
      base: Environment.Place | undefined,
      enabled: boolean,
      workingDirectory: Environment.Place,
    ) {
      // Only text the model typed on the server's own Location can address another environment: a sandboxed workspace
      // Location stays confined to its own environment and cannot escape to `local:/...`, paired machines, or other
      // sandboxes. Text derived from a target is always a plain path in that target's environment.
      const crossEnvironment = enabled && isServerLocation
      const parsed =
        !base && crossEnvironment
          ? yield* EnvironmentPath.typed(text, environments.has).pipe(
              Effect.catchTag("Machine.NotAbsolute", (cause) =>
                Effect.flatMap(environments.get(cause.machine), (known) =>
                  Effect.fail(
                    known.path === path.win32
                      ? new EnvironmentPath.NotAbsolute({ machine: cause.machine, windows: true })
                      : cause,
                  ),
                ),
              ),
              Effect.mapError((cause) => new Environment.Failed({ path: text, cause })),
            )
          : undefined
      const from = base ?? workingDirectory
      const id = parsed?.environment ?? from.environment.id
      const sameEnvironment = id === environment.id
      const written = parsed?.path ?? text
      const origin = sameEnvironment && parsed ? location.directory : from.absolute
      if (sameEnvironment && environment.local) {
        return {
          place: {
            absolute: AbsolutePath.make(resolvePath(origin, written)),
            environment: { id },
          },
          target: environment,
        } satisfies Placed
      }
      // Non-local Locations (e.g. a workspace sandbox or bare workerd) and other environments follow their own path
      // rules (falling back to POSIX when unknown), never host Global.Path.home or host node:path. Only `~` and `~/`,
      // and `~\` on Windows, are expanded when the target environment exposes `home` (e.g. a paired machine's hello or
      // a sandbox with home). With the flag off no cross-environment home is asked for, so a base on another machine
      // refuses every `~`.
      const isHome = written === "~" || written.startsWith("~/") || written.startsWith("~\\")
      const target = sameEnvironment
        ? environment
        : crossEnvironment
          ? yield* environments
              .lookup(id)
              .pipe(
                Effect.catch((cause) =>
                  isHome ? Effect.fail(new Environment.Failed({ path: text, cause })) : Effect.undefined,
                ),
              )
          : undefined
      const ready = !sameEnvironment && target ? yield* reachable(id, text) : undefined
      const rules = target ? target.path : path.posix
      // A relative text is relative to the directory it was written in, which is the base when there is one and
      // otherwise the working directory itself: a session cwd in another environment is still a directory there.
      const resolved = yield* EnvironmentPath.resolvePrefixed({
        machine: id,
        written,
        rules,
        home: sameEnvironment || crossEnvironment ? target?.home : undefined,
        origin,
        requireAbsolute: parsed !== undefined,
      }).pipe(Effect.mapError((cause) => new Environment.Failed({ path: text, cause })))
      return {
        place: {
          absolute: AbsolutePath.make(resolved),
          environment: { id },
        },
        target,
        ready,
      } satisfies Placed
    })

    const locate = Effect.fn("FileAccess.locate")(function* (text: string, base?: Environment.Place) {
      const enabled = yield* flags.enabled("machines")
      const workingDirectory = yield* currentWorkingDirectory
      if (!base && environment.local && workingDirectory.environment.id === environment.id && Option.isSome(mfwOption)) {
        const parsed = enabled
          ? yield* EnvironmentPath.typed(text, environments.has).pipe(Effect.orElseSucceed(() => undefined))
          : undefined
        if (!parsed) {
          const folders = yield* mfwOption.value.listFolders(location.project.id).pipe(Effect.orElseSucceed(() => []))
          if (folders.length > 1) {
            const resolved = yield* resolveMultiFolder(text, undefined, enabled, folders).pipe(
              Effect.mapError((cause) =>
                cause instanceof Environment.Failed ? cause : new Environment.Failed({ path: text, cause }),
              ),
            )
            return { absolute: resolved.absolute, environment: { id: environment.id } } satisfies Environment.Place
          }
        }
      }
      return (yield* place(text, base, enabled, workingDirectory)).place
    })

    const resolve = Effect.fn("FileAccess.resolve")(function* (input: ResolveInput) {
      const enabled = yield* flags.enabled("machines")
      const workingDirectory = yield* currentWorkingDirectory
      const located = yield* place(input.path, input.base, enabled, workingDirectory)
      // A machine path is another machine's absolute path: it is never internal to this Location and never this server's.
      if (located.place.environment.id !== environment.id) {
        const inside =
          located.place.environment.id === workingDirectory.environment.id &&
          FSUtil.contains(workingDirectory.absolute, located.place.absolute, workingDirectory.environment.path)
        return yield* machineTarget(located, input.kind, inside)
      }
      if (!input.base && environment.local && Option.isSome(mfwOption)) {
        const parsed =
          enabled && isServerLocation
            ? yield* EnvironmentPath.typed(input.path, environments.has).pipe(Effect.orElseSucceed(() => undefined))
            : undefined
        if (!parsed) {
          const folders = yield* mfwOption.value.listFolders(location.project.id).pipe(Effect.orElseSucceed(() => []))
          if (folders.length > 1) return yield* resolveMultiFolder(input.path, input.kind, enabled, folders)
        }
      }
      const rules = environment.path
      const format = (value: string) => (rules === path.win32 ? slash(value) : value)
      const absolute = located.place.absolute
      const worktree = rules.resolve(location.project.directory)
      // A path that is textually under a cwd on another machine is still this server's own.
      const internal =
        (located.place.environment.id === workingDirectory.environment.id &&
          FSUtil.contains(workingDirectory.absolute, absolute, rules)) ||
        (worktree !== rules.parse(worktree).root && FSUtil.contains(worktree, absolute, rules))
      if (internal) {
        // The resource stays relative to the directory the path was written in; a cwd on another machine cannot name one.
        const base =
          located.place.environment.id === workingDirectory.environment.id
            ? workingDirectory.absolute
            : location.directory
        const relative = format(rules.relative(base, absolute) || ".")
        return {
          absolute,
          // Keep local folders named like environment paths distinct from cross-environment resources; reserved prefixes
          // (`local:`, `wrk_...:`) stay escaped even with `machines` off so saved rules never collide if it turns on.
          resource: EnvironmentPath.local(relative, { reservedOnly: !enabled }),
          environment,
        } satisfies Target
      }
      // Never wake a cold/lazy sandbox Location just to stat the approval boundary before permission is granted.
      const ready =
        environment.available &&
        (environment.local || (yield* environments.availability(environment.id))._tag === "Ready")
      return {
        absolute,
        resource: format(absolute),
        externalDirectory: yield* externalBoundary({
          absolute,
          targetEnvironment: environment,
          kind: input.kind,
          ready,
        }),
        environment,
      } satisfies Target
    })

    const externalBoundary = Effect.fnUntraced(function* (input: {
      readonly absolute: AbsolutePath
      readonly targetEnvironment: Environment.Interface
      readonly machine?: Environment.ID
      readonly kind?: Kind
      readonly ready: boolean
    }): Effect.fn.Return<ExternalDirectoryAuthorization, Environment.Failed> {
      const rules = input.targetEnvironment.path
      const machine = input.machine
      const format = machine
        ? (value: string) => EnvironmentPath.resource(machine, value, rules)
        : (value: string) => (rules === path.win32 ? slash(value) : value)
      const type =
        input.kind ??
        (input.ready
          ? yield* Environment.typeFollowing(input.targetEnvironment.files, input.absolute).pipe(
              Effect.catchTag("Environment.NotFound", () => Effect.undefined),
            )
          : undefined)
      // When a cold sandbox's target type is unknown, narrow the boundary to the path itself rather than widening
      // to its parent directory (which would match or save a wider rule such as `wrk_...:*` on "always").
      const narrowCold = !input.ready && type === undefined
      const directory = AbsolutePath.make(
        type === "directory" || narrowCold ? input.absolute : rules.dirname(input.absolute),
      )
      const contents = format(narrowCold ? input.absolute : rules.join(directory, "*"))
      const root =
        !machine && input.ready && input.targetEnvironment.id === environment.id
          ? yield* Project.root({ exists }, directory, undefined, rules)
          : undefined
      return {
        action: "external_directory",
        directory,
        resource: contents,
        ...(narrowCold ? {} : { save: root ? format(rules.join(root, "*")) : contents }),
      }
    })

    // A machine path carries the machine name in its resources so its rules never settle a local path's. It is
    // external unless it is inside the Session's own cwd there. Type detection runs over the machine's own files; a
    // saved rule is the directory's own glob, which is what was shown, rather than a search upward from this platform.
    const machineTarget = Effect.fnUntraced(function* (
      placed: Placed,
      kind: Kind | undefined,
      insideWorkingDirectory: boolean,
    ) {
      const targetPlace = placed.place
      const targetEnvironment =
        placed.target ??
        (yield* environments
          .lookup(targetPlace.environment.id)
          .pipe(Effect.mapError((cause) => new Environment.Failed({ path: targetPlace.absolute, cause }))))
      const resource = (value: string) =>
        EnvironmentPath.resource(targetPlace.environment.id, value, targetEnvironment.path)
      if (insideWorkingDirectory) {
        return {
          absolute: targetPlace.absolute,
          resource: resource(targetPlace.absolute),
          environment: targetEnvironment,
          machine: targetPlace.environment.id,
        } satisfies Target
      }
      // Never wake a cold/lazy sandbox just to stat the approval boundary before permission is granted.
      const ready = placed.ready ?? (yield* reachable(targetPlace.environment.id, targetPlace.absolute))
      return {
        absolute: targetPlace.absolute,
        resource: resource(targetPlace.absolute),
        externalDirectory: yield* externalBoundary({
          absolute: targetPlace.absolute,
          targetEnvironment,
          machine: targetPlace.environment.id,
          kind,
          ready,
        }),
        environment: targetEnvironment,
        machine: targetPlace.environment.id,
      } satisfies Target
    })
      } satisfies Target
    })

    const authorizeExternal = Effect.fn("FileAccess.authorizeExternal")(function* (
      targets: readonly Target[],
      context: Invocation,
      metadata?: Permission.AssertInput["metadata"],
    ) {
      const request = externalDirectoryRequest(targets)
      if (!request) return
      const toInput = (item: NonNullable<ReturnType<typeof externalDirectoryRequest>>) => ({
        ...item,
        ...(metadata === undefined ? {} : { metadata }),
        ...Permission.invocation(context),
      })
      const coldInput = toInput(request)
      const narrowed = targets.filter(
        (target) =>
          target.externalDirectory !== undefined &&
          target.externalDirectory.save === undefined &&
          target.environment.available,
      )
      if (narrowed.length === 0) {
        yield* permission.assert(coldInput)
        return
      }
      const preAllowed = yield* permission.allows(coldInput)
      yield* permission.assert(coldInput)
      const warmed = yield* Effect.forEach(narrowed, (target) =>
        Effect.map(
          externalBoundary({
            absolute: target.absolute,
            targetEnvironment: target.environment,
            machine: target.machine,
            ready: true,
          }),
          (externalDirectory): Target => ({ ...target, externalDirectory }),
        ),
      )
      const warmRequest = externalDirectoryRequest(warmed)
      if (!warmRequest) return
      const warmInput = toInput(warmRequest)
      yield* preAllowed ? permission.assert(warmInput) : permission.assertNotDenied(warmInput)
    })

    const authorizeRead = Effect.fn("FileAccess.authorizeRead")(function* (
      file: string,
      context: Invocation,
      options?: ReadOptions,
    ) {
      // A local sibling keeps the Location's resolution exactly as without recovery; a machine's candidate has no
      // Location to resolve against, so it takes the machine and the sibling's directory.
      const base =
        options === undefined || options.siblingOf.environment.id === environment.id
          ? undefined
          : parent(options.siblingOf)
      const target = yield* resolve({ path: file, base, kind: options ? "file" : undefined })
      const sibling =
        options !== undefined &&
        target.environment.id === options.siblingOf.environment.id &&
        target.environment.path.dirname(target.absolute) ===
          options.siblingOf.environment.path.dirname(options.siblingOf.absolute)

      // Filename recovery shares the directory approval, but checks the recovered file's own read rules.
      if (!sibling) yield* authorizeExternal([target], context)
      yield* permission.assert({
        action: "read",
        resources: [target.resource],
        save: [always(target)],
        ...Permission.invocation(context),
      })
      return target
    })

    return Service.of({ locate, resolve, authorizeExternal, authorizeRead })
  }),
)

export const node = makeLocationNode({
  service: Service,
  layer,
  deps: [Environment.node, Environments.node, Flag.node, Location.node, Permission.node],
})
