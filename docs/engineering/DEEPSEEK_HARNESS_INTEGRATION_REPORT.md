<!-- SPDX-License-Identifier: LicenseRef-MITNC-1.1 -->
<!-- Copyright (c) 2026 Zevrik Contributors / Beastknight933 -->

# DeepSeek Harness Integration Report — Zevrik

**Branch**: `nightly`  
**Protected Branch**: `main` (`54e04b39f0`, untouched)  
**Pre-Integration Checkpoint**: `backup-pre-deepseek-harness` (`fcdba7c5d4640cf78e819695c60e4e9ab002c4`)  
**DeepSeek Harness Reference**: `https://github.com/deepseek-ai/deepseek-harness.git` @ `e018ed8b99eca2bef24dcd5299146e4e9ab002c4` (`0.4.0-alpha.1`, MIT)  
**Date**: `2026-12-25`  
**Integration Architecture**: Hybrid Option A (out-of-process pinned JSON-RPC stdio runtime adapter) + Selective Option C (native Effect `4.1.0` runtime spine, monotonic guards, DAG orchestrator, CIR v2)

---

## 1. Stage-by-Stage Delivery Summary

| Stage | Commit / Status | Summary |
| :--- | :--- | :--- |
| **A — Reconnaissance & Design** | `c8d7557ec1` | Audited DeepSeek Harness (`e018ed8b99`) & Zevrik (`fcdba7c5d4`) from source; evaluated Options A/B/C; selected Hybrid A + Selective C |
| **B–F — Core Runtime, Adapter, CIR v2, Orchestrator & Security** | `95e36dad78` + `runtime.test.ts` fix | Implemented `AgentRuntime` schema & `multi_runtime` flag, `DshProtocol`, `RuntimeSecurityGate`, `RuntimeSessionBridge`, `ModelRouter`, `ZevrikNativeRuntime`, `DeepSeekCordisRuntime`, `RuntimeRegistry`, `TaskGraphOrchestrator`, and additive CIR v2 Cordis/DSH detection & honest routing |
| **G — Control Plane, SDK Codegen, CLI & Desktop** | Committed on `nightly` | Added `/api/experimental/runtime/*` (8 endpoints), regenerated OpenAPI + `@opencode/client` + `packages/cli-rs` (`242` endpoints, `27` flags), added `zevrik runtime/agent/session inspect` CLI commands, and added `runtime-hub` Rune Desktop Lane A plugin (`prebaked` native `22/22`, web `16/16`) |
| **H — Verification, Benchmarks, Docs & Licensing** | Committed on `nightly` | `bun run check` (`35/35` tasks), `packages/core` suites (`93/93`), `packages/protocol` experimental identifier invariant (`1/1`), `packages/desktop` `guardrails.ps1` (`14/14`), reproducible benchmarks, MIT + MITNC-1.1 provenance updates, 8 public docs + this report |

---

## 2. Reproducible Benchmarks (Measured on Windows x64, Bun `1.4.4`)

Measured using `packages/core` modules directly (zero mocked globals; `DeepSeekCordisRuntime` executed against the protocol-conformant real stdio JSON-RPC child process fixture `packages/core/test/runtime/dsh-stdio-fixture.mjs`):

| Measurement | Result | Notes |
| :--- | ---: | :--- |
| `RuntimeSecurityGate.evaluate` (5,000 calls) | `45.43 ms` (`9.09 µs`/eval) | Policy + least-privilege + monotonic guards + path boundary + audit entry |
| `ModelRouter.selectModel` (50 candidates × 5,000 calls) | `21.29 ms` (`4.26 µs`/call) | Deterministic capability scoring, zero hardcoded providers |
| `DshProtocol.scrubRuntimeEnv` (5,000 calls) | `4.14 ms` (`0.83 µs`/call) | Strips ambient secrets, keeps OS baseline + allowlist |
| `ZevrikNativeRuntime` lazy init + health | `1.65 ms` | `health.status = "ready"` |
| `DeepSeekCordisRuntime` lazy health probe (binary absent) | `4.78 ms` | `health.status = "unavailable"`, zero subprocess spawn |
| `DeepSeekCordisRuntime` cold spawn + `initialize` (fixture) | `48.35 ms` | Real stdio JSON-RPC spawn & `serverInfo.name` verification |
| `DeepSeekCordisRuntime` first turn (fixture w/ 20 ms work) | `23.60 ms` | ~3.6 ms framing/event overhead |
| `DeepSeekCordisRuntime` warm turn avg (10 turns w/ 20 ms work) | `21.75 ms` | ~1.75 ms framing/event overhead |

> **Note**: System `node -v` is `v22.21.0` (fails DSH's `^24.22.3 || >=26.13.1` engine requirement). Bun `1.4.4` reports `process.version = v26.3.0`. Benchmarks against the upstream `@deepseek-ai/dsh` binary are **not** claimed.

---

## 3. Verification Matrix

| Check / Suite | Result |
| :--- | :--- |
| `bun run check` (repo root: `lint` + `typecheck`, 35 tasks) | **PASS — 35/35 successful (`22.904 s`, 24 cached)** |
| `packages/core` custom/runtime/workspace-manager/integration suites | **PASS — 93 pass, 0 fail, 574 `expect()` across 15 files (`2.73 s`)** |
| `packages/core` `test/runtime/runtime.test.ts` (post-fix) | **PASS — 11 pass, 0 fail, 77 `expect()` (`961 ms`)** |
| `packages/protocol` `test/experimental-identifiers.test.ts` | **PASS — 1 pass, 0 fail (`488 ms`)** |
| `packages/protocol` `bun run generate` + `packages/client` `bun run generate` | **PASS — 242 endpoints, 1,379 items, 27 flags, 106 plugin defs** |
| `packages/desktop` `pwsh -File scripts/guardrails.ps1` | **PASS — 14/14 passed (`1.0 s`; native 22/22, web 16/16)** |

---

## 4. Honest Status Classification

### Fully Implemented
- Unified `AgentRuntime` schema (`packages/schema/src/runtime.ts`) & `multi_runtime` feature flag.
- `DshProtocol` wire definitions, framing, Node semver check (`^24.22.3 || >=26.13.1`), and env scrubbing.
- `RuntimeSecurityGate`: Zevrik `PermissionPolicy` integration, least-privilege delegation intersection, monotonic deny guards (cannot be bypassed by approval), fail-closed approvals, bounded attribution audit ring.
- `RuntimeSessionBridge`: metadata binding (`session_v2.metadata.runtime`) + `assertSwitchSafe()` guard.
- `ModelRouter`: capability-aware deterministic selection over candidate metadata (no hardcoded providers).
- `RuntimeRegistry`: lazy initialization, runtime selection, failure isolation, health reporting, session inspection.
- `TaskGraphOrchestrator`: validated DAG, cycle/duplicate/missing-dep checks, `writeScopes` conflict detection & automatic serialization, parallel disjoint waves, CAS revision bumps, approval checkpoints, retries, failure cascading, cancellation propagation.
- CIR v2 additive schema (`deepseek-harness`, `cordis`, `runtime-host`, `runtimeRequirements`, `cordisMetadata`), Cordis/DSH detection, honest `PluginAdapter` (refuses fake OpenCode shims for Cordis plugins), `generateGenericShim` `JSON.stringify` log escaping fix.
- Experimental HTTP API (`/api/experimental/runtime/*`), regenerated OpenAPI / TypeScript SDK / Rust client (`packages/cli-rs`).
- CLI commands: `zevrik runtime {list,status,select}`, `zevrik agent {list,run}`, `zevrik session inspect`.
- Rune Desktop Lane A plugin: `packages/desktop/plugins/runtime-hub/` (preserving `customization-center`, `workspace-folders`, and `project-attachments`).
- Licensing & provenance updates (`THIRD_PARTY_NOTICES.md`, `docs/LICENSING.md`, `docs/LICENSING_PROVENANCE_MATRIX.md`) keeping MIT strictly separate from `LicenseRef-MITNC-1.1`.
- Public architecture, development, and user-guide documentation (8 files).

### Partially Implemented
- `ZevrikNativeRuntime.execute()`: dispatches directly when given a `dispatchPrompt` hook or wakes existing durable sessions via `SessionExecution.wake`; creating brand-new multi-step native turns through `/api/experimental/runtime/run` still defers to the primary Session HTTP API rather than bypassing `Session.prompt`.
- `ModelRouter`: pure selector library implemented and tested; automatic live wiring into `Model.Service` catalog inside `TaskGraphOrchestrator` awaits runtime-level provider selection policy.
- `runtime-hub` Rune plugin: covers runtimes, agents, default selection, and security audit logs; interactive DAG graph visualization/submission UI is not yet built.
- `RuntimeRegistry` session bindings: reads `session_v2.metadata.runtime` when present; durable write-back to `session_v2.metadata` on every `execute()` currently tracks in-memory when called outside `Session.setMetadata`.

### Blocked by Upstream or Host Limitations
- **Live execution of upstream `@deepseek-ai/dsh`**: Blocked on this Windows host because system Node.js is `v22.21.0` (`< ^24.22.3`) and `pnpm` is not installed. Verified instead against a real spawned stdio JSON-RPC child process fixture implementing the pinned `0.4.0-alpha.1` wire protocol.
- **Wire-level cancellation in DeepSeek Harness SDK**: Upstream `packages/sdk/client/src/client.ts:185` provides no wire cancel request. `DeepSeekCordisRuntime` declares `wireCancellation: false` and terminates/recycles the subprocess on cancel.
- **DSH `cordis-host-runner` (`node:vm`) isolation**: Upstream explicitly warns it is **not** a security boundary. Dynamic Cordis packages must be treated as host code.

### Not Implemented
- Isolated VM/worker sandbox host for Zevrik `PluginAdapter` shims.
- Full JS/TS AST scanner replacing regex patterns in `ExtensionSecurity`.
- Interactive Desktop GUI visual smoke test (`cargo run -p opencode-desktop`), Rune Web bundle build (`scripts/web.ps1 -NoServe`), and `cargo check` inside `packages/desktop`.
- `bun audit` / `cargo audit` dependency vulnerability scans.
- Push to `origin/nightly`, PR, or release publication (explicitly withheld pending authorization).

---

## 5. Remaining Technical Debt & Next Recommended Steps

1. Install Node `>=24.22.3` + `pnpm` + pinned `@deepseek-ai/dsh` (`e018ed8b99`) on a test host and execute a live end-to-end smoke test of `zevrik agent run --runtime deepseek-cordis`.
2. Persist `RuntimeSessionBridge.writeBinding()` directly via `Session.setMetadata()` during `RuntimeRegistry.execute()` for full restart persistence of DSH session links.
3. Add an optional DAG submission/status panel to `packages/desktop/plugins/runtime-hub/`.
4. Perform interactive Rune Desktop visual QA across all 4 custom plugins (`customization-center`, `workspace-folders`, `project-attachments`, `runtime-hub`).
5. Complete legal review of mixed `MIT` / `LicenseRef-MITNC-1.1` boundaries before publishing a public release.
