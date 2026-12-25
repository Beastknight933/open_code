# Zevrik Rebranding Test & Verification Report

**Branch**: `nightly`  
**Environment**: Windows, Bun `1.4.4`, Node `v22.21.0`, Python `PIL 12.0.0`, Rust `1.99.1-x86_64-pc-windows-msvc`, PowerShell `7.7.1`  
**Date**: 2026-12-25

---

## 1. Executed Checks & Verbatim Results

| Check / Suite | Command | Result | Details |
| :--- | :--- | :--- | :--- |
| `MITNC-1.1` verbatim integrity | `Get-FileHash LICENSES/MITNC-1.1.txt -Algorithm SHA256` | **PASS** | `0949c23956044756098dd944286457dcaceb2d894a81a5b9e5705468c3a9b35b` — exact match to `the-shop/mitnc` `v1.1` release. |
| `zevrik` CLI shim syntax | `node --check packages/cli/bin/zevrik.cjs` | **PASS** (`exit 0`) | Clean shim forwarding to `opencode.cjs`. |
| Monorepo lint + typecheck | `bun run check` (repo root) | **PASS** (`exit 0`) | `35 successful, 35 total` (30.754s). |
| `packages/util` full suite | `bun test` (`packages/util`) | **PASS** (`exit 0`) | `223 pass, 1 skip, 0 fail` (881 `expect()` calls, 25 files, 1.73s). Confirms `zevrik` roots & `ZEVRIK_*` env vars. |
| `packages/protocol` full suite | `bun test` (`packages/protocol`) | **PASS** (`exit 0`) | `17 pass, 0 fail` (31 `expect()` calls, 6 files, 353ms). |
| `packages/client` full suite | `bun test` (`packages/client`) | **PASS** (`exit 0`) | `336 pass, 3 skip, 0 fail` (1,390 `expect()` calls, 28 files, 15.08s). Includes `ZEVRIK_STATE_DIR` priority and `OPENCODE_ENHANCED_STATE_DIR` fallback tests. |
| `packages/core` preload + custom + legacy migration | `bun test test/preload.test.ts test/extension test/workspace-manager test/integration` | **PASS** (`exit 0`) | `83 pass, 0 fail` (514 `expect()` calls, 15 files, 4.76s). Includes new non-destructive `opencode-enhanced` → `zevrik` migration + rollback test. |
| Rune plugin TypeScript checks | `bunx tsc --noEmit -p packages/desktop/plugins/tsconfig.json` | **PASS** (`exit 0`) | All 3 Zevrik Rune plugins (`customization-center`, `workspace-folders`, `project-attachments`). |
| Desktop guardrails + hash verification | `pwsh scripts/guardrails.ps1` (`packages/desktop`) | **PASS** (`exit 0`) | `14/14 passed in 0.7s`. `prebaked records: 2/2 match dormant::VERSION (4), hashes native 21/21, web 15/15`, `plugin-props: 0 error(s)`. |
| Incremental Desktop Rust compile | `cargo check -p opencode-desktop` (`packages/desktop`) | **PASS** (`exit 0`) | `Finished dev profile [unoptimized + debuginfo] target(s) in 7.04s` (16 pre-existing upstream warnings; fixed 1 `home` move error caught during rebrand in `sources.rs`). |
| Branding asset generation | `gen_zevrik_icons.py` (Pillow `12.0.0`) | **PASS** | Generated 4 vector SVGs + 7 Web PWA PNGs + `icon.ico` + `icon-1024.png` + `art-512.png` + 8 Linux PNG sizes. |
| SPDX header stamping | `stamp_and_hash.mjs` | **PASS** | Stamped `LicenseRef-MITNC-1.1` header on 22 Category 2 TS files (+ `config-migration.ts`, `zevrik.cjs`, and 3 Rune plugin `init.js` files = 27 files total). |

---

## 2. Not Executed / Environment-Dependent Limitations

- **Interactive Desktop GUI Launch / Installer Packaging**: Full native binary build (`cargo build --profile release-quick`) and Windows setup (`apps/installer`) were not run in this pass (`cargo check -p opencode-desktop` succeeded).
- **WebGPU Browser Build (`scripts/web.ps1 -NoServe`) & CLI Single-Binary Build**: Not executed in this session.
- **macOS `.icns` / `icon-prod` / `icon-dev` Icon Composer Rebuild**: Deferred to macOS packaging host (see `docs/BRANDING_ASSET_INVENTORY.md`).
- **Full Monorepo `packages/core`, `packages/server`, `packages/cli-rs`, and `packages/ai-rs` Test Suites**: Targeted suites covering all rebranded and migrated modules passed; full upstream suites remain optional CI checks (3 `project-icon.test.ts` symlink tests require Windows Developer Mode/elevation).
- **GitHub Repository Rename, Push, & Live CI Runs**: Intentionally deferred pending user approval and `gh auth login`.
- **Legal Review**: Mixed-license repository (`MIT` + `LicenseRef-MITNC-1.1`) should be reviewed by qualified legal counsel before broad commercial release.
