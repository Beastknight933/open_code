// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Copyright (c) 2026 Zevrik Contributors / Beastknight933

import { AgentRuntime } from "@opencode/schema/runtime"
import { Schema } from "effect"
import { HttpApiEndpoint, OpenApi } from "effect/http-api"
import { InvalidRequestError } from "../errors.js"

const root = "/api/experimental/runtime"

/** Lives in the `server.experimental` group (see `groups/experimental.ts`). */
export const RuntimeEndpoints = [
  HttpApiEndpoint.get("runtime.list", root, {
    success: Schema.Struct({
      selected: AgentRuntime.ID,
      data: Schema.Array(AgentRuntime.Info),
    }),
  }).annotateMerge(
    OpenApi.annotations({
      identifier: "experimental.runtime.list",
      summary: "List registered agent runtimes",
      description:
        "Returns all registered agent runtimes (Zevrik native and DeepSeek Harness Cordis), their capabilities, health, and resource usage. Experimental: may change without compatibility guarantees.",
      transform: (operation) => ({ ...operation, tags: ["experimental"] }),
    }),
  ),
  HttpApiEndpoint.get("runtime.status", `${root}/status`, {
    query: Schema.Struct({
      runtimeID: Schema.optional(Schema.String),
    }),
    success: Schema.Struct({
      data: Schema.Array(AgentRuntime.Health),
    }),
  }).annotateMerge(
    OpenApi.annotations({
      identifier: "experimental.runtime.status",
      summary: "Inspect agent runtime health",
      description:
        "Returns live health diagnostics for one or all registered runtimes. Experimental: may change without compatibility guarantees.",
      transform: (operation) => ({ ...operation, tags: ["experimental"] }),
    }),
  ),
  HttpApiEndpoint.post("runtime.select", `${root}/select`, {
    payload: Schema.Struct({
      runtimeID: Schema.String,
    }),
    success: AgentRuntime.Info,
    error: [InvalidRequestError],
  }).annotateMerge(
    OpenApi.annotations({
      identifier: "experimental.runtime.select",
      summary: "Select active default runtime",
      description:
        "Sets the default runtime for subsequent unified execution requests without silently mutating existing sessions. Experimental: may change without compatibility guarantees.",
      transform: (operation) => ({ ...operation, tags: ["experimental"] }),
    }),
  ),
  HttpApiEndpoint.get("runtime.agents", `${root}/agents`, {
    query: Schema.Struct({
      runtimeID: Schema.optional(Schema.String),
    }),
    success: Schema.Struct({
      data: Schema.Array(AgentRuntime.AgentDescriptor),
    }),
  }).annotateMerge(
    OpenApi.annotations({
      identifier: "experimental.runtime.agents",
      summary: "List agents across runtimes",
      description:
        "Lists agents exposed by one or all registered runtimes. Experimental: may change without compatibility guarantees.",
      transform: (operation) => ({ ...operation, tags: ["experimental"] }),
    }),
  ),
  HttpApiEndpoint.post("runtime.run", `${root}/run`, {
    payload: AgentRuntime.RunRequest,
    success: AgentRuntime.RunResult,
    error: [InvalidRequestError],
  }).annotateMerge(
    OpenApi.annotations({
      identifier: "experimental.runtime.run",
      summary: "Execute prompt on selected runtime",
      description:
        "Dispatches a prompt through the unified AgentRuntime boundary with session-switch guards and security attribution. Experimental: may change without compatibility guarantees.",
      transform: (operation) => ({ ...operation, tags: ["experimental"] }),
    }),
  ),
  HttpApiEndpoint.post("runtime.orchestrate", `${root}/orchestrate`, {
    payload: AgentRuntime.OrchestrationRequest,
    success: AgentRuntime.OrchestrationResult,
    error: [InvalidRequestError],
  }).annotateMerge(
    OpenApi.annotations({
      identifier: "experimental.runtime.orchestrate",
      summary: "Run multi-runtime task graph orchestration",
      description:
        "Validates and runs a task DAG across one or more runtimes with write-scope conflict serialization and approval checkpoints. Experimental: may change without compatibility guarantees.",
      transform: (operation) => ({ ...operation, tags: ["experimental"] }),
    }),
  ),
  HttpApiEndpoint.get("runtime.audit", `${root}/audit`, {
    query: Schema.Struct({
      limit: Schema.optional(Schema.NumberFromString),
    }),
    success: Schema.Struct({
      data: Schema.Array(AgentRuntime.AuditEntry),
    }),
  }).annotateMerge(
    OpenApi.annotations({
      identifier: "experimental.runtime.audit",
      summary: "List runtime security audit log",
      description:
        "Returns recent attributed policy, monotonic guard, and approval decisions across runtimes. Experimental: may change without compatibility guarantees.",
      transform: (operation) => ({ ...operation, tags: ["experimental"] }),
    }),
  ),
  HttpApiEndpoint.get("runtime.sessionInspect", `${root}/session/:sessionID`, {
    params: { sessionID: Schema.String },
    success: AgentRuntime.SessionInspectResult,
  }).annotateMerge(
    OpenApi.annotations({
      identifier: "experimental.runtime.sessionInspect",
      summary: "Inspect session runtime binding",
      description:
        "Returns canonical session metadata, runtime binding, status, and message count. Experimental: may change without compatibility guarantees.",
      transform: (operation) => ({ ...operation, tags: ["experimental"] }),
    }),
  ),
] as const
