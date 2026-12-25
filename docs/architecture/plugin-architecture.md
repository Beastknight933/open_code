<!-- SPDX-License-Identifier: LicenseRef-MITNC-1.1 -->
<!-- Copyright (c) 2026 Zevrik Contributors / Beastknight933 -->

# Unified Plugin & Extension Architecture (CIR v2)

Zevrik preserves its Universal Agent Extension Compatibility Engine (UECE) and extends `Extension.CIR` additively to **CIR v2** (`packages/schema/src/extension.ts`):

- Existing **CIR v1** records remain valid unchanged.
- `Extension.Platform` adds `"deepseek-harness"` and `"cordis"` alongside `"opencode"`, `"claude"`, `"codex"`, `"antigravity"`, `"cursor"`, and `"custom"`.
- `Extension.ExecutionMode` adds `"runtime-host"` for plugins executed natively inside an external runtime host rather than lossily shimmed.
- Optional v2 fields: `schemaVersion`, `targetRuntime`, `runtimeRequirements` (`runtimeID`, `minVersion`, `nodeRange`, `pinnedCommit`, `hostCapabilities`), `cordisMetadata` (`inject`, `provides`, `bundlePatch`, `pluginKind`), and `unsupportedFeatures`.

## Routing Rules

| Extension Type | Execution Mode | Target Runtime |
| :--- | :--- | :--- |
| Native OpenCode / Zevrik plugin (`@opencode/plugin`) | `native` | `zevrik-native` |
| DeepSeek Harness bundle/profile (`dsh.bundle`, `dsh.profile`, `cordis.yml`) | `runtime-host` | `deepseek-cordis` |
| Cordis plugin (`@deepseek-ai/cordis` or `cordis` dep) | `runtime-host` | `deepseek-cordis` |
| Skills (`SKILL.md`), MCP configs, Rules (`AGENTS.md`, `CLAUDE.md`, `.cursorrules`, `.mdc`) | `native` / adapted | Shared UECE adapters |
| Other foreign plugins | `shim` (no VM sandbox) | Best-effort generated bridge |

> Zevrik never emits a fake OpenCode compatibility shim for a Cordis plugin.
