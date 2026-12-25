// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Copyright (c) 2026 Zevrik Contributors / Beastknight933

export * as ZevrikNativeRuntime from "./zevrik-native.js"

import { Effect, Option } from "effect"
import { AgentRuntime } from "@opencode/schema/runtime"
import { SessionStore } from "../session/store.js"
import { SessionExecution } from "../session/execution.js"
import { SessionSchema } from "../session/schema.js"
import { addUsage, emptyUsage, makeEnvelope, RuntimeError, type AgentRuntimeAdapter } from "./types.js"

export const NATIVE_CAPABILITIES: AgentRuntime.Capabilities = {
  streaming: true,
  toolCalling: true,
  multiStep: true,
  sessionRestore: true,
  wireCancellation: true,
  subagents: true,
  cordisPlugins: false,
  nativeSkills: true,
  mcpServers: true,
  approvalCallbacks: true,
  userQuestions: true,
  resourceAccounting: true,
  sandboxEnforcement: "partial",
  notes: [
    "Executes through Zevrik's durable SQLite/Effect SessionExecution and SessionRunner stack.",
    "Cordis plugins are not executed in-process; route them to deepseek-cordis runtime.",
    "Host permission enforcement uses PermissionPolicy; plugin shim isolation is not a VM sandbox.",
  ],
}

export interface NativeRuntimeOptions {
  readonly listAgents?: () => Effect.Effect<ReadonlyArray<AgentRuntime.AgentDescriptor>>
  readonly dispatchPrompt?: (input: {
    readonly sessionID: SessionSchema.ID
    readonly prompt: string
    readonly cwd: string
    readonly agentID?: string
    readonly providerID?: string
    readonly modelID?: string
  }) => Effect.Effect<{ readonly output: string; readonly usage?: Partial<AgentRuntime.ResourceUsage> }, RuntimeError>
}

export const make = (options: NativeRuntimeOptions = {}): Effect.Effect<AgentRuntimeAdapter> =>
  Effect.gen(function* () {
    const storeOpt = yield* Effect.serviceOption(SessionStore.Service)
    const executionOpt = yield* Effect.serviceOption(SessionExecution.Service)
    const id = AgentRuntime.ID.make(AgentRuntime.NATIVE_RUNTIME_ID)
    const state = {
      initialized: false,
      usage: emptyUsage(),
    }

    const defaultAgents: ReadonlyArray<AgentRuntime.AgentDescriptor> = [
      { id: "build", name: "Build", description: "Default Zevrik coding agent", runtimeID: id, mode: "primary", source: "native" },
      { id: "plan", name: "Plan", description: "Read-only planning and architecture agent", runtimeID: id, mode: "primary", source: "native" },
      { id: "explore", name: "Explore", description: "Fast codebase exploration subagent", runtimeID: id, mode: "subagent", source: "native" },
    ]

    return {
      id,
      name: "Zevrik Native",
      description: "Primary Zevrik Effect/SQLite agent runtime with durable event sourcing, UECE, and Multi-Root VFS.",
      version: "2.6.7",
      capabilities: NATIVE_CAPABILITIES,

      initialize: () =>
        Effect.sync(() => {
          state.initialized = true
        }),

      shutdown: () =>
        Effect.sync(() => {
          state.initialized = false
        }),

      health: () =>
        Effect.gen(function* () {
          const active = Option.isSome(executionOpt) ? yield* executionOpt.value.active : new Set()
          return {
            runtimeID: id,
            status: "ready" as const,
            initialized: state.initialized,
            activeSessions: active.size,
            message: Option.isSome(storeOpt)
              ? "Zevrik native runtime ready"
              : "Zevrik native runtime ready (standalone mode without SessionStore)",
            checkedAt: Date.now(),
          }
        }),

      usage: () => Effect.sync(() => state.usage),

      createSession: (input) =>
        Effect.sync(() => {
          state.initialized = true
          return { sessionID: input.sessionID }
        }),

      restoreSession: (sessionID) =>
        Effect.gen(function* () {
          state.initialized = true
          if (Option.isNone(storeOpt)) return
          const existing = yield* storeOpt.value.get(SessionSchema.ID.make(sessionID))
          if (!existing) {
            return yield* new RuntimeError({
              runtimeID: id,
              code: "not_found",
              message: `Native session not found: ${sessionID}`,
            })
          }
        }),

      execute: (input) =>
        Effect.gen(function* () {
          state.initialized = true
          const startedAt = Date.now()
          const events: AgentRuntime.EventEnvelope[] = []
          const emit = (kind: AgentRuntime.EventKind, summary?: string, rawEvent?: unknown) => {
            const envelope = makeEnvelope({
              runtimeID: id,
              sessionID: input.sessionID,
              agentID: input.agentID,
              taskID: input.taskID,
              kind,
              summary,
              rawEvent,
            })
            events.push(envelope)
            input.onEvent?.(envelope)
          }

          if (input.signal?.aborted) {
            emit("execution.cancelled", "Aborted before execution started")
            return {
              sessionID: input.sessionID,
              runtimeID: id,
              status: "cancelled" as const,
              output: "",
              error: "Cancelled before start",
              events,
              usage: emptyUsage(),
            }
          }

          emit("execution.started", `Running on ${id}`)

          if (options.dispatchPrompt) {
            const dispatched = yield* options
              .dispatchPrompt({
                sessionID: SessionSchema.ID.make(input.sessionID),
                prompt: input.prompt,
                cwd: input.cwd,
                agentID: input.agentID,
                providerID: input.providerID,
                modelID: input.modelID,
              })
              .pipe(
                Effect.tapError(() =>
                  Effect.sync(() => {
                    state.usage = addUsage(state.usage, { errors: 1, durationMs: Date.now() - startedAt })
                  }),
                ),
              )
            const runUsage = addUsage(emptyUsage(), {
              requests: 1,
              durationMs: Date.now() - startedAt,
              ...dispatched.usage,
            })
            state.usage = addUsage(state.usage, runUsage)
            emit("message.completed", dispatched.output.slice(0, 120))
            emit("execution.completed", "Completed native execution")
            return {
              sessionID: input.sessionID,
              runtimeID: id,
              status: "completed" as const,
              output: dispatched.output,
              events,
              usage: runUsage,
            }
          }

          // When no direct prompt dispatcher is wired, wake an existing durable session if present,
          // otherwise report clearly that the request is queued for the live server runner.
          if (Option.isSome(executionOpt) && Option.isSome(storeOpt)) {
            const sid = SessionSchema.ID.make(input.sessionID)
            const existing = yield* storeOpt.value.get(sid)
            if (existing) {
              yield* executionOpt.value.wake(sid)
              const runUsage = addUsage(emptyUsage(), { requests: 1, durationMs: Date.now() - startedAt })
              state.usage = addUsage(state.usage, runUsage)
              emit("execution.completed", "Woke existing durable Zevrik session")
              return {
                sessionID: input.sessionID,
                runtimeID: id,
                status: "queued" as const,
                output: `Queued prompt execution on native session ${input.sessionID}.`,
                events,
                usage: runUsage,
              }
            }
          }

          const runUsage = addUsage(emptyUsage(), { durationMs: Date.now() - startedAt })
          state.usage = addUsage(state.usage, runUsage)
          emit("execution.completed", "Session not attached to active runner; use Session API for full native turns")
          return {
            sessionID: input.sessionID,
            runtimeID: id,
            status: "queued" as const,
            output: `Native runtime ready; session ${input.sessionID} requires an active Zevrik Session API dispatch for full multi-step execution.`,
            events,
            usage: runUsage,
          }
        }),

      cancel: (sessionID) =>
        Effect.gen(function* () {
          if (Option.isNone(executionOpt)) return false
          return yield* executionOpt.value.interrupt(SessionSchema.ID.make(sessionID))
        }),

      listAgents: () => (options.listAgents ? options.listAgents() : Effect.succeed(defaultAgents)),
    }
  })
