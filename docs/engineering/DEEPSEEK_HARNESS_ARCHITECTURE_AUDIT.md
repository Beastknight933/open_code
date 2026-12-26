<!-- SPDX-License-Identifier: LicenseRef-MITNC-1.1 -->
<!-- Copyright (c) 2026 Zevrik Contributors / Beastknight933 -->

# DeepSeek Harness Architecture Audit (Phase I)

**Upstream Repository**: `https://github.com/deepseek-ai/deepseek-harness.git`  
**Pinned Commit SHA**: `e018ed8b99eca2bef24dcd5299146e4e9ab002c4`  
**Commit Message**: `Merge pull request #11071 from deepseek-harness/worktree-release-vendor-0.4.0-alpha.1` (`2026-12-23T21:11:00+08:00`)  
**Version**: `0.4.0-alpha.1` (`cordis` vendor family `4.2.2-alpha.3`)  
**Top-Level License**: `MIT` (`Copyright (c) 2026 DeepSeek`)  
**Maturity**: Developer Preview — upstream explicitly warns: *"THERE WILL BE COMPATIBILITY-BREAKING CHANGES."*  
**Audit Date**: `2026-12-25`

> [!NOTE]
> All findings below come directly from reading DeepSeek Harness source code and manifests at commit `e018ed8b99eca2bef24dcd5299146e4e9ab002c4` (cloned separately into scratch storage outside Zevrik). No capabilities are inferred beyond what the source implements.

---

## 1. Runtime & Build Environment Requirements

| Dimension | DeepSeek Harness (`e018ed8b99`) | This Host / Zevrik Baseline | Compatibility Gap |
| :--- | :--- | :--- | :--- |
| JS Runtime | Node.js `^24.22.3 \|\| >=26.13.1` (`engines.node`) | Node.js `v22.21.0`, Bun `1.4.4` | **Blocked for live host boot on this machine** (Node 22 < 24.22.3) |
| Package Manager | `pnpm@11.28.5` | `bun@1.4.4` (`pnpm` not installed) | Separate workspace & lockfile required |
| Module Format | Pure ESM (`"type": "module"`), `.ts` local specifiers | ESM (`"type": "module"`), Bun/TS | Compatible conceptually, distinct resolvers |
| UI Stack | React `19.x` + Zustand + Lexical + CodeMirror | SolidJS `1.9.17` (Web/TUI) + Rust/WGPU Rune (Desktop) | Separate UI stacks; do not merge |
| Desktop Shell | Electron (`apps/desktop`, `desktop-host`) | Native Rust/WGPU Rune (`packages/desktop`) | Incompatible shells; Zevrik retains Rune |
| Native Addons | `@deepseek-ai/node-addon-system` (**BSD-3-Clause**), `koffi` (Win32 FFI), `sharp`, `node-pty` | Rust crates + `bun-pty` + `@lydell/node-pty` | Keep isolated in separate runtime |
| Python SDK | `python/` (`pydantic`, `hatchling`, `uv.lock`) | None | Optional future bridge |
| Repository Size | 26,368 files (incl. `packages/`, `vendor/`, `apps/`, `docs/`, `snapshots/`) | ~18,500+ tracked files | Full vendoring would double repo footprint |

---

## 2. High-Level Architecture Diagram

```mermaid
flowchart TB
  subgraph Boot["Profile & Bundle Composition (dsh CLI)"]
    Profile["Profile ($DSH_HOME/profiles/<name>)"]
    Bundles["Ordered Bundles (dsh-base, web-app, sdk-app, acp-app, ...)"]
    Patch["cordis.patch.yml (!!js expressions)"]
    Profile --> Bundles --> Patch
  end

  subgraph Cordis["Vendored Cordis Kernel (vendor/cordis, MIT)"]
    Context["Context (Service Proxy & Isolate Realms)"]
    Fiber["Fiber (PENDING/LOADING/ACTIVE/FAILED/UNLOADING/DISPOSED)"]
    Events["Events (emit / waterfall / parallel / serial / bail)"]
    Loader["Loader + Include + Group + HMR + Schemastery"]
    Context --> Fiber
    Context --> Events
    Loader --> Fiber
  end

  subgraph Core["Core Spine (packages/core/*)"]
    AgentReg["ctx.agents (AgentRegistry + AsyncLocalStorage initiator)"]
    Loop["ctx.agentLoop (ReactLoopAgent driver)"]
    Prompt["ctx.systemPrompt (section & tool-schema assembly)"]
    Tools["ctx.tools (ToolExecutionPipeline + monotonic guards)"]
    Session["ctx.sessions / ctx.sessionData (SessionEventMap v4)"]
    Proj["ctx.sessionProjections (pure event folds)"]
  end

  subgraph Seams["Capability Seams (packages/*)"]
    LLM["ctx.llm (LlmRuntime + adapters)"]
    Sandbox["ctx.sandbox (bwrap / landlock / seatbelt / windows-acl)"]
    Approval["ctx.approval (turn-enclosed asked/decided audit)"]
    Subagent["subagent/* (in-process, fork, dsh-sdk, codex, claude-code, acp)"]
    Team["agent-team (task DAG, writeScopes, CAS revisions)"]
    MCP["mcp-manager / mcp-client / mcp-resources"]
    Skills["skill / skill-filesystem / tool-skill"]
    Ext["cordis-host-runner (node:vm trusted-code facade)"]
  end

  subgraph Transports["External Transports & Clients"]
    SDK["dsh-sdk-jsonrpc-server / dsh-sdk-client (stdio JSON-RPC)"]
    API["packages/api (Typert RPC gateway + Web BFF)"]
    ACP["packages/acp (Agent Client Protocol)"]
    Web["apps/web & apps/desktop (React + Electron)"]
  end

  Patch --> Loader
  Core --> Cordis
  Seams --> Core
  Transports --> Core
```

---

## 3. Major Subsystems & Exact Source Boundaries

### 3.1 Cordis Kernel & Lifecycle (`vendor/cordis/src/`)

- **`Fiber` (`vendor/cordis/src/fiber.ts`)**: State machine with `FiberState` (`PENDING`, `LOADING`, `ACTIVE`, `FAILED`, `DISPOSED`, `UNLOADING`). Tracks `uid`, `config` (raw input), `_effectiveConfig`, `inject` (dependency map), `provisions`, `_disposables` (`DisposableList`), and `inertia` (in-flight load/unload promise).
- **Config Validation (`resolveConfig`)**: Runs synchronous Standard Schema validation (`runtime.Config['~standard'].validate(config)`), throwing `ValidationError` on issues; async schema validation is explicitly unsupported (`TODO: async validation`).
- **Reversible Effects (`ctx.effect()`, `P2` patch)**: Effect owner-list wrapper is registered before setup runs so reentrant unloads await setup and collected disposers. Effect creation while `UNLOADING` is rejected. Teardown notifications (`internal/plugin`) contain observer errors individually.
- **Services (`vendor/cordis/src/service.ts`)**: Abstract `Service<T>` subclass calls `super(ctx, name)`, normalizes `.` → `:` keys (`P19` compatibility patch), registers via `ctx.reflect.provide()`, and auto-unregisters on fiber unload. Supports `Service.init`, `Service.check`, `Service.invoke`, and intercept metadata merging (`[Service.mergeIntercept]`, `[Service.resolveIntercept]`).
- **Event Dispatch (`vendor/cordis/src/events.ts`, `U4`/`U6`)**: Five typed dispatch modes via TypeScript declaration merging: `emit` (sync, error-aggregating), `waterfall` (around-middleware requiring `next()`), `parallel` (async fan-out), `serial` (async ordered), and `bail` (first non-nullish stops).
- **Dynamic Composition (`vendor/loader/`, `vendor/include/`, `vendor/hmr/`)**: YAML configs with `!!js` expression tags evaluated lazily against injected plugin contexts; volatile config fields (`P8`) update live references without remounting the fiber.
- **Application Launch Constraint**: Only `dsh --profile <name>` launches supported Node apps (`scripts/verify-application-entrypoints.ts` forbids direct bypass bins).

### 3.2 Agent Runtime & Turn/Step Loop (`packages/core/agent/`, `packages/core/agent-loop/`)

- **`AgentRegistry` (`packages/core/agent/src/index.ts`)**: Tracks live `AgentEntry` records keyed by branded `SessionId`, delegates creation/resume/fork to a single registered `AgentFactory` (`setFactory`), tracks process-local causal attribution via `AsyncLocalStorage`, registers `typert` lookups, and installs archive admission checks (`turn` activity).
- **`ReactLoopAgent` (`packages/core/agent-loop/src/agent.ts`)**:
  - Phases: `idle` | `maintenance` | `running`.
  - Input channels: `followup()` → `next-turn` (wakes), `steer()` → `next-step` (wakes), `inject()` → `next-step` (no wake).
  - Durable inbox projection: `agent/inbox/spliced` events mutate `next-turn` / `next-step` queues; claimed work is recorded before step execution.
  - Exact turn flow: `turn/start` → claim input → capture `ToolStep` → `system-prompt/assemble` → `agent/pre-step` waterfall (`reject | enter`) → `step/start` → `agent/request` (deprecated) → `llm.prepareCall()` → commit `system/message`, `user/message`, `request/header`, `request/context` → `llm/stream` waterfall → `agent/assistant-stream` (transient live chunks) → `agent/request-finish` (`keep | retry`) → commit `assistant/message` or `assistant/attempt` → tool batch → `step/end` → `agent/turn-stopping` (serial) → `turn/end`.
  - **Core invariant**: *"Model-visible ⟺ logged."* Requests are derived and deep-frozen from the session log.
  - **Important distinction**: In DSH, a `turn` spans zero or more `step`s (`turn/start`..`turn/end`), matching OpenCode/Zevrik's reserved vocabulary.

### 3.3 Tool Registration & Execution Pipeline (`packages/core/tools/src/pipeline.ts`)

- Captures a per-step `ToolStep` so tool visibility stays stable across retries.
- Execution stages:
  1. `tool/call` logged durably before dispatch.
  2. Arguments snapshotted (`snapshotJsonValue`) and deep-frozen; non-JSON args fail immediately.
  3. `executionMode()` classifies calls fail-closed (`parallel` only when `isConcurrencySafe(args) === true`, else `exclusive`).
  4. `tools/pre-execute` waterfall (policy, permission, sandbox wrapping).
  5. `ctx.approval` one-shot prompt when `pre-execute` returns `ask` (missing/throwing/unanswerable answerer fails closed to `unavailable`/`denied`).
  6. **Monotonic guards**: registered deny-or-abstain guards run *after* approval and *cannot* be bypassed or reordered to re-allow a denied call.
  7. `tools/execute` waterfall (timeout, retry, metrics around dispatch).
  8. Tool body executes; filesystem mutations gate through `fs/write-intent` / `fs/edit-intent`.
  9. `projectContent` → `tools/post-execute` waterfall → lossless JSON snapshot normalization → `finalizeContent` → `tools/result` sync notification → `tool/result` logged.
  10. `additionalContexts` flushed FIFO after the batch settles.

### 3.4 Session Persistence & Format (`packages/core/session/`, `packages/session/`)

- Monotonic integer format: **`SESSION_FORMAT_VERSION = 4`**.
- Branded IDs: `SessionId`, `SessionSeq`, `SessionLogOffset`.
- Storage backends: JSONL (`session.vN.jsonl[.zstd]`, append-only with immutable historical generations and adjacent `vN -> vN+1` migrations) and SQLite (`session-persistence-sqlite`).
- Core events: `turn/start`, `turn/end`, `step/start`, `step/end`, `system/message`, `user/message`, `assistant/message` (embeds compact timed stream), `assistant/attempt` (failed/retried/cancelled attempts), `tool/call`, `tool/result`, `request/header`, `request/context`, `agent/inbox/spliced`, `model/selection`, `approval/asked`, `approval/decided`, `approval/policy`, `team/mode`, `team/task`.
- Unknown future event handling uses explicit `ignorable: true` on the envelope.
- `SessionProjection` registry (`ctx.sessionProjections`) owns pure event folds (`inbox`, `modelSelection`, `turnBoundary`, `approvalState`, `agentTeam`).

### 3.5 LLM & Provider Layer (`packages/llm/llm/src/`)

- `LlmRuntime` (`ctx.llm`) with waterfall `llm/stream`, `prepareCall()`, `fitOutputCap()`, `LlmError` (structured `LlmFailure` codes: `AUTH`, `RATE_LIMIT`, `NO_ADAPTER`, `IMAGE_OFFLOAD_REQUIRED`, etc.).
- Provider adapters: `llm-deepseek`, `llm-deepseek-account`, `llm-deepseek-api-key`, `llm-pi-ai` (broad multi-provider catalog via `@earendil-works/pi-ai`), `llm-retry`, `llm-replay`, `token-meter`, `auxiliary-model`.
- Disjoint token accounting: `inputTokens` is *uncached* input only; `cacheReadTokens` and `cacheWriteTokens` are reported separately (adapters subtracting provider prompt totals when needed).
- Rich modalities: `text`, `reasoning`, `image` (attachment refs + offload placeholders), `file` (handle text projection), `tool-call`, `tool-addition`, `tool-removal`.

### 3.6 Security, Approval & Sandboxing

| Subsystem | Source | Actual Mechanism | Honest Limitation |
| :--- | :--- | :--- | :--- |
| `dsh-user-approval` | `packages/interaction/user-approval/src/index.ts` | Policies `ask` (default) / `never`; fail-closed (`unavailable` if no answerer); turn-enclosed durable `approval/asked` + `approval/decided` audit pair; one-shot `allowed-once` grants only | Requires open turn; no persistent "allow always" inside the core seam itself |
| `dsh-sandbox` | `packages/sandbox/sandbox/src/index.ts` | Per-call argv wrapper: `read-only`, `workspace-write`, `danger-full-access`; fail-closed (`SANDBOX_UNAVAILABLE`); backend-specific `denialSignatures` & `runnerFailureRules` | Shares host kernel/filesystem; network & process visibility explicitly outside vocabulary |
| `dsh-sandbox-windows-acl` | `packages/sandbox/sandbox-windows-acl/src/index.ts` | Low integrity token + distinct workspace & private temp write SIDs via Win32 FFI (`koffi`), kill-on-close Job object | Reads, networking, and console stay shared; ignores `additionalWritableRoots` for Windows processes; standing workspace ACEs persist |
| `dsh-cordis-host-runner` | `packages/extensions/cordis-host-runner/src/sandbox.ts` | `node:vm` context with trapped `require`, `setTimeout`, `setInterval`, `setImmediate`, `fetch`, dual-realm `instanceof`, sync `vmTimeoutMs` | **EXPLICITLY NOT A SECURITY BOUNDARY**: README states *"The sandbox isolates globals but is not a security boundary... Host-realm helpers make this unsuitable for isolating untrusted code... Treat a dynamic package like bash access."* Async bodies escape `vmTimeoutMs`. |
| Top-level `SAFETY.md` | `SAFETY.md` | Experimental, **not security-audited** | Cannot be sole security control for untrusted workloads |

### 3.7 Subagents & Agent Teams (`packages/subagent/`, `packages/team/`)

- **`SubagentProvider` (`packages/subagent/subagent/src/types.ts`)**: Capability flags (`agentOptions`, `agentPreset`, `depthLimit`), `SubagentActivation`, `SubagentRun`, `SubagentResult`, stop reasons (`completed`, `aborted`, `error`, `max-tokens`, `refusal`).
- Backends shipped: `subagent-spawn-in-process`, `subagent-fork-in-process`, **`subagent-dsh-sdk`** (spawns isolated `dsh --profile sdk` with `scrubbedParentEnv()`), `subagent-claude-code`, `subagent-codex`, `subagent-acp`.
- **`dsh-agent-team` (`packages/team/agent-team/src/types.ts`)**: Implicit team rooted at Lead `SessionId`; durable `team/task` snapshots with monotonic `revision` (compare-and-set updates), `blockedBy` DAG edges, `writeScopes` + `writeScopeWarnings`, `ready` computation, `maxTasks` limit. Actions: `claim`, `release`, `edit`, `set_dependencies`, `complete`, `reopen`, `reassign`, `delete`.

### 3.8 Out-of-Process SDK Protocol (`packages/sdk/protocol/`, `packages/sdk/client/`, `packages/sdk/server/`)

Exact newline-delimited JSON-RPC stdio wire contract (`serverInfo.name = "deepseek-harness-sdk-runtime"`):

- **Client → Server requests (`HarnessSdkRequestMap`)**:
  - `initialize` (`cwd`, `provider`, `model`, `reasoningEffort?`, `maxTokens?`, `approvalRequests?`, `capabilities?: { userQuestions?: boolean }`) → `{ serverInfo: { name, version } }`
  - `session/prompt` (`sessionId`, `contentBlocks`, `timeZone?`) → `{ messageId }`
  - `session/query` (`sessionId`, `contentBlocks`, `timeZone?`) → `{ kind: 'prompt', messageId } | { kind: 'command', execution }`
  - `session/resume` (`sessionId`, `permissionMode?`) → `{}`
  - `session/wait` (`sessionId`) → `{}`
  - `session/working-directory/get` (`sessionId`) → `{ cwd }`
  - `session/working-directory/set` (`sessionId`, `path`) → `{ cwd }`
  - `shutdown` (`undefined`) → `{}`
- **Server → Client notifications (`HarnessSdkNotificationMap`)**:
  - `session.event` (`{ sessionId, event }`)
  - `session.status` (`{ sessionId, status: 'idle' | 'running' }`)
  - `session.query.completed` (`{ sessionId, commandId, finalResponse, finishReason }`)
  - `subagent.started` (`{ parentSessionId, childSessionId }`)
  - `subagent.finished` (`{ provider, agentId, parentSessionId, childSessionId, status, stopReason, lastAssistantMessage? }`)
  - `user-question.cancelled` (`{ requestId, sessionId }`)
- **Server → Client bidirectional requests**:
  - `approval/request` (`{ sessionId, toolName, callId?, reason? }`) → `{ outcome: 'allowed-once' | 'rejected' | 'cancelled' }`
  - `user-question/ask` (`{ requestId, sessionId, questions }`) → `AskUserQuestionAnswer | { cancelled: true }`
- **CRITICAL verified protocol limitation (`packages/sdk/client/src/client.ts:185`)**:
  > *"There is no wire-level cancel: a timed-out request stays running server-side until the runtime is closed."*
  Shutdown follows the EOF → SIGTERM → SIGKILL ladder (`disposeRuntimeProcess`).

### 3.9 MCP, Skills & Extension Ecosystem

- `packages/mcp/`: `mcp-manager`, `mcp-client`, `mcp-resources`, `mcp-account` expose external MCP servers as native tools.
- `packages/skill/`: `skill`, `skill-filesystem`, `skill-office`, `tool-skill`.
- `packages/extensions/`: `cordis-host-runner` (inspection + VM dynamic runner), `cordis-client-runner`, `tool-cordis` (`cordis_inspect`), `ui-cordis`, `creation-recommendations`, `plugin-recommendations`.
- Note: **Persistent** DSH plugins install via `dsh plugin` into a profile using `pnpm`; `cordis-host-runner` dynamic definitions are process-local and vanish on restart.

### 3.10 Licensing & Vendored Attribution (`vendor/`, `native/`, `THIRD_PARTY_NOTICES.md`)

- Top-level DSH: **MIT** (`Copyright (c) 2026 DeepSeek`).
- All 18 vendored packages in `vendor/` and `vendor/im/` (`cordis`, `cosmokit`, `schemastery`, `loader`, `include`, `group`, `timer`, `hmr`, `logger-console`, `element`, `fetch-file`, `http`, Satori IM family): **MIT** (`Shigma`, upstream SHAs tracked in `vendor/README.md`).
- First-party native addon (`native/system`, `@deepseek-ai/node-addon-system` and platform packages): **BSD-3-Clause** (`Copyright (c) 2026, node-addon-landlock-run contributors`).
- Notable non-MIT runtime dependencies in DSH's tree (if ever distributed):
  - `@deepseek-ai/libreoffice-kit` family: **MPL-2.0**
  - `@anthropic-ai/claude-agent-sdk` platform payloads: **Proprietary (`SEE LICENSE IN LICENSE.md`)**
  - `@agentclientprotocol/sdk`, `@openai/codex`, `@playwright/mcp`, `chrome-devtools-mcp`, `pdfjs-dist`, `sharp`, `xlsx`, `@opentelemetry/*`: **Apache-2.0**
  - `tar`: **BlueOak-1.0.0**
  - Dev-only `eslint-plugin-sonarjs` (`LGPL-3.0-only`), `lightningcss` (`MPL-2.0`).

---

## 4. Integration Opportunities vs. Incompatible Assumptions

### Worth Adopting / Integrating
1. **Out-of-process SDK JSON-RPC protocol (`dsh --profile sdk`)** — clean, version-pinned IPC boundary with approval and user-question callbacks.
2. **Monotonic tool guards** — deny/abstain checks that run *after* approval and cannot be overridden to allow.
3. **Agent Team task DAG** — `blockedBy` dependencies, `writeScopes` conflict warnings, CAS revision numbers, ready-set scheduling.
4. **Fail-closed approval defaults** — missing/unanswerable answerer always yields denial, never implicit allow.
5. **Disjoint token usage accounting** — separate cached vs uncached input tokens.
6. **Cordis plugin hosting** — run native Cordis plugins inside DSH itself rather than lossily translating them to OpenCode plugins.

### Incompatible Assumptions (Must NOT Force Together)
1. **Cordis mutable DI + `!!js` YAML loader vs. Effect 4.1.0 typed service layers** — forcing both into one plugin kernel destroys Effect's type safety and breaks Cordis plugins.
2. **Node 24+/pnpm/React/Electron vs. Bun 1.4.4/SolidJS/Rust-Rune** — incompatible runtime, package manager, and UI stacks.
3. **JSONL append-only generation files vs. SQLite/Drizzle `session_v2`** — keep each runtime's native durable log, unified via Zevrik's session identity and event envelope.
4. **No wire-level cancel in DSH SDK protocol** — Zevrik's adapter must document and enforce cancellation by closing/recycling the child process (EOF → SIGTERM → SIGKILL) when aborting a live turn.
5. **`cordis-host-runner` `node:vm` is NOT a security sandbox** — Zevrik must never market Cordis dynamic plugins as sandboxed.
