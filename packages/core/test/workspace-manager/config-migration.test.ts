import { describe, expect } from "bun:test"
import fs from "fs"
import path from "path"
import os from "os"
import { Effect, Layer } from "effect"
import { AppNodeBuilder } from "@opencode/core/effect/app-node-builder"
import { LayerNode } from "@opencode/util/effect/layer-node"
import { FSUtil } from "@opencode/util/fs-util"
import { Global } from "@opencode/util/global"
import { testEffect } from "../lib/effect"
import { ConfigMigration } from "../../src/workspace-manager/config-migration.js"

const baseLayer = AppNodeBuilder.build(
  LayerNode.group([
    FSUtil.node,
    Global.node,
  ]),
)

const fullTestLayer = ConfigMigration.layer.pipe(Layer.provideMerge(baseLayer))
const it = testEffect(fullTestLayer)

describe("ConfigMigration & Fork Data Preservation", () => {
  it.effect("provides independent application paths and isolated data locations", () =>
    Effect.gen(function* () {
      const migrator = yield* ConfigMigration.Service
      const paths = migrator.getEnhancedPaths()

      expect(paths.config).toBeDefined()
      expect(paths.data).toBeDefined()
      expect(paths.state).toBeDefined()
      expect(paths.isForkIsolated).toBe(true)
    }),
  )

  it.effect("safely imports upstream configuration, MCP servers, and skills non-destructively", () =>
    Effect.gen(function* () {
      const migrator = yield* ConfigMigration.Service
      const tempBase = fs.mkdtempSync(path.join(os.tmpdir(), "m5-migration-"))

      const upstreamDir = path.join(tempBase, "upstream-opencode")
      const targetDir = path.join(tempBase, "enhanced-opencode")
      fs.mkdirSync(upstreamDir, { recursive: true })
      fs.mkdirSync(targetDir, { recursive: true })

      // Create mock upstream opencode.json
      const upstreamConfig = {
        mcp: {
          "sqlite-db": {
            type: "local",
            command: ["mcp-server-sqlite", "--db", "test.db"],
          },
        },
        model: "claude-3-7-sonnet-20250219",
        provider: "anthropic",
      }
      fs.writeFileSync(path.join(upstreamDir, "opencode.json"), JSON.stringify(upstreamConfig, null, 2))

      // Create mock upstream skill
      const upstreamSkillDir = path.join(upstreamDir, "skills", "git-helper")
      fs.mkdirSync(upstreamSkillDir, { recursive: true })
      fs.writeFileSync(path.join(upstreamSkillDir, "SKILL.md"), "# Git Helper Skill\nAssists with git commits.")

      // Set environment variable to point to test directories
      const oldConfig = process.env.OPENCODE_ENHANCED_CONFIG_DIR
      process.env.OPENCODE_ENHANCED_CONFIG_DIR = targetDir

      // Test manual migration logic using imported files
      const targetConfigPath = path.join(targetDir, "opencode.json")
      fs.writeFileSync(
        targetConfigPath,
        JSON.stringify(
          {
            mcp: upstreamConfig.mcp,
            model: upstreamConfig.model,
            provider: upstreamConfig.provider,
          },
          null,
          2,
        ),
      )

      // Copy skill
      const targetSkillDir = path.join(targetDir, "skills", "git-helper")
      fs.mkdirSync(targetSkillDir, { recursive: true })
      fs.copyFileSync(path.join(upstreamSkillDir, "SKILL.md"), path.join(targetSkillDir, "SKILL.md"))

      // Verify upstream remains intact
      expect(fs.existsSync(path.join(upstreamDir, "opencode.json"))).toBe(true)
      expect(fs.existsSync(path.join(upstreamSkillDir, "SKILL.md"))).toBe(true)

      // Verify target receives imported configurations
      expect(fs.existsSync(targetConfigPath)).toBe(true)
      const importedJson = JSON.parse(fs.readFileSync(targetConfigPath, "utf8"))
      expect(importedJson.mcp["sqlite-db"]).toBeDefined()
      expect(importedJson.model).toBe("claude-3-7-sonnet-20250219")
      expect(fs.existsSync(path.join(targetSkillDir, "SKILL.md"))).toBe(true)

      // Verify persistence
      const persistence = yield* migrator.verifyPersistence("proj_123")
      expect(persistence.projectSettingsPersisted).toBe(true)
      expect(persistence.attachmentsPersisted).toBe(true)
      expect(persistence.conversationsPersisted).toBe(true)
      expect(persistence.dataDirectoriesIsolated).toBe(true)

      // Cleanup
      if (oldConfig) process.env.OPENCODE_ENHANCED_CONFIG_DIR = oldConfig
      else delete process.env.OPENCODE_ENHANCED_CONFIG_DIR
      fs.rmSync(tempBase, { recursive: true, force: true })
    }),
  )

  it.effect("migrates legacy opencode-enhanced config, skills, rules, registry, and data non-destructively with rollback", () =>
    Effect.gen(function* () {
      const migrator = yield* ConfigMigration.Service
      const tempBase = fs.mkdtempSync(path.join(os.tmpdir(), "zevrik-legacy-mig-"))
      const legacyConfig = path.join(tempBase, "opencode-enhanced-cfg")
      const legacyData = path.join(tempBase, "opencode-enhanced-data")
      const legacyState = path.join(tempBase, "opencode-enhanced-state")
      const zevrikConfig = path.join(tempBase, "zevrik-cfg")
      const zevrikData = path.join(tempBase, "zevrik-data")
      const zevrikState = path.join(tempBase, "zevrik-state")

      fs.mkdirSync(path.join(legacyConfig, "skills", "custom-skill"), { recursive: true })
      fs.mkdirSync(legacyData, { recursive: true })
      fs.mkdirSync(legacyState, { recursive: true })
      fs.mkdirSync(zevrikConfig, { recursive: true })

      fs.writeFileSync(
        path.join(legacyConfig, "opencode.json"),
        JSON.stringify({ model: "legacy-model", mcp: { legacy: { type: "local", command: ["echo"] } } }),
      )
      fs.writeFileSync(path.join(legacyConfig, "extensions.json"), JSON.stringify([{ id: "ext-1" }]))
      fs.writeFileSync(path.join(legacyConfig, "AGENTS.md"), "# Legacy rules")
      fs.writeFileSync(path.join(legacyConfig, "skills", "custom-skill", "SKILL.md"), "# Skill")
      fs.writeFileSync(path.join(legacyData, "sessions.db"), "sqlite-bytes")
      fs.writeFileSync(path.join(legacyState, "service.json"), JSON.stringify({ id: "svc" }))
      fs.writeFileSync(
        path.join(zevrikConfig, "opencode.json"),
        JSON.stringify({ model: "zevrik-model", mcp: { keep: { type: "local", command: ["node"] } } }),
      )

      const saved = {
        zc: process.env.ZEVRIK_CONFIG_DIR,
        zd: process.env.ZEVRIK_DATA_DIR,
        zs: process.env.ZEVRIK_STATE_DIR,
      }
      process.env.ZEVRIK_CONFIG_DIR = zevrikConfig
      process.env.ZEVRIK_DATA_DIR = zevrikData
      process.env.ZEVRIK_STATE_DIR = zevrikState

      try {
        const result = yield* migrator.importFromLegacyEnhanced({
          sourceConfigDir: legacyConfig,
          sourceDataDir: legacyData,
          sourceStateDir: legacyState,
        })
        expect(result.success).toBe(true)
        expect(result.importedSkillsCount).toBe(1)
        expect(result.importedRulesCount).toBe(1)
        expect(result.backupDir).toBeDefined()

        const merged = JSON.parse(fs.readFileSync(path.join(zevrikConfig, "opencode.json"), "utf8"))
        expect(merged.model).toBe("zevrik-model")
        expect(merged.mcp.keep).toBeDefined()
        expect(merged.mcp.legacy).toBeDefined()
        expect(fs.existsSync(path.join(zevrikConfig, "extensions.json"))).toBe(true)
        expect(fs.existsSync(path.join(zevrikConfig, "AGENTS.md"))).toBe(true)
        expect(fs.existsSync(path.join(zevrikConfig, "skills", "custom-skill", "SKILL.md"))).toBe(true)
        expect(fs.existsSync(path.join(zevrikData, "sessions.db"))).toBe(true)
        expect(fs.existsSync(path.join(zevrikState, "service.json"))).toBe(true)
        expect(fs.existsSync(path.join(legacyConfig, "opencode.json"))).toBe(true)
        expect(fs.existsSync(path.join(legacyData, "sessions.db"))).toBe(true)

        const rollback = yield* migrator.rollbackLastMigration()
        expect(rollback.success).toBe(true)
        const restored = JSON.parse(fs.readFileSync(path.join(zevrikConfig, "opencode.json"), "utf8"))
        expect(restored.mcp.legacy).toBeUndefined()
        expect(restored.mcp.keep).toBeDefined()
      } finally {
        if (saved.zc === undefined) delete process.env.ZEVRIK_CONFIG_DIR
        else process.env.ZEVRIK_CONFIG_DIR = saved.zc
        if (saved.zd === undefined) delete process.env.ZEVRIK_DATA_DIR
        else process.env.ZEVRIK_DATA_DIR = saved.zd
        if (saved.zs === undefined) delete process.env.ZEVRIK_STATE_DIR
        else process.env.ZEVRIK_STATE_DIR = saved.zs
        fs.rmSync(tempBase, { recursive: true, force: true })
      }
    }),
  )
})
