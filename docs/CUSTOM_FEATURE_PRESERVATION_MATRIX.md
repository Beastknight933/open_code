# Phase 2 — Custom Feature Preservation Matrix

**Branch**: `nightly` (tracking `origin/nightly` at `54e04b39f0`)  
**Target Upstream Release**: `v2.6.7` (`e78283a2217c8c7501c5b45a4687ab1781f8e8c2`)  
**Base Commit**: `956e41fd17c85a2260ffe0a5ce9348c75e46240c`  
**Status**: Complete — ready to gate Phase 3 (`v2.6.7` controlled 3-way merge).

Every custom capability and all **90 custom-delta files** in `Beastknight933/open_code` have an explicit preservation or migration decision below. Zero undocumented removals are permitted.

---

## A. Universal Agent Extension Compatibility Engine (UECE)

| Feature | Existing Files | Upstream `v2.6.7` Equivalent | Conflicts / Existing Bugs Found | Migration & Repair Decision | Tests | Status |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **CIR Schema** | `packages/schema/src/extension.ts`, `packages/schema/src/index.ts` | None | `schema/index.ts` modified upstream (additive re-export) | **Preserve & reconcile** `schema/index.ts` export | `milestone1.test.ts` | Ready |
| **Extension Detection & Decomposition** | `packages/core/src/extension/detector.ts`, `index.ts` | None | Untouched upstream | **Preserve verbatim**; verify against `v2.6.7` `FSUtil` APIs | `detector.test.ts`, `milestone1.test.ts` | Ready |
| **Antigravity / Claude / Codex / Cursor Adapters** | `skills/adapter.ts`, `rules/adapter.ts`, `mcp/manager.ts`, `plugin/adapter.ts` | Native OpenCode `Skill`, `Mcp.Service`, `InstructionDiscovery` | **Unwired P0 bugs**: (1) `extension.install` saves MCP to `ExtensionRegistry` only — never writes `opencode.json` or reloads `Mcp.Service`; (2) `RulesAdapter` is never called by `ConfigInstructionPlugin` / instruction discovery; (3) `SkillTool` does not inject `$SKILL_DIR` / nested `scripts/` paths; (4) `PluginAdapter` emits JS shim strings with no sandbox host | **Preserve & complete bridges** in Phase 5 (`mcp` config persist + reload, `rules` discovery merge, skill script path context, safe sandboxed plugin execution policy) | `skills.test.ts`, `rules.test.ts`, `mcp.test.ts`, + new bridge tests | Ready |
| **AI-Assisted Gap Analysis & Adapter Generator** | `packages/core/src/extension/adapter-generator.ts` | None | Untouched upstream | **Preserve verbatim**; verify compatibility | `milestone1.test.ts` | Ready |
| **Extension Registry, Versioned Storage & Rollback** | `packages/core/src/extension/registry.ts` | None | Untouched upstream; verify atomic writes & identity path (`opencode-enhanced`) | **Preserve & harden** atomic write/rollback | `milestone1.test.ts`, `milestone4-integration.test.ts` | Ready |
| **GitHub Repository Ingestion** | `packages/core/src/extension/github.ts` | None | **Bugs found**: (1) embeds PAT in clone URL (`https://<token>@...`); (2) `path.join(tempDir, options.subpath)` lacks traversal guard; (3) `extension.ts` handler never invokes `fetchResult.cleanup` (temp-dir leak!) | **Preserve & repair** (HTTP header/env auth instead of URL token, `isPathSafe` + resolved-root check on `subpath`, `Effect.ensuring(fetchResult.cleanup)`) | New GitHub security test | Ready |
| **Extension HTTP API & Agent Tool** | `packages/protocol/src/groups/extension.ts`, `packages/protocol/src/api.ts`, `packages/server/src/handlers/extension.ts`, `packages/server/src/handlers.ts`, `packages/server/src/routes.ts`, `packages/core/src/tool/plugin/universal-extension.ts`, `packages/core/src/plugin/internal.ts` | None | **Bugs found**: `extension.install` sets `const projectDir = global.home` for project-scoped skills; `extension.inspect` lacks `isPathSafe(subpath)` check; `api.ts`/`handlers.ts`/`routes.ts`/`internal.ts` modified upstream | **Preserve, reconcile, & repair**; regenerate `packages/client` SDK via `bun run generate` | `milestone4-integration.test.ts` | Ready |

---

## B. Unified Customization Center (UI — Option A: Native Rune Plugin)

| Panel / Tab | Existing Files | Upstream `v2.6.7` Status | Existing Bugs Found | Rune Plugin Migration (`packages/desktop/plugins/customization-center/`) | Status |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Shell & Navigation** | `packages/app/src/settings/workspaces/project-extensions.tsx` (1,271 lines diff), `packages/app/src/settings/{route.ts,search-index.ts,shell.tsx}` | **Deleted** (entire `packages/app` removed in `v2.6.7`) | Used `(serverSDK.api as any)` everywhere, masking payload drift; `FINAL_DELIVERY_REPORT.md` falsely cited `packages/app/src/settings/customization/customization-center.tsx` | **Migrate to Lane A Psychoscript JS plugin** (`plugin.toml` `contract = "1.22"`, `init.js` + modular JS files) registering `ctx.AddSettingsPage` + `ctx.AddCommand` + `ctx.AddDialog` using `Server.RequestAsync` / `Server.Resource` / `ui.tabs` / `ui.field` / `ui.switch` / `ui.badge` / `ui.code` / `ui.virtualList` | PoC gate pending |
| **1. Skills Manager** | Tab `skills` in `project-extensions.tsx` | None | Install used `global.home` instead of project dir | Preserve browse, inspect, import (local/Git), scope toggle, enable/disable, remove, rollback | PoC gate pending |
| **2. MCP Server Manager** | Tab `mcps` in `project-extensions.tsx` | Built-in `features/mcp` (toggle/OAuth only) | Install didn't boot/persist MCP server | Preserve list, import config, live latency/tool diagnostics (`POST /api/extension/mcp/test`), toggle, remove | PoC gate pending |
| **3. Rules & Instructions Manager** | Tab `rules` in `project-extensions.tsx` | None | Rules weren't injected into system prompt | Preserve discovery, inspection, precedence display, enable/disable, import | PoC gate pending |
| **4. Plugin Manager** | Tab `plugins` in `project-extensions.tsx` | Built-in Rune plugin list in Settings | Shim strings had no sandbox runner | Preserve inspect, capabilities/security display, toggle, remove, rollback | PoC gate pending |
| **5. Imported Packages Manager** | Tab `packages` in `project-extensions.tsx` | None | Temp-dir leak on inspect | Preserve composite package grouping (`packageId`), provenance, component breakdown, install/remove | PoC gate pending |
| **6. Compatibility Adapters Manager** | Tab `adapters` in `project-extensions.tsx` | None | None | Preserve gap analysis (`POST /api/extension/adapter/propose`), score, native/mappable/missing capabilities, generated adapter preview | PoC gate pending |

> **Rune Contract Assessment (Verified against `v2.6.7:packages/desktop/plugins/opencode.d.ts`)**:  
> - `ctx.AddSettingsPage`, `ctx.AddPanel`, `ctx.AddDialog`, `ctx.AddCommand`, `ctx.CreateEditor` are all supported (`contract = "1.22"`, verified in built-in `plugins/browser`, `plugins/pairing`, `plugins/updater`, `plugins/usage`).
> - `Server.RequestAsync` (GET/POST/PUT/PATCH/DELETE/HEAD), `Server.Resource`, `Server.Invalidate`, `Server.OnEvent` cover every `/api/extension/*` and `/api/project/*` route.
> - `ui.col`, `ui.row`, `ui.frame`, `ui.text`, `ui.badge`, `ui.button`, `ui.switch`, `ui.checkbox`, `ui.field`, `ui.select`, `ui.tabs`, `ui.code`, `ui.markdown`, `ui.virtualList`, `ui.fileTree`, `ui.tooltip`, `ui.divider`, `System.OpenPath`, `System.Reveal`, `System.CopyText` cover all UI primitives.
> - **Known contract limitation**: Rune plugins have no native OS file/folder-picker dialog or multipart file-upload widget. However, the existing Solid.js UI (`project-folders.tsx`, `project-attachments.tsx`) already accepts filesystem path/name/text-content inputs in modals — so **zero existing functionality is sacrificed**! (Enhancement note: path browsing can optionally use `Server.RequestAsync` to browse directories or `Workspace.OpenTree`.)

---

## C. Dynamic Multi-Folder Workspaces

| Feature | Existing Files | Upstream `v2.6.7` Equivalent | Conflicts / Existing Bugs Found | Migration & Repair Decision | Tests | Status |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **Project Lifecycle** (create, rename, archive, restore, safe delete) | `packages/core/src/workspace-manager/project.ts`, `packages/protocol/src/groups/project.ts`, `packages/server/src/handlers/project.ts` | Partial (`project.list`, `project.update`) | `groups/project.ts` modified upstream (small: +6/−) | **Preserve & reconcile** `groups/project.ts`; keep `deletePhysicalFiles: false` default | `acceptance.test.ts`, `workspace-manager.test.ts` | Ready |
| **Multi-Folder Workspace Service** (attach, detach, primary switch, relink, active/missing status, unified tree) | `packages/core/src/workspace-manager/multi-folder.ts`, `packages/schema/src/project-workspace.ts` | None | **Missing HTTP endpoints**: `setPrimary`, `relinkFolder`, `unifiedTree` exist in core service but are **missing** from `ProjectGroup` / `ProjectHandler`! | **Preserve & expose missing HTTP routes** so Rune UI can call every core feature cleanly | `acceptance.test.ts`, `workspace-manager.test.ts` | Ready |
| **Multi-Root VFS** (file access, search, tools) | `packages/core/src/file-access.ts`, `packages/core/src/filesystem/search.ts`, `packages/core/src/tool/plugin/{read,write,edit,patch,glob,grep}.ts`, `workspace-folder.ts` | Substantially refactored in `v2.6.7` (`file-access.ts` +371/−, `read.ts` +410/−, `patch.ts` +218/−) | **High conflict area** — must preserve deterministic ambiguity errors, root-qualified paths, `../` traversal & symlink escape guards on top of `v2.6.7`'s refactored APIs | **Semantic 3-way re-port** onto `v2.6.7`, never discarding upstream fixes | `multi-root-vfs.test.ts` | Ready |
| **Multi-Folder UI** | `packages/app/src/settings/workspaces/project-folders.tsx` (406 lines) | Deleted with `packages/app` | **Bug found**: called `folders.add` with `payload: { path }` instead of `directory`! | **Migrate to Lane A Rune plugin** (`packages/desktop/plugins/workspace-folders/`) with correct `directory` payload, `setPrimary`, `relink`, `status` badges, and `ui.fileTree` / expandable unified explorer | Rune PoC + `tsc` check | PoC gate pending |

---

## D. Project Attachments Engine

| Feature | Existing Files | Upstream `v2.6.7` Equivalent | Conflicts / Existing Bugs Found | Migration & Repair Decision | Tests | Status |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **Attachments Core Service** (`.opencode/attachments/`, persistence, MIME categorization, summary extraction, full-text search) | `packages/core/src/workspace-manager/attachments.ts` | None | **Missing HTTP endpoints**: `attachments.remove`, `attachments.read`, `attachments.search` exist in core but are missing from `ProjectGroup` / `ProjectHandler`! Also check path traversal on attachment `name` / `id`. | **Preserve, harden, & expose missing HTTP routes** | `acceptance.test.ts`, `workspace-manager.test.ts` | Ready |
| **Multi-Conversations Coordinator** | `packages/core/src/workspace-manager/conversations.ts` | `Session` store in core | Missing HTTP endpoints for `create`, `rename`, `archive` (only `list` exposed) | **Preserve & expose** missing routes | `acceptance.test.ts` | Ready |
| **Agent Tool (`project_attachment`)** | `packages/core/src/tool/plugin/attachment.ts` | None | `internal.ts` modified upstream (+208/−) | **Preserve & re-register** in `internal.ts` | `milestone4-integration.test.ts` | Ready |
| **Attachments UI** | `packages/app/src/settings/workspaces/project-attachments.tsx` (289 lines) | Deleted with `packages/app` | **Bugs found**: (1) called `attachments.add` with `{ sourcePath, content, category }` instead of `filePath`; (2) called non-existent `attachments.remove` and silently faked success in `catch`! | **Migrate to Lane A Rune plugin** (`packages/desktop/plugins/project-attachments/`) wired to real typed routes (add by path/content, list, category filter, search, preview via `ui.markdown`/`ui.code`, real remove with error surfacing) | Rune PoC + `tsc` check | PoC gate pending |

---

## E. Security & Sandboxing

| Control | Existing File | Verified Current State | Gap / Weaknesses | Phase 5 Action |
| :--- | :--- | :--- | :--- | :--- |
| **Content Scanner** | `packages/core/src/extension/security.ts` | Line-by-line regex (`SUSPICIOUS_PATTERNS`: `SEC-CMD-FORMAT`, `SEC-SECRET-TOKEN`, `SEC-DANGEROUS-EVAL`, `SEC-COMMAND-EXEC`, `SEC-REMOTE-EXEC`, `SEC-ENV-EXFIL`) | Docs overclaimed "AST scanner" — it is regex-only, misses multi-line patterns, template literals, dynamic `import()`, `require('child_process')` obfuscation, broader secret formats (`AIza`, `AKIA`, `xoxb-`, `github_pat_`, etc.) | **Preserve + strengthen**: add real TypeScript/JS AST checks (using Bun/TypeScript parser or zero-dep scanner where available) + expanded multi-line & secret detection, keeping regex fallback for non-JS files |
| **Path Traversal & Null-Byte** | `security.ts::isPathSafe`, `file-access.ts` | Rejects `\0`, `..`, absolute paths; `file-access.ts` checks symlinks | `github.ts` & `handlers/extension.ts` join `subpath` without `isPathSafe`; Windows mixed-slash / drive-letter edge cases (`C:foo`, `..\\`) | **Strengthen**: enforce `isPathSafe` + `path.resolve` containment check across `github.ts`, `handlers/extension.ts`, `attachments.ts`, and `skills/adapter.ts` |
| **Archive / Zip-Slip** | `skills/adapter.ts`, `detector.ts` | Basic path checks | Need explicit symlink/hardlink & resolved-prefix verification on archive extraction | **Verify & harden** in Phase 5 |
| **Permission Enforcement** | `packages/core/src/permission.ts` | Host-level `ask`/`allow`/`deny` | Preserve upstream `v2.6.7` runtime permission checks intact | **Keep runtime boundary strictly host-enforced** (never prompt-only) |
| **Token Handling** | `github.ts` | Token interpolated into git URL | Leaks PAT via git argv/config/errors | **Replace with HTTP `Authorization` header / `GIT_CONFIG_*` extraheader env** |

---

## F. Data Preservation & Independent Identity (`opencode-enhanced`)

| Component | Current State | Phase 3/5 Decision |
| :--- | :--- | :--- |
| **`packages/util/src/global.ts`** | Hardcodes `const app = "opencode"` — **does NOT isolate runtime paths!** | **Update default app identity to `"opencode-enhanced"`**, while honoring `OPENCODE_ENHANCED_CONFIG_DIR`, `OPENCODE_ENHANCED_DATA_DIR`, `OPENCODE_ENHANCED_STATE_DIR` (and fallback `OPENCODE_CONFIG_DIR`) overrides |
| **`packages/core/src/workspace-manager/config-migration.ts`** | Already uses `opencode-enhanced` paths & `OPENCODE_ENHANCED_*` env vars, detects upstream `~/.config/opencode` and `~/.local/share/opencode` | **Preserve & align** with `Global.Service`; ensure strictly non-destructive copy-only migration (never overwrite existing files unless explicitly requested, never delete upstream data) |
| **Upstream Storage/Identity Compatibility** | Check `packages/core`, `packages/cli`, `packages/desktop` for hardcoded `"opencode"` path names (`rune-opencode` in Rune!) | Audit every `xdg`/`APPDATA`/`rune-opencode` path in `v2.6.7` during Phase 3/5; keep environment overrides and document Rune desktop dir (`rune-opencode-enhanced` or `opencode-enhanced`) without destroying existing user data |
| **Existing Tests** | `config-migration.test.ts` + any upstream tests assuming `opencode` path | Verify and update expectations cleanly while keeping tests passing |

---

## G. Summary of All 90 Custom-Delta Files

- **65 files untouched by `v2.6.7`**: 26 docs (excluding modified `README.md`, `SECURITY.md`), 10 `core/src/extension/*`, 6 `core/src/workspace-manager/*`, 3 new `core/src/tool/plugin/*`, 3 new `schema`/`protocol`/`server` files, `server/src/handlers/project.ts`, 12 `core/test/*`, 2 new `.tsx` files (`project-folders.tsx`, `project-attachments.tsx` — migrated to Rune plugins and archived/removed after parity confirmed).
- **20 files modified in both `open_code` and `v2.6.7`**:
  - Root (2): `package.json`, `README.md`
  - Generated client (4): `packages/client/src/{effect/api/api.ts,effect/generated/client.ts,promise/generated/client.ts,promise/generated/types.ts}` → regenerate
  - Wiring (5): `packages/schema/src/index.ts`, `packages/protocol/src/api.ts`, `packages/protocol/src/groups/project.ts`, `packages/server/src/handlers.ts`, `packages/server/src/routes.ts`
  - Core VFS & tools (9): `packages/core/src/file-access.ts`, `packages/core/src/filesystem/search.ts`, `packages/core/src/plugin/internal.ts`, `packages/core/src/tool/plugin/{edit,glob,grep,patch,read,write}.ts`
- **5 files deleted in `v2.6.7`** (removed `packages/app`):
  - `packages/app/src/settings/workspaces/project-extensions.tsx` → migrated to Rune plugin `customization-center`
  - `packages/app/src/settings/{route.ts,search-index.ts,shell.tsx}` → replaced by Rune `ctx.AddSettingsPage` registration
  - `packages/app/src/custom-elements.d.ts` → obsolete with `packages/app` removal

---

## H. Pre-Merge Gate Checklist

- [x] `nightly` checked out locally tracking `origin/nightly` (`54e04b39f0`) — `main` untouched
- [x] Target `v2.6.7` (`e78283a221`) verified as latest official stable release
- [x] `docs/CUSTOM_FEATURE_PRESERVATION_MATRIX.md` complete (all 90 files accounted for)
- [ ] Rust toolchain (`rustup`, `cargo`, `rustc` `1.99.1`, `rustfmt`, `clippy`) and `gh` CLI installation finished
- [ ] Rune plugin contract PoC (`customization-center` minimal Settings page + tabs + `Server.RequestAsync` + `ui.field` + `ui.switch`) validated with `tsc --noEmit -p plugins/tsconfig.json` and `scripts/guardrails.ps1` (and runtime check once Rust compiles)
