<!-- SPDX-License-Identifier: LicenseRef-MITNC-1.1 -->
<!-- Copyright (c) 2026 Zevrik Contributors / Beastknight933 -->

# Agent Orchestration User Guide

Submit multi-step, multi-runtime task graphs via `POST /api/experimental/runtime/orchestrate`.

## Example Task Graph

```json
{
  "projectDir": "/path/to/repo",
  "maxConcurrency": 3,
  "tasks": [
    { "id": "plan", "title": "Plan auth", "description": "Design auth", "prompt": "Design authentication", "runtimeID": "zevrik-native", "writeScopes": ["docs/auth"] },
    { "id": "backend", "title": "Backend auth", "description": "API", "prompt": "Implement backend auth", "runtimeID": "zevrik-native", "blockedBy": ["plan"], "writeScopes": ["packages/server"] },
    { "id": "review", "title": "Cordis review", "description": "Review", "prompt": "Review auth diff", "runtimeID": "deepseek-cordis", "blockedBy": ["backend"], "requiresApproval": true }
  ]
}
```

Tasks with disjoint `writeScopes` execute in parallel; overlapping `writeScopes` are serialized automatically and annotated with `writeScopeWarnings`. Tasks with `requiresApproval: true` require explicit approval via `RuntimeSecurityGate`.
