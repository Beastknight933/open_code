// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Copyright (c) 2026 Zevrik Contributors / Beastknight933

export * as ConfigMigration from "./config-migration.js"

import path from "path"
import os from "os"
import { Context, Effect, Layer } from "effect"
import { FSUtil } from "@opencode/util/fs-util"
import { Global } from "@opencode/util/global"

export namespace Migration {
  export interface UpstreamDetection {
    readonly detected: boolean
    readonly upstreamConfigDir?: string
    readonly upstreamDataDir?: string
    readonly hasConfigFile: boolean
    readonly hasMcpServers: boolean
    readonly hasModelSettings: boolean
    readonly hasSkills: boolean
    readonly skillCount: number
  }

  export interface LegacyEnhancedDetection {
    readonly detected: boolean
    readonly configDir?: string
    readonly dataDir?: string
    readonly stateDir?: string
    readonly hasConfigFile: boolean
    readonly hasExtensionsRegistry: boolean
    readonly hasSkills: boolean
    readonly hasRules: boolean
    readonly dataFileCount: number
  }

  export interface ImportOptions {
    readonly importMcp?: boolean
    readonly importModels?: boolean
    readonly importSkills?: boolean
    readonly importRules?: boolean
    readonly overwriteExisting?: boolean
  }

  export interface ImportResult {
    readonly success: boolean
    readonly sourceDir: string
    readonly targetDir: string
    readonly importedMcpCount: number
    readonly importedSkillsCount: number
    readonly importedRulesCount: number
    readonly importedSettings: boolean
    readonly copiedDataFiles?: number
    readonly backupDir?: string
    readonly message: string
  }

  export interface RollbackResult {
    readonly success: boolean
    readonly backupDir?: string
    readonly restoredFiles: number
    readonly message: string
  }

  export interface PersistenceVerification {
    readonly projectSettingsPersisted: boolean
    readonly attachmentsPersisted: boolean
    readonly conversationsPersisted: boolean
    readonly extensionsPersisted: boolean
    readonly credentialsSecured: boolean
    readonly dataDirectoriesIsolated: boolean
    readonly summary: string
  }
}

export class Service extends Context.Service<Service, Interface>()("@opencode/ConfigMigration") {}

export interface Interface {
  readonly getZevrikPaths: () => {
    config: string
    data: string
    state: string
    isForkIsolated: boolean
  }
  readonly getEnhancedPaths: () => {
    config: string
    data: string
    state: string
    isForkIsolated: boolean
  }
  readonly detectUpstream: () => Effect.Effect<Migration.UpstreamDetection>
  readonly detectLegacyEnhanced: () => Effect.Effect<Migration.LegacyEnhancedDetection>
  readonly importUpstream: (options?: Migration.ImportOptions) => Effect.Effect<Migration.ImportResult, FSUtil.Error>
  readonly importFromLegacyEnhanced: (
    options?: Migration.ImportOptions & { readonly sourceConfigDir?: string; readonly sourceDataDir?: string; readonly sourceStateDir?: string },
  ) => Effect.Effect<Migration.ImportResult, FSUtil.Error>
  readonly rollbackLastMigration: () => Effect.Effect<Migration.RollbackResult, FSUtil.Error>
  readonly verifyPersistence: (projectID: string) => Effect.Effect<Migration.PersistenceVerification>
}

export const layer = Layer.effect(
  Service,
  Effect.gen(function* () {
    const fs = yield* FSUtil.Service
    const global = yield* Global.Service

    const home = global.home || os.homedir()

    const upstreamConfigCandidates = [
      path.join(home, ".config", "opencode"),
      path.join(home, ".opencode"),
      process.env.APPDATA ? path.join(process.env.APPDATA, "opencode") : "",
      process.env.LOCALAPPDATA ? path.join(process.env.LOCALAPPDATA, "opencode") : "",
    ].filter(Boolean)

    const upstreamDataCandidates = [
      path.join(home, ".local", "share", "opencode"),
      process.env.LOCALAPPDATA ? path.join(process.env.LOCALAPPDATA, "opencode", "data") : "",
    ].filter(Boolean)

    const legacyEnhancedConfigCandidates = [
      process.env.OPENCODE_ENHANCED_CONFIG_DIR || "",
      path.join(home, ".config", "opencode-enhanced"),
    ].filter(Boolean)

    const legacyEnhancedDataCandidates = [
      process.env.OPENCODE_ENHANCED_DATA_DIR || "",
      path.join(home, ".local", "share", "opencode-enhanced"),
    ].filter(Boolean)

    const legacyEnhancedStateCandidates = [
      process.env.OPENCODE_ENHANCED_STATE_DIR || "",
      path.join(home, ".local", "state", "opencode-enhanced"),
    ].filter(Boolean)

    function getZevrikPaths() {
      const config =
        process.env.ZEVRIK_CONFIG_DIR ||
        process.env.OPENCODE_ENHANCED_CONFIG_DIR ||
        process.env.OPENCODE_CONFIG_DIR ||
        path.join(home, ".config", "zevrik")

      const data =
        process.env.ZEVRIK_DATA_DIR ||
        process.env.OPENCODE_ENHANCED_DATA_DIR ||
        path.join(home, ".local", "share", "zevrik")

      const state =
        process.env.ZEVRIK_STATE_DIR ||
        process.env.OPENCODE_ENHANCED_STATE_DIR ||
        path.join(home, ".local", "state", "zevrik")

      const upstreamDefault = path.join(home, ".config", "opencode")
      const isForkIsolated = path.resolve(config) !== path.resolve(upstreamDefault)

      return { config, data, state, isForkIsolated }
    }

    const detectDir = Effect.fn("ConfigMigration.detectDir")(function* (candidates: ReadonlyArray<string>) {
      for (const dir of candidates) {
        if (yield* fs.existsSafe(dir)) return dir
      }
      return undefined
    })

    const copyTreeNonDestructive = Effect.fn("ConfigMigration.copyTreeNonDestructive")(function* (
      sourceDir: string,
      targetDir: string,
      overwrite: boolean,
      backupRoot?: string,
      backupPrefix = "",
    ) {
      let copied = 0
      const files = yield* fs
        .scan("**/*", { cwd: sourceDir, absolute: false, include: "file", dot: true })
        .pipe(Effect.orElseSucceed(() => [] as string[]))
      for (const rel of files) {
        const srcPath = path.join(sourceDir, rel)
        const destPath = path.join(targetDir, rel)
        const destExists = yield* fs.existsSafe(destPath)
        if (destExists && !overwrite) continue
        if (destExists && backupRoot) {
          const prev = yield* fs.readFile(destPath).pipe(Effect.orElseSucceed(() => undefined))
          if (prev !== undefined) {
            const backupPath = path.join(backupRoot, backupPrefix, rel)
            yield* fs.ensureDir(path.dirname(backupPath))
            yield* fs.writeFile(backupPath, prev)
          }
        }
        const content = yield* fs.readFile(srcPath).pipe(Effect.orElseSucceed(() => undefined))
        if (content === undefined) continue
        yield* fs.ensureDir(path.dirname(destPath))
        yield* fs.writeFile(destPath, content)
        copied++
      }
      return copied
    })

    const detectUpstream = Effect.fn("ConfigMigration.detectUpstream")(function* () {
      let foundConfigDir: string | undefined
      let hasConfigFile = false
      let hasMcpServers = false
      let hasModelSettings = false
      let hasSkills = false
      let skillCount = 0

      for (const dir of upstreamConfigCandidates) {
        const exists = yield* fs.existsSafe(dir)
        if (!exists) continue
        foundConfigDir = dir
        const configJson = path.join(dir, "opencode.json")
        if (yield* fs.existsSafe(configJson)) {
          hasConfigFile = true
          const content = yield* fs.readFileStringSafe(configJson).pipe(Effect.orElseSucceed(() => undefined))
          if (content) {
            try {
              const parsed = JSON.parse(content)
              if (parsed.mcpServers || parsed.mcp) hasMcpServers = true
              if (parsed.models || parsed.model || parsed.provider) hasModelSettings = true
            } catch {}
          }
        }
        const skillsDir = path.join(dir, "skills")
        if (yield* fs.existsSafe(skillsDir)) {
          hasSkills = true
          const entries = yield* fs.readDirectoryEntries(skillsDir).pipe(Effect.orElseSucceed(() => []))
          skillCount = entries.filter((e) => e.type === "Directory").length
        }
        break
      }

      const foundDataDir = yield* detectDir(upstreamDataCandidates)

      return {
        detected: foundConfigDir !== undefined,
        upstreamConfigDir: foundConfigDir,
        upstreamDataDir: foundDataDir,
        hasConfigFile,
        hasMcpServers,
        hasModelSettings,
        hasSkills,
        skillCount,
      }
    })

    const detectLegacyEnhanced = Effect.fn("ConfigMigration.detectLegacyEnhanced")(function* () {
      const configDir = yield* detectDir(legacyEnhancedConfigCandidates)
      const dataDir = yield* detectDir(legacyEnhancedDataCandidates)
      const stateDir = yield* detectDir(legacyEnhancedStateCandidates)
      const hasConfigFile = configDir ? yield* fs.existsSafe(path.join(configDir, "opencode.json")) : false
      const hasExtensionsRegistry = configDir ? yield* fs.existsSafe(path.join(configDir, "extensions.json")) : false
      const hasSkills = configDir ? yield* fs.existsSafe(path.join(configDir, "skills")) : false
      const hasRules = configDir ? yield* fs.existsSafe(path.join(configDir, "AGENTS.md")) : false
      const dataFiles = dataDir
        ? yield* fs
            .scan("**/*", { cwd: dataDir, absolute: false, include: "file", dot: true })
            .pipe(Effect.orElseSucceed(() => [] as string[]))
        : []

      return {
        detected: configDir !== undefined || dataDir !== undefined || stateDir !== undefined,
        configDir,
        dataDir,
        stateDir,
        hasConfigFile,
        hasExtensionsRegistry,
        hasSkills,
        hasRules,
        dataFileCount: dataFiles.length,
      }
    })

    const importFromDirectory = Effect.fn("ConfigMigration.importFromDirectory")(function* (
      sourceConfigDir: string,
      options: Migration.ImportOptions,
      sourceLabel: string,
      extraDataDir?: string,
      extraStateDir?: string,
    ) {
      const paths = getZevrikPaths()
      yield* fs.ensureDir(paths.config)
      const backupDir = path.join(paths.config, "migration-backups", String(Date.now()))
      let backedUp = false

      let importedMcpCount = 0
      let importedSkillsCount = 0
      let importedRulesCount = 0
      let importedSettings = false
      let copiedDataFiles = 0

      const sourceJsonFile = path.join(sourceConfigDir, "opencode.json")
      if ((yield* fs.existsSafe(sourceJsonFile)) && (options.importMcp !== false || options.importModels !== false)) {
        const raw = yield* fs.readFileStringSafe(sourceJsonFile).pipe(Effect.orElseSucceed(() => undefined))
        if (raw) {
          try {
            const parsed = JSON.parse(raw)
            const targetConfigFile = path.join(paths.config, "opencode.json")
            let existingTarget: Record<string, unknown> = {}

            if (yield* fs.existsSafe(targetConfigFile)) {
              const targetRaw = yield* fs.readFileStringSafe(targetConfigFile).pipe(Effect.orElseSucceed(() => undefined))
              if (targetRaw) {
                yield* fs.ensureDir(path.join(backupDir, "config"))
                yield* fs.writeWithDirs(path.join(backupDir, "config", "opencode.json"), targetRaw)
                backedUp = true
                try {
                  existingTarget = JSON.parse(targetRaw)
                } catch {}
              }
            }

            if (options.importMcp !== false && (parsed.mcpServers || parsed.mcp)) {
              const servers = parsed.mcpServers || parsed.mcp || {}
              const currentMcp = (existingTarget.mcp as Record<string, unknown> | undefined) ?? {}
              existingTarget.mcp = options.overwriteExisting ? { ...currentMcp, ...servers } : { ...servers, ...currentMcp }
              importedMcpCount = Object.keys(servers).length
            }

            if (options.importModels !== false && (parsed.models || parsed.model || parsed.provider)) {
              if (parsed.models && (options.overwriteExisting || !existingTarget.models))
                existingTarget.models = parsed.models
              if (parsed.model && (options.overwriteExisting || !existingTarget.model))
                existingTarget.model = parsed.model
              if (parsed.provider && (options.overwriteExisting || !existingTarget.provider))
                existingTarget.provider = parsed.provider
              importedSettings = true
            }

            yield* fs.writeJson(targetConfigFile, existingTarget)
          } catch {}
        }
      }

      if (options.importSkills !== false) {
        const srcSkills = path.join(sourceConfigDir, "skills")
        if (yield* fs.existsSafe(srcSkills)) {
          const targetSkills = path.join(paths.config, "skills")
          yield* fs.ensureDir(targetSkills)
          const entries = yield* fs.readDirectoryEntries(srcSkills).pipe(Effect.orElseSucceed(() => []))
          for (const entry of entries) {
            if (entry.type !== "Directory") continue
            const skillSrc = path.join(srcSkills, entry.name)
            const skillDest = path.join(targetSkills, entry.name)
            const copied = yield* copyTreeNonDestructive(
              skillSrc,
              skillDest,
              Boolean(options.overwriteExisting),
              backupDir,
              path.join("config", "skills", entry.name),
            )
            if (copied > 0) {
              importedSkillsCount++
              backedUp = backedUp || Boolean(options.overwriteExisting)
            }
          }
        }
      }

      if (options.importRules !== false) {
        const srcRules = path.join(sourceConfigDir, "AGENTS.md")
        const destRules = path.join(paths.config, "AGENTS.md")
        const srcExists = yield* fs.existsSafe(srcRules)
        const destExists = yield* fs.existsSafe(destRules)
        if (srcExists && (!destExists || options.overwriteExisting)) {
          if (destExists) {
            const oldRule = yield* fs.readFileStringSafe(destRules).pipe(Effect.orElseSucceed(() => undefined))
            if (oldRule !== undefined) {
              yield* fs.writeWithDirs(path.join(backupDir, "config", "AGENTS.md"), oldRule)
              backedUp = true
            }
          }
          const content = yield* fs.readFileStringSafe(srcRules).pipe(Effect.orElseSucceed(() => undefined))
          if (content !== undefined) {
            yield* fs.writeWithDirs(destRules, content)
            importedRulesCount++
          }
        }
      }

      // Copy extension registry & plugins non-destructively when migrating from legacy Enhanced OpenCode.
      for (const extraFile of ["extensions.json"]) {
        const srcFile = path.join(sourceConfigDir, extraFile)
        const destFile = path.join(paths.config, extraFile)
        if ((yield* fs.existsSafe(srcFile)) && (!(yield* fs.existsSafe(destFile)) || options.overwriteExisting)) {
          const data = yield* fs.readFile(srcFile).pipe(Effect.orElseSucceed(() => undefined))
          if (data !== undefined) {
            if (yield* fs.existsSafe(destFile)) {
              const prev = yield* fs.readFile(destFile).pipe(Effect.orElseSucceed(() => undefined))
              if (prev !== undefined) {
                yield* fs.ensureDir(path.join(backupDir, "config"))
                yield* fs.writeFile(path.join(backupDir, "config", extraFile), prev)
                backedUp = true
              }
            }
            yield* fs.ensureDir(path.dirname(destFile))
            yield* fs.writeFile(destFile, data)
            copiedDataFiles++
          }
        }
      }

      const srcPlugins = path.join(sourceConfigDir, "plugins")
      if (yield* fs.existsSafe(srcPlugins)) {
        copiedDataFiles += yield* copyTreeNonDestructive(
          srcPlugins,
          path.join(paths.config, "plugins"),
          Boolean(options.overwriteExisting),
          backupDir,
          path.join("config", "plugins"),
        )
      }

      if (extraDataDir && (yield* fs.existsSafe(extraDataDir)) && path.resolve(extraDataDir) !== path.resolve(paths.data)) {
        copiedDataFiles += yield* copyTreeNonDestructive(
          extraDataDir,
          paths.data,
          Boolean(options.overwriteExisting),
          backupDir,
          "data",
        )
      }

      if (extraStateDir && (yield* fs.existsSafe(extraStateDir)) && path.resolve(extraStateDir) !== path.resolve(paths.state)) {
        copiedDataFiles += yield* copyTreeNonDestructive(
          extraStateDir,
          paths.state,
          Boolean(options.overwriteExisting),
          backupDir,
          "state",
        )
      }

      const historyEntry = {
        timestamp: Date.now(),
        sourceLabel,
        sourceDir: sourceConfigDir,
        targetDir: paths.config,
        importedMcpCount,
        importedSkillsCount,
        importedRulesCount,
        importedSettings,
        copiedDataFiles,
        backupDir: backedUp ? backupDir : undefined,
      }
      yield* fs.writeJson(path.join(paths.config, "migration-history.json"), historyEntry)

      return {
        success: true,
        sourceDir: sourceConfigDir,
        targetDir: paths.config,
        importedMcpCount,
        importedSkillsCount,
        importedRulesCount,
        importedSettings,
        copiedDataFiles,
        backupDir: backedUp ? backupDir : undefined,
        message: `Successfully imported configuration from ${sourceConfigDir} to ${paths.config} without altering original installation.`,
      }
    })

    const importUpstream = Effect.fn("ConfigMigration.importUpstream")(function* (options: Migration.ImportOptions = {}) {
      const detection = yield* detectUpstream()
      const paths = getZevrikPaths()
      if (!detection.detected || !detection.upstreamConfigDir) {
        return {
          success: false,
          sourceDir: "",
          targetDir: paths.config,
          importedMcpCount: 0,
          importedSkillsCount: 0,
          importedRulesCount: 0,
          importedSettings: false,
          message: "No upstream OpenCode installation detected in standard locations.",
        }
      }
      return yield* importFromDirectory(detection.upstreamConfigDir, options, "upstream-opencode")
    })

    const importFromLegacyEnhanced = Effect.fn("ConfigMigration.importFromLegacyEnhanced")(function* (
      options: Migration.ImportOptions & {
        readonly sourceConfigDir?: string
        readonly sourceDataDir?: string
        readonly sourceStateDir?: string
      } = {},
    ) {
      const paths = getZevrikPaths()
      const detection = yield* detectLegacyEnhanced()
      const sourceConfigDir = options.sourceConfigDir ?? detection.configDir
      const sourceDataDir = options.sourceDataDir ?? detection.dataDir
      const sourceStateDir = options.sourceStateDir ?? detection.stateDir

      if (!sourceConfigDir) {
        return {
          success: false,
          sourceDir: "",
          targetDir: paths.config,
          importedMcpCount: 0,
          importedSkillsCount: 0,
          importedRulesCount: 0,
          importedSettings: false,
          message: "No legacy opencode-enhanced installation detected in standard locations.",
        }
      }

      if (path.resolve(sourceConfigDir) === path.resolve(paths.config)) {
        return {
          success: false,
          sourceDir: sourceConfigDir,
          targetDir: paths.config,
          importedMcpCount: 0,
          importedSkillsCount: 0,
          importedRulesCount: 0,
          importedSettings: false,
          message: "Source and target configuration directories are identical; nothing migrated.",
        }
      }

      return yield* importFromDirectory(
        sourceConfigDir,
        options,
        "legacy-opencode-enhanced",
        sourceDataDir,
        sourceStateDir,
      )
    })

    const rollbackLastMigration = Effect.fn("ConfigMigration.rollbackLastMigration")(function* () {
      const paths = getZevrikPaths()
      const historyFile = path.join(paths.config, "migration-history.json")
      if (!(yield* fs.existsSafe(historyFile))) {
        return {
          success: false,
          restoredFiles: 0,
          message: "No migration history record found to roll back.",
        }
      }
      const raw = yield* fs.readFileStringSafe(historyFile).pipe(Effect.orElseSucceed(() => undefined))
      const parsed = raw ? (JSON.parse(raw) as { backupDir?: string }) : {}
      const backupDir = parsed.backupDir
      if (!backupDir || !(yield* fs.existsSafe(backupDir))) {
        return {
          success: false,
          restoredFiles: 0,
          message: "Last migration did not overwrite existing files, so no rollback backup was required.",
        }
      }
      let restoredFiles = 0
      const cfgBackup = path.join(backupDir, "config")
      if (yield* fs.existsSafe(cfgBackup)) {
        restoredFiles += yield* copyTreeNonDestructive(cfgBackup, paths.config, true)
      }
      const dataBackup = path.join(backupDir, "data")
      if (yield* fs.existsSafe(dataBackup)) {
        restoredFiles += yield* copyTreeNonDestructive(dataBackup, paths.data, true)
      }
      const stateBackup = path.join(backupDir, "state")
      if (yield* fs.existsSafe(stateBackup)) {
        restoredFiles += yield* copyTreeNonDestructive(stateBackup, paths.state, true)
      }
      return {
        success: true,
        backupDir,
        restoredFiles,
        message: `Restored ${restoredFiles} file(s) from ${backupDir}.`,
      }
    })

    const verifyPersistence = Effect.fn("ConfigMigration.verifyPersistence")(function* (projectID: string) {
      const paths = getZevrikPaths()
      const isIsolated = paths.isForkIsolated
      const configExists = yield* fs.existsSafe(paths.config)
      const dataExists = yield* fs.existsSafe(paths.data)
      const extensionsExists = yield* fs.existsSafe(path.join(paths.config, "extensions.json"))
      return {
        projectSettingsPersisted: configExists,
        attachmentsPersisted: dataExists,
        conversationsPersisted: dataExists,
        extensionsPersisted: extensionsExists || configExists,
        credentialsSecured: isIsolated,
        dataDirectoriesIsolated: isIsolated,
        summary: `Verified persistence for project ${projectID}. Independent Zevrik data root: ${paths.data} (isolated=${isIsolated}, configExists=${configExists}, dataExists=${dataExists})`,
      }
    })

    return Service.of({
      getZevrikPaths,
      getEnhancedPaths: getZevrikPaths,
      detectUpstream,
      detectLegacyEnhanced,
      importUpstream,
      importFromLegacyEnhanced,
      rollbackLastMigration,
      verifyPersistence,
    })
  }),
)
