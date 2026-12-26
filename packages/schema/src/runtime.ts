// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Copyright (c) 2026 Zevrik Contributors / Beastknight933

export * as AgentRuntime from "./runtime.js"

import { Schema } from "effect"
import { optional, statics } from "./schema.js"
import { Permission } from "./permission.js"

export const DEEPSEEK_HARNESS_REPO = "https://github.com/deepseek-ai/deepseek-harness.git"
export const DEEPSEEK_HARNESS_PINNED_COMMIT = "e018ed8b99eca2bef24dcd5299146e4e9ab002c4"
export const DEEPSEEK_HARNESS_VERSION = "0.4.0-alpha.1"
export const DEEPSEEK_HARNESS_NODE_RANGE = "^24.22.3 || >=26.13.1"

export const NATIVE_RUNTIME_ID = "zevrik-native"
export const DEEPSEEK_CORDIS_RUNTIME_ID = "deepseek-cordis"

export const KnownID = Schema.Literals([NATIVE_RUNTIME_ID, DEEPSEEK_CORDIS_RUNTIME_ID]).annotate({
  identifier: "AgentRuntime.KnownID",
})
export type KnownID = typeof KnownID.Type

export const ID = Schema.String.annotate({
  identifier: "AgentRuntime.ID",
  description: "Stable identifier of an agent runtime hosted by Zevrik.",
}).pipe(
  statics(() => ({
    make: (value: string) => value,
  })),
)
export type ID = string

export const HealthStatus = Schema.Literals(["ready", "degraded", "unavailable", "stopped"]).annotate({
  identifier: "AgentRuntime.HealthStatus",
})
export type HealthStatus = typeof HealthStatus.Type

export const SandboxEnforcement = Schema.Literals(["none", "partial", "full"]).annotate({
  identifier: "AgentRuntime.SandboxEnforcement",
})
export type SandboxEnforcement = typeof SandboxEnforcement.Type

export const Capabilities = Schema.Struct({
  streaming: Schema.Boolean,
  toolCalling: Schema.Boolean,
  multiStep: Schema.Boolean,
  sessionRestore: Schema.Boolean,
  wireCancellation: Schema.Boolean,
  subagents: Schema.Boolean,
  cordisPlugins: Schema.Boolean,
  nativeSkills: Schema.Boolean,
  mcpServers: Schema.Boolean,
  approvalCallbacks: Schema.Boolean,
  userQuestions: Schema.Boolean,
  resourceAccounting: Schema.Boolean,
  sandboxEnforcement: SandboxEnforcement,
  notes: optional(Schema.Array(Schema.String)),
}).annotate({ identifier: "AgentRuntime.Capabilities" })
export interface Capabilities extends Schema.Schema.Type<typeof Capabilities> {}

export const Health = Schema.Struct({
  runtimeID: ID,
  status: HealthStatus,
  initialized: Schema.Boolean,
  activeSessions: Schema.Int,
  message: optional(Schema.String),
  diagnostics: optional(Schema.Record(Schema.String, Schema.Unknown)),
  checkedAt: Schema.Finite,
}).annotate({ identifier: "AgentRuntime.Health" })
export interface Health extends Schema.Schema.Type<typeof Health> {}

export const ResourceUsage = Schema.Struct({
  inputTokens: Schema.Finite,
  outputTokens: Schema.Finite,
  cacheReadTokens: Schema.Finite,
  cacheWriteTokens: Schema.Finite,
  reasoningTokens: Schema.Finite,
  requests: Schema.Int,
  toolCalls: Schema.Int,
  durationMs: Schema.Finite,
  errors: Schema.Int,
}).annotate({ identifier: "AgentRuntime.ResourceUsage" })
export interface ResourceUsage extends Schema.Schema.Type<typeof ResourceUsage> {}

export const Info = Schema.Struct({
  id: ID,
  name: Schema.String,
  description: Schema.String,
  version: Schema.String,
  pinnedCommit: optional(Schema.String),
  isDefault: Schema.Boolean,
  isSelected: Schema.Boolean,
  capabilities: Capabilities,
  health: Health,
  usage: ResourceUsage,
}).annotate({ identifier: "AgentRuntime.Info" })
export interface Info extends Schema.Schema.Type<typeof Info> {}

export const SessionBinding = Schema.Struct({
  runtimeID: ID,
  externalSessionID: optional(Schema.String),
  pinnedCommit: optional(Schema.String),
  switchedFrom: optional(ID),
  boundAt: Schema.Finite,
}).annotate({ identifier: "AgentRuntime.SessionBinding" })
export interface SessionBinding extends Schema.Schema.Type<typeof SessionBinding> {}

export const EventKind = Schema.Literals([
  "runtime.initialized",
  "runtime.shutdown",
  "runtime.error",
  "session.created",
  "session.restored",
  "session.status",
  "execution.started",
  "execution.completed",
  "execution.failed",
  "execution.cancelled",
  "message.delta",
  "message.completed",
  "tool.called",
  "tool.completed",
  "approval.requested",
  "approval.decided",
  "subagent.started",
  "subagent.finished",
  "raw",
]).annotate({ identifier: "AgentRuntime.EventKind" })
export type EventKind = typeof EventKind.Type

export const EventEnvelope = Schema.Struct({
  id: Schema.String,
  runtimeID: ID,
  sessionID: Schema.String,
  externalSessionID: optional(Schema.String),
  agentID: optional(Schema.String),
  taskID: optional(Schema.String),
  timestamp: Schema.Finite,
  kind: EventKind,
  summary: optional(Schema.String),
  rawEvent: optional(Schema.Unknown),
}).annotate({ identifier: "AgentRuntime.EventEnvelope" })
export interface EventEnvelope extends Schema.Schema.Type<typeof EventEnvelope> {}

export const AuditDecision = Schema.Literals(["allow", "deny", "ask"]).annotate({
  identifier: "AgentRuntime.AuditDecision",
})
export type AuditDecision = typeof AuditDecision.Type

export const AuditEntry = Schema.Struct({
  id: Schema.String,
  timestamp: Schema.Finite,
  runtimeID: ID,
  sessionID: Schema.String,
  agentID: optional(Schema.String),
  taskID: optional(Schema.String),
  action: Schema.String,
  resource: Schema.String,
  decision: AuditDecision,
  reason: optional(Schema.String),
  guardID: optional(Schema.String),
  source: Schema.Literals(["policy", "guard", "approval", "boundary", "delegation"]),
}).annotate({ identifier: "AgentRuntime.AuditEntry" })
export interface AuditEntry extends Schema.Schema.Type<typeof AuditEntry> {}

export const ModelRoutingCriteria = Schema.Struct({
  runtimeID: optional(ID),
  requiresTools: optional(Schema.Boolean),
  requiresStreaming: optional(Schema.Boolean),
  minContextWindow: optional(Schema.Int),
  maxCostPerMillionInput: optional(Schema.Finite),
  preferredProvider: optional(Schema.String),
  preferredModel: optional(Schema.String),
}).annotate({ identifier: "AgentRuntime.ModelRoutingCriteria" })
export interface ModelRoutingCriteria extends Schema.Schema.Type<typeof ModelRoutingCriteria> {}

export const ModelSelectionResult = Schema.Struct({
  providerID: Schema.String,
  modelID: Schema.String,
  score: Schema.Finite,
  reasons: Schema.Array(Schema.String),
}).annotate({ identifier: "AgentRuntime.ModelSelectionResult" })
export interface ModelSelectionResult extends Schema.Schema.Type<typeof ModelSelectionResult> {}

export const TaskStatus = Schema.Literals([
  "pending",
  "ready",
  "awaiting_approval",
  "running",
  "completed",
  "failed",
  "cancelled",
  "skipped",
  "blocked",
]).annotate({ identifier: "AgentRuntime.TaskStatus" })
export type TaskStatus = typeof TaskStatus.Type

export const OrchestrationTaskSpec = Schema.Struct({
  id: Schema.String,
  title: Schema.String,
  description: Schema.String,
  prompt: Schema.String,
  agentID: optional(Schema.String),
  runtimeID: optional(ID),
  providerID: optional(Schema.String),
  modelID: optional(Schema.String),
  blockedBy: optional(Schema.Array(Schema.String)),
  writeScopes: optional(Schema.Array(Schema.String)),
  requiresApproval: optional(Schema.Boolean),
  maxAttempts: optional(Schema.Int),
  delegatedPermissions: optional(Permission.Ruleset),
  parentTaskID: optional(Schema.String),
}).annotate({ identifier: "AgentRuntime.OrchestrationTaskSpec" })
export interface OrchestrationTaskSpec extends Schema.Schema.Type<typeof OrchestrationTaskSpec> {}

export const OrchestrationTaskState = Schema.Struct({
  id: Schema.String,
  title: Schema.String,
  status: TaskStatus,
  revision: Schema.Int,
  attempt: Schema.Int,
  runtimeID: ID,
  agentID: optional(Schema.String),
  sessionID: optional(Schema.String),
  blockedBy: Schema.Array(Schema.String),
  writeScopes: Schema.Array(Schema.String),
  writeScopeWarnings: Schema.Array(Schema.String),
  output: optional(Schema.String),
  error: optional(Schema.String),
  startedAt: optional(Schema.Finite),
  completedAt: optional(Schema.Finite),
}).annotate({ identifier: "AgentRuntime.OrchestrationTaskState" })
export interface OrchestrationTaskState extends Schema.Schema.Type<typeof OrchestrationTaskState> {}

export const OrchestrationEvent = Schema.Struct({
  timestamp: Schema.Finite,
  type: Schema.Literals([
    "graph.started",
    "graph.completed",
    "graph.cancelled",
    "task.ready",
    "task.awaiting_approval",
    "task.started",
    "task.retry",
    "task.completed",
    "task.failed",
    "task.cancelled",
    "task.skipped",
    "task.blocked",
    "scope.conflict_serialized",
  ]),
  taskID: optional(Schema.String),
  runtimeID: optional(ID),
  detail: optional(Schema.String),
}).annotate({ identifier: "AgentRuntime.OrchestrationEvent" })
export interface OrchestrationEvent extends Schema.Schema.Type<typeof OrchestrationEvent> {}

export const OrchestrationRequest = Schema.Struct({
  graphID: optional(Schema.String),
  projectDir: Schema.String,
  tasks: Schema.Array(OrchestrationTaskSpec),
  maxConcurrency: optional(Schema.Int),
  defaultRuntimeID: optional(ID),
}).annotate({ identifier: "AgentRuntime.OrchestrationRequest" })
export interface OrchestrationRequest extends Schema.Schema.Type<typeof OrchestrationRequest> {}

export const OrchestrationResult = Schema.Struct({
  graphID: Schema.String,
  status: Schema.Literals(["completed", "partial", "failed", "cancelled"]),
  tasks: Schema.Array(OrchestrationTaskState),
  events: Schema.Array(OrchestrationEvent),
  startedAt: Schema.Finite,
  completedAt: Schema.Finite,
  summary: Schema.String,
}).annotate({ identifier: "AgentRuntime.OrchestrationResult" })
export interface OrchestrationResult extends Schema.Schema.Type<typeof OrchestrationResult> {}

export const RunRequest = Schema.Struct({
  sessionID: optional(Schema.String),
  runtimeID: optional(ID),
  prompt: Schema.String,
  cwd: Schema.String,
  agentID: optional(Schema.String),
  providerID: optional(Schema.String),
  modelID: optional(Schema.String),
  allowRuntimeSwitch: optional(Schema.Boolean),
  delegatedPermissions: optional(Permission.Ruleset),
}).annotate({ identifier: "AgentRuntime.RunRequest" })
export interface RunRequest extends Schema.Schema.Type<typeof RunRequest> {}

export const RunResult = Schema.Struct({
  sessionID: Schema.String,
  externalSessionID: optional(Schema.String),
  runtimeID: ID,
  status: Schema.Literals(["completed", "failed", "cancelled", "queued"]),
  output: Schema.String,
  error: optional(Schema.String),
  events: Schema.Array(EventEnvelope),
  usage: ResourceUsage,
}).annotate({ identifier: "AgentRuntime.RunResult" })
export interface RunResult extends Schema.Schema.Type<typeof RunResult> {}

export const SessionInspectResult = Schema.Struct({
  sessionID: Schema.String,
  binding: optional(SessionBinding),
  status: Schema.Literals(["idle", "running", "unknown"]),
  title: optional(Schema.String),
  projectID: optional(Schema.String),
  agent: optional(Schema.String),
  messageCount: Schema.Int,
}).annotate({ identifier: "AgentRuntime.SessionInspectResult" })
export interface SessionInspectResult extends Schema.Schema.Type<typeof SessionInspectResult> {}

export const AgentDescriptor = Schema.Struct({
  id: Schema.String,
  name: Schema.String,
  description: optional(Schema.String),
  runtimeID: ID,
  mode: Schema.Literals(["primary", "subagent", "all"]),
  source: Schema.Literals(["native", "deepseek-cordis", "plugin"]),
}).annotate({ identifier: "AgentRuntime.AgentDescriptor" })
export interface AgentDescriptor extends Schema.Schema.Type<typeof AgentDescriptor> {}
