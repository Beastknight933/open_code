# Dependency and Build System Audit

**Branch**: `nightly`  
**Date**: 2026-12-25

---

## 1. Dependency Inventory & Integrity

- **Root workspace**: `bun@1.4.4`, `package.json` (`"name": "zevrik"`, `"license": "SEE LICENSE IN LICENSE"`), `bun.lock` (`412,186 B`), `bun pm ls --all` (`1,068` lines).
- **Workspace packages**: Active workspaces under `packages/*`, `packages/plugins/*`, `services/*`, and `packages/data/*`.
- **Zero new dependencies added**: All optimizations (`parseMcpServerMap`, `readJsonArray`, `parseJsonObject`, global regex, bounded `Effect.forEach`) reuse existing `effect` (`Schema.UnknownFromJsonString`, `Effect.forEach`, `Effect.all`) APIs already in `catalog:`.
- **No blind major-version upgrades**: Upstream `v2.6.7` catalog pins (`effect: 4.1.0`, `typescript: 6.0.2`, `@typescript/native: 7.1.0-beta`, `drizzle-orm`, `solid-js: 1.9.17`, etc.) and 14 `patches/` entries are preserved verbatim for reproducibility.
- **Dependencies removed**: `0` (upstream `@opencode/core` deps were verified against `v2.6.7` baseline; removing upstream deps risks breaking runtime/optional loaders such as `miniflare`, `@number0/iroh`, `@anthropic-ai/claude-agent-sdk`, and `#workerd`/`#bun`/`#node` conditional imports).
- **Mixed-license manifests**: Root `package.json` and mixed workspaces (`core`, `schema`, `protocol`, `server`, `util`, `client`, `cli`) declare `"license": "SEE LICENSE IN LICENSE"`.

---

## 2. Orphaned Pre-`v2.6.7` Build Cache Directories (Cleanup Candidates)

These 12 directories have **0 git-tracked files** and contain only leftover `.turbo`, `.astro`, or `node_modules` directories from upstream packages removed in `v2.6.7`:

| Directory | Contents | Tracked Files | Safe to Remove? |
| :--- | :--- | ---: | :--- |
| `packages/app` | `.turbo, node_modules` | 0 | Yes (after approval) |
| `packages/console` | `app, resource` | 0 | Yes (after approval) |
| `packages/function` | `node_modules` | 0 | Yes (after approval) |
| `packages/gui-plugins` | `.turbo, node_modules` | 0 | Yes (after approval) |
| `packages/patchmark` | `.turbo, node_modules` | 0 | Yes (after approval) |
| `packages/posts` | `.astro, .turbo, node_modules` (untracked in `git status`) | 0 | Yes (after approval) |
| `packages/session-ui` | `.turbo, node_modules` | 0 | Yes (after approval) |
| `packages/stats` | `app, core, server` | 0 | Yes (after approval) |
| `packages/stories` | `node_modules` | 0 | Yes (after approval) |
| `packages/web` | `node_modules` | 0 | Yes (after approval) |
| `services/www` | `.astro, .turbo, node_modules` (untracked in `git status`) | 0 | Yes (after approval) |
| `services/changelog` | `.turbo, node_modules` | 0 | Yes (after approval) |

> **Do NOT delete**: `packages/effect-drizzle-sqlite` (`1` tracked file under `examples/`) and `packages/identity` (`6` tracked SVG/PNG marks).

None of these directories were deleted automatically because they were untracked/local cache trees.

---

## 3. Build System & Codegen Findings

- **Turbo (`turbo.json`)**: Uses the clean `transit` dependency-folding task graph with `concurrency=3` for `typecheck` / `typecheck:tsc`. No redundant build tasks changed.
- **Rust (`packages/desktop`)**: Incremental `cargo check -p opencode-desktop` completed in **7.04 s** after warm target cache. Windows Zig 0.17.0 rename retry (`crates/terminal/build.rs`) prevents transient Defender `os error 5`.
- **Codegen portability**: `packages/cli-rs/script/generate-api.ts` and `gen/{api,flags,js-host,plugin-types-ts}.ts` were fixed for Windows `fileURLToPath`. Remaining secondary scripts (`accents.ts`, `commands.ts`, `config.ts`, `entities.ts`, `grammars.ts`, `keybinds.ts`, `mime.ts`, `plugin-schema.ts`, `structured-patch.ts`, `themes.ts`, `time.ts`, `drift.ts`, `generate.ts`, `perf.ts`) still use `.pathname` and should be migrated if executed on Windows.
- **Dependency vulnerability audit**: `bun audit` / `cargo audit` were not run in this session (network/tooling limitation; recommend enabling in GitHub Actions after `gh auth login`).
