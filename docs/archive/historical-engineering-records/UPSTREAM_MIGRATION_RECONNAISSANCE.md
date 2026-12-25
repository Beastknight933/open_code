# Phase 1 — Upstream Migration Reconnaissance Report

**Date**: 2026-12-25  
**Independent Repository**: `Beastknight933/open_code` (`c:\Users\gaumi\Documents\GitHub\open_codeV2`)  
**Upstream Repository**: `anomalyco/opencode` (`c:\Users\gaumi\Documents\GitHub\opencode`)  
**Target Stable Release**: `v2.6.7` (`e78283a2217c8c7501c5b45a4687ab1781f8e8c2`)  
**Status**: Reconnaissance complete — **no source code, dependencies, branches, or `main` commits modified.**

---

## 1. Executive Summary

1. **Shared Git Ancestry Confirmed**: Although `Beastknight933/open_code` is an independent GitHub repository (not a GitHub fork), it **shares exact Git ancestry** with `anomalyco/opencode` via common root commit `4b0ea68d7af9a6031a7ffda7ad66e0cb83315750` and exact merge base `956e41fd17c85a2260ffe0a5ce9348c75e46240c` (`git merge-base main v2.6.7`). A controlled 3-way Git merge onto `nightly` is technically feasible and preserves full history.
2. **True Baseline ≠ Declared Version**: Root `package.json` declares `2.2.5`, while upstream `v2.2.5` is `4878a0e30f` (`release: v2.2.5 (#60744)`). The actual upstream base commit in `open_code` is **`956e41fd17`** (`refactor(ai): delete dead code and duplicate type names (#60781)`, 2026-10-31), which is **post-`v2.2.5`** (on upstream `dev`).
3. **Target Stable Release Verified**: Via the GitHub Releases API (`https://api.github.com/repos/anomalyco/opencode/releases`), **`v2.6.7`** (`e78283a2217c8c7501c5b45a4687ab1781f8e8c2`, published `2026-12-22T10:06:34Z`) is the latest official non-prerelease release. (`cli-rs-v0.1.0-preview.9` on 2026-12-23 is a prerelease; local `opencode` `dev` at `16cf4bee32` is untagged development code and will **not** be used as the target.)
4. **Compact Custom Footprint**: Only **90 files** differ between `956e41fd17` and `main` (`54e04b39f0`, `+15,259 / -488`), with **zero** custom changes in `packages/desktop`, `packages/tui`, `packages/cli`, or any `packages/*/package.json`. **65 files** are untouched by `v2.6.7`; **20 files** are modified in both; **5 files** are deleted in `v2.6.7` (all Solid.js UI files under removed `packages/app`, including symlink-typechanged `custom-elements.d.ts`).
5. **Major Blocker / Decision Point — Desktop Rewrite & Missing Rust Toolchain**:
   - In `v2.6.7`, upstream removed `packages/app`, `packages/web`, `packages/session-ui`, `packages/stories`, `packages/gui-plugins`, `packages/console`, `packages/stats`, `packages/function`, `packages/posts`, and `packages/patchmark`, replacing Electron (`bun --cwd packages/desktop dev`) with **OpenCode Rune** (Rust + WGPU + Psychoscript JS plugins + `wasm32`/WebGPU browser app under `packages/desktop/`).
   - **Local toolchain check**: `git 2.56.0`, `bun 1.4.4`, `node v22.21.0`, and `pwsh 7.7.1` are installed; **`cargo`, `rustc`, and `gh` are NOT installed** (checked `PATH`, `$env:USERPROFILE\.cargo\bin`, and `C:\Program Files\GitHub CLI`). Native Rust Rune builds cannot be compiled/verified locally until Rust is installed (or run in CI).
6. **GitHub Actions Root Cause Identified**: Across **333 historical runs** on `Beastknight933/open_code`, there are **75 failures** (`triage-close-prs`: **54 failures / 1 success**; `triage-close-issues`: **21 failures / 33 successes**). Both scripts hardcode `"anomalyco/opencode"` instead of reading `GITHUB_REPOSITORY` / `--repo "${{ github.repository }}"`, and both still use `actions/checkout@v4.3.1` (Node.js 20 deprecation warning on Node.js 24 runners). Note: `v2.6.7` upstream still hardcodes `"anomalyco/opencode"`.

---

## 2. Repository Relationship, Ancestry & Baseline

### 2.1 Git Ancestry

| Item | Value |
| :--- | :--- |
| **Independent Repo Remote** | `origin` → `https://github.com/Beastknight933/open_code.git` (sole remote) |
| **Independent Repo HEAD (`main`)** | `54e04b39f037a80503600e243bd9afc9060e6c91` (2026-11-03 16:52:35 +0530, `updates`, 21,815 commits) |
| **Upstream Repo Remote** | `origin` → `https://github.com/anomalyco/opencode.git` |
| **Upstream Local `dev` (NOT target)** | `16cf4bee32` (2026-12-24 22:22:11 -0600, 32,344 commits) |
| **Common Root Commit** | `4b0ea68d7af9a6031a7ffda7ad66e0cb83315750` (present in both repos) |
| **Independent Root Commit** | `dff8ac69ed60bd0c70bd3bafeef0ed2d35b67b2d` (`Initial commit`, README only) |
| **Exact Merge Base (`git merge-base main v2.6.7`)** | **`956e41fd17c85a2260ffe0a5ce9348c75e46240c`** (`refactor(ai): delete dead code and duplicate type names (#60781)`, 2026-10-31 01:46:14 -0500) |
| **Upstream `v2.2.5` Tag Commit** | `4878a0e30f` (`release: v2.2.5 (#60744)`) — predecessor to `956e41fd17` |
| **Target Stable Release Tag** | **`v2.6.7`** → `e78283a2217c8c7501c5b45a4687ab1781f8e8c2` (`release: v2.6.7`, 2026-12-22) |
| **Commits Between Base and Target** | **10,166 commits** (`956e41fd17..v2.6.7`), touching **18,539 files** |
| **Custom Commits After Base** | **9 commits** (`956e41fd17..54e04b39f0`), touching **90 files** (`+15,259 / -488`) |

> **Note**: Historical docs in `open_code` (`docs/audit/UPSTREAM_PRESERVATION.md` and `FINAL_DELIVERY_REPORT.md`) reference upstream commit `2e29481d5c7f8a79813587e2b1e4277b21e15b5f` (`v2.2.4`), which does not exist in `anomalyco/opencode` locally. The actual Git history contains `956e41fd17` (post-`v2.2.5`).

### 2.2 Custom Commit Chain (`956e41fd17..54e04b39f0`)

| SHA | Parent(s) | Date | Message | Scope |
| :--- | :--- | :--- | :--- | :--- |
| `7835eaef09` | `958f965d35`, `956e41fd17` | 2026-10-31 | Merge pull request #1 from anomalyco/dev | Upstream sync |
| `dff8ac69ed` | *(root)* | 2026-10-31 | Initial commit | Independent root README |
| `786d2969ef` | `dff8ac69ed` | 2026-10-31 | initiallisation | Initial independent import |
| `36fafa8cf5` | `7835eaef09` | 2026-10-31 | feat(ecosystem): integrate opencode upstream updates with universal agent ecosystem | UECE + APWM |
| `a9bd8bf3c4` | `786d2969ef`, `36fafa8cf5` | 2026-10-31 | Merge opencode source into main | Merged histories |
| `f5ffcb524a` | `a9bd8bf3c4` | 2026-10-31 | feat(ecosystem): sync opencode source updates with universal agent ecosystem | Ecosystem sync |
| `e0f459f6f1` | `f5ffcb524a` | 2026-10-31 | updates | Audit docs + `package.json` repo URL |
| `5b1447b74a` | `e0f459f6f1` | 2026-10-31 | updates | Multi-root VFS across `file-access.ts`, tools, `search.ts` + 813-line test |
| `54e04b39f0` | `5b1447b74a` | 2026-11-03 | updates | Multi-root VFS security remediation + 461 test lines |

### 2.3 Existing Branch & Tag Structure (`Beastknight933/open_code`)

| Ref | Location | SHA | Notes |
| :--- | :--- | :--- | :--- |
| `main` | local & `origin/main` | `54e04b39f0` | Current HEAD, clean working tree |
| `nightly` | `origin/nightly` **only** (no local branch yet) | `54e04b39f0` | Already exists on remote at exact same SHA as `main` |
| `backup-v225` | local only | `54e04b39f0` | Pre-migration backup branch |
| `backup-pre-sync` | local only | `786d2969ef` | Pre-ecosystem-sync backup branch |
| `refs/tags/v2.6.7` | local only (not on `origin`) | `e78283a221` | Target release tag is already fetched locally into `open_codeV2` |
| `refs/tags/v2.0.0` | local only | `63f7ceecbe` | Earlier upstream tag |

---

## 3. Target Upstream Release Verification

Queried `https://api.github.com/repos/anomalyco/opencode/releases?per_page=10`:

| Tag | Prerelease | Published (UTC) | Notes |
| :--- | :---: | :--- | :--- |
| `cli-rs-v0.1.0-preview.9` | **true** | 2026-12-23T17:54:15Z | Excluded (prerelease) |
| **`v2.6.7`** | **false** | **2026-12-22T10:06:34Z** | **Selected target (`e78283a221`)** |
| `v2.6.6` | false | 2026-12-20T07:28:46Z | Superseded |
| `v2.6.0` | false | 2026-12-17T08:44:52Z | Major Desktop rewrite to Rune |

---

## 4. Custom Feature Inventory & Doc-vs-Disk Discrepancies

### 4.1 Complete 90-File Custom Delta (`956e41fd17..54e04b39f0`)

- **Docs (28 files)**: Root `ARCHITECTURE.md`, `COMPATIBILITY_MATRIX.md`, `FINAL_DELIVERY_REPORT.md`, `IMPLEMENTATION_PLAN.md`, `README.md` (M), `SECURITY.md` (M), `TESTING.md`; plus 14 files under `docs/` and 7 files under `docs/audit/`.
- **Config / Generated Client (5 files)**: `package.json` (M — only `repository.url` changed to `Beastknight933/open_code.git`), plus 4 generated SDK files under `packages/client/src/{effect,promise}/`.
- **Schema / Protocol / Server (10 files)**:
  - Added: `packages/schema/src/extension.ts`, `packages/schema/src/project-workspace.ts`, `packages/protocol/src/groups/extension.ts`, `packages/server/src/handlers/extension.ts`.
  - Modified: `packages/schema/src/index.ts`, `packages/protocol/src/api.ts`, `packages/protocol/src/groups/project.ts`, `packages/server/src/handlers.ts`, `packages/server/src/handlers/project.ts`, `packages/server/src/routes.ts`.
- **Core UECE (`packages/core/src/extension/`, 10 added files)**: `index.ts`, `detector.ts`, `adapter-generator.ts`, `github.ts`, `registry.ts`, `security.ts`, `mcp/manager.ts`, `plugin/adapter.ts`, `rules/adapter.ts`, `skills/adapter.ts`.
- **Core Workspace Manager (`packages/core/src/workspace-manager/`, 6 added files)**: `index.ts`, `project.ts`, `multi-folder.ts`, `attachments.ts`, `conversations.ts`, `config-migration.ts`.
- **Core Tool Plugins & Multi-Root VFS (12 files)**:
  - Added: `packages/core/src/tool/plugin/{attachment,universal-extension,workspace-folder}.ts`.
  - Modified: `packages/core/src/plugin/internal.ts`, `packages/core/src/file-access.ts`, `packages/core/src/filesystem/search.ts`, `packages/core/src/tool/plugin/{edit,glob,grep,patch,read,write}.ts`.
- **Core Tests (12 added files)**: `packages/core/test/extension/*.test.ts` (6), `packages/core/test/workspace-manager/*.test.ts` (4, including `multi-root-vfs.test.ts`), `packages/core/test/integration/{milestone4-integration,milestone5-e2e}.test.ts` (2).
- **Solid.js Web/Desktop UI (`packages/app/`, 7 files)**:
  - Added: `packages/app/src/settings/workspaces/{project-attachments,project-folders}.tsx`.
  - Modified: `packages/app/src/settings/workspaces/project-extensions.tsx` (+1,271/−; implements the 6 tabs: `skills`, `mcps`, `rules`, `plugins`, `packages`, `adapters`), `packages/app/src/settings/{route.ts,search-index.ts,shell.tsx}`.
  - Typechanged (symlink → regular file): `packages/app/src/custom-elements.d.ts`.
- **Zero custom changes** in `packages/desktop/`, `packages/tui/`, `packages/cli/`, or any `packages/*/package.json`.
- **Zero Electron coupling** in any custom schema/core/protocol/server file (`git grep electron` returned 0 hits).

### 4.2 Verified Documentation-vs-Code Discrepancies

| Claim in Existing Docs | Verified Reality on Disk |
| :--- | :--- |
| `FINAL_DELIVERY_REPORT.md` cites `packages/app/src/settings/customization/customization-center.tsx` | **Does not exist.** The 6-tab Customization Center (`skills`, `mcps`, `rules`, `plugins`, `packages`, `adapters`) actually lives in `packages/app/src/settings/workspaces/project-extensions.tsx`. |
| `FINAL_DELIVERY_REPORT.md` lists built binaries in `dist/desktop/app/OpenCode Dev.exe` and `packages/cli/dist/` | **Missing on disk** (previously flagged as `RISK-05` in `docs/TECHNICAL_RISKS.md`). |
| Docs describe `ExtensionSecurity` as a "Static AST security scanner" | [`packages/core/src/extension/security.ts`](file:///c:/Users/gaumi/Documents/GitHub/open_codeV2/packages/core/src/extension/security.ts) uses **line-by-line regex matching** (`SUSPICIOUS_PATTERNS`) plus `path.normalize` checks — not an AST parser. |
| Docs describe `~/.config/opencode-enhanced` as active fork data isolation | Only [`packages/core/src/workspace-manager/config-migration.ts`](file:///c:/Users/gaumi/Documents/GitHub/open_codeV2/packages/core/src/workspace-manager/config-migration.ts) reads `OPENCODE_ENHANCED_CONFIG_DIR` / `opencode-enhanced`. Core runtime [`packages/util/src/global.ts`](file:///c:/Users/gaumi/Documents/GitHub/open_codeV2/packages/util/src/global.ts#L12) still sets `const app = "opencode"`. |
| `TECHNICAL_RISKS.md` flags MCP install & rules injection as open P0 gaps | **Confirmed open**: `packages/server/src/handlers/extension.ts` does not persist MCP configs to `opencode.json` / reload `Mcp.Service`; `RulesAdapter` is not wired into `ConfigInstructionPlugin`. |
| `TECHNICAL_RISKS.md` flags plugin sandbox & skill script path injection as open | **Confirmed open**: `PluginAdapter` emits JS shim strings without an isolated worker/VM host; `SkillTool` does not expose nested `scripts/` paths. |
| `FINAL_DELIVERY_REPORT.md` cites upstream baseline `2e29481d` (`v2.2.4`) and 69 changed files | Actual merge base is `956e41fd17` (post-`v2.2.5`), and current delta is **90 files** after multi-root VFS commits `5b1447b74a` / `54e04b39f0`. |
| `FEATURE_STATUS_MATRIX.md` says 14 multi-root VFS tests vs `DEVELOPMENT_ROADMAP.md` says 22/22 | Needs fresh baseline execution in Phase 7. |

---

## 5. Architectural Differences (`956e41fd17` → `v2.6.7`)

### 5.1 Workspace Package & Service Changes

| Category | Removed in `v2.6.7` | Added in `v2.6.7` |
| :--- | :--- | :--- |
| **`packages/`** | `app`, `console`, `function`, `gui-plugins`, `patchmark`, `posts`, `session-ui`, `stats`, `stories`, `web` (10 removed) | `ai-rs`, `cli-rs`, `data`, `locale`, `nav-menus` (5 added) |
| **`services/`** | `changelog`, `www` | `data`, `legacy`, `site` |

### 5.2 Desktop & Web Architecture Shift

| Dimension | `open_code` (`2.2.5` baseline) | Upstream `v2.6.7` |
| :--- | :--- | :--- |
| **Desktop Engine** | Electron + `electron-vite` + `electron-builder` | **OpenCode Rune** (Rust + WGPU: Metal/DX12/Vulkan) |
| **Browser / Web UI** | Solid.js (`packages/app` + `packages/web`) | `packages/desktop/apps/web` (`wasm32`/WebGPU compiling `opencode-desktop`) |
| **UI Extensibility** | Solid.js components in `packages/app/src/` | **Lane A**: Psychoscript CommonJS plugins (`packages/desktop/plugins/<id>/{plugin.toml,init.js}`, `contract = "1.5"`, hot-reloaded without Rust compiles) · **Lane B**: Rust feature crates (`packages/desktop/features/<id>/`) · **Lane C**: Shared crates (`packages/desktop/crates/<id>/`) |
| **Desktop `dev` Command** | `bun --cwd packages/desktop dev` | `cd packages/desktop && cargo run -p opencode-desktop` |
| **Desktop Test Policy** | Vitest/Bun tests under `packages/desktop` | Zero automated tests in `packages/desktop` (policy: `scripts/guardrails.*` + `--snap` / `--tree` / `--script` headless rendering) |
| **New Rust Sibling Packages** | None | `packages/ai-rs` (`opencode-ai`, 38 providers, parity with `packages/ai`), `packages/cli-rs` (`opencode-native`, OpenTUI Rust client) |

### 5.3 Root Dependency Catalog Delta (`956e41fd17` → `v2.6.7`)

- **Workspaces**: replaced `packages/console/*` and `packages/stats/*` with `packages/data/*`.
- **Removed**: `@effect/opentelemetry`, `@astrojs/starlight`, `astro`, `sst`, `electron` (from `trustedDependencies`).
- **Added**: `@anomaly/tear` (`0.3.1`), `@anomaly/tear-browser` (`0.3.1`), `@effect/sql-sqlite-node` (`4.1.0`), `@hona/strobe` (`0.44.1`).
- **Bumped**: `@opentui/{core,keymap,solid}` `0.8.0` → `0.9.18`, `cross-spawn` `7.0.6` → `7.1.2`, `oxlint` / `@oxlint/plugins` `1.60.0` → `1.93.0`.
- **Lint script**: `oxlint && ast-grep scan --rule script/ast-grep/dialog-size.yml packages && bun script/check-greys.ts && bun run --cwd packages/ai script/providers.ts --check && bun run --cwd packages/core script/provider-packages.ts --check`.
- **OpenCode custom deps**: None (`packages/*/package.json` unchanged in `open_code`).

### 5.4 Exact 3-Way Merge Overlap (25 of 90 Custom Files)

| Overlap Group | Files | Upstream `v2.6.7` Action | Conflict Risk |
| :--- | :--- | :--- | :--- |
| **Deleted Solid.js UI (5)** | `packages/app/src/settings/{route.ts,search-index.ts,shell.tsx,workspaces/project-extensions.tsx}` + `packages/app/src/custom-elements.d.ts` (symlink typechange) | **Deleted** (entire `packages/app` removed) | **Critical (architecture)** — must migrate UI, not just resolve text conflict (`custom-elements.d.ts` obsolete) |
| **Generated Client SDK (4)** | `packages/client/src/{effect/api/api.ts,effect/generated/client.ts,promise/generated/client.ts,promise/generated/types.ts}` | Modified | Low — regenerate with `bun run generate` from `packages/client` |
| **Root Metadata (2)** | `package.json`, `README.md` | Modified | Low — adopt `v2.6.7`, retain `Beastknight933/open_code.git` repo URL & Enhanced OpenCode README sections |
| **Schema/Protocol/Server Wiring (5)** | `packages/schema/src/index.ts`, `packages/protocol/src/api.ts`, `packages/protocol/src/groups/project.ts`, `packages/server/src/handlers.ts`, `packages/server/src/routes.ts` (`handlers/project.ts` unchanged upstream) | Modified (small except `routes.ts`: +153/−) | Low–Medium — re-apply small additive registrations |
| **Core Tool & VFS Layer (9)** | `packages/core/src/file-access.ts` (+371/− upstream), `filesystem/search.ts`, `plugin/internal.ts` (+208/−), `tool/plugin/{edit,glob,grep,patch,read(+410/−),write}.ts` | Substantially refactored | **High** — careful semantic 3-way merge of multi-root VFS logic |
| **Untouched Net-New (65)** | All `packages/core/src/extension/*`, `workspace-manager/*`, 3 new tools, 3 new schema/protocol/server files, 12 tests, docs, 2 new `.tsx` files | Untouched | Low (except API drift against `v2.6.7` core exports; 2 `.tsx` files orphaned if `packages/app` removed) |

---

## 6. GitHub Actions Reconnaissance (Preliminary — Full Report in Phase 6)

Queried `https://api.github.com/repos/Beastknight933/open_code/actions/runs` (333 total runs fetched):

| Workflow | Success | Failure | Skipped | Notes |
| :--- | :---: | :---: | :---: | :--- |
| `triage-compliance-close` | 171 | 0 | 0 | Uses `context.repo.owner` / `context.repo.repo` |
| `triage-close-prs` | 1 | **54** | 0 | Latest failure: run #55 (`2026-12-25T02:14:20Z`), step `Close old PRs without enough positive reactions`, exit code 1. Only success: run #49 (`2026-12-19`). |
| `triage-close-issues` | 33 | **21** | 0 | Latest failure: run #54 (`2026-12-25T08:25:33Z`), step `Close stale issues`, exit code 1. Alternating success/failure since run #3 (`2026-11-03`). |
| `nightly-beta` | 0 | 0 | 53 | Guarded by `if: github.repository == 'anomalyco/opencode'` |

### Confirmed Code Findings & Warnings
1. **Hardcoded upstream repo in triage scripts** (still hardcoded in `v2.6.7` too):
   - [`script/github/close-issues.ts`](file:///c:/Users/gaumi/Documents/GitHub/open_codeV2/script/github/close-issues.ts#L3): `const repo = "anomalyco/opencode"` — uses `GITHUB_TOKEN` scoped to `Beastknight933/open_code`. Read-only GET succeeds on public repo; any write (comment/close) fails with HTTP 403 (strongly explaining alternating success/failure — requires authenticated run logs to confirm exact HTTP line).
   - [`script/github/close-prs.ts`](file:///c:/Users/gaumi/Documents/GitHub/open_codeV2/script/github/close-prs.ts#L5): `const defaultRepo = "anomalyco/opencode"` and `triage-close-prs.yml` omits `--repo "${{ github.repository }}"`.
2. **Hardcoded `anomalyco/opencode` guards across 10 workflows & 5 release scripts**: `bot-nix-hashes.yml`, `deploy-changelog.yml`, `deploy-files.yml`, `deploy-posts.yml`, `deploy-update.yml`, `deploy-www.yml`, `deploy.yml`, `nightly-beta.yml`, `release-dry-run.yml`, `release.yml`.
3. **Node.js 20 deprecation warnings**: Multiple workflows pin `actions/checkout@34e11487...` (`v4.3.1`), `actions/checkout@f43a0e5f...` (`v3.6.0`), `actions/setup-node@49933ea5...` (`v4.4.0`), `actions/upload-artifact@ea165f8d...` (`v4.6.2`), `actions/download-artifact@d3f86a10...` (`v4.3.0`), `actions/cache@0057852b...` (`v4.3.0`), and `aws-actions/configure-aws-credentials@7474bc46...` (`v4.3.1`), while `check-nix.yml` already uses `actions/checkout@de0fac2e...` (`v6.0.2`).
4. **Upstream workflow changes in `v2.6.7`**: Added `check-ai-rs.yml`, `check-cli-rs.yml`, `check-desktop.yml`, `check-docs.yml`, `bot-catalog-refresh.yml`, `deploy-site.yml`, `release-ai-rs.yml`, `release-cli-rs.yml`, `triage-close-linked.yml`, `triage-slop.yml`, `_build-desktop.yml`, `_build-engines.yml`. Note: raw GitHub Actions job logs require authenticated access (`gh` is not installed locally).

---

## 7. Migration Risks

| ID | Risk | Severity | Impact & Mitigation |
| :--- | :--- | :---: | :--- |
| **R1** | `packages/app` & Electron `packages/desktop` removed in `v2.6.7` | **CRITICAL** | Breaks all 3 custom UI panels (`project-extensions.tsx`, `project-folders.tsx`, `project-attachments.tsx`) and `bun --cwd packages/desktop dev`. Requires explicit UI migration decision (Section 8.2). |
| **R2** | `cargo` / `rustc` / `gh` missing locally | **HIGH** | Cannot compile/snap/guardrail-check Rune Rust Desktop/Web or fetch authenticated CI logs locally without installing Rust (and optionally `gh`). |
| **R3** | Heavy upstream refactor in `file-access.ts` (+371/−) & `read.ts` (+410/−) | **HIGH** | High merge-conflict risk with multi-root VFS changes; must re-port semantics onto `v2.6.7` APIs and run `multi-root-vfs.test.ts`. |
| **R4** | Unwired P0 runtime bridges in current `open_code` | **HIGH** | MCP install doesn't persist to `opencode.json`/reload `Mcp.Service`; `RulesAdapter` isn't wired into instruction discovery; `Global.Service` isn't wired to `opencode-enhanced`. Must be fixed in Phase 5, not silently dropped. |
| **R5** | Upstream `v2.6.7` `HttpApi` & `cli-rs` generation contract | **MEDIUM** | Adding custom routes (`extension`, `project`) requires `bun run generate` from `packages/client` (which also updates `packages/cli-rs` API files and needs `rustfmt` if present). |
| **R6** | `ExtensionSecurity` is regex-only, not AST; plugin sandbox missing | **MEDIUM** | Document accurately and strengthen validation (zip-slip, archive extraction, symlink handling, permission boundaries) in Phase 5. |
| **R7** | `close-issues.ts` / `close-prs.ts` still hardcode `anomalyco/opencode` in `v2.6.7` | **MEDIUM** | Merging `v2.6.7` alone will **not** fix the 75 CI failures; must update scripts and workflows to use `GITHUB_REPOSITORY` / `--repo`. |
| **R8** | Upstream `v2.6.7` removes `packages/app` test/storybook & changes `packages/desktop` to zero-test policy | **MEDIUM** | Custom UI verification strategy must adapt (guardrails + Rune headless `--snap`/`--tree`/`--script` or legacy UI tests). |

---

## 8. Recommended Integration Strategy

### 8.1 Git & Backend Merge Strategy (Recommended)

1. Check out local `nightly` tracking `origin/nightly` (already at `54e04b39f0`, matching `main` and `backup-v225`). Never touch `main`.
2. Perform a **controlled 3-way merge** on `nightly`: `git merge --no-commit --no-ff v2.6.7` (leverages exact shared merge base `956e41fd17`, preserves all 9 custom commits and all 10,166 upstream commits without rewriting history or force-pushing).
3. Accept `v2.6.7` as the base for `packages/ai`, `packages/ai-rs`, `packages/cli`, `packages/cli-rs`, `packages/tui`, `packages/desktop` (Rune), `packages/data`, `packages/locale`, `packages/nav-menus`, and root dependency catalog (preserving `Beastknight933/open_code.git` metadata in `package.json`).
4. Preserve all 65 net-new backend/core/schema/protocol/server/test files verbatim, reconcile the 6 wiring files (`schema/index.ts`, `protocol/api.ts`, `protocol/groups/project.ts`, `server/handlers.ts`, `server/handlers/project.ts`, `server/routes.ts`), semantically re-apply multi-root VFS across `file-access.ts`, `filesystem/search.ts`, `plugin/internal.ts`, and `tool/plugin/{edit,glob,grep,patch,read,write}.ts`, then regenerate `packages/client`.
5. Fix the open runtime bugs (MCP live persistence & reload, Rules prompt injection, `Global.Service` `opencode-enhanced` isolation, `ExtensionSecurity` & archive safety, multi-root VFS regressions) in focused commits on `nightly`.
6. Repair GitHub Actions (`close-issues.ts`, `close-prs.ts`, `triage-close-*.yml`, repo guards, Node 20 → Node 24-compatible action pins) on `nightly` with dry-run validation.

### 8.2 Desktop & Web UI Migration Options (Needs Your Decision)

Because `v2.6.7` completely removes Solid.js `packages/app` and Electron `packages/desktop`, choose how to preserve the **6-tab Customization Center** (`project-extensions.tsx`), **Multi-Folder Workspaces** (`project-folders.tsx`), and **Project Attachments** (`project-attachments.tsx`):

- **Option A (Recommended — Native Rune Plugins, Zero Rust Edits)**: Adopt `v2.6.7`'s Rune `packages/desktop` (both native Desktop and `apps/web` `wasm32`/WebGPU) and port all three custom UI panels into **Lane A Psychoscript JS plugins** under `packages/desktop/plugins/` (`customization-center`, `workspace-folders`, `project-attachments`), using `contract = "1.5"` dialogs/panels/settings views. Preserves full Desktop/Web parity and hot-reload, stays idiomatic with `v2.6.7`, and requires zero `struct App` changes. *(Note: full binary compilation/snapshot testing requires installing Rust `cargo`/`rustc` locally or running `check-desktop.yml` in CI.)*
- **Option B (Hybrid Transitional — Keep Legacy `packages/app` Alongside Rune)**: Retain `packages/app` (Solid.js web UI) temporarily under a separate workspace alongside Rune `packages/desktop` during a transitional release. Keeps existing TSX panels immediately runnable with Bun/Vite, **but** carries orphaned upstream web dependencies that diverge from `v2.6.7`'s dependency lockfile and must be migrated later.
- **Option C (Keep Electron `packages/desktop` + `packages/app` on `v2.6.7` Core)**: Upgrade core/server/protocol/ai/cli/tui to `v2.6.7` while holding back `packages/desktop` and `packages/app` on the `2.2.5` Electron stack. Avoids Rust dependency **but** forfeits `v2.6.7`'s Desktop/Web improvements and diverges severely from upstream.

---

## 9. Next Steps (Awaiting Phase 1 Sign-Off)

Before modifying any branch, source file, or dependency:
1. Confirm **UI migration strategy** (Option A, B, or C above).
2. Confirm whether **Rust (`cargo`/`rustc`)** will be installed locally (and optionally `gh` CLI for authenticated CI run logs), or whether Rust builds should be validated via GitHub Actions.
3. Confirm whether **`Global.Service`** (`packages/util/src/global.ts`) should be updated to default to `opencode-enhanced` (matching `config-migration.ts` and your documented independent identity) or stay env-override-only (`OPENCODE_ENHANCED_CONFIG_DIR`).
4. Confirm whether to proceed on local `nightly` (tracking existing `origin/nightly`) into **Phase 2 (`docs/CUSTOM_FEATURE_PRESERVATION_MATRIX.md`)** and **Phase 3 (controlled merge of `v2.6.7`)**.
