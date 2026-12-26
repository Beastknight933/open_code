# Dead Code and Redundancy Report

**Branch**: `nightly`  
**Date**: 2026-12-25

---

## 1. Removed Dead Code & Consolidated Duplication

| Area | File(s) | Change | Lines / Debt Eliminated |
| :--- | :--- | :--- | :--- |
| Duplicate MCP config parser | `packages/core/src/extension/mcp/manager.ts` | Extracted shared `parseMcpServerMap(rawJson, pickServers)` using `Schema.decodeUnknownOption(Schema.UnknownFromJsonString)` and `isRecord`. Consolidated `importClaudeDesktopConfig` and `importCursorConfig`. | ~35 duplicated lines removed; 2 `Record<string, any>` and 2 `try/catch` blocks eliminated. |
| Duplicate JSON-array registry reader | `packages/core/src/extension/registry.ts` | Extracted `readJsonArray<T>(file)` using `Schema.decodeUnknownOption(Schema.UnknownFromJsonString)` across `readRegistry`, `recordHistory`, and `getHistory`. | ~30 duplicated lines removed; 3 `try/catch` blocks eliminated. |
| Unused parameter & unsafe `any` | `packages/core/src/extension/plugin/adapter.ts` | Removed unused `manifest: any` parameter from `generateAntigravityShim`; replaced 2 `try/catch JSON.parse` blocks with `parseJsonObject` and `asStringRecord`. | 2 `try/catch` blocks + `any` removed; fixed code-injection vulnerability via `JSON.stringify(id)`. |
| Redundant regex evaluation | `packages/core/src/extension/security.ts` | Split `LINE_PATTERNS` from `MULTILINE_RULES` so `SEC-ENV-EXFIL` no longer executes in both loops. | Eliminated redundant full-content regex pass per line. |
| Redundant folder existence checks | `packages/core/src/workspace-manager/multi-folder.ts` | Removed double `fs.existsSafe` calls in `listFoldersInternal` and redundant `fs.existsSafe` re-checks in `getUnifiedTree`. | Halved filesystem stat calls on list + tree operations. |
| Exact byte-for-byte duplicate doc | `FINAL_DELIVERY_REPORT.md` (repo root) | Removed exact duplicate (`SHA-256 3F4E4979...`); preserved copy in `docs/archive/historical-engineering-records/FINAL_DELIVERY_REPORT.md`. | 14,511 bytes removed with zero information loss. |

---

## 2. Retained Code & Justification (Dynamic / Upstream Boundaries)

- **Rune Plugins (`packages/desktop/plugins/{customization-center,workspace-folders,project-attachments}/*`)**: Loaded dynamically via manifest + `prebaked_en.json` / `web-plugin-records-en.json`. All 3 retained intact.
- **Generated SDKs & OpenAPI (`packages/client`, `packages/cli-rs`, `packages/protocol/openapi.json`)**: Regenerated artifacts, never manually pruned.
- **Internal `@opencode/*` packages & `opencode-*` Rust crates**: Retained for upstream `v2.6.7` compatibility (16 lib + 4 dep warnings in `packages/desktop` are upstream-owned; left untouched to prevent merge churn).
- **`packages/core/src/workspace-manager/config-migration.ts::getEnhancedPaths`**: Retained as alias delegating to `getZevrikPaths()` for backward compatibility.
- **`packages/core/src/workspace-manager/project.ts::fromRow` (`row.vcs as any`)**: Retained as a **review candidate** because `ProjectTable.vcs` only stores `type` (`"git"`), not `ProjectSchema.Vcs["store"]` (`AbsolutePath`). Properly resolving `vcs` requires VCS store lookup rather than a blind cast change.
- **`packages/effect-drizzle-sqlite` (1 tracked file) & `packages/identity` (6 tracked files)**: Retained intact because they contain tracked files.

---

## 3. Risky Deletion Candidates (Not Removed)

- **12 orphaned `tracked=0` build cache directories** (`packages/{app,console,function,gui-plugins,patchmark,posts,session-ui,stats,stories,web}`, `services/{www,changelog}`): Listed in `DEPENDENCY_AND_BUILD_AUDIT.md` as safe-to-remove local cleanup candidates pending explicit user authorization.
- **22 upstream translated `README.*.md` + `screenshot-uk.png`**: Upstream OpenCode translations; left intact for user decision.
- **4 empty `catch {}` blocks inside `config-migration.ts`**: Preserved intentionally while parsing optional/malformed user JSON configs so partial migration never aborts; candidate for structured logging.
