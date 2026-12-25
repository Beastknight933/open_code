// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Copyright (c) 2026 Zevrik Contributors / Beastknight933

export * as RuntimeRegistry from "./registry.js"

import { Context, Effect, Layer, Option } from "effect"
import { makeGlobalNode } from "@opencode/util/effect/app-node"
import { AgentRuntime } from "@opencode/schema/runtime"
import { Session } from "../session.js"
import type { SessionMetadata } from "@opencode/schema/session-metadata"
import { SessionStore } from "../session/store.js"
import { SessionSchema } from "../session/schema.js"
import { DeepSeekCordisRuntime } from "./deepseek-cordis.js"
import { RuntimeSecurityGate } from "./security-gate.js"
import { RuntimeSessionBridge } from "./session-bridge.js"
import { RuntimeError, type AgentRuntimeAdapter, type RuntimeExecuteInput } from "./types.js"
import { ZevrikNativeRuntime } from "./zevrik-native.js"

export interface Interface {
  readonly register: (adapter: AgentRuntimeAdapter) => Effect.Effect<void>
  readonly get: (runtimeID: string) => Effect.Effect<AgentRuntimeAdapter | undefined>
  readonly selectedID: () => Effect.Effect<AgentRuntime.ID>
  readonly select: (runtimeID: string) => Effect.Effect<AgentRuntime.Info, RuntimeError>
  readonly list: () => Effect.Effect<ReadonlyArray<AgentRuntime.Info>>
  readonly status: (runtimeID?: string) => Effect.Effect<ReadonlyArray<AgentRuntime.Health>>
  readonly listAgents: (runtimeID?: string) => Effect.Effect<ReadonlyArray<AgentRuntime.AgentDescriptor>>
  readonly execute: (
    input: RuntimeExecuteInput & {
      readonly runtimeID?: string
      readonly allowRuntimeSwitch?: boolean
    },
  ) => Effect.Effect<AgentRuntime.RunResult, RuntimeError>
  readonly cancel: (sessionID: string, runtimeID?: string, reason?: string) => Effect.Effect<boolean>
  readonly inspectSession: (sessionID: string) => Effect.Effect<AgentRuntime.SessionInspectResult>
  readonly shutdownAll: () => Effect.Effect<void>
}

export class Service extends Context.Service<Service, Interface>()("@opencode/RuntimeRegistry") {}

export const layer = Layer.effect(
  Service,
  Effect.gen(function* () {
    const securityGate = yield* RuntimeSecurityGate.Service
    const storeOpt = yield* Effect.serviceOption(SessionStore.Service)
    const sessionOpt = yield* Effect.serviceOption(Session.Service)
    const native = yield* ZevrikNativeRuntime.make()
    const dsh = DeepSeekCordisRuntime.make({ securityGate })

    const adapters = new Map<string, AgentRuntimeAdapter>([
      [native.id, native],
      [dsh.id, dsh],
    ])
    const state = {
      selected: native.id,
      bindings: new Map<string, AgentRuntime.SessionBinding>(),
    }

    const toInfo = (adapter: AgentRuntimeAdapter) =>
      Effect.gen(function* () {
        const health = yield* adapter.health()
        const usage = yield* adapter.usage()
        return {
          id: adapter.id,
          name: adapter.name,
          description: adapter.description,
          version: adapter.version,
          pinnedCommit: adapter.pinnedCommit,
          isDefault: adapter.id === native.id,
          isSelected: adapter.id === state.selected,
          capabilities: adapter.capabilities,
          health,
          usage,
        } satisfies AgentRuntime.Info
      })

    const shutdownAll = Effect.gen(function* () {
      yield* Effect.forEach(
        Array.from(adapters.values()),
        (adapter) => adapter.shutdown().pipe(Effect.ignore),
        { concurrency: "unbounded" },
      )
    })

    yield* Effect.addFinalizer(() => shutdownAll)

    return Service.of({
      register: (adapter) =>
        Effect.sync(() => {
          adapters.set(adapter.id, adapter)
        }),

      get: (runtimeID) => Effect.sync(() => adapters.get(runtimeID)),

      selectedID: () => Effect.sync(() => state.selected),

      select: (runtimeID) =>
        Effect.gen(function* () {
          const adapter = adapters.get(runtimeID)
          if (!adapter) {
            return yield* new RuntimeError({
              runtimeID: AgentRuntime.ID.make(runtimeID),
              code: "not_found",
              message: `Unknown runtime: ${runtimeID}`,
            })
          }
          state.selected = adapter.id
          return yield* toInfo(adapter)
        }),

      list: () => Effect.forEach(Array.from(adapters.values()), toInfo),

      status: (runtimeID) =>
        Effect.gen(function* () {
          if (runtimeID) {
            const adapter = adapters.get(runtimeID)
            if (!adapter) return []
            return [yield* adapter.health()]
          }
          return yield* Effect.forEach(Array.from(adapters.values()), (a) => a.health())
        }),

      listAgents: (runtimeID) =>
        Effect.gen(function* () {
          const targets = runtimeID
            ? (() => {
                const found = adapters.get(runtimeID)
                return found ? [found] : []
              })()
            : Array.from(adapters.values())
          const lists = yield* Effect.forEach(targets, (adapter) =>
            adapter.listAgents().pipe(Effect.orElseSucceed(() => [])),
          )
          return lists.flat()
        }),

      execute: (input) =>
        Effect.gen(function* () {
          const targetID = input.runtimeID ?? state.selected
          const adapter = adapters.get(targetID)
          if (!adapter) {
            return yield* new RuntimeError({
              runtimeID: AgentRuntime.ID.make(targetID),
              code: "not_found",
              message: `Unknown runtime: ${targetID}`,
            })
          }

          // Check existing session binding to prevent silent session corruption on runtime switch.
          const persistedSession = Option.isSome(storeOpt)
            ? yield* storeOpt.value.get(SessionSchema.ID.make(input.sessionID))
            : undefined
          const persistedBinding = persistedSession
            ? RuntimeSessionBridge.readBinding(persistedSession.metadata)
            : undefined
          const existingBinding = persistedBinding ?? state.bindings.get(input.sessionID)
          const hasMessages =
            persistedSession && Option.isSome(storeOpt)
              ? (yield* storeOpt.value
                  .messages({ sessionID: persistedSession.id, limit: 1 })
                  .pipe(Effect.orElseSucceed(() => []))).length > 0
              : existingBinding !== undefined

          const switchError = RuntimeSessionBridge.assertSwitchSafe({
            sessionID: input.sessionID,
            existing: existingBinding,
            targetRuntimeID: adapter.id,
            hasMessages,
            allowSwitch: input.allowRuntimeSwitch,
          })
          if (switchError) return yield* switchError

          const result = yield* adapter.execute(input)
          const nextBinding: AgentRuntime.SessionBinding = {
            runtimeID: adapter.id,
            externalSessionID: result.externalSessionID,
            pinnedCommit: adapter.pinnedCommit,
            switchedFrom:
              existingBinding && existingBinding.runtimeID !== adapter.id ? existingBinding.runtimeID : undefined,
            boundAt: Date.now(),
          }
          state.bindings.set(input.sessionID, nextBinding)
          // Persist durably onto session_v2.metadata via the event-sourced Session service when the session exists.
          if (persistedSession && Option.isSome(sessionOpt)) {
            const nextMetadata = RuntimeSessionBridge.writeBinding(
              persistedSession.metadata,
              nextBinding,
            ) as SessionMetadata
            yield* sessionOpt.value
              .setMetadata({ sessionID: persistedSession.id, metadata: nextMetadata })
              .pipe(Effect.ignore)
          }
          return result
        }),

      cancel: (sessionID, runtimeID) =>
        Effect.gen(function* () {
          const targetID = runtimeID ?? state.bindings.get(sessionID)?.runtimeID ?? state.selected
          const adapter = adapters.get(targetID)
          if (!adapter) return false
          return yield* adapter.cancel(sessionID)
        }),

      inspectSession: (sessionID) =>
        Effect.gen(function* () {
          const session = Option.isSome(storeOpt)
            ? yield* storeOpt.value.get(SessionSchema.ID.make(sessionID))
            : undefined
          const messages =
            session && Option.isSome(storeOpt)
              ? yield* storeOpt.value
                  .messages({ sessionID: session.id, limit: 200 })
                  .pipe(Effect.orElseSucceed(() => []))
              : []
          const binding =
            (session ? RuntimeSessionBridge.readBinding(session.metadata) : undefined) ??
            state.bindings.get(sessionID)
          return {
            sessionID,
            binding,
            status: session?.time.busy && !session.time.idle ? ("running" as const) : session ? ("idle" as const) : ("unknown" as const),
            title: session?.title,
            projectID: session?.projectID,
            agent: session?.agent,
            messageCount: messages.length,
          }
        }),

      shutdownAll: () => shutdownAll,
    })
  }),
)

export const node = makeGlobalNode({
  service: Service,
  layer,
  deps: [RuntimeSecurityGate.node, SessionStore.node, Session.node],
})
