// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Copyright (c) 2026 Zevrik Contributors / Beastknight933

export * as PluginAdapter from "./adapter.js"

import path from "path"
import { Effect, Option, Schema } from "effect"
import { FSUtil } from "@opencode/util/fs-util"
import { Extension } from "@opencode/schema/extension"
import { ExtensionSecurity } from "../security.js"

export interface PluginInspectionReport {
  readonly id: string
  readonly name: string
  readonly version: string
  readonly originPlatform: Extension.Platform
  readonly entryPoint?: string
  readonly isNative: boolean
  readonly targetRuntime?: string
  readonly executionMode?: Extension.ExecutionMode
  readonly cordisMetadata?: Extension.CordisMetadata
  readonly dependencies: Record<string, string>
  readonly tools: string[]
  readonly hooks: string[]
  readonly permissions: Extension.Permissions
  readonly shimRequired: boolean
  readonly shimCode?: string
  readonly unsupportedFeatures: string[]
  readonly security: Extension.SecurityReport
}

function parseJsonObject(raw: string): Record<string, unknown> | undefined {
  const decoded = Schema.decodeUnknownOption(Schema.fromJsonString(Schema.Unknown))(raw)
  if (Option.isNone(decoded)) return undefined
  return typeof decoded.value === "object" && decoded.value !== null && !Array.isArray(decoded.value)
    ? (decoded.value as Record<string, unknown>)
    : undefined
}

function asStringRecord(value: unknown): Record<string, string> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return {}
  return Object.fromEntries(
    Object.entries(value).filter((entry): entry is [string, string] => typeof entry[1] === "string"),
  )
}

export const inspect = Effect.fn("PluginAdapter.inspect")(function* (pluginDir: string) {
  const fs = yield* FSUtil.Service

  const pkgJsonPath = path.join(pluginDir, "package.json")
  const pkgContent = yield* fs.readFileStringSafe(pkgJsonPath).pipe(Effect.orElseSucceed(() => undefined))

  const security = yield* ExtensionSecurity.scanDirectory(pluginDir)

  if (!pkgContent) {
    const manifestPath = path.join(pluginDir, "manifest.json")
    const manifestContent = yield* fs.readFileStringSafe(manifestPath).pipe(Effect.orElseSucceed(() => undefined))
    const manifest = manifestContent ? parseJsonObject(manifestContent) : undefined
    if (!manifest) return undefined

    const id = typeof manifest.id === "string" ? manifest.id : path.basename(pluginDir)
    const perms =
      typeof manifest.permissions === "object" && manifest.permissions !== null
        ? (manifest.permissions as Record<string, unknown>)
        : {}
    return {
      id,
      name: typeof manifest.name === "string" ? manifest.name : id,
      version: typeof manifest.version === "string" ? manifest.version : "1.0.0",
      originPlatform: "antigravity" as const,
      isNative: false,
      dependencies: {},
      tools: Array.isArray(manifest.tools) ? manifest.tools.map(String) : [],
      hooks: Array.isArray(manifest.hooks) ? manifest.hooks.map(String) : [],
      permissions: {
        filesystem: Array.isArray(perms.filesystem) ? perms.filesystem.map(String) : [],
        network: Array.isArray(perms.network) ? perms.network.map(String) : [],
      },
      shimRequired: true,
      shimCode: generateAntigravityShim(id),
      unsupportedFeatures: [],
      security,
    }
  }

  const pkg = parseJsonObject(pkgContent)
  if (!pkg) return undefined

  const id = typeof pkg.name === "string" ? pkg.name : path.basename(pluginDir)
  const deps = asStringRecord(pkg.dependencies)
  const peerDeps = asStringRecord(pkg.peerDependencies)
  const devDeps = asStringRecord(pkg.devDependencies)
  const isNative = Boolean(deps["@opencode/plugin"] || peerDeps["@opencode/plugin"])
  const dshField =
    typeof pkg.dsh === "object" && pkg.dsh !== null && !Array.isArray(pkg.dsh)
      ? (pkg.dsh as Record<string, unknown>)
      : undefined
  const isDsh = Boolean(dshField?.bundle || dshField?.profile)
  const isCordis = !isNative && (isDsh || Boolean(deps["@deepseek-ai/cordis"] || peerDeps["@deepseek-ai/cordis"] || deps["cordis"] || peerDeps["cordis"]))

  const originPlatform: Extension.Platform = isNative
    ? "opencode"
    : isDsh
      ? "deepseek-harness"
      : isCordis
        ? "cordis"
        : "custom"
  const dependencies = { ...deps, ...devDeps }
  const entryPoint =
    typeof pkg.main === "string" ? pkg.main : typeof pkg.module === "string" ? pkg.module : "index.js"

  const tools: string[] = []
  const hooks: string[] = []
  const unsupportedFeatures: string[] = []
  const injectDeps: string[] = []

  const srcFiles = yield* fs.scan("**/*.{ts,js}", {
    cwd: pluginDir,
    absolute: true,
    include: "file",
    ignore: FSUtil.ignoreGlobs,
  }).pipe(Effect.orElseSucceed(() => [] as string[]))

  const contents = yield* Effect.forEach(
    srcFiles,
    (file) => fs.readFileStringSafe(file).pipe(Effect.orElseSucceed(() => undefined)),
    { concurrency: 8 },
  )

  for (const content of contents) {
    if (!content) continue
    for (const m of content.matchAll(/defineTool\s*\(\s*["']([^"']+)["']/g)) {
      if (m[1]) tools.push(m[1])
    }
    for (const h of content.matchAll(/\b(onInit|onSessionStart|onMessage|beforeToolExecute)\b/g)) {
      if (h[1] && !hooks.includes(h[1])) hooks.push(h[1])
    }
    if (isCordis) {
      for (const inj of content.matchAll(/inject\s*[:=]\s*\[([^\]]+)\]/g)) {
        if (!inj[1]) continue
        for (const token of inj[1].matchAll(/["']([^"']+)["']/g)) {
          if (token[1] && !injectDeps.includes(token[1])) injectDeps.push(token[1])
        }
      }
    }
  }

  if (isCordis) {
    unsupportedFeatures.push(
      "Cordis plugins cannot execute inside zevrik-native in-process; route execution to the deepseek-cordis runtime host.",
    )
    return {
      id,
      name: typeof pkg.name === "string" ? pkg.name : id,
      version: typeof pkg.version === "string" ? pkg.version : "1.0.0",
      originPlatform,
      entryPoint,
      isNative: false,
      targetRuntime: "deepseek-cordis",
      executionMode: "runtime-host" as const,
      cordisMetadata: {
        pluginKind: dshField?.profile ? ("profile" as const) : dshField?.bundle ? ("bundle" as const) : ("plugin" as const),
        bundlePatch: typeof dshField?.bundle === "string" ? dshField.bundle : undefined,
        inject: injectDeps.length > 0 ? injectDeps : undefined,
      },
      dependencies,
      tools,
      hooks,
      permissions: {
        filesystem: [pluginDir],
      },
      // Do NOT falsely emit an OpenCode shim for a Cordis plugin.
      shimRequired: false,
      unsupportedFeatures,
      security,
    }
  }

  return {
    id,
    name: typeof pkg.name === "string" ? pkg.name : id,
    version: typeof pkg.version === "string" ? pkg.version : "1.0.0",
    originPlatform,
    entryPoint,
    isNative,
    targetRuntime: isNative ? "zevrik-native" : undefined,
    executionMode: isNative ? ("native" as const) : ("shim" as const),
    dependencies,
    tools,
    hooks,
    permissions: {
      filesystem: [pluginDir],
    },
    shimRequired: !isNative,
    shimCode: !isNative ? generateGenericShim(id, entryPoint, tools) : undefined,
    unsupportedFeatures,
    security,
  }
})

function generateAntigravityShim(id: string): string {
  const safeId = JSON.stringify(id)
  return [
    `// Auto-generated Zevrik compatibility shim for Antigravity plugin`,
    `import { define } from "@opencode/plugin/effect/plugin";`,
    `import { Effect } from "effect";`,
    ``,
    `export const Plugin = define({`,
    `  id: ${safeId},`,
    `  effect: Effect.fn(function* (ctx) {`,
    `    Effect.logInfo("Initializing Antigravity compatibility shim for " + ${safeId});`,
    `  })`,
    `});`,
  ].join("\n")
}

function generateGenericShim(id: string, entryPoint: string, tools: string[]): string {
  const safeId = JSON.stringify(id)
  return [
    `// Auto-generated Zevrik compatibility shim for plugin`,
    `import { define } from "@opencode/plugin/effect/plugin";`,
    `import { Effect } from "effect";`,
    ``,
    `export const Plugin = define({`,
    `  id: ${safeId},`,
    `  effect: Effect.fn(function* (ctx) {`,
    `    Effect.logInfo("Loaded adapted plugin " + ${safeId} + " via compatibility bridge");`,
    `  })`,
    `});`,
  ].join("\n")
}
