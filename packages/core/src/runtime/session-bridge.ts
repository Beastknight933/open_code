// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Copyright (c) 2026 Zevrik Contributors / Beastknight933

export * as RuntimeSessionBridge from "./session-bridge.js"

import { Option, Schema } from "effect"
import { AgentRuntime } from "@opencode/schema/runtime"
import { RuntimeError } from "./types.js"

const RUNTIME_METADATA_KEY = "runtime"

/**
 * Extracts a validated runtime binding from `session_v2.metadata` without
 * requiring a destructive database schema migration.
 */
export function readBinding(metadata: Record<string, unknown> | undefined): AgentRuntime.SessionBinding | undefined {
  if (!metadata) return undefined
  const raw = metadata[RUNTIME_METADATA_KEY]
  if (!raw) return undefined
  const decoded = Schema.decodeUnknownOption(AgentRuntime.SessionBinding)(raw)
  return Option.isSome(decoded) ? decoded.value : undefined
}

/**
 * Returns a new JSON-safe metadata object with the runtime binding recorded,
 * omitting unset optional keys so `Session.Metadata` (`Schema.Json`) stays clean.
 */
export function writeBinding(
  metadata: Record<string, unknown> | undefined,
  binding: AgentRuntime.SessionBinding,
): Record<string, unknown> {
  const cleanBinding: Record<string, string | number> = {
    runtimeID: binding.runtimeID,
    boundAt: binding.boundAt,
  }
  if (binding.externalSessionID !== undefined) cleanBinding.externalSessionID = binding.externalSessionID
  if (binding.pinnedCommit !== undefined) cleanBinding.pinnedCommit = binding.pinnedCommit
  if (binding.switchedFrom !== undefined) cleanBinding.switchedFrom = binding.switchedFrom
  return {
    ...(metadata ?? {}),
    [RUNTIME_METADATA_KEY]: cleanBinding,
  }
}

/**
 * Guards against silent session corruption when switching runtimes on an existing
 * session that already belongs to another runtime.
 */
export function assertSwitchSafe(input: {
  readonly sessionID: string
  readonly existing: AgentRuntime.SessionBinding | undefined
  readonly targetRuntimeID: AgentRuntime.ID
  readonly hasMessages: boolean
  readonly allowSwitch?: boolean
}): RuntimeError | undefined {
  if (!input.existing) return undefined
  if (input.existing.runtimeID === input.targetRuntimeID) return undefined
  if (!input.hasMessages) return undefined
  if (input.allowSwitch === true) return undefined
  return new RuntimeError({
    runtimeID: input.targetRuntimeID,
    code: "switch_rejected",
    message: `Session "${input.sessionID}" is bound to runtime "${input.existing.runtimeID}" with existing history; switching to "${input.targetRuntimeID}" requires creating a new session or passing allowRuntimeSwitch: true.`,
  })
}
