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

  const originPlatform: Extension.Platform = isNative ? "opencode" : "custom"
  const dependencies = { ...deps, ...devDeps }
  const entryPoint =
    typeof pkg.main === "string" ? pkg.main : typeof pkg.module === "string" ? pkg.module : "index.js"

  const tools: string[] = []
  const hooks: string[] = []
  const unsupportedFeatures: string[] = []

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
  }

  return {
    id,
    name: typeof pkg.name === "string" ? pkg.name : id,
    version: typeof pkg.version === "string" ? pkg.version : "1.0.0",
    originPlatform,
    entryPoint,
    isNative,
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
    `    Effect.logInfo("Loaded adapted plugin ${id} via compatibility bridge");`,
    `  })`,
    `});`,
  ].join("\n")
}
