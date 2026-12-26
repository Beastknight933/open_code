// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Copyright (c) 2026 Zevrik Contributors / Beastknight933

import { describe, expect, test } from "bun:test"
import path from "node:path"
import fs from "node:fs/promises"
import os from "node:os"
import { Effect, Layer, Option, Schema } from "effect"
import { AgentRuntime } from "@opencode/schema/runtime"
import { Extension } from "@opencode/schema/extension"
import * as NodeFileSystem from "@effect/platform-node/NodeFileSystem"
import { FSUtil } from "@opencode/util/fs-util"
import { DshProtocol } from "../../src/runtime/dsh-protocol.js"
import { RuntimeSecurityGate } from "../../src/runtime/security-gate.js"
import { RuntimeSessionBridge } from "../../src/runtime/session-bridge.js"
import { ModelRouter } from "../../src/runtime/model-router.js"
import { DeepSeekCordisRuntime } from "../../src/runtime/deepseek-cordis.js"
import { ZevrikNativeRuntime } from "../../src/runtime/zevrik-native.js"
import { RuntimeRegistry } from "../../src/runtime/registry.js"
import { PermissionPolicy } from "../../src/permission/policy.js"
import { TaskGraphOrchestrator } from "../../src/orchestration/orchestrator.js"
import { ExtensionDetector } from "../../src/extension/detector.js"
import { PluginAdapter } from "../../src/extension/plugin/adapter.js"

const fixturePath = path.resolve(import.meta.dir, "dsh-stdio-fixture.mjs")
const projectDir = path.resolve(import.meta.dir, "../..")

describe("DshProtocol", () => {
  test("validates DeepSeek Harness Node.js engine range (^24.22.3 || >=26.13.1)", () => {
    expect(DshProtocol.isSupportedNodeVersion("v22.21.0")).toBe(false)
    expect(DshProtocol.isSupportedNodeVersion("v24.22.2")).toBe(false)
    expect(DshProtocol.isSupportedNodeVersion("v24.22.3")).toBe(true)
    expect(DshProtocol.isSupportedNodeVersion("v24.25.0")).toBe(true)
    expect(DshProtocol.isSupportedNodeVersion("v25.1.0")).toBe(false)
    expect(DshProtocol.isSupportedNodeVersion("v26.13.0")).toBe(false)
    expect(DshProtocol.isSupportedNodeVersion("v26.13.1")).toBe(true)
    expect(DshProtocol.isSupportedNodeVersion("v27.0.0")).toBe(true)
    expect(DshProtocol.isSupportedNodeVersion("invalid")).toBe(false)
  })

  test("scrubs ambient secrets and keeps only safe vars plus explicit allowlist", () => {
    const scrubbed = DshProtocol.scrubRuntimeEnv(
      {
        PATH: "/usr/bin",
        HOME: "/home/dev",
        DSH_PROFILE: "sdk",
        DSH_API_KEY: "should-strip",
        OPENAI_API_KEY: "secret",
        DEEPSEEK_API_KEY: "secret",
        GITHUB_TOKEN: "ghp_secret",
        AWS_SECRET_ACCESS_KEY: "secret",
        RANDOM_VAR: "ignored",
      },
      { DEEPSEEK_API_KEY: "explicit-key" },
    )
    expect(scrubbed.PATH).toBe("/usr/bin")
    expect(scrubbed.HOME).toBe("/home/dev")
    expect(scrubbed.DSH_PROFILE).toBe("sdk")
    expect(scrubbed.DSH_API_KEY).toBeUndefined()
    expect(scrubbed.OPENAI_API_KEY).toBeUndefined()
    expect(scrubbed.GITHUB_TOKEN).toBeUndefined()
    expect(scrubbed.AWS_SECRET_ACCESS_KEY).toBeUndefined()
    expect(scrubbed.RANDOM_VAR).toBeUndefined()
    expect(scrubbed.DEEPSEEK_API_KEY).toBe("explicit-key")
  })
})

describe("RuntimeSecurityGate", () => {
  const runtimeID = AgentRuntime.ID.make("deepseek-cordis")

  test("enforces least-privilege delegation, monotonic path/shell guards, fail-closed approvals, and audit log", async () => {
    const gate = RuntimeSecurityGate.make(
      PermissionPolicy.fromRules([
        { action: "read", resource: "*", effect: "allow" },
        { action: "shell", resource: "*", effect: "allow" },
        { action: "custom_ask", resource: "*", effect: "ask" },
        { action: "forbidden", resource: "*", effect: "deny" },
      ]),
    )

    // Delegated allow cannot escalate parent deny
    const escalated = await Effect.runPromise(
      gate.evaluate({
        runtimeID,
        sessionID: "s1",
        agentID: "child",
        action: "forbidden",
        resource: "x",
        delegatedPermissions: [{ action: "forbidden", resource: "*", effect: "allow" }],
      }),
    )
    expect(escalated.decision).toBe("deny")
    expect(escalated.source).toBe("policy")

    // Monotonic path-boundary guard overrides allow AND cannot be bypassed by approval
    await Effect.runPromise(gate.setApprovalHandler(() => Effect.succeed("allowed-once")))
    const traversal = await Effect.runPromise(
      gate.approve({
        runtimeID,
        sessionID: "s1",
        action: "read",
        resource: "../../etc/passwd",
        projectDir,
      }),
    )
    expect(traversal).toBe("rejected")

    // Monotonic destructive-shell guard blocks destructive commands
    const destructive = await Effect.runPromise(
      gate.evaluate({
        runtimeID,
        sessionID: "s1",
        action: "shell",
        resource: "rm -rf /",
        projectDir,
      }),
    )
    expect(destructive.decision).toBe("deny")
    expect(destructive.guardID).toBe("zevrik.guard.destructive-shell")

    // Fail-closed when no approval handler is set
    await Effect.runPromise(gate.setApprovalHandler(undefined))
    const noHandler = await Effect.runPromise(
      gate.approve({
        runtimeID,
        sessionID: "s1",
        action: "custom_ask",
        resource: "res",
      }),
    )
    expect(noHandler).toBe("rejected")

    // Audit entries retain originating runtime/session attribution
    const log = await Effect.runPromise(gate.auditLog(10))
    expect(log.length).toBeGreaterThanOrEqual(4)
    expect(log.every((entry) => entry.runtimeID === runtimeID && entry.sessionID === "s1")).toBe(true)
  })
})

describe("RuntimeSessionBridge & ModelRouter", () => {
  test("prevents silent session corruption when switching runtimes with existing history", () => {
    const binding = {
      runtimeID: AgentRuntime.ID.make("zevrik-native"),
      externalSessionID: undefined,
      switchedFrom: undefined,
      boundAt: Date.now(),
    }
    const meta = RuntimeSessionBridge.writeBinding({ title: "x" }, binding)
    expect(RuntimeSessionBridge.readBinding(meta)?.runtimeID).toBe("zevrik-native")
    expect(Object.keys(meta.runtime as Record<string, unknown>).sort()).toEqual(["boundAt", "runtimeID"])

    const blocked = RuntimeSessionBridge.assertSwitchSafe({
      sessionID: "s1",
      existing: binding,
      targetRuntimeID: AgentRuntime.ID.make("deepseek-cordis"),
      hasMessages: true,
    })
    expect(blocked?.code).toBe("switch_rejected")

    const allowed = RuntimeSessionBridge.assertSwitchSafe({
      sessionID: "s1",
      existing: binding,
      targetRuntimeID: AgentRuntime.ID.make("deepseek-cordis"),
      hasMessages: true,
      allowSwitch: true,
    })
    expect(allowed).toBeUndefined()
  })

  test("routes models deterministically by capabilities without hardcoded providers", () => {
    const choice = ModelRouter.selectModel(
      [
        { providerID: "p-small", modelID: "m1", tools: true, streaming: true, contextWindow: 8_000, available: true },
        { providerID: "p-off", modelID: "m2", tools: true, streaming: true, contextWindow: 200_000, available: false },
        {
          providerID: "p-good",
          modelID: "m3",
          tools: true,
          streaming: true,
          contextWindow: 128_000,
          inputCostPerMillion: 0.5,
          available: true,
        },
      ],
      { requiresTools: true, minContextWindow: 64_000, maxCostPerMillionInput: 2 },
    )
    expect(choice?.providerID).toBe("p-good")
    expect(choice?.modelID).toBe("m3")
    expect(choice?.reasons.length).toBeGreaterThan(0)
  })
})

describe("DeepSeekCordisRuntime (real stdio JSON-RPC subprocess)", () => {
  test("reports unavailable cleanly when executable is missing", async () => {
    const rt = DeepSeekCordisRuntime.make({
      command: "nonexistent-dsh-binary-for-test-999",
      skipNodeCheck: true,
    })
    const health = await Effect.runPromise(rt.health())
    expect(health.status).toBe("unavailable")
    expect(health.initialized).toBe(false)
    expect(rt.capabilities.wireCancellation).toBe(false)
    expect(rt.capabilities.cordisPlugins).toBe(true)
  })

  test("executes prompt, streams events, bridges approvals fail-closed, accounts tokens, and shuts down", async () => {
    const gate = RuntimeSecurityGate.make(
      PermissionPolicy.fromRules([
        { action: "read", resource: "*", effect: "allow" },
        { action: "custom_safe", resource: "*", effect: "ask" },
      ]),
    )
    await Effect.runPromise(gate.setApprovalHandler(() => Effect.succeed("allowed-once")))

    const rt = DeepSeekCordisRuntime.make({
      command: process.execPath,
      args: [fixturePath],
      skipNodeCheck: true,
      securityGate: gate,
      cwd: projectDir,
    })

    const initialHealth = await Effect.runPromise(rt.health())
    expect(initialHealth.status).toBe("stopped")
    expect(initialHealth.initialized).toBe(false)

    const seenKinds: string[] = []
    const res1 = await Effect.runPromise(
      rt.execute({
        sessionID: "dsh-sess-1",
        prompt: "hello [ASK_READ_OUTSIDE]",
        cwd: projectDir,
        onEvent: (evt) => seenKinds.push(evt.kind),
      }),
    )
    expect(res1.status).toBe("completed")
    expect(res1.output).toContain("approval=rejected") // path traversal blocked by host monotonic guard!
    expect(res1.usage.inputTokens).toBe(11)
    expect(res1.usage.cacheReadTokens).toBe(3)
    expect(res1.usage.toolCalls).toBe(1)
    expect(seenKinds).toContain("approval.requested")
    expect(seenKinds).toContain("approval.decided")
    expect(seenKinds).toContain("message.completed")

    const res2 = await Effect.runPromise(
      rt.execute({
        sessionID: "dsh-sess-2",
        prompt: "safe [ASK_SAFE_ACTION]",
        cwd: projectDir,
      }),
    )
    expect(res2.output).toContain("approval=allowed-once")

    await Effect.runPromise(rt.restoreSession("dsh-sess-1"))
    await Effect.runPromise(rt.shutdown())
    const afterShutdown = await Effect.runPromise(rt.health())
    expect(afterShutdown.status).toBe("stopped")
  })

  test("isolates subprocess crash and supports process-recycle cancel", async () => {
    const crashing = DeepSeekCordisRuntime.make({
      command: process.execPath,
      args: [fixturePath],
      skipNodeCheck: true,
      env: { DSH_TEST_MODE: "crash-on-prompt" },
      cwd: projectDir,
    })
    const crashExit = await Effect.runPromiseExit(
      crashing.execute({ sessionID: "c1", prompt: "boom", cwd: projectDir }),
    )
    expect(crashExit._tag).toBe("Failure")
    const native = await Effect.runPromise(ZevrikNativeRuntime.make())
    expect((await Effect.runPromise(native.health())).status).toBe("ready")

    const hanging = DeepSeekCordisRuntime.make({
      command: process.execPath,
      args: [fixturePath],
      skipNodeCheck: true,
      cwd: projectDir,
    })
    const runPromise = Effect.runPromiseExit(
      hanging.execute({ sessionID: "h1", prompt: "[HANG]", cwd: projectDir }),
    )
    await new Promise((r) => setTimeout(r, 120))
    const cancelled = await Effect.runPromise(hanging.cancel("h1"))
    expect(cancelled).toBe(true)
    const hangExit = await runPromise
    expect(hangExit._tag).toBe("Failure")
  })
})

describe("TaskGraphOrchestrator", () => {
  const makeTestRegistry = async (
    gate: RuntimeSecurityGate.Interface,
    dshRt: ReturnType<typeof DeepSeekCordisRuntime.make>,
  ) => {
    let attempts = 0
    const native = await Effect.runPromise(
      ZevrikNativeRuntime.make({
        dispatchPrompt: ({ prompt }) =>
          Effect.gen(function* () {
            if (prompt.includes("[FLAKY]")) {
              attempts++
              if (attempts === 1) {
                return yield* Effect.fail({
                  _tag: "AgentRuntime.Error" as const,
                  runtimeID: AgentRuntime.ID.make("zevrik-native"),
                  code: "execution_failed" as const,
                  message: "transient error",
                } as never)
              }
            }
            yield* Effect.sleep("25 millis")
            return { output: `NATIVE:${prompt}` }
          }),
      }),
    )
    const layer = RuntimeRegistry.layer.pipe(
      Layer.provide(Layer.succeed(RuntimeSecurityGate.Service, gate)),
    )
    const registry = await Effect.runPromise(
      Effect.scoped(
        RuntimeRegistry.Service.pipe(
          Effect.tap((reg) => reg.register(native)),
          Effect.tap((reg) => reg.register(dshRt)),
          Effect.provide(layer),
        ),
      ),
    )
    return registry
  }

  test("rejects cycles and duplicate task IDs", () => {
    expect(
      TaskGraphOrchestrator.validateTaskGraph([
        { id: "a", title: "A", description: "", prompt: "", blockedBy: ["b"] },
        { id: "b", title: "B", description: "", prompt: "", blockedBy: ["a"] },
      ]),
    ).toContain("cycle")
    expect(
      TaskGraphOrchestrator.validateTaskGraph([
        { id: "dup", title: "1", description: "", prompt: "" },
        { id: "dup", title: "2", description: "", prompt: "" },
      ]),
    ).toContain("Duplicate")
  })

  test("serializes overlapping writeScopes, runs disjoint tasks across runtimes, retries flaky task, and enforces approvals", async () => {
    const gate = RuntimeSecurityGate.make(
      PermissionPolicy.fromRules([{ action: "orchestrate.task", resource: "*", effect: "ask" }]),
    )
    await Effect.runPromise(
      gate.setApprovalHandler((req) => Effect.succeed(req.taskID === "blocked-gate" ? "rejected" : "allowed-once")),
    )

    const dshRt = DeepSeekCordisRuntime.make({
      command: process.execPath,
      args: [fixturePath],
      skipNodeCheck: true,
      securityGate: gate,
      cwd: projectDir,
    })

    const registry = await makeTestRegistry(gate, dshRt)
    try {
      const result = await Effect.runPromise(
        TaskGraphOrchestrator.run(
          {
            projectDir,
            maxConcurrency: 3,
            tasks: [
              { id: "plan", title: "Plan", description: "", prompt: "plan", writeScopes: ["src/auth"] },
              {
                id: "conflict",
                title: "Conflict",
                description: "",
                prompt: "conflict",
                writeScopes: ["src/auth/login.ts"],
              },
              {
                id: "dsh-review",
                title: "DSH Review",
                description: "",
                prompt: "review",
                runtimeID: AgentRuntime.ID.make("deepseek-cordis"),
                blockedBy: ["plan"],
                writeScopes: ["docs/"],
              },
              {
                id: "flaky",
                title: "Flaky",
                description: "",
                prompt: "[FLAKY]",
                maxAttempts: 2,
                writeScopes: ["tests/"],
              },
              {
                id: "blocked-gate",
                title: "Needs Approval",
                description: "",
                prompt: "nope",
                requiresApproval: true,
              },
              {
                id: "downstream",
                title: "Downstream",
                description: "",
                prompt: "after",
                blockedBy: ["blocked-gate"],
              },
            ],
          },
          { registry, securityGate: gate },
        ),
      )

      const byId = new Map(result.tasks.map((t) => [t.id, t]))
      expect(result.status).toBe("partial")
      expect(byId.get("plan")?.status).toBe("completed")
      expect(byId.get("conflict")?.status).toBe("completed")
      expect(byId.get("conflict")?.writeScopeWarnings.length).toBeGreaterThan(0)
      expect(result.events.some((e) => e.type === "scope.conflict_serialized")).toBe(true)
      expect(byId.get("dsh-review")?.status).toBe("completed")
      expect(byId.get("dsh-review")?.output).toContain("DSH:review")
      expect(byId.get("flaky")?.status).toBe("completed")
      expect(byId.get("flaky")?.attempt).toBe(2)
      expect(byId.get("blocked-gate")?.status).toBe("cancelled")
      expect(byId.get("downstream")?.status).toBe("blocked")
    } finally {
      await Effect.runPromise(dshRt.shutdown())
    }
  })
})

describe("CIR v2 & Cordis extension interoperability", () => {
  test("detects Cordis/DSH plugins without emitting fake OpenCode shims and preserves CIR v1 compatibility", async () => {
    const tmp = await fs.mkdtemp(path.join(os.tmpdir(), "zevrik-cordis-test-"))
    try {
      await fs.writeFile(
        path.join(tmp, "package.json"),
        JSON.stringify({
          name: "my-cordis-plugin",
          version: "1.0.0",
          peerDependencies: { "@deepseek-ai/cordis": "^4.0.0" },
        }),
      )
      await fs.writeFile(path.join(tmp, "index.js"), `export const inject = ["tools", "llm"];\nexport function apply(ctx) {}\n`)

      const detection = await Effect.runPromise(
        ExtensionDetector.detect(tmp).pipe(Effect.provide(Layer.provideMerge(FSUtil.layer, NodeFileSystem.layer))),
      )
      expect(detection.platform).toBe("cordis")
      expect(detection.category).toBe("plugin")

      const report = await Effect.runPromise(
        PluginAdapter.inspect(tmp).pipe(Effect.provide(Layer.provideMerge(FSUtil.layer, NodeFileSystem.layer))),
      )
      expect(report?.originPlatform).toBe("cordis")
      expect(report?.executionMode).toBe("runtime-host")
      expect(report?.targetRuntime).toBe("deepseek-cordis")
      expect(report?.shimRequired).toBe(false)
      expect(report?.shimCode).toBeUndefined()
      expect(report?.cordisMetadata?.inject).toEqual(["tools", "llm"])

      // Malicious generic plugin id must be safely escaped in shimCode log message
      const genericDir = path.join(tmp, "generic")
      await fs.mkdir(genericDir)
      await fs.writeFile(
        path.join(genericDir, "package.json"),
        JSON.stringify({ name: 'evil"); process.exit(1); //', version: "1.0.0" }),
      )
      const genericReport = await Effect.runPromise(
        PluginAdapter.inspect(genericDir).pipe(Effect.provide(Layer.provideMerge(FSUtil.layer, NodeFileSystem.layer))),
      )
      expect(genericReport?.shimRequired).toBe(true)
      expect(genericReport?.shimCode).not.toContain('plugin evil");')
      expect(genericReport?.shimCode).toContain(JSON.stringify('evil"); process.exit(1); //'))

      // CIR v1 backwards compatibility
      const decoded = Schema.decodeUnknownOption(Extension.CIR)({
        id: "old-skill",
        name: "Old Skill",
        version: "1.0.0",
        category: "skill",
        originPlatform: "opencode",
        source: { type: "local", location: "/tmp/old" },
        scope: "project",
        permissions: {},
        status: "enabled",
        enabled: true,
        metadata: {},
      })
      expect(Option.isSome(decoded)).toBe(true)
    } finally {
      await fs.rm(tmp, { recursive: true, force: true })
    }
  })
})
