// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Copyright (c) 2026 Zevrik Contributors / Beastknight933

import { Effect } from "effect"
import { AgentRuntime } from "@opencode/schema/runtime"
import { RuntimeRegistry } from "@opencode/core/runtime/registry"
import { RuntimeSecurityGate } from "@opencode/core/runtime/security-gate"
import { TaskGraphOrchestrator } from "@opencode/core/orchestration/orchestrator"
import { InvalidRequestError } from "@opencode/protocol/errors"

/** `runtime.*` in the `server.experimental` group. */
export const makeRuntime = Effect.gen(function* () {
  const registry = yield* RuntimeRegistry.Service
  const securityGate = yield* RuntimeSecurityGate.Service

  return {
    list: Effect.fn("RuntimeHandler.list")(function* () {
      const selected = yield* registry.selectedID()
      const data = yield* registry.list()
      return { selected, data }
    }),
    status: Effect.fn("RuntimeHandler.status")(function* (runtimeID?: string) {
      return { data: yield* registry.status(runtimeID) }
    }),
    select: Effect.fn("RuntimeHandler.select")(function* (runtimeID: string) {
      return yield* registry
        .select(runtimeID)
        .pipe(Effect.mapError((error) => new InvalidRequestError({ message: error.message, field: "runtimeID" })))
    }),
    agents: Effect.fn("RuntimeHandler.agents")(function* (runtimeID?: string) {
      return { data: yield* registry.listAgents(runtimeID) }
    }),
    run: Effect.fn("RuntimeHandler.run")(function* (payload: AgentRuntime.RunRequest) {
      const sessionID = payload.sessionID ?? `sess_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`
      return yield* registry
        .execute({
          sessionID,
          runtimeID: payload.runtimeID,
          prompt: payload.prompt,
          cwd: payload.cwd,
          agentID: payload.agentID,
          providerID: payload.providerID,
          modelID: payload.modelID,
          allowRuntimeSwitch: payload.allowRuntimeSwitch,
          delegatedPermissions: payload.delegatedPermissions,
        })
        .pipe(Effect.mapError((error) => new InvalidRequestError({ message: error.message })))
    }),
    orchestrate: Effect.fn("RuntimeHandler.orchestrate")(function* (payload: AgentRuntime.OrchestrationRequest) {
      return yield* TaskGraphOrchestrator.run(payload, { registry, securityGate }).pipe(
        Effect.mapError((error) => new InvalidRequestError({ message: error.message })),
      )
    }),
    audit: Effect.fn("RuntimeHandler.audit")(function* (limit?: number) {
      return { data: yield* securityGate.auditLog(limit) }
    }),
    sessionInspect: Effect.fn("RuntimeHandler.sessionInspect")(function* (sessionID: string) {
      return yield* registry.inspectSession(sessionID)
    }),
  }
})
