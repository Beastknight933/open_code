// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Copyright (c) 2026 Zevrik Contributors / Beastknight933
// Task-graph DAG orchestrator inspired by DeepSeek Harness agent-team
// (blockedBy dependencies, writeScopes overlap warnings, monotonic CAS revisions),
// implemented natively in Zevrik over AgentRuntime and RuntimeSecurityGate.

export * as TaskGraphOrchestrator from "./orchestrator.js"

import path from "path"
import { Effect, Result } from "effect"
import { AgentRuntime } from "@opencode/schema/runtime"
import type { RuntimeRegistry } from "../runtime/registry.js"
import type { RuntimeSecurityGate } from "../runtime/security-gate.js"
import { RuntimeError } from "../runtime/types.js"

export interface OrchestratorDeps {
  readonly registry: RuntimeRegistry.Interface
  readonly securityGate: RuntimeSecurityGate.Interface
  readonly signal?: AbortSignal
  readonly onEvent?: (event: AgentRuntime.OrchestrationEvent) => void
}

interface MutableTask {
  readonly spec: AgentRuntime.OrchestrationTaskSpec
  status: AgentRuntime.TaskStatus
  revision: number
  attempt: number
  readonly runtimeID: AgentRuntime.ID
  sessionID?: string
  readonly writeScopes: string[]
  readonly writeScopeWarnings: string[]
  output?: string
  error?: string
  startedAt?: number
  completedAt?: number
}

function normalizeScope(scope: string): string {
  return path.posix.normalize(scope.replaceAll("\\", "/")).replace(/\/+$/, "")
}

/**
 * Returns true if two write scopes overlap (exact match, wildcard `*`, or ancestor/descendant directory prefix).
 */
export function scopesOverlap(aRaw: string, bRaw: string): boolean {
  const a = normalizeScope(aRaw)
  const b = normalizeScope(bRaw)
  if (!a || !b) return false
  if (a === "*" || b === "*" || a === "." || b === ".") return true
  if (a === b) return true
  const aBase = a.replace(/\/\*+$/, "")
  const bBase = b.replace(/\/\*+$/, "")
  if (aBase === bBase) return true
  return aBase.startsWith(`${bBase}/`) || bBase.startsWith(`${aBase}/`)
}

export function findWriteScopeConflicts(
  tasks: ReadonlyArray<{ readonly id: string; readonly writeScopes?: ReadonlyArray<string> }>,
): Map<string, string[]> {
  const warnings = new Map<string, string[]>()
  for (const task of tasks) warnings.set(task.id, [])

  for (let i = 0; i < tasks.length; i++) {
    const a = tasks[i]
    if (!a?.writeScopes?.length) continue
    for (let j = i + 1; j < tasks.length; j++) {
      const b = tasks[j]
      if (!b?.writeScopes?.length) continue
      const overlapping = a.writeScopes.some((sa) => b.writeScopes!.some((sb) => scopesOverlap(sa, sb)))
      if (overlapping) {
        warnings.get(a.id)!.push(`Overlaps writeScopes with task "${b.id}" (serialized)`)
        warnings.get(b.id)!.push(`Overlaps writeScopes with task "${a.id}" (serialized)`)
      }
    }
  }
  return warnings
}

/**
 * Validates DAG invariants: unique task IDs, all dependencies exist, and no cycles.
 */
export function validateTaskGraph(tasks: ReadonlyArray<AgentRuntime.OrchestrationTaskSpec>): string | undefined {
  const ids = new Set<string>()
  for (const task of tasks) {
    if (ids.has(task.id)) return `Duplicate task ID: "${task.id}"`
    ids.add(task.id)
  }
  for (const task of tasks) {
    for (const dep of task.blockedBy ?? []) {
      if (!ids.has(dep)) return `Task "${task.id}" references unknown dependency "${dep}"`
      if (dep === task.id) return `Task "${task.id}" cannot depend on itself`
    }
  }

  // DFS cycle detection
  const visiting = new Set<string>()
  const visited = new Set<string>()
  const byId = new Map(tasks.map((t) => [t.id, t]))

  const visit = (id: string): boolean => {
    if (visited.has(id)) return false
    if (visiting.has(id)) return true
    visiting.add(id)
    const node = byId.get(id)
    for (const dep of node?.blockedBy ?? []) {
      if (visit(dep)) return true
    }
    visiting.delete(id)
    visited.add(id)
    return false
  }

  for (const task of tasks) {
    if (visit(task.id)) return `Dependency cycle detected involving task "${task.id}"`
  }
  return undefined
}

function snapshotTask(task: MutableTask): AgentRuntime.OrchestrationTaskState {
  return {
    id: task.spec.id,
    title: task.spec.title,
    status: task.status,
    revision: task.revision,
    attempt: task.attempt,
    runtimeID: task.runtimeID,
    agentID: task.spec.agentID,
    sessionID: task.sessionID,
    blockedBy: [...(task.spec.blockedBy ?? [])],
    writeScopes: [...task.writeScopes],
    writeScopeWarnings: [...task.writeScopeWarnings],
    output: task.output,
    error: task.error,
    startedAt: task.startedAt,
    completedAt: task.completedAt,
  }
}

export const run = Effect.fn("TaskGraphOrchestrator.run")(function* (
  request: AgentRuntime.OrchestrationRequest,
  deps: OrchestratorDeps,
): Effect.fn.Return<AgentRuntime.OrchestrationResult, RuntimeError> {
  const startedAt = Date.now()
  const graphID = request.graphID ?? `orch_${startedAt}_${Math.random().toString(36).slice(2, 8)}`
  const maxConcurrency = Math.max(1, request.maxConcurrency ?? 4)
  const defaultRuntimeID = request.defaultRuntimeID ?? (yield* deps.registry.selectedID())

  const validationError = validateTaskGraph(request.tasks)
  if (validationError) {
    return yield* new RuntimeError({
      runtimeID: defaultRuntimeID,
      code: "unsupported",
      message: validationError,
    })
  }

  const events: AgentRuntime.OrchestrationEvent[] = []
  const emit = (
    type: AgentRuntime.OrchestrationEvent["type"],
    taskID?: string,
    runtimeID?: AgentRuntime.ID,
    detail?: string,
  ) => {
    const evt: AgentRuntime.OrchestrationEvent = {
      timestamp: Date.now(),
      type,
      taskID,
      runtimeID,
      detail,
    }
    events.push(evt)
    deps.onEvent?.(evt)
  }

  const scopeWarnings = findWriteScopeConflicts(request.tasks)
  const tasks = new Map<string, MutableTask>()
  for (const spec of request.tasks) {
    tasks.set(spec.id, {
      spec,
      status: "pending",
      revision: 1,
      attempt: 0,
      runtimeID: spec.runtimeID ?? defaultRuntimeID,
      writeScopes: [...(spec.writeScopes ?? [])],
      writeScopeWarnings: scopeWarnings.get(spec.id) ?? [],
    })
  }

  const transition = (task: MutableTask, nextStatus: AgentRuntime.TaskStatus) => {
    task.status = nextStatus
    task.revision += 1
  }

  const activeTasks = new Map<string, MutableTask>()
  emit("graph.started", undefined, defaultRuntimeID, `${tasks.size} tasks (maxConcurrency=${maxConcurrency})`)

  const conflictsWithRunning = (candidate: MutableTask): string | undefined => {
    if (candidate.writeScopes.length === 0) return undefined
    for (const [runningId, running] of activeTasks) {
      if (running.writeScopes.length === 0) continue
      const overlaps = candidate.writeScopes.some((a) => running.writeScopes.some((b) => scopesOverlap(a, b)))
      if (overlaps) return runningId
    }
    return undefined
  }

  const executeTask = (task: MutableTask) =>
    Effect.gen(function* () {
      const sessionID = `sess_${graphID}_${task.spec.id}`
      task.sessionID = sessionID

      if (task.spec.requiresApproval) {
        transition(task, "awaiting_approval")
        emit("task.awaiting_approval", task.spec.id, task.runtimeID, task.spec.title)
        const outcome = yield* deps.securityGate.approve({
          runtimeID: task.runtimeID,
          sessionID,
          agentID: task.spec.agentID,
          taskID: task.spec.id,
          action: "orchestrate.task",
          resource: task.spec.title,
          projectDir: request.projectDir,
          delegatedPermissions: task.spec.delegatedPermissions,
        })
        if (outcome !== "allowed-once") {
          transition(task, "cancelled")
          task.error = `Approval ${outcome}`
          task.completedAt = Date.now()
          emit("task.cancelled", task.spec.id, task.runtimeID, task.error)
          return
        }
      }

      const maxAttempts = Math.max(1, task.spec.maxAttempts ?? 1)
      task.startedAt = Date.now()
      transition(task, "running")
      emit("task.started", task.spec.id, task.runtimeID, task.spec.title)

      for (let attempt = 1; attempt <= maxAttempts; attempt++) {
        if (deps.signal?.aborted) {
          transition(task, "cancelled")
          task.error = "Orchestration cancelled"
          task.completedAt = Date.now()
          emit("task.cancelled", task.spec.id, task.runtimeID, task.error)
          return
        }
        task.attempt = attempt
        const res = yield* Effect.result(
          deps.registry.execute({
            sessionID,
            runtimeID: task.runtimeID,
            prompt: task.spec.prompt,
            cwd: request.projectDir,
            agentID: task.spec.agentID,
            taskID: task.spec.id,
            providerID: task.spec.providerID,
            modelID: task.spec.modelID,
            delegatedPermissions: task.spec.delegatedPermissions,
            signal: deps.signal,
          }),
        )

        if (Result.isSuccess(res)) {
          if (res.success.status === "cancelled") {
            transition(task, "cancelled")
            task.error = res.success.error ?? "Cancelled"
            task.completedAt = Date.now()
            emit("task.cancelled", task.spec.id, task.runtimeID, task.error)
            return
          }
          if (res.success.status === "failed") {
            if (attempt < maxAttempts) {
              emit("task.retry", task.spec.id, task.runtimeID, `Attempt ${attempt} failed: ${res.success.error ?? ""}`)
              continue
            }
            transition(task, "failed")
            task.error = res.success.error ?? "Task failed"
            task.completedAt = Date.now()
            emit("task.failed", task.spec.id, task.runtimeID, task.error)
            return
          }
          transition(task, "completed")
          task.output = res.success.output
          task.completedAt = Date.now()
          emit("task.completed", task.spec.id, task.runtimeID, `revision=${task.revision}`)
          return
        }

        if (attempt < maxAttempts && !deps.signal?.aborted) {
          emit("task.retry", task.spec.id, task.runtimeID, `Attempt ${attempt} error: ${res.failure.message}`)
          continue
        }
        transition(task, deps.signal?.aborted ? "cancelled" : "failed")
        task.error = res.failure.message
        task.completedAt = Date.now()
        emit(
          deps.signal?.aborted ? "task.cancelled" : "task.failed",
          task.spec.id,
          task.runtimeID,
          task.error,
        )
        return
      }
    })

  // Wave-based DAG scheduler respecting blockedBy, maxConcurrency, and disjoint writeScopes.
  while (true) {
    const pending = Array.from(tasks.values()).filter((t) => t.status === "pending" || t.status === "ready")
    if (pending.length === 0) break

    if (deps.signal?.aborted) {
      for (const task of pending) {
        transition(task, "cancelled")
        task.error = "Orchestration cancelled"
        task.completedAt = Date.now()
        emit("task.cancelled", task.spec.id, task.runtimeID, "Cancelled before dispatch")
      }
      break
    }

    // Cascade blocked/skipped for tasks whose dependencies failed or were cancelled/skipped.
    let progressed = false
    for (const task of pending) {
      const depsStates = (task.spec.blockedBy ?? []).map((depId) => tasks.get(depId)!.status)
      if (depsStates.some((s) => s === "failed" || s === "blocked" || s === "cancelled" || s === "skipped")) {
        transition(task, "blocked")
        task.error = "Blocked by unsuccessful dependency"
        task.completedAt = Date.now()
        emit("task.blocked", task.spec.id, task.runtimeID, task.error)
        progressed = true
        continue
      }
      if (depsStates.every((s) => s === "completed") && task.status === "pending") {
        transition(task, "ready")
        emit("task.ready", task.spec.id, task.runtimeID)
      }
    }

    const ready = Array.from(tasks.values()).filter((t) => t.status === "ready")
    const wave: MutableTask[] = []
    for (const task of ready) {
      if (wave.length >= maxConcurrency) break
      const conflict = conflictsWithRunning(task)
      if (conflict) {
        emit("scope.conflict_serialized", task.spec.id, task.runtimeID, `Waiting for "${conflict}"`)
        continue
      }
      activeTasks.set(task.spec.id, task)
      wave.push(task)
    }

    if (wave.length === 0) {
      if (progressed) continue
      // Safety exit — should not occur on validated acyclic graphs.
      break
    }

    yield* Effect.forEach(
      wave,
      (task) =>
        executeTask(task).pipe(
          Effect.ensuring(
            Effect.sync(() => {
              activeTasks.delete(task.spec.id)
            }),
          ),
        ),
      { concurrency: maxConcurrency },
    )
  }

  const snapshots = Array.from(tasks.values()).map(snapshotTask)
  const completedCount = snapshots.filter((t) => t.status === "completed").length
  const cancelledCount = snapshots.filter((t) => t.status === "cancelled").length
  const failedCount = snapshots.filter((t) => t.status === "failed" || t.status === "blocked").length

  const status: AgentRuntime.OrchestrationResult["status"] =
    completedCount === snapshots.length
      ? "completed"
      : deps.signal?.aborted && cancelledCount > 0 && failedCount === 0
        ? "cancelled"
        : completedCount > 0
          ? "partial"
          : cancelledCount > 0 && failedCount === 0
            ? "cancelled"
            : "failed"

  const completedAt = Date.now()
  emit(
    status === "cancelled" ? "graph.cancelled" : "graph.completed",
    undefined,
    defaultRuntimeID,
    `${completedCount}/${snapshots.length} completed`,
  )

  return {
    graphID,
    status,
    tasks: snapshots,
    events,
    startedAt,
    completedAt,
    summary: `Orchestration ${graphID} ${status}: ${completedCount}/${snapshots.length} completed, ${failedCount} failed/blocked, ${cancelledCount} cancelled.`,
  }
})
