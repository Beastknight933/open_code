<!-- SPDX-License-Identifier: LicenseRef-MITNC-1.1 -->
<!-- Copyright (c) 2026 Zevrik Contributors / Beastknight933 -->

# Runtime Management User Guide

Zevrik runs its built-in `zevrik-native` runtime by default and can optionally connect to an external `deepseek-cordis` runtime (DeepSeek Harness `0.4.0-alpha.1`).

## CLI Commands

```sh
zevrik runtime list
zevrik runtime status [runtimeID]
zevrik runtime select <runtimeID>
zevrik agent list [--runtime <runtimeID>]
zevrik agent run "<prompt>" [--runtime <runtimeID>] [--agent <agentID>] [--session <sessionID>]
zevrik session inspect <sessionID>
```

## Desktop & Web UI

Open **Settings → Agent Runtimes** (or run `/runtimes` in the command palette) to view:

- Runtime health, pinned upstream commit, capabilities, and token/error usage.
- Default runtime selection (existing sessions retain their original runtime binding to avoid corruption).
- Agents exposed across runtimes.
- Recent security audit decisions attributed to runtime, session, and guard ID.

## Troubleshooting

- **`deepseek-cordis` shows `unavailable`:** Install Node.js `^24.22.3 || >=26.13.1` and `@deepseek-ai/dsh`, or set `ZEVRIK_DSH_COMMAND` to the `dsh` executable path. `zevrik-native` remains unaffected.
- **`switch_rejected` error:** Start a new session when switching between runtimes for a conversation that already has history.
