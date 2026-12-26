// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Copyright (c) 2026 Zevrik Contributors / Beastknight933
// Out-of-process adapter communicating with deepseek-ai/deepseek-harness
// pinned commit e018ed8b99eca2bef24dcd5299146e4e9ab002c4 (0.4.0-alpha.1)
// via its documented newline-delimited JSON-RPC stdio SDK protocol.

export * as DeepSeekCordisRuntime from "./deepseek-cordis.js"

import { spawn, spawnSync, type ChildProcessWithoutNullStreams } from "node:child_process"
import { existsSync } from "node:fs"
import readline from "node:readline"
import { Effect } from "effect"
import { AgentRuntime } from "@opencode/schema/runtime"
import { DshProtocol } from "./dsh-protocol.js"
import type { RuntimeSecurityGate } from "./security-gate.js"
import { addUsage, emptyUsage, makeEnvelope, RuntimeError, type AgentRuntimeAdapter } from "./types.js"

const STDERR_TAIL_LIMIT = 400
const DEFAULT_REQUEST_TIMEOUT_MS = 30_000
const DEFAULT_SHUTDOWN_TIMEOUT_MS = 1_500
const DEFAULT_EOF_GRACE_MS = 3_000
const DEFAULT_KILL_GRACE_MS = 2_000

export const DEEPSEEK_CORDIS_CAPABILITIES: AgentRuntime.Capabilities = {
  streaming: true,
  toolCalling: true,
  multiStep: true,
  sessionRestore: true,
  // Verified directly in deepseek-harness packages/sdk/client/src/client.ts:185:
  // the SDK protocol exposes no wire-level cancel request; abort recycles the child process.
  wireCancellation: false,
  subagents: true,
  cordisPlugins: true,
  nativeSkills: true,
  mcpServers: true,
  approvalCallbacks: true,
  userQuestions: true,
  resourceAccounting: true,
  sandboxEnforcement: "partial",
  notes: [
    `Aligned with DeepSeek Harness ${DshProtocol.DSH_PINNED_VERSION} (${DshProtocol.DSH_PINNED_COMMIT.slice(0, 10)}).`,
    `Requires Node.js ${DshProtocol.DSH_NODE_RANGE} and an installed dsh CLI runtime.`,
    "SDK protocol lacks wire-level cancel; cancelling a live turn closes and recycles the child process.",
    "Cordis dynamic host plugins (node:vm) are NOT a security sandbox; treat them as host code.",
  ],
}

export interface DeepSeekCordisOptions {
  /** Executable command for launching the DSH runtime (defaults to ZEVRIK_DSH_COMMAND or "dsh"). */
  readonly command?: string
  /** Arguments passed to the command (defaults to ["--profile", "sdk"]). */
  readonly args?: ReadonlyArray<string>
  /** Working directory for the spawned runtime process. */
  readonly cwd?: string
  /** Isolated DSH_HOME directory (never shares Zevrik's internal config dir). */
  readonly dshHome?: string
  /** Skip Node.js engine check (useful when command is a non-Node protocol runtime binary). */
  readonly skipNodeCheck?: boolean
  /** Explicit environment variables added after parent env scrubbing. */
  readonly env?: Readonly<Record<string, string>>
  /** Default provider route sent in `initialize`. */
  readonly defaultProvider?: string
  /** Default model id sent in `initialize`. */
  readonly defaultModel?: string
  /** Timeout for individual JSON-RPC requests in ms. */
  readonly requestTimeoutMs?: number
  /** Security gate bridging inbound `approval/request` callbacks. Required for fail-closed policy enforcement. */
  readonly securityGate?: RuntimeSecurityGate.Interface
  /** Optional handler for inbound `user-question/ask` requests; defaults to `{ cancelled: true }`. */
  readonly onUserQuestion?: (
    request: DshProtocol.DshUserQuestionRequest,
  ) => Effect.Effect<unknown>
}

interface PendingRpc {
  readonly resolve: (value: unknown) => void
  readonly reject: (error: Error) => void
  readonly timer: ReturnType<typeof setTimeout>
}

interface SessionWaiter {
  readonly events: AgentRuntime.EventEnvelope[]
  readonly textParts: string[]
  readonly onEvent?: (event: AgentRuntime.EventEnvelope) => void
  readonly agentID?: string
  readonly taskID?: string
  readonly projectDir: string
  readonly delegatedPermissions?: ReadonlyArray<{
    readonly action: string
    readonly resource: string
    readonly effect: "allow" | "deny" | "ask"
  }>
  usage: Partial<AgentRuntime.ResourceUsage>
}

function detectNodeVersion(): { readonly ok: boolean; readonly version?: string; readonly reason?: string } {
  const probe = spawnSync("node", ["-v"], { encoding: "utf8", timeout: 5_000 })
  if (probe.error || probe.status !== 0) {
    return {
      ok: false,
      reason: `Node.js executable not found or failed (requires ${DshProtocol.DSH_NODE_RANGE})`,
    }
  }
  const version = (probe.stdout ?? "").trim()
  if (!DshProtocol.isSupportedNodeVersion(version)) {
    return {
      ok: false,
      version,
      reason: `Node.js ${version} does not satisfy DeepSeek Harness requirement (${DshProtocol.DSH_NODE_RANGE})`,
    }
  }
  return { ok: true, version }
}

function detectExecutable(command: string): boolean {
  if (command.includes("/") || command.includes("\\")) {
    return existsSync(command)
  }
  return Bun.which(command) !== null
}

function extractTokenUsage(event: Record<string, unknown>): Partial<AgentRuntime.ResourceUsage> {
  const data = typeof event.data === "object" && event.data !== null ? (event.data as Record<string, unknown>) : event
  const usage =
    typeof data.usage === "object" && data.usage !== null ? (data.usage as Record<string, unknown>) : undefined
  if (!usage) return {}
  return {
    inputTokens: typeof usage.inputTokens === "number" ? usage.inputTokens : 0,
    outputTokens: typeof usage.outputTokens === "number" ? usage.outputTokens : 0,
    cacheReadTokens: typeof usage.cacheReadTokens === "number" ? usage.cacheReadTokens : 0,
    cacheWriteTokens: typeof usage.cacheWriteTokens === "number" ? usage.cacheWriteTokens : 0,
    reasoningTokens: typeof usage.reasoningTokens === "number" ? usage.reasoningTokens : 0,
  }
}

export function make(options: DeepSeekCordisOptions = {}): AgentRuntimeAdapter {
  const id = AgentRuntime.ID.make(AgentRuntime.DEEPSEEK_CORDIS_RUNTIME_ID)
  const command = options.command ?? process.env.ZEVRIK_DSH_COMMAND ?? "dsh"
  const args = options.args ?? ["--profile", "sdk"]
  const requestTimeoutMs = options.requestTimeoutMs ?? DEFAULT_REQUEST_TIMEOUT_MS
  const defaultProvider = options.defaultProvider ?? "deepseek-official"
  const defaultModel = options.defaultModel ?? "deepseek-official"

  const state = {
    child: undefined as ChildProcessWithoutNullStreams | undefined,
    rl: undefined as readline.Interface | undefined,
    initialized: false,
    initializing: undefined as Promise<void> | undefined,
    nextRpcId: 1,
    pending: new Map<number, PendingRpc>(),
    stderrTail: [] as string[],
    activeSessions: new Map<string, SessionWaiter>(),
    externalIds: new Map<string, string>(),
    usage: emptyUsage(),
    lastError: undefined as string | undefined,
  }

  const pushStderr = (line: string) => {
    state.stderrTail.push(line)
    if (state.stderrTail.length > STDERR_TAIL_LIMIT) {
      state.stderrTail.splice(0, state.stderrTail.length - STDERR_TAIL_LIMIT)
    }
  }

  const failAllPending = (error: Error) => {
    for (const [rpcId, entry] of state.pending) {
      clearTimeout(entry.timer)
      entry.reject(error)
      state.pending.delete(rpcId)
    }
  }

  const sendFrame = (frame: DshProtocol.JsonRpcRequest | DshProtocol.JsonRpcResponse | DshProtocol.JsonRpcNotification) => {
    if (!state.child || !state.child.stdin.writable) return false
    state.child.stdin.write(DshProtocol.encodeJsonRpcLine(frame))
    return true
  }

  const callRpc = (method: string, params: unknown, timeoutMs = requestTimeoutMs): Promise<unknown> =>
    new Promise((resolve, reject) => {
      if (!state.child) {
        reject(new Error("DeepSeek Harness runtime process is not running"))
        return
      }
      const rpcId = state.nextRpcId++
      const timer = setTimeout(() => {
        state.pending.delete(rpcId)
        reject(new Error(`DeepSeek Harness RPC "${method}" timed out after ${timeoutMs}ms`))
      }, timeoutMs)
      state.pending.set(rpcId, { resolve, reject, timer })
      const ok = sendFrame({ jsonrpc: "2.0", id: rpcId, method, params })
      if (!ok) {
        clearTimeout(timer)
        state.pending.delete(rpcId)
        reject(new Error("DeepSeek Harness stdin stream is not writable"))
      }
    })

  const emitToSession = (
    sessionId: string,
    kind: AgentRuntime.EventKind,
    summary?: string,
    rawEvent?: unknown,
  ) => {
    const waiter = state.activeSessions.get(sessionId)
    if (!waiter) return
    const envelope = makeEnvelope({
      runtimeID: id,
      sessionID: sessionId,
      externalSessionID: state.externalIds.get(sessionId) ?? sessionId,
      agentID: waiter.agentID,
      taskID: waiter.taskID,
      kind,
      summary,
      rawEvent,
    })
    waiter.events.push(envelope)
    try {
      waiter.onEvent?.(envelope)
    } catch {
      // Listener errors must never crash the runtime transport loop.
    }
  }

  const handleServerRequest = async (rpcId: number, method: string, params: Record<string, unknown>) => {
    if (method === "approval/request") {
      const sessionId = typeof params.sessionId === "string" ? params.sessionId : "unknown"
      const toolName = typeof params.toolName === "string" ? params.toolName : "unknown"
      const callId = typeof params.callId === "string" ? params.callId : undefined
      const reason = typeof params.reason === "string" ? params.reason : undefined
      const waiter = state.activeSessions.get(sessionId)

      emitToSession(sessionId, "approval.requested", `${toolName}${reason ? `: ${reason}` : ""}`, params)

      // Fail closed whenever no security gate is wired.
      if (!options.securityGate) {
        emitToSession(sessionId, "approval.decided", "rejected (no security gate configured)")
        sendFrame({ jsonrpc: "2.0", id: rpcId, result: { outcome: "rejected" } })
        return
      }

      const outcome = await Effect.runPromise(
        options.securityGate.approve({
          runtimeID: id,
          sessionID: sessionId,
          agentID: waiter?.agentID,
          taskID: waiter?.taskID,
          action: toolName,
          resource: reason ?? callId ?? toolName,
          projectDir: waiter?.projectDir,
          delegatedPermissions: waiter?.delegatedPermissions,
        }),
      ).catch(() => "rejected" as const)

      emitToSession(sessionId, "approval.decided", `${toolName}: ${outcome}`)
      sendFrame({ jsonrpc: "2.0", id: rpcId, result: { outcome } })
      return
    }

    if (method === "user-question/ask") {
      if (!options.onUserQuestion) {
        sendFrame({ jsonrpc: "2.0", id: rpcId, result: { cancelled: true } })
        return
      }
      const req: DshProtocol.DshUserQuestionRequest = {
        requestId: typeof params.requestId === "string" ? params.requestId : "",
        sessionId: typeof params.sessionId === "string" ? params.sessionId : "",
        questions: Array.isArray(params.questions) ? params.questions : [],
      }
      const answer = await Effect.runPromise(options.onUserQuestion(req)).catch(() => ({ cancelled: true }))
      sendFrame({ jsonrpc: "2.0", id: rpcId, result: answer })
      return
    }

    sendFrame({
      jsonrpc: "2.0",
      id: rpcId,
      error: { code: -32601, message: `Unsupported server-to-client request: ${method}` },
    })
  }

  const handleNotification = (method: string, params: Record<string, unknown>) => {
    if (method === "session.event") {
      const sessionId = typeof params.sessionId === "string" ? params.sessionId : ""
      const event =
        typeof params.event === "object" && params.event !== null ? (params.event as Record<string, unknown>) : {}
      const eventType = typeof event.type === "string" ? event.type : "raw"
      const waiter = state.activeSessions.get(sessionId)

      if (waiter && (eventType === "assistant/message" || eventType === "message.completed")) {
        const data = typeof event.data === "object" && event.data !== null ? (event.data as Record<string, unknown>) : event
        const text = DshProtocol.extractTextFromContentBlocks(data.content)
        if (text) waiter.textParts.push(text)
        const usage = extractTokenUsage(event)
        waiter.usage = addUsage(
          addUsage(emptyUsage(), waiter.usage),
          usage,
        )
        emitToSession(sessionId, "message.completed", text.slice(0, 120), event)
        return
      }

      if (waiter && eventType === "tool/call") {
        waiter.usage = { ...waiter.usage, toolCalls: (waiter.usage.toolCalls ?? 0) + 1 }
        emitToSession(sessionId, "tool.called", String(event.toolName ?? ""), event)
        return
      }

      if (eventType === "tool/result") {
        emitToSession(sessionId, "tool.completed", undefined, event)
        return
      }

      emitToSession(sessionId, "raw", eventType, event)
      return
    }

    if (method === "session.status") {
      const sessionId = typeof params.sessionId === "string" ? params.sessionId : ""
      emitToSession(sessionId, "session.status", String(params.status ?? ""), params)
      return
    }

    if (method === "subagent.started") {
      const parentSessionId = typeof params.parentSessionId === "string" ? params.parentSessionId : ""
      emitToSession(parentSessionId, "subagent.started", String(params.childSessionId ?? ""), params)
      return
    }

    if (method === "subagent.finished") {
      const parentSessionId = typeof params.parentSessionId === "string" ? params.parentSessionId : ""
      emitToSession(parentSessionId, "subagent.finished", `${String(params.childSessionId ?? "")}: ${String(params.status ?? "")}`, params)
    }
  }

  const handleLine = (line: string) => {
    const frame = DshProtocol.parseJsonRpcLine(line)
    if (!frame) return
    const hasId = typeof frame.id === "number"
    const hasMethod = typeof frame.method === "string"

    if (hasId && !hasMethod) {
      const pending = state.pending.get(frame.id as number)
      if (!pending) return
      clearTimeout(pending.timer)
      state.pending.delete(frame.id as number)
      if (frame.error && typeof frame.error === "object") {
        const err = frame.error as Record<string, unknown>
        pending.reject(new Error(String(err.message ?? "Unknown DSH JSON-RPC error")))
        return
      }
      pending.resolve(frame.result)
      return
    }

    const params =
      typeof frame.params === "object" && frame.params !== null ? (frame.params as Record<string, unknown>) : {}
    if (hasId && hasMethod) {
      void handleServerRequest(frame.id as number, frame.method as string, params)
      return
    }
    if (hasMethod) {
      handleNotification(frame.method as string, params)
    }
  }

  const closeProcess = async () => {
    const child = state.child
    if (!child) return
    state.child = undefined
    state.initialized = false
    state.rl?.close()
    state.rl = undefined

    const exitPromise = new Promise<void>((resolve) => {
      if (child.exitCode !== null || child.signalCode !== null) {
        resolve()
        return
      }
      child.once("exit", () => resolve())
    })

    // 1. Graceful protocol shutdown
    try {
      await Promise.race([
        new Promise<void>((resolve) => {
          const timer = setTimeout(resolve, DEFAULT_SHUTDOWN_TIMEOUT_MS)
          const rpcId = state.nextRpcId++
          state.pending.set(rpcId, {
            resolve: () => {
              clearTimeout(timer)
              resolve()
            },
            reject: () => {
              clearTimeout(timer)
              resolve()
            },
            timer,
          })
          if (!child.stdin.writable) {
            clearTimeout(timer)
            state.pending.delete(rpcId)
            resolve()
            return
          }
          child.stdin.write(DshProtocol.encodeJsonRpcLine({ jsonrpc: "2.0", id: rpcId, method: "shutdown" }))
        }),
        exitPromise,
      ])
    } catch {
      // Proceed to EOF / signal escalation.
    }

    // 2. EOF grace
    try {
      child.stdin.end()
    } catch {
      // ignore closed pipe
    }
    const eofExited = await Promise.race([
      exitPromise.then(() => true),
      new Promise<boolean>((resolve) => setTimeout(() => resolve(false), DEFAULT_EOF_GRACE_MS)),
    ])
    if (!eofExited) {
      // 3. SIGTERM -> SIGKILL escalation
      try {
        child.kill("SIGTERM")
      } catch {
        // already dead
      }
      const termExited = await Promise.race([
        exitPromise.then(() => true),
        new Promise<boolean>((resolve) => setTimeout(() => resolve(false), DEFAULT_KILL_GRACE_MS)),
      ])
      if (!termExited) {
        try {
          child.kill("SIGKILL")
        } catch {
          // already dead
        }
        await exitPromise
      }
    }

    failAllPending(new Error("DeepSeek Harness runtime process closed"))
  }

  const probeAvailability = (): { readonly ok: boolean; readonly message: string; readonly diagnostics: Record<string, unknown> } => {
    const nodeCheck = options.skipNodeCheck ? { ok: true, version: process.version } : detectNodeVersion()
    const commandFound = detectExecutable(command)
    const diagnostics: Record<string, unknown> = {
      command,
      args: [...args],
      commandFound,
      nodeVersion: nodeCheck.version,
      nodeRequirement: DshProtocol.DSH_NODE_RANGE,
      pinnedCommit: DshProtocol.DSH_PINNED_COMMIT,
      pinnedVersion: DshProtocol.DSH_PINNED_VERSION,
    }
    if (!nodeCheck.ok) {
      return {
        ok: false,
        message: nodeCheck.reason ?? `Node.js ${DshProtocol.DSH_NODE_RANGE} required`,
        diagnostics,
      }
    }
    if (!commandFound) {
      return {
        ok: false,
        message: `DeepSeek Harness executable "${command}" not found. Install @deepseek-ai/dsh or set ZEVRIK_DSH_COMMAND.`,
        diagnostics,
      }
    }
    return { ok: true, message: "DeepSeek Harness executable and Node runtime available", diagnostics }
  }

  const ensureStarted = (cwd: string, providerID?: string, modelID?: string) =>
    Effect.tryPromise({
      try: async () => {
        if (state.initialized && state.child) return
        if (state.initializing) {
          await state.initializing
          return
        }
        const task = (async () => {
          const check = probeAvailability()
          if (!check.ok) {
            state.lastError = check.message
            throw new Error(check.message)
          }

          const env = DshProtocol.scrubRuntimeEnv(process.env, {
            ...(options.dshHome ? { DSH_HOME: options.dshHome } : {}),
            ...(options.env ?? {}),
          })

          const child = spawn(command, [...args], {
            cwd: options.cwd ?? cwd,
            env,
            stdio: ["pipe", "pipe", "pipe"],
          })
          state.child = child
          state.stderrTail = []

          const rl = readline.createInterface({ input: child.stdout })
          state.rl = rl
          rl.on("line", handleLine)

          child.stderr.setEncoding("utf8")
          child.stderr.on("data", (chunk: string) => {
            for (const line of chunk.split(/\r?\n/)) {
              if (line) pushStderr(line)
            }
          })
          child.stdin.on("error", () => {})
          child.once("exit", (code) => {
            if (state.child === child) {
              state.child = undefined
              state.initialized = false
            }
            const tail = state.stderrTail.slice(-10).join(" | ")
            const msg = `DeepSeek Harness runtime exited (code=${String(code)})${tail ? `: ${tail}` : ""}`
            state.lastError = msg
            failAllPending(new Error(msg))
          })

          const initParams: DshProtocol.DshInitializeParams = {
            cwd: options.cwd ?? cwd,
            approvalRequests: true,
            provider: providerID ?? defaultProvider,
            model: modelID ?? defaultModel,
            capabilities: { userQuestions: Boolean(options.onUserQuestion) },
          }
          const result = (await callRpc("initialize", initParams)) as DshProtocol.DshInitializeResult
          if (!result || !result.serverInfo || result.serverInfo.name !== DshProtocol.DSH_SERVER_INFO_NAME) {
            await closeProcess()
            throw new Error(
              `Unexpected serverInfo.name from DSH runtime (expected "${DshProtocol.DSH_SERVER_INFO_NAME}")`,
            )
          }
          state.initialized = true
          state.lastError = undefined
        })()
        state.initializing = task
        try {
          await task
        } finally {
          state.initializing = undefined
        }
      },
      catch: (error) =>
        new RuntimeError({
          runtimeID: id,
          code: "unavailable",
          message: error instanceof Error ? error.message : String(error),
          cause: error,
        }),
    })

  return {
    id,
    name: "DeepSeek Harness (Cordis)",
    description: `Optional out-of-process DeepSeek Harness runtime (${DshProtocol.DSH_PINNED_VERSION}) hosting native Cordis plugins over JSON-RPC stdio.`,
    version: DshProtocol.DSH_PINNED_VERSION,
    pinnedCommit: DshProtocol.DSH_PINNED_COMMIT,
    capabilities: DEEPSEEK_CORDIS_CAPABILITIES,

    initialize: () => ensureStarted(options.cwd ?? process.cwd()),

    shutdown: () => Effect.promise(() => closeProcess()),

    health: () =>
      Effect.sync(() => {
        if (state.initialized && state.child) {
          return {
            runtimeID: id,
            status: "ready" as const,
            initialized: true,
            activeSessions: state.activeSessions.size,
            message: `DeepSeek Harness ${DshProtocol.DSH_PINNED_VERSION} running`,
            diagnostics: {
              command,
              pinnedCommit: DshProtocol.DSH_PINNED_COMMIT,
              stderrLines: state.stderrTail.length,
            },
            checkedAt: Date.now(),
          }
        }
        const check = probeAvailability()
        return {
          runtimeID: id,
          status: check.ok ? ("stopped" as const) : ("unavailable" as const),
          initialized: false,
          activeSessions: 0,
          message: state.lastError ?? check.message,
          diagnostics: check.diagnostics,
          checkedAt: Date.now(),
        }
      }),

    usage: () => Effect.sync(() => state.usage),

    createSession: (input) =>
      Effect.gen(function* () {
        yield* ensureStarted(input.cwd, input.providerID, input.modelID)
        state.externalIds.set(input.sessionID, input.sessionID)
        return { sessionID: input.sessionID, externalSessionID: input.sessionID }
      }),

    restoreSession: (sessionID, externalSessionID) =>
      Effect.gen(function* () {
        const target = externalSessionID ?? sessionID
        yield* ensureStarted(options.cwd ?? process.cwd())
        yield* Effect.tryPromise({
          try: () => callRpc("session/resume", { sessionId: target }),
          catch: (error) =>
            new RuntimeError({
              runtimeID: id,
              code: "protocol_error",
              message: error instanceof Error ? error.message : String(error),
              cause: error,
            }),
        })
        state.externalIds.set(sessionID, target)
      }),

    execute: (input) =>
      Effect.gen(function* () {
        const startedAt = Date.now()
        const waiter: SessionWaiter = {
          events: [],
          textParts: [],
          onEvent: input.onEvent,
          agentID: input.agentID,
          taskID: input.taskID,
          projectDir: input.cwd,
          delegatedPermissions: input.delegatedPermissions,
          usage: {},
        }
        state.activeSessions.set(input.sessionID, waiter)

        const abortHandler = () => {
          // DSH SDK protocol has no wire-level cancel; recycle the child process on abort.
          void closeProcess()
        }
        if (input.signal?.aborted) {
          emitToSession(input.sessionID, "execution.cancelled", "Aborted before start")
          state.activeSessions.delete(input.sessionID)
          return {
            sessionID: input.sessionID,
            runtimeID: id,
            status: "cancelled" as const,
            output: "",
            error: "Cancelled before start",
            events: waiter.events,
            usage: emptyUsage(),
          }
        }
        input.signal?.addEventListener("abort", abortHandler, { once: true })

        return yield* Effect.gen(function* () {
          yield* ensureStarted(input.cwd, input.providerID, input.modelID)
          emitToSession(input.sessionID, "execution.started", "Dispatching session/prompt to DeepSeek Harness")

          const promptResult = yield* Effect.tryPromise({
            try: () =>
              callRpc("session/prompt", {
                sessionId: input.sessionID,
                contentBlocks: [{ type: "text", text: input.prompt }],
              }) as Promise<DshProtocol.DshSessionPromptResult>,
            catch: (error) =>
              new RuntimeError({
                runtimeID: id,
                code: input.signal?.aborted ? "cancelled" : "execution_failed",
                message: error instanceof Error ? error.message : String(error),
                cause: error,
              }),
          })

          if (!promptResult || typeof promptResult.messageId !== "string") {
            return yield* new RuntimeError({
              runtimeID: id,
              code: "protocol_error",
              message: "DeepSeek Harness session/prompt response missing messageId",
            })
          }

          yield* Effect.tryPromise({
            try: () => callRpc("session/wait", { sessionId: input.sessionID }),
            catch: (error) =>
              new RuntimeError({
                runtimeID: id,
                code: input.signal?.aborted ? "cancelled" : "execution_failed",
                message: error instanceof Error ? error.message : String(error),
                cause: error,
              }),
          })

          const runUsage = addUsage(emptyUsage(), {
            ...waiter.usage,
            requests: 1,
            durationMs: Date.now() - startedAt,
          })
          state.usage = addUsage(state.usage, runUsage)
          emitToSession(input.sessionID, "execution.completed", "DeepSeek Harness turn completed")
          return {
            sessionID: input.sessionID,
            externalSessionID: input.sessionID,
            runtimeID: id,
            status: "completed" as const,
            output: waiter.textParts.join("\n"),
            events: waiter.events,
            usage: runUsage,
          }
        }).pipe(
          Effect.tapError((error) =>
            Effect.sync(() => {
              state.usage = addUsage(state.usage, { errors: 1, durationMs: Date.now() - startedAt })
              emitToSession(input.sessionID, "execution.failed", error.message)
            }),
          ),
          Effect.ensuring(
            Effect.sync(() => {
              input.signal?.removeEventListener("abort", abortHandler)
              state.activeSessions.delete(input.sessionID)
            }),
          ),
        )
      }),

    cancel: (sessionID) =>
      Effect.gen(function* () {
        if (!state.activeSessions.has(sessionID)) return false
        emitToSession(sessionID, "execution.cancelled", "No wire cancel in DSH SDK; closing runtime subprocess")
        state.activeSessions.delete(sessionID)
        yield* Effect.promise(() => closeProcess())
        return true
      }),

    listAgents: () =>
      Effect.succeed([
        {
          id: "dsh-default",
          name: "DeepSeek Harness Agent",
          description: "Cordis plugin-oriented agent executed inside DeepSeek Harness SDK runtime.",
          runtimeID: id,
          mode: "primary" as const,
          source: "deepseek-cordis" as const,
        },
      ]),
  }
}
