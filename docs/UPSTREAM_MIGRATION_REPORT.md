# Upstream Migration Report — Enhanced OpenCode (`v2.6.7`)

**Repository**: `Beastknight933/open_code` (`c:\Users\gaumi\Documents\GitHub\open_codeV2`)  
**Integration Branch**: `nightly` (tracking `origin/nightly`)  
**Protected Branch**: `main` (untouched at `54e04b39f0`)  
**Backups**: `backup-v225` (`54e04b39f0`), `backup-pre-sync` (`786d2969ef`)  
**Date**: 2026-12-25

---

## 1. Baseline & Target Release

| Field | Value |
| :--- | :--- |
| Original declared version (`package.json`) | `2.2.5` |
| Upstream `v2.2.5` tag commit | `4878a0e30f` |
| Actual shared Git merge base | `956e41fd17c85a2260ffe0a5ce9348c75e46240c` (post-`v2.2.5`) |
| Target official stable release | `v2.6.7` (`e78283a2217c8c7501c5b45a4687ab1781f8e8c2`, non-prerelease published `2026-12-22T10:06:34Z`) |
| Upstream commits incorporated | `10,166` (`956e41fd17..e78283a221`) |
| Integration merge commit on `nightly` | `41609c1aaa` (`Merge tag 'v2.6.7' into nightly`) |
| Diff vs `771748161d` (pre-merge docs commit) | `18,556 files changed, 3,455,361 insertions(+), 679,124 deletions(-)` |

Because the repositories share true Git ancestry at `956e41fd17`, a controlled three-way merge (`git merge --no-commit --no-ff v2.6.7`) was executed on `nightly` after completing `docs/UPSTREAM_MIGRATION_RECONNAISSANCE.md`, `docs/CUSTOM_FEATURE_PRESERVATION_MATRIX.md` (committed as `771748161d`), local Rust toolchain installation, and the Rune plugin proof-of-concept validation.

No force-push, history rewrite, or modification to `main` was performed.

---

## 2. Major Architectural Changes Absorbed

1. **Desktop & Web UI (`packages/app` → `packages/desktop` Rune)**: Upstream `v2.6.7` removed the Electron/Solid.js `packages/app` workspace and replaced it with a native Rust/WGPU Rune workspace (`packages/desktop`) with Lane A Psychoscript CommonJS plugins (`contract = "1.22"`).
2. **File Access & Cross-Environment Tooling**: `packages/core/src/file-access.ts`, `filesystem/search.ts`, `file-write.ts`, `tool/runtime.ts`, and `tool/plugin/{read,write,edit,patch,glob,grep}.ts` gained cross-environment/machine/sandbox support, `FileWrite`, and `ToolSearch`.
3. **Internal Plugin Graph**: `packages/core/src/plugin/internal.ts` moved to a declarative `nodes` array architecture.
4. **Rust CLI & Protocol Tooling**: Added `packages/cli-rs` code generation (`generate:api`) driven from `@opencode/protocol` and `packages/protocol/openapi.json`.
5. **Independent Application Identity**: Runtime paths were moved from `opencode` / `rune-opencode` to `opencode-enhanced` / `rune-opencode-enhanced` with environment-variable overrides and non-destructive migration from upstream OpenCode directories.

---

## 3. Merge Conflicts Resolved (17 Total, 0 Unmerged)

| File | Resolution Strategy |
| :--- | :--- |
| `README.md` | Merged Enhanced OpenCode identity and custom capabilities with `v2.6.7` Rune architecture documentation. |
| `packages/server/src/routes.ts` | Retained upstream `HttpEffect`, `HttpRouter`, `UrlParams`, `PushList`/`PushSender`/`PushWatcher` alongside custom `AppProcess`, `ProjectOperations`, `MultiFolderWorkspace`, `ProjectAttachments`, `ProjectConversations`, and `ExtensionRegistry`. |
| `packages/core/src/plugin/internal.ts` | Adopted `v2.6.7` `nodes` array pattern and registered `ProjectAttachments.node`, `MultiFolderWorkspace.node`, and `ExtensionRegistry.node`. |
| `packages/core/src/filesystem/search.ts` | Preserved `v2.6.7` `sep`/`environment`/`hidden: true` parameters and kept multi-folder scan loop guarded by `environment.local`. |
| `packages/core/src/file-access.ts` | Retained upstream cross-environment/sandbox design and integrated `resolveMultiFolder` + `checkSymlinkEscape` into both `locate` (for accurate mutation locking) and `resolve`. |
| `packages/core/src/tool/plugin/read.ts` | Merged onto `v2.6.7` `Config`/`maxBytes` API while keeping multi-folder resolution. |
| `packages/core/src/tool/plugin/write.ts` | Merged onto `v2.6.7` `FileWrite` service while keeping multi-folder resolution. |
| `packages/core/src/tool/plugin/edit.ts` | Merged onto `v2.6.7` `FileWrite` and locking flow while keeping multi-folder resolution. |
| `packages/core/src/tool/plugin/patch.ts` | Merged onto `v2.6.7` (`Result` import, `FileWrite`) while keeping multi-folder resolution. |
| `packages/core/src/tool/plugin/glob.ts` | Merged onto `v2.6.7` `ToolSearch`; skipped `access.resolve(".")` on multi-root workspaces to prevent false ambiguity errors; restored literal `"null"`/`"undefined"` path handling in post-merge stabilization. |
| `packages/core/src/tool/plugin/grep.ts` | Merged onto `v2.6.7` `ToolSearch`/`Config`; skipped `access.resolve(".")` on multi-root workspaces. |
| `packages/client/src/promise/generated/types.ts` | Regenerated cleanly via `bun run generate` from `packages/client` (not hand-edited). |
| `packages/app/src/custom-elements.d.ts` | Accepted upstream deletion (`packages/app` removed in `v2.6.7`); original preserved in `main` / `backup-v225`. |
| `packages/app/src/settings/route.ts` | Accepted upstream deletion; replaced by Rune `ctx.AddSettingsPage` registration. |
| `packages/app/src/settings/search-index.ts` | Accepted upstream deletion; replaced by Rune plugin settings registration. |
| `packages/app/src/settings/shell.tsx` | Accepted upstream deletion; replaced by Rune plugin settings shell. |
| `packages/app/src/settings/workspaces/project-extensions.tsx` | Accepted upstream deletion; migrated to `packages/desktop/plugins/customization-center/`. |

In addition, orphaned custom files `packages/app/src/settings/workspaces/project-attachments.tsx` and `project-folders.tsx` were removed after migrating their functionality to native Rune plugins (originals remain preserved in `main` and `backup-v225`).

---

## 4. Custom Feature Migration Decisions

- **UECE (`packages/core/src/extension/*`, `packages/schema/src/extension.ts`, `packages/protocol/src/groups/extension.ts`, `packages/server/src/handlers/extension.ts`)**: Preserved and repaired (runtime wiring for `RulesAdapter`, MCP config persistence to `opencode.json`, temp-dir cleanup, `projectDirectory` support, `groupNames` SDK mapping, PAT header auth, subpath traversal guards).
- **Dynamic Multi-Folder Workspaces & Project Attachments**: Core services preserved; missing HTTP routes exposed (`project.folders.{setPrimary,relink,tree}`, `project.attachments.{search,read,remove}`, `project.conversations.{create,rename,archive}`); non-recursive `UnifiedNodeResponse` added to resolve Effect 4.1.0 OpenAPI schema serialization stack overflow.
- **Native Rune Plugins (Option A — all 3 migrated under `packages/desktop/plugins/`)**:
  - `customization-center` (6 tabs: Skills, MCP, Rules, Plugins, Packages, Compatibility Adapters; FNV-1a-64 hash `8aadfdae7caa3e5e`)
  - `workspace-folders` (Roots, Unified Explorer, Conversations; FNV-1a-64 hash `7d2de1249bffa86b`)
  - `project-attachments` (Category filter, search, add by path, preview, real remove; FNV-1a-64 hash `8ccca976f23c039a`)
  - Registered in `packages/desktop/apps/desktop/src/plugin_host/runtime/prebaked_en.json` and `packages/desktop/apps/desktop/assets/web-plugin-records-en.json`.
- **Protocol & Generated SDKs**: Regenerated `packages/protocol/openapi.json`, core API skill, `packages/client` (Effect + Promise), and `packages/cli-rs` (`api: 234 endpoints, 1334 items`, `flags: 26`, `plugin-types-ts: 106 defs`, `js-host: 160 KiB`).

---

## 5. Untracked Workspace Artifacts Observed

- `packages/posts/` and `services/www/` contain untracked `.astro`, `.turbo`, and `node_modules` cache directories left over from pre-`v2.6.7` workspace packages removed upstream (not part of `v2.6.7` and not committed).
- Stray `packages/cli-rs/script/crates/` generated by the Windows backslash bug in `packages/cli-rs/script/gen/api.ts` was removed after fixing `api.ts` and regenerating the real `packages/cli-rs/crates/` files.
