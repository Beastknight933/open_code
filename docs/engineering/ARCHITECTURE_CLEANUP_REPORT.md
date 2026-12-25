# Architecture Cleanup Report

**Branch**: `nightly`  
**Date**: 2026-12-25

---

## 1. Module Boundaries Verified Clean

- **Directed dependency graph preserved**: `Schema → Core & Protocol → Server`; `Client → Schema & Protocol` only.
- **Plugin decoupling preserved**: All 3 custom Desktop UI panels (`customization-center`, `workspace-folders`, `project-attachments`) live cleanly in Lane A Rune plugins under `packages/desktop/plugins/`, communicating exclusively over typed HTTP endpoints.
- **No unnecessary abstractions introduced**: Extracted only 3 small file-local helpers where real duplication existed (`parseMcpServerMap`, `readJsonArray`, `parseJsonObject` + `asStringRecord`).

---

## 2. Targeted Simplifications Applied

1. **`packages/core/src/extension/mcp/manager.ts`**: Single `parseMcpServerMap` handles both Claude Desktop and Cursor MCP formats using Effect `Schema.UnknownFromJsonString`, removing duplicated loops, `try/catch`, and `Record<string, any>`.
2. **`packages/core/src/extension/registry.ts`**: Single `readJsonArray<T>` replaces 3 duplicated file-read/JSON-parse blocks; `project` and `global` scopes now load concurrently via `Effect.all`.
3. **`packages/core/src/extension/plugin/adapter.ts`**: Replaced raw `JSON.parse` + `any` with `parseJsonObject` + `asStringRecord`, dropped unused `manifest` arg, and escaped shim identifiers with `JSON.stringify`.
4. **`packages/core/src/workspace-manager/multi-folder.ts`**: `addFolders` batches in memory (`Map`) and writes `workspace.json` once; `listFoldersInternal` stats each folder once; `getUnifiedTree` reuses `folder.status`.

---

## 3. Architectural Debt Retained (Tracked, Not Rewritten)

- **`packages/core/src/workspace-manager/project.ts`**: `fromRow` still casts `row.vcs as any` because `ProjectTable.vcs` stores only `type` without `store: AbsolutePath`. Changing it cleanly requires deciding whether `ProjectOperations` should return a narrower DTO or look up `store`.
- **`packages/core/src/extension/registry.ts` & `multi-folder.ts`**: `writeFileString` writes JSON manifests directly rather than temp-file-then-atomic-rename.
- **Upstream `packages/desktop` & `@opencode/*` architecture**: Left untouched to keep future upstream merges clean.
