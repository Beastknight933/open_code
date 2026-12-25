<!-- SPDX-License-Identifier: LicenseRef-MITNC-1.1 -->
<!-- Copyright (c) 2026 Zevrik Contributors / Beastknight933 -->

# Runtime Integration Developer Guide

## Adding a New Runtime Adapter

1. Implement `AgentRuntimeAdapter` from `@opencode/core/runtime/types`.
2. Declare accurate `AgentRuntime.Capabilities` — never advertise unsupported features (e.g., set `wireCancellation: false` if cancellation recycles the worker).
3. Bridge all permission/approval requests through `RuntimeSecurityGate.approve()` (fail closed on missing handler or errors).
4. Emit `EventEnvelope` records preserving original payloads inside `rawEvent`.
5. Register the adapter via `RuntimeRegistry.Service.register(adapter)`.

## Running DeepSeek Harness Externally

1. Ensure Node.js `^24.22.3 || >=26.13.1` is installed.
2. Install or build DeepSeek Harness (`e018ed8b99eca2bef24dcd5299146e4e9ab002c4`, `0.4.0-alpha.1`) separately.
3. Set `ZEVRIK_DSH_COMMAND` (if `dsh` is not on `PATH`) and configure an isolated `DSH_HOME`.
4. Verify with `zevrik runtime status deepseek-cordis`.

## API & Client Codegen Workflow

Whenever editing `packages/protocol/src/groups/runtime.ts`:

```sh
cd packages/protocol && bun run generate
cd packages/client && bun run generate
```

Never edit generated SDK or Rust client files directly.
