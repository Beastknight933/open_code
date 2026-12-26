// SPDX-License-Identifier: MIT
// Copyright (c) 2026 DeepSeek
// Wire protocol definitions aligned with deepseek-ai/deepseek-harness
// commit e018ed8b99eca2bef24dcd5299146e4e9ab002c4 (packages/sdk/protocol/src/types.ts).
// Additional framing, version-gating, and env-scrubbing helpers:
// Copyright (c) 2026 Zevrik Contributors / Beastknight933

export * as DshProtocol from "./dsh-protocol.js"

import { AgentRuntime } from "@opencode/schema/runtime"

export const DSH_SERVER_INFO_NAME = "deepseek-harness-sdk-runtime"
export const DSH_PINNED_COMMIT = AgentRuntime.DEEPSEEK_HARNESS_PINNED_COMMIT
export const DSH_PINNED_VERSION = AgentRuntime.DEEPSEEK_HARNESS_VERSION
export const DSH_NODE_RANGE = AgentRuntime.DEEPSEEK_HARNESS_NODE_RANGE

export interface DshTextBlock {
  readonly type: "text"
  readonly text: string
}

export interface DshInitializeParams {
  readonly cwd: string
  readonly approvalRequests?: boolean
  readonly provider: string
  readonly model: string
  readonly reasoningEffort?: string
  readonly maxTokens?: number
  readonly capabilities?: { readonly userQuestions?: boolean }
}

export interface DshInitializeResult {
  readonly serverInfo: {
    readonly name: string
    readonly version: string
  }
}

export interface DshSessionPromptParams {
  readonly sessionId: string
  readonly contentBlocks: ReadonlyArray<DshTextBlock>
  readonly timeZone?: string
}

export interface DshSessionPromptResult {
  readonly messageId: string
}

export interface DshSessionResumeParams {
  readonly sessionId: string
  readonly permissionMode?: string
}

export interface DshSessionWaitParams {
  readonly sessionId: string
}

export interface DshApprovalRequestParams {
  readonly sessionId: string
  readonly toolName: string
  readonly callId?: string
  readonly reason?: string
}

export interface DshApprovalRequestResult {
  readonly outcome: "allowed-once" | "rejected" | "cancelled"
}

export interface DshUserQuestionRequest {
  readonly requestId: string
  readonly sessionId: string
  readonly questions: ReadonlyArray<unknown>
}

export interface DshSessionEventNotification {
  readonly sessionId: string
  readonly event: Record<string, unknown>
}

export interface DshSessionStatusNotification {
  readonly sessionId: string
  readonly status: "idle" | "running"
}

export interface DshSubagentStartedNotification {
  readonly parentSessionId: string
  readonly childSessionId: string
}

export interface DshSubagentFinishedNotification {
  readonly provider: string
  readonly agentId: string
  readonly parentSessionId: string
  readonly childSessionId: string
  readonly status: "ok" | "error"
  readonly stopReason: string
  readonly lastAssistantMessage?: ReadonlyArray<unknown>
}

export interface JsonRpcRequest {
  readonly jsonrpc: "2.0"
  readonly id: number
  readonly method: string
  readonly params?: unknown
}

export interface JsonRpcNotification {
  readonly jsonrpc: "2.0"
  readonly method: string
  readonly params?: unknown
}

export interface JsonRpcResponse {
  readonly jsonrpc: "2.0"
  readonly id: number
  readonly result?: unknown
  readonly error?: {
    readonly code: number
    readonly message: string
    readonly data?: unknown
  }
}

export function encodeJsonRpcLine(frame: JsonRpcRequest | JsonRpcResponse | JsonRpcNotification): string {
  return `${JSON.stringify(frame)}\n`
}

export function parseJsonRpcLine(line: string): Record<string, unknown> | undefined {
  const trimmed = line.trim()
  if (!trimmed) return undefined
  const parsed: unknown = (() => {
    try {
      return JSON.parse(trimmed)
    } catch {
      return undefined
    }
  })()
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) return undefined
  return parsed as Record<string, unknown>
}

/**
 * Checks whether a Node.js version string (e.g. "v24.22.3" or "26.13.1") satisfies
 * DeepSeek Harness's declared engine constraint (`^24.22.3 || >=26.13.1`).
 */
export function isSupportedNodeVersion(versionText: string): boolean {
  const match = versionText.trim().match(/^v?(\d+)\.(\d+)\.(\d+)/)
  if (!match) return false
  const major = Number(match[1])
  const minor = Number(match[2])
  const patch = Number(match[3])
  if (major === 24) {
    if (minor > 22) return true
    if (minor === 22 && patch >= 3) return true
    return false
  }
  if (major >= 26) {
    if (major > 26) return true
    if (minor > 13) return true
    if (minor === 13 && patch >= 1) return true
    return false
  }
  return false
}

const SECRET_ENV_PATTERN = /(api_?key|token|secret|password|credential|private_?key|authorization)/i

const SAFE_BASE_ENV_KEYS = new Set([
  "PATH",
  "PATHEXT",
  "HOME",
  "USERPROFILE",
  "HOMEDRIVE",
  "HOMEPATH",
  "SYSTEMROOT",
  "WINDIR",
  "COMSPEC",
  "TEMP",
  "TMP",
  "TMPDIR",
  "SHELL",
  "LANG",
  "LC_ALL",
  "TERM",
  "NO_COLOR",
  "COLORTERM",
  "TZ",
  "APPDATA",
  "LOCALAPPDATA",
  "XDG_CONFIG_HOME",
  "XDG_DATA_HOME",
  "XDG_CACHE_HOME",
  "XDG_STATE_HOME",
  "NODE_OPTIONS",
  "DSH_HOME",
])

/**
 * Scrubs ambient parent environment variables so credentials and unrelated secrets
 * never leak into a spawned DeepSeek Harness runtime subprocess by default.
 * Only safe baseline OS vars plus explicit caller allowlist entries pass through.
 */
export function scrubRuntimeEnv(
  parentEnv: Readonly<Record<string, string | undefined>>,
  explicitEnv: Readonly<Record<string, string>> = {},
): Record<string, string> {
  const result: Record<string, string> = {}
  for (const [key, value] of Object.entries(parentEnv)) {
    if (value === undefined) continue
    const upper = key.toUpperCase()
    if (!SAFE_BASE_ENV_KEYS.has(upper) && !upper.startsWith("DSH_")) continue
    if (SECRET_ENV_PATTERN.test(key)) continue
    result[key] = value
  }
  for (const [key, value] of Object.entries(explicitEnv)) {
    result[key] = value
  }
  return result
}

export function extractTextFromContentBlocks(blocks: unknown): string {
  if (!Array.isArray(blocks)) return ""
  const parts: string[] = []
  for (const block of blocks) {
    if (typeof block !== "object" || block === null) continue
    const record = block as Record<string, unknown>
    if (record.type === "text" && typeof record.text === "string") {
      parts.push(record.text)
    }
  }
  return parts.join("")
}
