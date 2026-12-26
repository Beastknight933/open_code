<!-- SPDX-License-Identifier: LicenseRef-MITNC-1.1 -->
<!-- Copyright (c) 2026 Zevrik Contributors / Beastknight933 -->

# Multi-Runtime Agent Orchestration

Zevrik's `TaskGraphOrchestrator` (`packages/core/src/orchestration/orchestrator.ts`) schedules tasks as a validated Directed Acyclic Graph (DAG) across any registered `AgentRuntime`.

## Capabilities

- **Graph validation**: Rejects duplicate task IDs, self-dependencies, unknown `blockedBy` references, and dependency cycles before executing any task.
- **Write-scope conflict guard**: Tasks declaring overlapping `writeScopes` are flagged with warnings and automatically serialized (`scope.conflict_serialized`) so parallel agents never race on the same files. Disjoint tasks run concurrently up to `maxConcurrency`.
- **Approval checkpoints**: Tasks marked `requiresApproval: true` pause on `RuntimeSecurityGate.approve()` before dispatch; rejection marks the task `cancelled` and cascades `blocked` to dependents.
- **Retry & failure cascading**: Per-task `maxAttempts` retries transient failures; terminal failures cascade `blocked` to dependents while preserving completed sibling outputs.
- **Cancellation propagation**: Aborting the orchestration `AbortSignal` cancels pending tasks and propagates to active runtime executions.
- **Least-privilege delegation**: Each task may narrow permissions via `delegatedPermissions`, which intersect with (never escalate above) the parent policy.
- **Monotonic task revisions & audit events**: Every lifecycle transition increments `revision` and appends a structured `OrchestrationEvent`.
