# Security and Reliability Audit

**Branch**: `nightly`  
**Date**: 2026-12-25

---

## 1. Security Fixes Applied in This Optimization Pass

| Priority | File | Issue | Fix & Verification |
| :--- | :--- | :--- | :--- |
| **P0** | `packages/core/src/extension/plugin/adapter.ts` | Generated shim templates (`generateAntigravityShim`, `generateGenericShim`) interpolated raw plugin `id` directly inside `"${id}"`, allowing JS code injection from a malicious manifest `id`. | Replaced raw interpolation with `JSON.stringify(id)` so special characters, quotes, and newlines are strictly escaped. |
| **P0** | `packages/core/src/extension/security.ts` | `MULTILINE_RULES` used a single non-global `exec()` with greedy `[\s\S]{0,120}`, missing subsequent multi-line `SEC-ENV-EXFIL` calls in the same file (verified in benchmark: missed line 1003 of 2 exfil calls!). | Changed to global `matchAll()` with non-greedy `[\s\S]{0,120}?`. Added regression test asserting both line 1 and line 3 hits are detected (`security.test.ts`). |
| **P2** | `packages/core/test/extension/security.test.ts` | Windows drive-letter and mixed-slash traversal checks lacked explicit unit assertions. | Added assertions covering `C:foo`, `C:\Windows\System32`, `..\secret`, and `a\..\b`. |

### Previously Fixed Controls (Preserved Intact)
- Ephemeral `GIT_CONFIG_COUNT=1` `http.https://github.com/.extraheader` PAT auth (never embedded in clone URL) in `packages/core/src/extension/github.ts`.
- Temp-dir cleanup via `Effect.ensuring(fetched.cleanup)` and `resolveSubpath` traversal guard in `packages/server/src/handlers/extension.ts`.
- `isPathSafe` + `isContainedWithin` + resolved-symlink checks in `skills/adapter.ts` and `file-access.ts`.
- Non-destructive `ConfigMigration` with timestamped rollback backups under `<config>/migration-backups/`.
- Host-level runtime permission boundaries (`Permission.assert`) remain enforced; prompt text is never treated as a security boundary.

---

## 2. Open Known Security & Reliability Limitations (Unresolved — Honestly Reported)

1. **`PluginAdapter` has no isolated VM / worker sandbox host**: `generateAntigravityShim` and `generateGenericShim` produce JS strings only (now injection-safe for `id`). Foreign plugins must NOT be described or treated as sandbox-isolated until a real worker/VM host is implemented.
2. **`ExtensionSecurity` is pattern-based, not a full JS/TS AST parser**: It uses line-level + bounded global multi-line regexes and path checks; obfuscated constructs (string concatenation, dynamic property access, encoded payloads) can evade static regex detection.
3. **`UniversalMcpManager.testServer` does not perform a full JSON-RPC handshake**: It checks `Bun.which` for STDIO commands and HTTP `HEAD` for remote endpoints; it does not enumerate live MCP tools or verify full protocol capability negotiation.
4. **`ConfigInstructionPlugin` lacks dedicated file watchers for `.cursorrules` / `.cursor/rules/*.mdc`**: Rules are loaded via `RulesAdapter.discoverRules(start)` on load and refresh, not live filesystem watcher events.
5. **Non-atomic JSON writes in `ExtensionRegistry` & `MultiFolderWorkspace`**: Both write manifest JSON directly rather than via temp-file + rename.
6. **External dependency vulnerability scanning (`bun audit` / `cargo audit`)**: Not executed in this session.
7. **Raw historical CI logs**: Still uninspected pending user `gh auth login`.
