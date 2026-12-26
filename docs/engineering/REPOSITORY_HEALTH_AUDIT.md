# Zevrik Repository Health Audit (Phase 1 Baseline)

**Branch**: `nightly`  
**Baseline Commit**: `63c78ec23d` (recovery branch: `backup-pre-optimize`)  
**Protected Branch**: `main` (`54e04b39f0`, untouched)  
**Date**: 2026-12-25

---

## 1. Prioritized Findings Summary

| Priority | Category | Location | Finding | Planned Action |
| :--- | :--- | :--- | :--- | :--- |
| **P0** | Security (Code Injection) | `packages/core/src/extension/plugin/adapter.ts` | `generateAntigravityShim` and `generateGenericShim` interpolate raw plugin `id` directly into generated JS source (`"${id}"`) without escaping — a crafted manifest `id` breaks out of the string literal. Also `manifest: any` is unused. | Escape with `JSON.stringify(id)` and remove unused `manifest: any`. |
| **P0** | Security (Missed Detection) | `packages/core/src/extension/security.ts` | `MULTILINE_RULES` calls `rule.pattern.exec(content)` once without `/g`, missing second and subsequent multi-line `SEC-ENV-EXFIL` occurrences in the same file. | Switch to global `matchAll` loop and stop running multiline rules twice in the per-line loop. |
| **P1** | Performance (O(N²) I/O) | `packages/core/src/workspace-manager/multi-folder.ts` | `addFolders` calls `getCanonical`, `listFoldersInternal`, and `writeManifest` inside the loop for every folder (O(N²) DB + disk writes). `listFoldersInternal` stats every folder twice. `getUnifiedTree` re-stats already-refreshed folders sequentially. | Load once / write once in `addFolders`; remove duplicate `existsSafe` calls; scan roots with bounded concurrency (`concurrency: 8`). |
| **P1** | Performance (Sequential I/O) | `packages/core/src/extension/security.ts`, `registry.ts` | `scanDirectory` reads files sequentially. `readRegistry()` reads `project` and `global` sequentially. | Add bounded concurrency (`concurrency: 8` for `scanDirectory`; `Effect.all` for `project` + `global` reads). |
| **P1** | Security Scope Limits (Retained / Documented) | `plugin/adapter.ts`, `security.ts`, `mcp/manager.ts`, `config/plugin/instruction.ts` | No VM/worker sandbox host for foreign plugins; pattern scanner is not full JS/TS AST; MCP diagnostics do not perform full JSON-RPC handshake; no dedicated watchers for `.cursorrules`/`.mdc`. | Document honestly in `SECURITY_AND_RELIABILITY_AUDIT.md`; do NOT overclaim fixes. |
| **P2** | Duplication & `any` Debt | `packages/core/src/extension/mcp/manager.ts`, `registry.ts`, `plugin/adapter.ts`, `workspace-manager/project.ts` | `importClaudeDesktopConfig` and `importCursorConfig` duplicate ~35 lines with `Record<string, any>`; `registry.ts` repeats `exists` + `readFileStringSafe` + `try/catch JSON.parse` 3 times; `project.ts` uses `row.vcs as any`. | Extract shared `parseMcpServerMap` (`Schema.UnknownFromJsonString`), `readJsonArray`, and remove `any` where clean. |
| **P2** | Documentation Clutter & Exact Duplicate | Root & `docs/` (36 files in `docs/`, 5 legacy root reports) | Root `FINAL_DELIVERY_REPORT.md` is byte-for-byte identical (`SHA-256 3F4E4979...`) to `docs/FINAL_DELIVERY_REPORT.md`. Active docs, pre-`v2.6.7` audits, migration reports, and Zevrik docs are mixed together with no `docs/README.md` index. | Remove exact duplicate root `FINAL_DELIVERY_REPORT.md`; archive historical reports under `docs/archive/historical-engineering-records/`; create clean `docs/README.md` index and `docs/engineering/` reports. |
| **P2** | Orphaned Build Cache Directories | 12 `NO MANIFEST` dirs (`packages/{app,console,function,gui-plugins,patchmark,posts,session-ui,stats,stories,web}`, `services/{www,changelog}`) | 0 git-tracked files; leftover `.turbo`/`.astro`/`node_modules` caches from pre-`v2.6.7` removed upstream packages. (`packages/posts/` and `services/www/` also show as untracked in `git status`.) | Document as safe-to-remove cleanup candidates (keep `packages/effect-drizzle-sqlite` [1 tracked] and `packages/identity` [6 tracked] untouched; do not remove untracked dirs without explicit approval). |
| **P2** | Windows Codegen Scripts | `packages/cli-rs/script/gen/*.ts` (other than `generate:api`) | 14 secondary scripts outside `generate:api` still use `new URL(...).pathname` (breaks on Windows drive letters). | Document in `DEPENDENCY_AND_BUILD_AUDIT.md` (out of scope for mass upstream edit). |
| **P3** | Upstream Compiler Warnings | `packages/desktop` (`cargo check`: 16 lib + 4 dep warnings) | Minor unused imports, deprecated `Atomic::fetch_update`, and dead-code warnings in inherited upstream `v2.6.7` Rust crates. | Leave upstream crates untouched to avoid merge churn; record accurately. |
| **P3** | Upstream Translated READMEs | 22 `README.*.md` + `screenshot-uk.png` at repo root | Inherited upstream OpenCode translations still displaying OpenCode branding. | Classify as upstream-inherited / review candidate (do not blindly delete). |

---

## 2. Baseline Measurements

| Metric | Baseline Value |
| :--- | :--- |
| `packages/core` custom suite (`test/extension`, `test/workspace-manager`, `test/integration`) | **80 pass, 0 fail, 492 `expect()`**, wall time **2,284 ms** (`[2.21s]`) |
| `bun run check` (repo root, 35 tasks) | **30.754 s** (from `63c78ec23d` rebranding pass) |
| `packages/desktop` `guardrails.ps1` | **14/14 passed in 0.7 s** |
| `packages/desktop` `cargo check -p opencode-desktop` (incremental) | **7.04 s** (16 upstream warnings) |
| Total `bun pm ls --all` output lines | **1,068 lines** |
| `docs/` markdown file count (before cleanup) | **36 files** (+ 5 custom/legacy root `.md` reports) |
| Orphaned `tracked=0` cache directories | **12 directories** |

---

## 3. Scope Guardrails

- Do **not** touch upstream `@opencode/*` packages or `packages/desktop` upstream Rust crates without clear Zevrik-owned benefit.
- Do **not** delete `packages/effect-drizzle-sqlite` (1 tracked file) or `packages/identity` (6 tracked files).
- Do **not** delete untracked directories (`packages/posts/`, `services/www/`) or `node_modules` caches without user authorization.
- Keep all work on `nightly` with `backup-pre-optimize` (`63c78ec23d`) preserved.
