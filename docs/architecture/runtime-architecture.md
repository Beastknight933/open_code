<!-- SPDX-License-Identifier: LicenseRef-MITNC-1.1 -->
<!-- Copyright (c) 2026 Zevrik Contributors / Beastknight933 -->

# Zevrik Runtime Architecture

Zevrik is a unified AI development environment and agent orchestration platform capable of hosting multiple independent agent runtimes behind a stable, typed boundary.

## Hosted Runtimes

| Runtime ID | Implementation | Execution Model | Cordis Plugins | Wire Cancellation |
| :--- | :--- | :--- | :--- | :--- |
| `zevrik-native` (default) | `packages/core/src/runtime/zevrik-native.ts` | In-process Effect `4.1.0` + SQLite `SessionExecution` / `SessionRunner` | No | Yes (Effect fiber interrupt) |
| `deepseek-cordis` (optional) | `packages/core/src/runtime/deepseek-cordis.ts` | External `dsh --profile sdk` subprocess over newline-delimited JSON-RPC stdio (pinned `e018ed8b99eca2bef24dcd5299146e4e9ab002c4`) | Yes (native) | No (recycles child process via EOF → SIGTERM → SIGKILL) |

## Key Properties

- **Lazy initialization**: `deepseek-cordis` never spawns during Zevrik startup. Only requests targeting `deepseek-cordis` launch the subprocess.
- **Failure isolation**: Subprocess crashes, missing Node `^24.22.3 || >=26.13.1`, or missing `dsh` binaries yield typed `RuntimeError` or `health.status: "unavailable"` without impacting `zevrik-native`.
- **Explicit capability negotiation**: Every runtime declares `AgentRuntime.Capabilities` (`streaming`, `toolCalling`, `multiStep`, `sessionRestore`, `wireCancellation`, `subagents`, `cordisPlugins`, `nativeSkills`, `mcpServers`, `approvalCallbacks`, `userQuestions`, `resourceAccounting`, `sandboxEnforcement`).
- **Experimental control plane**: Exposed under `/api/experimental/runtime/*` and guarded by the `multi_runtime` feature flag (`packages/schema/src/config/flag.ts`).

See [`../engineering/ZEVRIK_DEEPSEEK_INTEGRATION_DESIGN.md`](../engineering/ZEVRIK_DEEPSEEK_INTEGRATION_DESIGN.md) for the full design rationale.
