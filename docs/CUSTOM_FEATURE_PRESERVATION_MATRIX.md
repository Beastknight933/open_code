# Phase 2 — Custom Feature Preservation Matrix

**Branch**: `nightly` (`41609c1aaa` + stabilization fixes)  
**Target Upstream Release**: `v2.6.7` (`e78283a2217c8c7501c5b45a4687ab1781f8e8c2`)  
**Base Commit**: `956e41fd17c85a2260ffe0a5ce9348c75e46240c`  
**Status**: Updated post-merge & post-stabilization — see `docs/REGRESSION_AND_STABILIZATION_REPORT.md` and `docs/RELEASE_READINESS.md`.

Every custom capability and all **90 custom-delta files** in `Beastknight933/open_code` have an explicit preservation or migration decision below. Zero undocumented removals are permitted.

---

## A. Universal Agent Extension Compatibility Engine (UECE)

| Feature | Existing Files | Upstream `v2.6.7` Equivalent | Conflicts / Existing Bugs Found | Migration & Repair Decision | Tests | Status |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **CIR Schema** | `packages/schema/src/extension.ts`, `packages/schema/src/index.ts` | None | `schema/index.ts` modified upstream (additive re-export) | **Preserve & reconcile** `schema/index.ts` export; added optional `projectDirectory`/`mcpConfig` to `InstallInput` | `milestone1.test.ts` | Verified (pass) |
| **Extension Detection & Decomposition** | `packages/core/src/extension/detector.ts`, `index.ts` | None | Untouched upstream | **Preserve verbatim**; verified against `v2.6.7` `FSUtil` APIs | `detector.test.ts`, `milestone1.test.ts` | Verified (pass) |
| **Antigravity / Claude / Codex / Cursor Adapters** | `skills/adapter.ts`, `rules/adapter.ts`, `mcp/manager.ts`, `plugin/adapter.ts` | Native OpenCode `Skill`, `Mcp.Service`, `InstructionDiscovery` | **Unwired P0 bugs**: (1) MCP install didn't persist to `opencode.json`; (2) `RulesAdapter` wasn't called by `ConfigInstructionPlugin`; (3) `PluginAdapter` has no sandbox VM host; (4) `testServer` HTTP 405 returned error text | **Bridged & repaired**: `persistMcpServers` writes `mcp.servers`, `RulesAdapter` wired into `ConfigInstructionPlugin.projectSource`, `skills/adapter.ts` symlink/containment hardened, HTTP 405 error cleared. **Honest gap**: `PluginAdapter` still has no isolated VM host; `testServer` checks `Bun.which`/HTTP `HEAD` (not full JSON-RPC handshake). | `skills.test.ts`, `rules.test.ts`, `mcp.test.ts` | Verified (pass; VM gap noted) |
| **AI-Assisted Gap Analysis & Adapter Generator** | `packages/core/src/extension/adapter-generator.ts` | None | Untouched upstream | **Preserve verbatim**; verified compatibility | `milestone1.test.ts` | Verified (pass) |
| **Extension Registry, Versioned Storage & Rollback** | `packages/core/src/extension/registry.ts` | None | Identity aligned to `opencode-enhanced` | **Preserve & verified** atomic write/rollback under `opencode-enhanced` | `milestone1.test.ts`, `milestone4-integration.test.ts` | Verified (pass) |
| **GitHub Repository Ingestion** | `packages/core/src/extension/github.ts` | None | (1) PAT embedded in clone URL; (2) `subpath` lacked traversal guard; (3) temp-dir leak in handler | **Repaired**: ephemeral `GIT_CONFIG_COUNT=1` `http.https://github.com/.extraheader`, `isPathSafe` + `isContainedWithin` on `subpath`, `Effect.ensuring(fetched.cleanup)` in handler | `test/extension/*` | Verified (pass; still uses `git clone`) |
| **Extension HTTP API & Agent Tool** | `packages/protocol/src/groups/extension.ts`, `packages/protocol/src/client.ts`, `packages/protocol/src/api.ts`, `packages/server/src/handlers/extension.ts`, `packages/server/src/handlers.ts`, `packages/server/src/routes.ts`, `packages/core/src/tool/plugin/universal-extension.ts`, `packages/core/src/plugin/internal.ts` | None | `projectDir` used `global.home`; missing `subpath` guard; `"server.extension"` missing from `groupNames` | **Repaired & regenerated**: honors `input.projectDirectory`, `resolveSubpath` guard, added `"server.extension": "extension"` in `groupNames`, regenerated `openapi.json`, `packages/client`, and `packages/cli-rs` | `packages/client/test/promise.test.ts`, `packages/protocol` tests | Verified (pass) |

---

## B. Unified Customization Center (UI — Option A: Native Rune Plugin)

| Panel / Tab | Existing Files | Upstream `v2.6.7` Status | Existing Bugs Found | Rune Plugin Migration (`packages/desktop/plugins/customization-center/`) | Status |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Shell & Navigation** | `packages/desktop/plugins/customization-center/{plugin.toml,locales/en.json,init.js,view.js}` (migrated from deleted `project-extensions.tsx`) | **Deleted** (`packages/app` removed in `v2.6.7`) | Legacy Solid.js used `(serverSDK.api as any)` | **Migrated to Lane A Psychoscript CommonJS plugin** (`PALETTE_ORDER` 570/571, prebaked hash `8aadfdae7caa3e5e`) | Verified (`tsc`, `plugin-props`, `tables-check`, `cargo check`) |
| **1. Skills Manager** | Tab `skills` in `customization-center` | None | Install used `global.home` | Migrated with `projectDirectory` support, scope toggle, remove/rollback | Verified (`tsc`, `plugin-props`) |
| **2. MCP Server Manager** | Tab `mcps` in `customization-center` | Built-in `features/mcp` | Install didn't persist MCP config | Migrated with import, live diagnostics (`POST /api/extension/mcp/test`), toggle, remove | Verified (`tsc`, `plugin-props`) |
| **3. Rules & Instructions Manager** | Tab `rules` in `customization-center` | None | Rules weren't injected into discovery | Migrated + `RulesAdapter` bridged into `ConfigInstructionPlugin` | Verified (`tsc`, `plugin-props`) |
| **4. Plugin Manager** | Tab `plugins` in `customization-center` | Built-in Rune plugin list | Shim strings lack sandbox host | Migrated inspect, capabilities/security display, toggle, remove, rollback (VM gap documented) | Verified (`tsc`, `plugin-props`) |
| **5. Imported Packages Manager** | Tab `packages` in `customization-center` | None | Temp-dir leak on inspect | Migrated composite package grouping, provenance, component breakdown, install/remove | Verified (`tsc`, `plugin-props`) |
| **6. Compatibility Adapters Manager** | Tab `adapters` in `customization-center` | None | None | Migrated gap analysis (`POST /api/extension/adapter/propose`), score, generated adapter preview | Verified (`tsc`, `plugin-props`) |

> **Rune Contract Assessment (Verified against `v2.6.7:packages/desktop/plugins/opencode.d.ts`)**:  
> - `ctx.AddSettingsPage`, `ctx.AddPanel`, `ctx.AddDialog`, `ctx.AddCommand`, `ctx.CreateEditor` are all supported (`contract = "1.22"`, verified in built-in `plugins/browser`, `plugins/pairing`, `plugins/updater`, `plugins/usage`).
> - `Server.RequestAsync` (GET/POST/PUT/PATCH/DELETE/HEAD), `Server.Resource`, `Server.Invalidate`, `Server.OnEvent` cover every `/api/extension/*` and `/api/project/*` route.
> - `ui.col`, `ui.row`, `ui.frame`, `ui.text`, `ui.badge`, `ui.button`, `ui.switch`, `ui.checkbox`, `ui.field`, `ui.select`, `ui.tabs`, `ui.code`, `ui.markdown`, `ui.virtualList`, `ui.fileTree`, `ui.tooltip`, `ui.divider`, `System.OpenPath`, `System.Reveal`, `System.CopyText` cover all UI primitives.
> - **Known contract limitation**: Rune plugins have no native OS file/folder-picker dialog or multipart file-upload widget. However, the existing Solid.js UI (`project-folders.tsx`, `project-attachments.tsx`) already accepts filesystem path/name/text-content inputs in modals — so **zero existing functionality is sacrificed**! (Enhancement note: path browsing can optionally use `Server.RequestAsync` to browse directories or `Workspace.OpenTree`.)

---

## C. Dynamic Multi-Folder Workspaces

| Feature | Existing Files | Upstream `v2.6.7` Equivalent | Conflicts / Existing Bugs Found | Migration & Repair Decision | Tests | Status |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **Project Lifecycle** (create, rename, archive, restore, safe delete) | `packages/core/src/workspace-manager/project.ts`, `packages/protocol/src/groups/project.ts`, `packages/server/src/handlers/project.ts` | Partial (`project.list`, `project.update`) | Reconciled with upstream | **Preserved & verified**; `deletePhysicalFiles: false` default intact | `acceptance.test.ts`, `workspace-manager.test.ts` | Verified (pass) |
| **Multi-Folder Workspace Service** (attach, detach, primary switch, relink, active/missing status, unified tree) | `packages/core/src/workspace-manager/multi-folder.ts`, `packages/schema/src/project-workspace.ts` | None | Missing HTTP routes; recursive `UnifiedNode` overflowed Effect 4.1.0 OpenAPI | **Preserved, exposed & fixed**: added `folders.{setPrimary,relink,tree}` routes and non-recursive `UnifiedNodeResponse` | `acceptance.test.ts`, `workspace-manager.test.ts`, `packages/protocol` tests | Verified (pass) |
| **Multi-Root VFS** (file access, search, tools) | `packages/core/src/file-access.ts`, `file-write.ts`, `tool/runtime.ts`, `packages/core/src/filesystem/search.ts`, `packages/core/src/tool/plugin/{read,write,edit,patch,glob,grep}.ts`, `workspace-folder.ts` | Refactored in `v2.6.7` | `locate` mismatch, `Environment.Failed` wrapping `ToolFailure`, multi-root `"."` ambiguity, stale `glob` `"null"`/`"undefined"` coercion | **Semantically merged & repaired** onto `v2.6.7` | `multi-root-vfs.test.ts` (22/22), `tool-search.test.ts`, `tool-edit.test.ts`, `tool-patch.test.ts` | Verified (pass) |
| **Multi-Folder UI** | `packages/desktop/plugins/workspace-folders/{plugin.toml,locales/en.json,init.js,view.js}` (migrated from deleted `project-folders.tsx`) | Deleted with `packages/app` | Legacy UI sent `{ path }` instead of `{ directory }` | **Migrated to Lane A Rune plugin** (`PALETTE_ORDER` 575, prebaked hash `7d2de1249bffa86b`) with `directory`, `setPrimary`, `relink`, status badges, unified explorer, and conversations | `tsc`, `plugin-props`, `tables-check`, `cargo check` | Verified (build/lint) |

---

## D. Project Attachments Engine

| Feature | Existing Files | Upstream `v2.6.7` Equivalent | Conflicts / Existing Bugs Found | Migration & Repair Decision | Tests | Status |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **Attachments Core Service** (`.opencode/attachments/`, persistence, MIME categorization, summary extraction, full-text search) | `packages/core/src/workspace-manager/attachments.ts` | None | Missing HTTP routes (`search`, `read`, `remove`) | **Preserved & exposed** all missing routes | `acceptance.test.ts`, `workspace-manager.test.ts` | Verified (pass) |
| **Multi-Conversations Coordinator** | `packages/core/src/workspace-manager/conversations.ts` | `Session` store in core | Missing HTTP routes (`create`, `rename`, `archive`) | **Preserved & exposed** all missing routes | `acceptance.test.ts`, `workspace-manager.test.ts` | Verified (pass) |
| **Agent Tool (`project_attachment`)** | `packages/core/src/tool/plugin/attachment.ts` | None | `internal.ts` modified upstream | **Preserved & re-registered** in `internal.ts` | `milestone4-integration.test.ts` | Verified (pass) |
| **Attachments UI** | `packages/desktop/plugins/project-attachments/{plugin.toml,locales/en.json,init.js,view.js}` (migrated from deleted `project-attachments.tsx`) | Deleted with `packages/app` | Legacy UI sent wrong payload and faked `remove` success in `catch` | **Migrated to Lane A Rune plugin** (`PALETTE_ORDER` 580, prebaked hash `8ccca976f23c039a`) using `filePath`, search, category filter, Markdown/Code preview, real `DELETE` remove | `tsc`, `plugin-props`, `tables-check`, `cargo check` | Verified (build/lint) |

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
- [x] Rust toolchain (`rustup`, `cargo`, `rustc` `1.99.1`, `rustfmt`, `clippy`, `wasm32-unknown-unknown`) and `gh` CLI v2.108.0 installed locally (`gh auth login` still pending user action)
- [x] Rune plugin contract PoC (`customization-center`) validated with `tsc --noEmit -p plugins/tsconfig.json`, `scripts/guardrails.ps1` (14/14), and full `cargo check -p opencode-desktop` (`exit 0`)
- [x] All three native Rune plugins migrated, registered in `prebaked_en.json` and `web-plugin-records-en.json` with verified FNV-1a-64 hashes
- [x] `v2.6.7` controlled 3-way merge committed on `nightly` as `41609c1aaa` (`main` untouched at `54e04b39f0`)
