// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Copyright (c) 2026 Zevrik Contributors / Beastknight933

export * as RuntimeSecurityGate from "./security-gate.js"

import path from "path"
import { Context, Effect, Layer } from "effect"
import { makeGlobalNode } from "@opencode/util/effect/app-node"
import type { AgentRuntime } from "@opencode/schema/runtime"
import type { Permission } from "@opencode/schema/permission"
import { PermissionPolicy } from "../permission/policy.js"
import { ExtensionSecurity } from "../extension/security.js"

/**
 * Monotonic guard verdict inspired by DeepSeek Harness's ToolExecutionPipeline guards:
 * guards run after policy/approval evaluation and can ONLY deny or abstain,
 * never convert a deny into allow.
 */
export type GuardVerdict =
  | { readonly decision: "abstain" }
  | { readonly decision: "deny"; readonly reason: string }

export interface MonotonicGuard {
  readonly id: string
  readonly evaluate: (request: SecurityCheckRequest) => GuardVerdict
}

export interface SecurityCheckRequest {
  readonly runtimeID: AgentRuntime.ID
  readonly sessionID: string
  readonly agentID?: string
  readonly taskID?: string
  readonly action: string
  readonly resource: string
  readonly projectDir?: string
  readonly delegatedPermissions?: Permission.Ruleset
  readonly policy?: PermissionPolicy.Policy
}

export interface SecurityCheckResult {
  readonly decision: AgentRuntime.AuditDecision
  readonly reason?: string
  readonly guardID?: string
  readonly source: AgentRuntime.AuditEntry["source"]
}

export type ApprovalHandler = (
  request: SecurityCheckRequest,
) => Effect.Effect<"allowed-once" | "rejected" | "cancelled">

const MAX_AUDIT_ENTRIES = 500
const FILESYSTEM_ACTIONS = new Set(["read", "write", "edit", "patch", "glob", "grep", "external_directory"])
const DESTRUCTIVE_ACTION_PATTERN = /\b(rm\s+-rf\s+[\/\\]|mkfs\b|format\s+[a-z]:|git\s+push\s+--force|git\s+reset\s+--hard)/i

/**
 * Default host-level monotonic guards that cannot be overridden by delegated permissions
 * or approval prompts.
 */
export const builtinGuards: ReadonlyArray<MonotonicGuard> = [
  {
    id: "zevrik.guard.path-boundary",
    evaluate: (req) => {
      if (!FILESYSTEM_ACTIONS.has(req.action)) return { decision: "abstain" }
      if (!req.projectDir) return { decision: "abstain" }
      const target = path.isAbsolute(req.resource) ? req.resource : path.resolve(req.projectDir, req.resource)
      if (target.includes("\0")) {
        return { decision: "deny", reason: "Null byte in filesystem path rejected" }
      }
      if (!ExtensionSecurity.isContainedWithin(req.projectDir, target)) {
        return {
          decision: "deny",
          reason: `Path "${req.resource}" escapes project boundary "${req.projectDir}"`,
        }
      }
      return { decision: "abstain" }
    },
  },
  {
    id: "zevrik.guard.destructive-shell",
    evaluate: (req) => {
      if (req.action !== "shell" && req.action !== "bash") return { decision: "abstain" }
      if (DESTRUCTIVE_ACTION_PATTERN.test(req.resource)) {
        return {
          decision: "deny",
          reason: "Blocked destructive shell pattern by host monotonic guard",
        }
      }
      return { decision: "abstain" }
    },
  },
]

/**
 * Intersects parent policy and delegated ruleset using least-privilege semantics:
 * any `deny` in either wins; `allow` requires neither layer to `deny` or `ask`.
 * A delegated agent can NEVER escalate a parent's `deny` or `ask` into `allow`.
 */
export function evaluateLeastPrivilege(
  parentPolicy: PermissionPolicy.Policy,
  delegated: Permission.Ruleset | undefined,
  action: string,
  resource: string,
): { readonly decision: AgentRuntime.AuditDecision; readonly source: "policy" | "delegation" } {
  const parentRule = PermissionPolicy.evaluate(parentPolicy, action, resource)
  if (parentRule.effect === "deny") return { decision: "deny", source: "policy" }
  if (!delegated || delegated.length === 0) return { decision: parentRule.effect, source: "policy" }
  const delegatedRule = PermissionPolicy.evaluate(PermissionPolicy.fromRules(delegated), action, resource)
  if (delegatedRule.effect === "deny") return { decision: "deny", source: "delegation" }
  if (parentRule.effect === "ask" || delegatedRule.effect === "ask") {
    return { decision: "ask", source: parentRule.effect === "ask" ? "policy" : "delegation" }
  }
  return { decision: "allow", source: "delegation" }
}

export interface Interface {
  readonly registerGuard: (guard: MonotonicGuard) => Effect.Effect<() => void>
  readonly setDefaultPolicy: (policy: PermissionPolicy.Policy) => Effect.Effect<void>
  readonly setApprovalHandler: (handler: ApprovalHandler | undefined) => Effect.Effect<void>
  readonly evaluate: (request: SecurityCheckRequest) => Effect.Effect<SecurityCheckResult>
  readonly approve: (request: SecurityCheckRequest) => Effect.Effect<"allowed-once" | "rejected" | "cancelled">
  readonly auditLog: (limit?: number) => Effect.Effect<ReadonlyArray<AgentRuntime.AuditEntry>>
}

export class Service extends Context.Service<Service, Interface>()("@opencode/RuntimeSecurityGate") {}

export function make(initialPolicy: PermissionPolicy.Policy = PermissionPolicy.empty): Interface {
  let defaultPolicy = initialPolicy
  let approvalHandler: ApprovalHandler | undefined = undefined
  const guards: MonotonicGuard[] = [...builtinGuards]
  const audit: AgentRuntime.AuditEntry[] = []

  const record = (req: SecurityCheckRequest, result: SecurityCheckResult) => {
    const entry: AgentRuntime.AuditEntry = {
      id: `aud_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
      timestamp: Date.now(),
      runtimeID: req.runtimeID,
      sessionID: req.sessionID,
      agentID: req.agentID,
      taskID: req.taskID,
      action: req.action,
      resource: req.resource,
      decision: result.decision,
      reason: result.reason,
      guardID: result.guardID,
      source: result.source,
    }
    audit.unshift(entry)
    if (audit.length > MAX_AUDIT_ENTRIES) audit.length = MAX_AUDIT_ENTRIES
    return result
  }

  const runGuards = (req: SecurityCheckRequest): SecurityCheckResult | undefined => {
    for (const guard of guards) {
      const verdict = guard.evaluate(req)
      if (verdict.decision === "deny") {
        return {
          decision: "deny",
          reason: verdict.reason,
          guardID: guard.id,
          source: "guard",
        }
      }
    }
    return undefined
  }

  const evaluateSync = (req: SecurityCheckRequest): SecurityCheckResult => {
    const policy = req.policy ?? defaultPolicy
    const base = evaluateLeastPrivilege(policy, req.delegatedPermissions, req.action, req.resource)
    if (base.decision === "deny") {
      return record(req, {
        decision: "deny",
        reason: `Denied by ${base.source} for action "${req.action}" on "${req.resource}"`,
        source: base.source,
      })
    }
    // Monotonic guards always run and can downgrade allow/ask -> deny, never deny -> allow.
    const guardDenial = runGuards(req)
    if (guardDenial) return record(req, guardDenial)
    return record(req, {
      decision: base.decision,
      reason: base.decision === "ask" ? `Approval required for "${req.action}"` : undefined,
      source: base.source,
    })
  }

  return Service.of({
    registerGuard: (guard) =>
      Effect.sync(() => {
        guards.push(guard)
        return () => {
          const idx = guards.indexOf(guard)
          if (idx >= 0) guards.splice(idx, 1)
        }
      }),
    setDefaultPolicy: (policy) =>
      Effect.sync(() => {
        defaultPolicy = policy
      }),
    setApprovalHandler: (handler) =>
      Effect.sync(() => {
        approvalHandler = handler
      }),
    evaluate: (req) => Effect.sync(() => evaluateSync(req)),
    approve: (req) =>
      Effect.gen(function* () {
        const checked = evaluateSync(req)
        if (checked.decision === "deny") return "rejected" as const
        if (checked.decision === "allow") {
          const postGuard = runGuards(req)
          if (postGuard) {
            record(req, postGuard)
            return "rejected" as const
          }
          return "allowed-once" as const
        }
        // Fail closed when no approval handler is registered.
        if (!approvalHandler) {
          record(req, {
            decision: "deny",
            reason: "No approval handler available (fail-closed)",
            source: "approval",
          })
          return "rejected" as const
        }
        const outcome = yield* approvalHandler(req).pipe(Effect.orElseSucceed(() => "rejected" as const))
        if (outcome === "allowed-once") {
          // Monotonic guards run AFTER approval too — approval cannot bypass host boundaries.
          const postGuard = runGuards(req)
          if (postGuard) {
            record(req, postGuard)
            return "rejected" as const
          }
        }
        record(req, {
          decision: outcome === "allowed-once" ? "allow" : "deny",
          reason: `Approval outcome: ${outcome}`,
          source: "approval",
        })
        return outcome
      }),
    auditLog: (limit = 100) => Effect.sync(() => audit.slice(0, Math.max(0, limit))),
  })
}

export const layer = Layer.sync(Service, () => make())
export const node = makeGlobalNode({ service: Service, layer, deps: [] })
