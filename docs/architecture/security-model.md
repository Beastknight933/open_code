<!-- SPDX-License-Identifier: LicenseRef-MITNC-1.1 -->
<!-- Copyright (c) 2026 Zevrik Contributors / Beastknight933 -->

# Unified Security Model

Both `zevrik-native` and `deepseek-cordis` enforce permissions through Zevrik's shared `RuntimeSecurityGate` (`packages/core/src/runtime/security-gate.ts`) and existing `PermissionPolicy` (`deny > ask > allow` lattice).

## Enforced Controls

1. **Least-privilege delegation**: Child/orchestrated task `delegatedPermissions` intersect with parent policy; a delegated `allow` can never override a parent `deny` or `ask`.
2. **Monotonic host guards**: Run *after* policy evaluation and approval callbacks. Guards can only `deny` or `abstain`, never re-allow a denied call. Built-ins:
   - `zevrik.guard.path-boundary`: blocks null bytes and paths escaping `projectDir`.
   - `zevrik.guard.destructive-shell`: blocks high-risk destructive shell patterns (`rm -rf /`, `mkfs`, `format X:`, `git push --force`, `git reset --hard`).
3. **Fail-closed approvals**: Inbound `approval/request` callbacks from DeepSeek Harness fail closed (`"rejected"`) when no security gate or approval handler is registered. Inbound `user-question/ask` requests return `{ cancelled: true }` when unanswered.
4. **Environment scrubbing**: `DshProtocol.scrubRuntimeEnv()` strips ambient API keys, tokens, secrets, passwords, and unrelated vars before spawning the external `dsh` subprocess. Only OS baseline variables and explicit caller allowlist entries pass through.
5. **Attribution & audit ring**: Every policy, guard, approval, and delegation verdict records `{ runtimeID, sessionID, agentID, taskID, action, resource, decision, reason, guardID, source, timestamp }`.
6. **Shim escaping**: Both `generateAntigravityShim` and `generateGenericShim` escape plugin identifiers with `JSON.stringify`.

## Explicit Limitations (Not Claimed as Solved)

- **No VM sandbox in `PluginAdapter`**: Generated shims do not run inside an isolated VM/worker host.
- **DSH `cordis-host-runner` (`node:vm`) is NOT a security boundary**: Upstream DeepSeek Harness explicitly documents that dynamic Cordis packages should be treated like bash/host code.
- **Static regex scanner**: `ExtensionSecurity` is pattern-based, not a full JS/TS AST analyzer.
- **Prompt text is never a security boundary.**
- **DSH SDK has no wire-level cancel**: Aborting a live DSH turn terminates and recycles the subprocess.
