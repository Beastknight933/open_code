// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Copyright (c) 2026 Zevrik Contributors / Beastknight933

import path from "path"
import { Effect } from "effect"
import { HttpApiBuilder } from "effect/http-api"
import { Api } from "../api.js"
import { Extension } from "@opencode/schema/extension"
import { ExtensionRegistry } from "@opencode/core/extension/registry"
import { UniversalMcpManager } from "@opencode/core/extension/mcp/manager"
import { SkillAdapter } from "@opencode/core/extension/skills/adapter"
import { RulesAdapter } from "@opencode/core/extension/rules/adapter"
import { PluginAdapter } from "@opencode/core/extension/plugin/adapter"
import { ExtensionDetector } from "@opencode/core/extension/detector"
import { ExtensionSecurity } from "@opencode/core/extension/security"
import { AdapterGenerator } from "@opencode/core/extension/adapter-generator"
import { ExtensionGitHub } from "@opencode/core/extension/github"
import { FSUtil } from "@opencode/util/fs-util"
import { Global } from "@opencode/util/global"

function resolveSubpath(rootDir: string, subpath?: string) {
  if (!subpath) return Effect.succeed(rootDir)
  if (!ExtensionSecurity.isPathSafe(subpath)) {
    return Effect.fail(new Error(`Invalid subpath "${subpath}": path traversal is not allowed`))
  }
  const resolved = path.resolve(rootDir, subpath)
  if (!ExtensionSecurity.isContainedWithin(rootDir, resolved)) {
    return Effect.fail(new Error(`Subpath "${subpath}" escapes source root`))
  }
  return Effect.succeed(resolved)
}

function isGitSource(source: string) {
  return source.startsWith("http://") || source.startsWith("https://") || source.startsWith("git@")
}

const persistMcpServers = Effect.fn("ExtensionHandler.persistMcpServers")(function* (input: {
  readonly scope: Extension.Scope
  readonly projectDir?: string
  readonly globalConfigDir: string
  readonly servers: Record<string, unknown>
}) {
  const entries = Object.entries(input.servers)
  if (entries.length === 0) return 0
  const fs = yield* FSUtil.Service
  const configFile =
    input.scope === "global" || !input.projectDir
      ? path.join(input.globalConfigDir, "opencode.json")
      : path.join(input.projectDir, "opencode.json")
  yield* fs.ensureDir(path.dirname(configFile)).pipe(Effect.ignore)
  const raw = yield* fs.readFileStringSafe(configFile).pipe(Effect.orElseSucceed(() => undefined))
  const existing = (() => {
    if (!raw) return {} as Record<string, unknown>
    try {
      const parsed = JSON.parse(raw)
      return parsed && typeof parsed === "object" && !Array.isArray(parsed)
        ? (parsed as Record<string, unknown>)
        : {}
    } catch {
      return {} as Record<string, unknown>
    }
  })()
  const existingMcp =
    existing.mcp && typeof existing.mcp === "object" && !Array.isArray(existing.mcp)
      ? (existing.mcp as Record<string, unknown>)
      : {}
  const existingServers =
    existingMcp.servers && typeof existingMcp.servers === "object" && !Array.isArray(existingMcp.servers)
      ? (existingMcp.servers as Record<string, unknown>)
      : {}
  const next = {
    ...existing,
    mcp: {
      ...existingMcp,
      servers: {
        ...existingServers,
        ...input.servers,
      },
    },
  }
  yield* fs.writeFileString(configFile, JSON.stringify(next, null, 2))
  return entries.length
})

export const ExtensionHandler = HttpApiBuilder.group(Api, "server.extension", (handlers) =>
  handlers
    .handle("extension.list", () => ExtensionRegistry.Service.use((reg) => reg.list()))
    .handle("extension.inspect", (ctx) =>
      Effect.gen(function* () {
        const input = ctx.payload
        if (isGitSource(input.sourceUrlOrPath)) {
          const fetchResult = yield* ExtensionGitHub.fetchRepository({
            repoUrl: input.sourceUrlOrPath,
            subpath: input.subpath,
            ref: input.ref,
          })
          return yield* ExtensionDetector.decomposePackage(
            fetchResult.directory,
            fetchResult.source,
            "project",
          ).pipe(Effect.ensuring(fetchResult.cleanup))
        }

        const effectiveDir = yield* resolveSubpath(input.sourceUrlOrPath, input.subpath)
        const source: Extension.Source = {
          type: "local" as const,
          location: input.sourceUrlOrPath,
          subpath: input.subpath,
        }
        return yield* ExtensionDetector.decomposePackage(effectiveDir, source, "project")
      }).pipe(Effect.orDie),
    )
    .handle("extension.proposeAdapter", (ctx) =>
      AdapterGenerator.inspectAndPropose(ctx.payload.cir).pipe(Effect.orDie),
    )
    .handle("extension.install", (ctx) =>
      Effect.gen(function* () {
        const input = ctx.payload
        const reg = yield* ExtensionRegistry.Service
        const global = yield* Global.Service
        const fs = yield* FSUtil.Service

        const isGit = isGitSource(input.sourceUrlOrPath)
        const fetched = isGit
          ? yield* ExtensionGitHub.fetchRepository({
              repoUrl: input.sourceUrlOrPath,
              subpath: input.subpath,
              ref: input.ref,
            })
          : undefined

        const installEffect = Effect.gen(function* () {
          const workingSourcePath = fetched
            ? fetched.directory
            : yield* resolveSubpath(input.sourceUrlOrPath, input.subpath)
          const sourceChecksum = fetched?.commitSha

          const extName = input.overrideName ?? path.basename(workingSourcePath)
          const extId = `${extName.toLowerCase().replace(/[^a-z0-9_-]/g, "-")}-${Date.now()}`

          const detected = yield* ExtensionDetector.detect(workingSourcePath).pipe(
            Effect.orElseSucceed(() => ({
              platform: "opencode" as const,
              category: "skill" as const,
              confidence: 0.5,
            })),
          )

          const category = input.expectedCategory ?? detected.category
          const projectDir =
            input.targetScope === "project" ? (input.projectDirectory ?? global.home) : global.config
          let cir: Extension.CIR

          if (category === "skill") {
            const installed = yield* SkillAdapter.install(
              { ...input, sourceUrlOrPath: workingSourcePath },
              projectDir,
            ).pipe(Effect.orElseSucceed(() => ({ success: false, error: "Installation failed" })))

            if ("cir" in installed && installed.cir) {
              cir = {
                ...(installed.cir as Extension.CIR),
                source: {
                  type: isGit ? "git" : "local",
                  location: input.sourceUrlOrPath,
                  subpath: input.subpath,
                  ref: input.ref,
                  checksum: sourceChecksum,
                },
              }
            } else {
              cir = {
                id: extId,
                name: extName,
                version: "1.0.0",
                category: "skill",
                originPlatform: detected.platform,
                source: {
                  type: isGit ? "git" : "local",
                  location: input.sourceUrlOrPath,
                  ref: input.ref,
                  checksum: sourceChecksum,
                },
                scope: input.targetScope,
                status: "failed",
                enabled: false,
                permissions: { filesystem: [], network: [], environment: [], commands: [] },
                metadata: {},
                error: "error" in installed && installed.error ? installed.error : "Failed to install skill",
              }
            }
          } else if (category === "rule") {
            const rules = yield* RulesAdapter.discoverRules(workingSourcePath).pipe(Effect.orElseSucceed(() => []))
            const security = yield* ExtensionSecurity.scanDirectory(workingSourcePath).pipe(
              Effect.orElseSucceed(() => ({
                safe: true,
                riskLevel: "low" as const,
                findings: [],
                scannedFiles: 0,
                timestamp: Date.now(),
              })),
            )

            cir = {
              id: extId,
              name: extName,
              version: "1.0.0",
              category: "rule",
              originPlatform: detected.platform,
              source: {
                type: isGit ? "git" : "local",
                location: input.sourceUrlOrPath,
                checksum: sourceChecksum,
              },
              scope: input.targetScope,
              status: security.safe ? "enabled" : "failed",
              enabled: security.safe,
              security,
              permissions: { filesystem: [workingSourcePath], network: [], environment: [], commands: [] },
              metadata: { count: rules.length },
            }
          } else if (category === "plugin") {
            const report = yield* PluginAdapter.inspect(workingSourcePath).pipe(Effect.orElseSucceed(() => undefined))
            const security = yield* ExtensionSecurity.scanDirectory(workingSourcePath).pipe(
              Effect.orElseSucceed(() => ({
                safe: true,
                riskLevel: "low" as const,
                findings: [],
                scannedFiles: 0,
                timestamp: Date.now(),
              })),
            )

            cir = {
              id: extId,
              name: report?.name ?? extName,
              version: report?.version ?? "1.0.0",
              category: "plugin",
              originPlatform: detected.platform,
              source: {
                type: isGit ? "git" : "local",
                location: input.sourceUrlOrPath,
                checksum: sourceChecksum,
              },
              scope: input.targetScope,
              status: security.safe ? "enabled" : "failed",
              enabled: security.safe,
              security,
              permissions: {
                filesystem: [workingSourcePath],
                network: [],
                environment: [],
                commands: [],
              },
              metadata: {
                toolsCount: report?.tools?.length ?? 0,
              },
            }
          } else {
            // Translate external MCP configs and persist directly into opencode.json so ConfigMcpPlugin boots them.
            const rawJson = yield* fs
              .readFileStringSafe(workingSourcePath)
              .pipe(Effect.orElseSucceed(() => undefined))
            const importedServers = (() => {
              if (input.mcpConfig) return { [extName]: input.mcpConfig }
              if (!rawJson) return {} as Record<string, unknown>
              const claude = UniversalMcpManager.importClaudeDesktopConfig(rawJson)
              if (Object.keys(claude).length > 0) return claude
              return UniversalMcpManager.importCursorConfig(rawJson)
            })()
            const persistedCount = yield* persistMcpServers({
              scope: input.targetScope,
              projectDir: input.projectDirectory,
              globalConfigDir: global.config,
              servers: importedServers,
            })

            cir = {
              id: extId,
              name: extName,
              version: "1.0.0",
              category: "mcp",
              originPlatform: detected.platform,
              source: {
                type: isGit ? "git" : "local",
                location: input.sourceUrlOrPath,
                checksum: sourceChecksum,
              },
              scope: input.targetScope,
              status: persistedCount > 0 ? "enabled" : "installed",
              enabled: persistedCount > 0,
              permissions: { filesystem: [], network: [], environment: [], commands: [] },
              metadata: {
                persistedServers: Object.keys(importedServers),
                persistedCount,
              },
            }
          }

          yield* reg.register(cir)
          return cir
        })

        return yield* fetched ? installEffect.pipe(Effect.ensuring(fetched.cleanup)) : installEffect
      }).pipe(Effect.orDie),
    )
    .handle("extension.toggle", (ctx) =>
      ExtensionRegistry.Service.use((reg) => reg.toggle(ctx.params.id, ctx.payload.enabled)),
    )
    .handle("extension.rollback", (ctx) =>
      ExtensionRegistry.Service.use((reg) => reg.rollback(ctx.params.id, ctx.payload.targetVersion)),
    )
    .handle("extension.remove", (ctx) =>
      ExtensionRegistry.Service.use((reg) => reg.remove(ctx.params.id)),
    )
    .handle("extension.mcp.test", (ctx) =>
      UniversalMcpManager.testServer(ctx.payload.name, ctx.payload.config),
    ),
)
