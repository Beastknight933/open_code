# Regression & Stabilization Report

**Branch**: `nightly`  
**Upstream Baseline**: `v2.6.7` (`e78283a2217c8c7501c5b45a4687ab1781f8e8c2`)  
**Environment**: Windows, Bun `1.4.4`, Node `v22.21.0`, Rust `1.99.1-x86_64-pc-windows-msvc` (`rustfmt 1.10.0`, `clippy 0.1.99`), PowerShell `7.7.1`, GitHub CLI `2.108.0`  
**Date**: 2026-12-25

---

## 1. Executed Checks & Verbatim Results

| Check / Suite | Command (CWD) | Result | Details |
| :--- | :--- | :--- | :--- |
| Monorepo lint + typecheck | `bun run check` (repo root) | **PASS** (`exit 0`) | `35 successful, 35 total` (23.119s). Includes `oxlint`, `ast-grep`, `check-greys.ts`, `providers.ts --check`, `provider-packages.ts --check`, turbo `typecheck`. One pre-existing upstream warning in `packages/ui/src/theme/v2/default-primitives.ts`. |
| Core `tsc` source-of-truth | `bun run typecheck:tsc` (`packages/core`) | **PASS** (`exit 0`) | `tsc -b tsconfig.json tsconfig.tests.json` |
| Desktop guardrails | `pwsh scripts/guardrails.ps1` (`packages/desktop`, cargo in `PATH`) | **PASS** (`exit 0`) | `14/14 passed in 24.7s` (`arch-check`, `file-size` [8 upstream warnings], `folder-shape`, `dialog-size`, `tables-check` [native 21/21, web 15/15], `plugin-props` [1465 ui calls, 1314 props tables, 0 errors], `external-open`, `net-trust`, `engine-revision`, `office-engine-revision`, `cursor-allow`, `text-clip`, `private-strings`, `motion-check`). |
| Rune plugin types | `bunx tsc --noEmit -p packages/desktop/plugins/tsconfig.json` | **PASS** (`exit 0`) | All 3 new plugins (`customization-center`, `workspace-folders`, `project-attachments`). |
| Rune Desktop compile check | `cargo check -p opencode-desktop` (`packages/desktop`) | **PASS** (`exit 0`) | `Finished dev profile [unoptimized + debuginfo] target(s) in 5m 09s` (16 pre-existing upstream warnings in `opencode-desktop` lib). Zig 0.17.0 bootstrapped + SHA-256 verified + `libghostty-vt` built. |
| Protocol + API Skill codegen | `bun run generate` (`packages/protocol`) | **PASS** (`exit 0`) | Regenerated `openapi.json` and core API skill. |
| Client + Rust CLI codegen | `bun run generate` (`packages/client`) | **PASS** (`exit 0`) | `api: 234 endpoints, 1334 items`, `flags: 26 flags`, `plugin-types-ts: 106 definitions, 551 of the API's schemas`, `js-host: compat.js 160 KiB`. |
| `packages/util` full suite | `bun test` (`packages/util`) | **PASS** (`exit 0`) | `223 pass, 1 skip, 0 fail` (881 `expect()` calls, 25 files, 1.82s). |
| `packages/protocol` full suite | `bun test` (`packages/protocol`) | **PASS** (`exit 0`) | `17 pass, 0 fail` (31 `expect()` calls, 6 files, 414ms). |
| `packages/client` full suite | `bun test` (`packages/client`) | **PASS** (`exit 0`) | `335 pass, 3 skip, 0 fail` (1389 `expect()` calls, 28 files, 7.32s). |
| `packages/core` custom suites | `bun test test/extension test/workspace-manager test/integration` (`packages/core`) | **PASS** (`exit 0`) | `79 pass, 0 fail` (475 `expect()` calls, 14 files, 2.24s). |
| `packages/core` `snapshot.test.ts` | `bun test --timeout 15000 test/snapshot.test.ts` (`packages/core`) | **PASS** (`exit 0`) | `15 pass, 0 fail` (51 `expect()` calls, 6.55s). Default 5s timeout hit on 1 concurrent git test on Windows; passed under 15s timeout. |
| `packages/core` targeted batch 2 | `bun test` (`preload`, `tool-read`, `tool-read-filesystem`, `tool-write`, `tool-patch`, `tool-search`, `tool-skill`, `config/discovery`, `config/config`, `config/skill`, `mcp/config`) | **PASS after fix** | Initial run: `256 pass, 3 skip, 1 fail` (`glob treats null and undefined as literal directory names`). Fixed in `glob.ts` and re-verified green in `tool-search.test.ts` (`557.58ms`). |
| `packages/core` targeted batch 1 | `bun test` (`file-access-path`, `file-access`, `instruction-discovery`, `instruction-state`, `preload`, `project`, `project-activate`, `project-icon`, `session-instructions`, `session-cwd-instructions`, `skill`, `skill-discovery`, `tool-edit`) | **PARTIAL** (2 fixed, 3 Windows env) | Initial run: `202 pass, 5 fail`. 2 `preload.test.ts` failures updated for `opencode-enhanced` and verified passing (`3/3` in batch 2). 3 `project-icon.test.ts` failures are unprivileged Windows `EPERM: operation not permitted, symlink`. |
| `packages/server` targeted suite | `bun test` (`client-mcp`, `codemode-api`, `config`, `fs`, `handler-policy`, `mcp-route`, `session-admit-location`, `skill`) | **PASS** (`exit 0`) | `27 pass, 0 fail` (408 `expect()` calls, 8 files, 12.23s). |
| Triage script checks | `bun script/github/close-prs.ts --help` + synthetic `shouldCloseIssue` check | **PASS** (`exit 0`) | Confirmed default repo `Beastknight933/open_code`, `.github/TEAM_MEMBERS` exists, decision logic behaves properly without calling GitHub write APIs. |

---

## 2. Not Executed / Environment-Limited Items

- **Interactive Desktop runtime GUI / `--snap` visual inspection & release binary packaging (`cargo build --profile release-quick`)**: Only `cargo check -p opencode-desktop` and `guardrails.ps1` were executed in this session.
- **Rune WebGPU browser bundle (`scripts/web.ps1 -NoServe`) & `packages/cli` full build**: Not built in this session.
- **Full `packages/core` and `packages/server` suites**: Targeted suites covering all touched modules (tools, config, skills, MCP, instructions, projects, files, security, UECE, workspace manager, snapshots, routes) were run; running every unrelated upstream suite and external-credential tests remains optional CI validation.
- **`packages/core/test/project-icon.test.ts` symlink tests (3 tests)**: Require Windows Developer Mode or elevated privileges (`EPERM: operation not permitted, symlink`).
- **Live GitHub Actions runs & raw historical log downloads**: Require `gh auth login` and pushing `nightly` to `origin`. No real issues or PRs were closed during testing.
- **External live provider / OAuth / hardware integrations**: Not executed (require external credentials).
- **Upstream `packages/cli-rs` and `packages/ai-rs` Cargo test suites**: Not compiled/tested in this session (`cli-rs` generated code was regenerated cleanly and `rustfmt`-formatted).
