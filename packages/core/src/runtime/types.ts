// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Copyright (c) 2026 Zevrik Contributors / Beastknight933

export * as RuntimeTypes from "./types.js"

import { Data, Effect } from "effect"
import type { AgentRuntime } from "@opencode/schema/runtime"
import type { Permission } from "@opencode/schema/permission"

export class RuntimeError extends Data.TaggedError("AgentRuntime.Error")<{
  readonly runtimeID: AgentRuntime.ID
  readonly code:
    | "unavailable"
    | "not_found"
    | "init_failed"
    | "switch_rejected"
    | "permission_denied"
    | "protocol_error"
    | "timeout"
    | "cancelled"
    | "execution_failed"
    | "unsupported"
  readonly message: string
  readonly cause?: unknown
}> {}

export interface RuntimeEventSink {
  readonly emit: (event: AgentRuntime.EventEnvelope) => void
}

export interface RuntimeSessionCreateInput {
  readonly sessionID: string
  readonly cwd: string
  readonly agentID?: string
  readonly providerID?: string
  readonly modelID?: string
}

export interface RuntimeExecuteInput {
  readonly sessionID: string
  readonly prompt: string
  readonly cwd: string
  readonly agentID?: string
  readonly taskID?: string
  readonly providerID?: string
  readonly modelID?: string
  readonly delegatedPermissions?: Permission.Ruleset
  readonly signal?: AbortSignal
  readonly onEvent?: (event: AgentRuntime.EventEnvelope) => void
}

export interface AgentRuntimeAdapter {
  readonly id: AgentRuntime.ID
  readonly name: string
  readonly description: string
  readonly version: string
  readonly pinnedCommit?: string
  readonly capabilities: AgentRuntime.Capabilities
  readonly initialize: () => Effect.Effect<void, RuntimeError>
  readonly shutdown: () => Effect.Effect<void>
  readonly health: () => Effect.Effect<AgentRuntime.Health>
  readonly usage: () => Effect.Effect<AgentRuntime.ResourceUsage>
  readonly createSession: (
    input: RuntimeSessionCreateInput,
  ) => Effect.Effect<{ readonly sessionID: string; readonly externalSessionID?: string }, RuntimeError>
  readonly restoreSession: (
    sessionID: string,
    externalSessionID?: string,
  ) => Effect.Effect<void, RuntimeError>
  readonly execute: (input: RuntimeExecuteInput) => Effect.Effect<AgentRuntime.RunResult, RuntimeError>
  readonly cancel: (sessionID: string, reason?: string) => Effect.Effect<boolean>
  readonly listAgents: () => Effect.Effect<ReadonlyArray<AgentRuntime.AgentDescriptor>>
}

export function emptyUsage(): AgentRuntime.ResourceUsage {
  return {
    inputTokens: 0,
    outputTokens: 0,
    cacheReadTokens: 0,
    cacheWriteTokens: 0,
    reasoningTokens: 0,
    requests: 0,
    toolCalls: 0,
    durationMs: 0,
    errors: 0,
  }
}

export function addUsage(
  a: AgentRuntime.ResourceUsage,
  b: Partial<AgentRuntime.ResourceUsage>,
): AgentRuntime.ResourceUsage {
  return {
    inputTokens: a.inputTokens + (b.inputTokens ?? 0),
    outputTokens: a.outputTokens + (b.outputTokens ?? 0),
    cacheReadTokens: a.cacheReadTokens + (b.cacheReadTokens ?? 0),
    cacheWriteTokens: a.cacheWriteTokens + (b.cacheWriteTokens ?? 0),
    reasoningTokens: a.reasoningTokens + (b.reasoningTokens ?? 0),
    requests: a.requests + (b.requests ?? 0),
    toolCalls: a.toolCalls + (b.toolCalls ?? 0),
    durationMs: a.durationMs + (b.durationMs ?? 0),
    errors: a.errors + (b.errors ?? 0),
  }
}

export function makeEnvelope(input: {
  readonly runtimeID: AgentRuntime.ID
  readonly sessionID: string
  readonly externalSessionID?: string
  readonly agentID?: string
  readonly taskID?: string
  readonly kind: AgentRuntime.EventKind
  readonly summary?: string
  readonly rawEvent?: unknown
}): AgentRuntime.EventEnvelope {
  return {
    id: `rte_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    runtimeID: input.runtimeID,
    sessionID: input.sessionID,
    externalSessionID: input.externalSessionID,
    agentID: input.agentID,
    taskID: input.taskID,
    timestamp: Date.now(),
    kind: input.kind,
    summary: input.summary,
    rawEvent: input.rawEvent,
  }
}
