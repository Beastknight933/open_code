<!-- SPDX-License-Identifier: LicenseRef-MITNC-1.1 -->
<!-- Copyright (c) 2026 Zevrik Contributors / Beastknight933 -->

# Zevrik × DeepSeek Harness Integration Design (Phase III)

**Status**: Approved Architecture Design (Stage A Complete)  
**Zevrik Baseline**: `nightly` @ `fcdba7c5d4640cf78e819695c60e429753fdd802`  
**DeepSeek Harness Reference**: `e018ed8b99eca2bef24dcd5299146e4e9ab002c4` (`v0.4.0-alpha.1`, MIT)  
**Feature Flag**: `multi_runtime` (in `packages/schema/src/config/flag.ts`)  
**HTTP API Prefix**: `/api/experimental/runtime/...` (`experimental.runtime.*` OpenAPI identifiers)  
**Date**: `2026-12-25`

---

## 1. Decision Matrix: Approaches A vs. B vs. C

| Criterion | A. External Runtime via Pinned SDK Protocol (`dsh --profile sdk` stdio JSON-RPC) | B. Vendored DSH Subsystem Inside Zevrik | C. Selective Native Adaptation into Zevrik Modules | **Selected: Hybrid A + Selective C** |
| :--- | :--- | :--- | :--- | :--- |
| **Architectural Coupling** | Low — narrow JSON-RPC wire boundary | Extreme — merges Effect 4.1.0 & Cordis 4.2.2 in one process | Very low — native Effect modules only | **Low** — clean wire seam + native Effect core |
| **Dependency Complexity** | Zero new npm deps in Zevrik monorepo; DSH owns its pnpm closure | Very high — 26k files, pnpm vs Bun, React 19 vs SolidJS, Node 24+ vs Bun 1.4.4 | Zero new deps | **Minimal** — zero added deps in Zevrik |
| **Runtime Performance** | Lazy subprocess spawn; small stdio framing overhead; zero cost when unused | Heavy boot/memory even if unused; dual runtime stacks loaded | Native Bun speed, zero IPC overhead | **Optimal** — native fast path untouched; DSH lazy-loaded |
| **Licensing & Attribution** | Clean MIT process boundary; zero DSH code mixed into MITNC files | Severe mixed-license risk (MIT + BSD-3-Clause + MPL-2.0 + proprietary Claude SDK) | Clean Zevrik-authored code (concepts attributed) | **Cleanest** — strict file-level license boundaries |
| **Update / Maintenance** | Bump pinned commit + check JSON-RPC protocol diff | Nightmare rebases on developer-preview breaking changes | Independent evolution | **High** — pinned protocol version with explicit capability handshake |
| **Cordis Plugin Compatibility** | **Native** — genuine Cordis plugins execute inside real DSH Cordis kernel | Native but fragile due to bundler conflicts | **None** — cannot run real Cordis plugins | **Native** for Cordis plugins; honest routing in CIR v2 |
| **Security & Isolation** | Process separation + scrubbed env + Zevrik-bridged `approval/request` | Shared host heap; `node:vm` is NOT a sandbox | Full Zevrik `PermissionPolicy` enforcement | **Strongest** — process boundary + host policy gate + monotonic guards |
| **Testing** | Contract-tested against real spawned stdio JSON-RPC child process | Very slow dual build/test pipeline | Fast Bun unit/integration tests | **Fast & rigorous** — real stdio process tests + native Effect tests |
| **Cross-Platform** | Win/macOS/Linux wherever Node 24+ & `dsh` are installed | High native-addon build risk on Windows | Identical to Zevrik | **Clean degradation** — reports `unavailable` with Node/DSH diagnostics |
| **Long-Term Maintainability** | High — replaceable runtime adapter | Low | High | **Highest** |

### Why Hybrid A + Selective C Wins
1. **Option B is rejected** because DeepSeek Harness explicitly requires Node `^24.22.3 || >=26.13.1`, pnpm `11.28.5`, React 19, Electron, and contains non-MIT runtime dependencies (`@deepseek-ai/libreoffice-kit` MPL-2.0, `@deepseek-ai/node-addon-system` BSD-3-Clause, `@anthropic-ai/claude-agent-sdk` proprietary). Merging 26,368 developer-preview files into Zevrik's Bun/Effect/Solid/Rune monorepo would destroy maintainability and licensing clarity.
2. **Pure Option C is insufficient** because re-implementing Cordis in Effect would not run real third-party Cordis plugins natively and would duplicate upstream engineering.
3. **Hybrid A + Selective C** gives Zevrik:
   - An **external, lazily spawned `DeepSeekCordisRuntime`** speaking the exact pinned DSH SDK stdio JSON-RPC protocol (`e018ed8b99eca2bef24dcd5299146e4e9ab002c4`), hosting real Cordis plugins in an isolated `$DSH_HOME` with zero pollution of Zevrik's Bun dependency tree.
   - **Native Zevrik Effect 4.1.0 modules** for the `AgentRuntime` abstraction, runtime registry, session/event envelope, capability-aware model router, monotonic tool/action security guards, and task-graph `AgentOrchestrator`.

> [!WARNING]
> **Host Environment Reality (Verified 2026-12-25)**: This machine runs Node `v22.21.0` and does not have `pnpm` installed. Live execution of the upstream `@deepseek-ai/dsh` binary is therefore **blocked on this host** until Node `>=24.22.3` (or `>=26.13.1`) and `@deepseek-ai/dsh` are installed. Our `DeepSeekCordisRuntime` must detect Node/binary availability cleanly, report `health.status = "unavailable"` with an actionable diagnostic (never crashing Zevrik!), and be verified end-to-end against a real spawned stdio child process speaking the exact DSH SDK JSON-RPC wire protocol.

---

## 2. Target Unified Architecture

```mermaid
flowchart TB
  subgraph Surfaces["Zevrik Unified Surfaces"]
    Desktop["Desktop (Rust/WGPU Rune)<br/>customization-center, workspace-folders,<br/>project-attachments + runtime-control"]
    Web["Web UI (Rune Web / HTTP Client)"]
    CLI["CLI (zevrik runtime / agent / session)"]
  end

  subgraph API["Experimental Control Plane (/api/experimental/runtime/*)"]
    Proto["packages/protocol/src/groups/runtime.ts"]
    Server["packages/server/src/handlers/runtime.ts"]
    Proto --> Server
  end

  subgraph Orch["Orchestration & Policy Plane (packages/core/src/orchestration + security)"]
    DAG["TaskGraphOrchestrator<br/>(blockedBy DAG, writeScopes conflict guard,<br/>CAS revisions, parallel disjoint waves)"]
    Router["ModelRouter<br/>(capability metadata over Model.Service)"]
    Guard["RuntimeSecurityGate<br/>(Zevrik PermissionPolicy + monotonic deny guards<br/>+ attribution + audit log + env scrub)"]
  end

  subgraph Runtime["Unified AgentRuntime Plane (packages/core/src/runtime)"]
    Reg["RuntimeRegistry (lazy init, health, failure isolation)"]
    Env["RuntimeEventEnvelope (canonical + rawEvent preserved)"]
    SessBridge["RuntimeSessionBridge (Session.ID <-> externalSessionId,<br/>switch-safety guard via session_v2.metadata)"]
    Native["ZevrikNativeRuntime<br/>(wraps Session / SessionExecution / SessionStore)"]
    DSH["DeepSeekCordisRuntime<br/>(pinned DSH SDK JSON-RPC stdio client<br/>e018ed8b99 / 0.4.0-alpha.1)"]
    Reg --> Native
    Reg --> DSH
  end

  subgraph Ext["Unified Extension Ecosystem (packages/core/src/extension)"]
    CIR["CIR v2 Schema (additive over v1:<br/>runtimeTarget, cordis metadata, capabilities)"]
    UECE["UECE Detectors & Adapters<br/>(OpenCode, Claude, Codex, Antigravity, Cursor, Cordis)"]
    CIR --> UECE
  end

  Surfaces --> API
  API --> Orch
  API --> Reg
  API --> Ext
  Orch --> Reg
  Orch --> Guard
  Orch --> Router
  DSH -->|"approval/request & tool attribution"| Guard
  DSH -->|"stdio JSON-RPC"| DSHProc["External dsh --profile sdk<br/>(Node >=24.22.3, isolated $DSH_HOME,<br/>native Cordis plugins)"]
  Native --> ZevrikCore["Existing Zevrik Core<br/>(SessionRunner, ToolRuntime, MultiRoot VFS, SQLite)"]
```

---

## 3. Core Subsystem Specifications

### 3.1 `AgentRuntime` Abstraction (`packages/schema/src/runtime.ts`, `packages/core/src/runtime/types.ts`)

Stable, minimal Effect interface — avoids unnecessary generic framework bloat:
- `id`: `"zevrik-native" | "deepseek-cordis"` (extensible branded `RuntimeID` string).
- `capabilities`: declarative `RuntimeCapabilities` (`streaming`, `toolCalling`, `multiStep`, `sessionRestore`, `wireCancellation`, `subagents`, `cordisPlugins`, `nativeSkills`, `mcpServers`, `approvalCallbacks`, `userQuestions`, `resourceAccounting`, `sandboxEnforcement`).
- Lifecycle: `initialize()`, `shutdown()`, `health()`.
- Session operations: `createSession(input)`, `restoreSession(input)`, `getSessionStatus(sessionID)`.
- Execution: `execute(input)` returning canonical `RuntimeExecutionResult` + emitting `RuntimeEventEnvelope` items to an optional bounded event sink / `Stream` with backpressure.
- Cancellation: `cancel(sessionID, reason)` — native uses Effect fiber interruption via `SessionExecution.interrupt`; `DeepSeekCordisRuntime` honestly reports `wireCancellation: false` and terminates/recycles the child process via EOF → SIGTERM → SIGKILL when cancelling an in-flight request.
- Permission & tool attribution: every callback carries `{ runtimeID, agentID, sessionID, callID, toolName, reason }` into `RuntimeSecurityGate`.
- Resource accounting: tracks wall time, token usage (preserving disjoint uncached vs cached counts when available), active sessions, and error counts.
- Failure isolation: runtime errors are returned as typed `RuntimeError` values; a crashed or unavailable `deepseek-cordis` subprocess never throws into or brings down `zevrik-native`.

### 3.2 `DeepSeekCordisRuntime` (`packages/core/src/runtime/deepseek-cordis.ts` + `dsh-protocol.ts`)

- Implements exact JSON-RPC newline-delimited stdio protocol from DSH `e018ed8b99eca2bef24dcd5299146e4e9ab002c4`:
  - `initialize`, `session/prompt`, `session/query`, `session/resume`, `session/wait`, `session/working-directory/get`, `session/working-directory/set`, `shutdown`.
  - Inbound requests: `approval/request` → bridged to `RuntimeSecurityGate` / `Permission.Service` (fail-closed: missing/declined/error → `"rejected"`); `user-question/ask` → bridged to Zevrik callback or `{ cancelled: true }` (never auto-approves).
  - Inbound notifications: `session.event`, `session.status`, `session.query.completed`, `subagent.started`, `subagent.finished`, `user-question.cancelled` → wrapped into `RuntimeEventEnvelope` with original `rawEvent` intact!
- **Environment scrubbing**: strips ambient secrets by default (`API_KEY`, `TOKEN`, `SECRET`, `PASSWORD`, `CREDENTIAL`, `AUTH` unless explicitly forwarded via config allowlist), matching DSH's `scrubbedParentEnv()` discipline.
- **Lazy initialization**: no subprocess spawns at Zevrik boot. Only spawns when a session explicitly targets `deepseek-cordis` (or health probe is explicitly requested with `probe: false` checking binary + Node version without spawning).
- **Bounded stderr tail** (400 lines) for diagnostics, redacted through Zevrik hygiene rules before surfacing.
- **Graceful teardown ladder**: protocol `shutdown` (bounded timeout) → stdin EOF grace → `SIGTERM` → `SIGKILL`.
- **Node version check**: parses `node -v` (or configured runtime executable) against `^24.22.3 || >=26.13.1`, returning explicit `unavailable` reason if incompatible.

### 3.3 Unified Session Identity & Event Envelope (`packages/core/src/runtime/session-bridge.ts`)

- Canonical session ID remains Zevrik's `Session.ID` (`session_v2`).
- Runtime binding stored in `session_v2.metadata.runtime`:
  ```ts
  {
    runtimeID: "zevrik-native" | "deepseek-cordis",
    externalSessionID?: string,
    pinnedUpstreamCommit?: string, // "e018ed8b99eca2bef24dcd5299146e4e9ab002c4"
    switchedFrom?: string,
    boundAt: number,
  }
  ```
- **No silent corruption on runtime switch**: `assertSwitchSafe()` rejects switching a session with existing incompatible runtime binding unless `allowFork` or explicit override is specified.
- **Event Envelope (`RuntimeEventEnvelope`)**: `{ id, runtimeID, sessionID, externalSessionID?, agentID?, taskID?, timestamp, kind, summary?, rawEvent? }` — preserves original DSH `SessionEvent` / native events verbatim inside `rawEvent`.
- **Memory isolation**: project context stays scoped per `Project.ID` / `directory`; cross-project access is blocked; DSH `$DSH_HOME` is isolated per config/profile.

### 3.4 Multi-Runtime Task-Graph Orchestrator (`packages/core/src/orchestration/orchestrator.ts`)

Inspired by DSH `agent-team` task DAG (`blockedBy`, `writeScopes`, CAS `revision`) and built natively in Effect 4.1.0:
- Task node: `{ id, title, description, agentID?, runtimeID?, modelRef?, blockedBy[], writeScopes[], requiresApproval?, status, revision, attempt, result?, error?, parentTaskID? }`.
- Validates graph invariants before execution: no missing dependencies, no duplicate IDs, cycle detection (topological validation).
- **Conflict-safe parallelism**: detects overlapping `writeScopes` (normalized POSIX/Windows path prefix/glob containment). Tasks with disjoint `writeScopes` whose `blockedBy` dependencies are all `completed` execute concurrently up to `maxConcurrency`; overlapping tasks are serialized (never silently racing on the same files!).
- **Approval checkpoints**: tasks marked `requiresApproval: true` pause through `RuntimeSecurityGate` before dispatch; rejection cancels the task and marks dependents `skipped`.
- **Cancellation propagation**: `AbortSignal` / cancel call stops active tasks and prevents scheduling pending dependents.
- **Failure recovery**: configurable per-task retry limit; terminal failure cascades `blocked` to dependents while preserving completed sibling results for aggregation.
- **Auditable execution graph**: records timestamped graph events (`task.queued`, `task.started`, `task.approval_required`, `task.completed`, `task.failed`, `task.cancelled`, `task.skipped`) and produces a structured summary.
- **Least-privilege delegation**: each task carries an explicit `delegatedPermissions` ruleset intersected with the caller's policy (never escalating beyond parent permissions).

### 3.5 Unified Security & Policy Enforcement (`packages/core/src/runtime/security-gate.ts`)

1. Evaluates Zevrik's existing `PermissionPolicy` (`deny > ask > allow`) on every tool/action request from **both** runtimes.
2. Adds **monotonic deny guards** (DSH-inspired): guards registered by host policy run *after* permission evaluation and approval callbacks; a guard can only `deny` or `abstain`, never convert `deny` → `allow`.
3. Enforces **project boundary path checks** via `ExtensionSecurity.isContainedWithin` / traversal checks on filesystem/writeScope targets.
4. Maintains a **bounded append-only in-memory audit ring** (plus structured `Effect.log` events) attributing every decision to `{ runtimeID, sessionID, agentID, taskID, action, resource, decision, guardID?, timestamp }`.
5. **Honest limitations**:
   - Cordis dynamic plugins in DSH `cordis-host-runner` run in `node:vm`, which is **NOT** a security boundary.
   - Zevrik `PluginAdapter` does not provide a VM/worker sandbox host.
   - `ExtensionSecurity` is pattern-based, not a full JS/TS AST parser.
   - No prompt-text instructions are ever treated as a security boundary.

### 3.6 Plugin & Extension Ecosystem — CIR v2 (`packages/schema/src/extension.ts`, `packages/core/src/extension/`)

Additive, backwards-compatible extension of `Extension.CIR`:
- `Platform` adds `"deepseek-harness"` and `"cordis"`.
- `ExecutionMode` adds `"runtime-host"` (honest mode for plugins executed inside an external runtime like Cordis rather than shimmed into OpenCode!).
- Optional additive CIR v2 fields (existing v1 JSON records remain 100% valid):
  - `schemaVersion?: 1 | 2`
  - `targetRuntime?: "zevrik-native" | "deepseek-cordis"`
  - `runtimeRequirements?: { runtimeID, minVersion?, nodeRange?, pinnedCommit?, hostCapabilities? }`
  - `cordisMetadata?: { inject?, provides?, bundlePatch?, pluginKind? }`
- `ExtensionDetector`: detects Cordis / DSH plugin packages (`@deepseek-ai/cordis` dep, `dsh.profile` / `dsh.bundle` manifest field, `cordis.yml` / `cordis.patch.yml`).
- `PluginAdapter`: **refuses** to falsely emit an OpenCode compatibility shim for a Cordis plugin; instead flags `shimRequired: false`, `targetRuntime: "deepseek-cordis"`, `executionMode: "runtime-host"`, and preserves `cordisMetadata` + `unsupportedFeatures`.
- `AdapterGenerator`: recognizes Cordis capability gaps honestly (never invents fake implementations).
- Security fix included while touching `plugin/adapter.ts`: escape `${id}` in `generateGenericShim` log message via `JSON.stringify`.

### 3.7 Model & Provider Capability Routing (`packages/core/src/runtime/model-router.ts`)

- Operates over Zevrik's existing `Model.Info` / provider registry metadata (zero duplicate provider catalog).
- Supports explicit criteria: `requiresTools`, `minContextWindow`, `requiresStreaming`, `preferredProvider`, `maxCostPerMillionInput`, `runtimeID`, `availableModelRefs`.
- Deterministic scoring with transparent `reasons[]` explaining why a model was selected or rejected (never hardcoded provider names in the orchestrator).

### 3.8 Control Plane, CLI, Web & Desktop

- **Feature Flag**: `multi_runtime` in `packages/schema/src/config/flag.ts` (defaults on in local/dev, off in releases per `AGENTS.md`).
- **HTTP API (`packages/protocol/src/groups/runtime.ts`, `packages/server/src/handlers/runtime.ts`)**:
  - `GET /api/experimental/runtime` (`experimental.runtime.list`)
  - `GET /api/experimental/runtime/status` (`experimental.runtime.status`)
  - `POST /api/experimental/runtime/select` (`experimental.runtime.select`)
  - `GET /api/experimental/runtime/agents` (`experimental.runtime.agents`)
  - `POST /api/experimental/runtime/run` (`experimental.runtime.run`)
  - `POST /api/experimental/runtime/orchestrate` (`experimental.runtime.orchestrate`)
  - `GET /api/experimental/runtime/audit` (`experimental.runtime.audit`)
  - `GET /api/experimental/runtime/session/:sessionID` (`experimental.runtime.sessionInspect`)
  - Regenerate clients via `cd packages/client && bun run generate`.
- **CLI (`packages/cli`)**: add `zevrik runtime {list,status,select}`, `zevrik agent {list,run}`, and `zevrik session inspect` following existing `Spec.make` conventions.
- **Desktop (Rust/Rune) & Web**: add a clean Lane A plugin `packages/desktop/plugins/runtime-hub/` consuming `/api/experimental/runtime/*` (which also works on Rune Web!), preserving `customization-center`, `workspace-folders`, and `project-attachments` untouched.

---

## 4. Staged Implementation Roadmap

| Stage | Scope | Verification Gate |
| :--- | :--- | :--- |
| **A** | Reconnaissance audits + this design (docs only) | Reviewable commit on `nightly` |
| **B + C** | Feature flag, `packages/schema/src/runtime.ts`, `AgentRuntime`, `RuntimeRegistry`, `ZevrikNativeRuntime`, `DeepSeekCordisRuntime` (pinned JSON-RPC stdio client), `RuntimeSessionBridge`, `RuntimeEventEnvelope`, `ModelRouter` | Real spawned stdio JSON-RPC child process test + native runtime unit tests |
| **D** | CIR v2 additive schema, Cordis/DSH detector, honest `PluginAdapter` routing, `AdapterGenerator` Cordis awareness, `generateGenericShim` escape fix | Existing extension tests + new Cordis CIR v2 tests |
| **E** | `TaskGraphOrchestrator` (DAG, `writeScopes` conflict guard, CAS revisions, parallel disjoint waves, approval checkpoints, cancellation, recovery) | Real multi-task DAG execution + conflict + failure/cancel tests |
| **F** | `RuntimeSecurityGate` (Zevrik `PermissionPolicy` + monotonic deny guards + least-privilege delegation + audit ring + path checks + env scrubbing) | Path traversal, deny-override prevention, privilege escalation, secret scrubbing tests |
| **G** | Experimental HTTP API + handler + client/CLI-RS codegen + CLI commands (`runtime`, `agent`, `session inspect`) + Rune Desktop plugin (`runtime-hub`) | Protocol experimental-identifier test + CLI check + `guardrails.ps1` |
| **H** | Benchmarks (overhead, startup, lazy init, DAG throughput), full regression checks, public architecture/user docs, licensing/provenance updates, final report | `bun run check`, `packages/core` tests, `guardrails.ps1`, `cargo check`, reproducible benchmarks |

---

## 5. Risks & Mitigations

| Risk | Mitigation |
| :--- | :--- |
| Upstream DSH breaking changes (developer preview) | Pin exact commit `e018ed8b99eca2bef24dcd5299146e4e9ab002c4`; keep wire protocol isolated inside `dsh-protocol.ts` |
| Host lacks Node `>=24.22.3` / `dsh` binary | Honest `unavailable` health status with install diagnostic; zero impact on `zevrik-native` |
| DSH SDK lacks wire-level cancel | Explicit `wireCancellation: false` capability flag; abort uses EOF → SIGTERM → SIGKILL ladder |
| Mixed-license contamination | Zero DSH source files copied into Zevrik; `THIRD_PARTY_NOTICES.md` + `docs/LICENSING_PROVENANCE_MATRIX.md` updated cleanly |
| Security escape via second runtime | Mandatory `RuntimeSecurityGate` on all DSH `approval/request` callbacks; fail-closed defaults; monotonic deny guards |
| Parallel agents corrupting same files | `writeScopes` overlap detection serializes conflicting tasks automatically |
| Session corruption on runtime switch | `RuntimeSessionBridge.assertSwitchSafe()` blocks unsafe runtime switches |
