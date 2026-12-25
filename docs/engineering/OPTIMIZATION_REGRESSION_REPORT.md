# Optimization Regression Report

**Branch**: `nightly`  
**Recovery Branch**: `backup-pre-optimize` (`63c78ec23d`)  
**Environment**: Windows, Bun `1.4.4`, Node `v22.21.0`, Rust `1.99.1-x86_64-pc-windows-msvc`, PowerShell `7.7.1`  
**Date**: 2026-12-25

---

## 1. Pre- vs Post-Optimization Verification Matrix

| Check / Suite | Pre-Optimization Baseline | Post-Optimization Result | Status |
| :--- | :--- | :--- | :--- |
| `bun run check` (repo root, 35 tasks) | `35/35` (`30.754 s`) | `35/35` (`13.916 s` turbo, `16.228 s` wall) | **PASS** (`exit 0`) |
| `packages/core` `bun run typecheck:tsc` | `exit 0` | `exit 0` (caught & fixed `FolderStatus` narrowing + `Schema.fromJsonString(Schema.Unknown)`) | **PASS** (`exit 0`) |
| `packages/core` custom + `preload` suite | `80 pass, 0 fail, 492 expect()` (14 files) | `85 pass, 0 fail, 519 expect()` (15 files, `2.46 s`) | **PASS** (`exit 0`) |
| `packages/util` full suite | `223 pass, 1 skip, 0 fail` (881 `expect()`) | `223 pass, 1 skip, 0 fail` (881 `expect()`, `1,248 ms`) | **PASS** (`exit 0`) |
| `packages/protocol` full suite | `17 pass, 0 fail` (31 `expect()`) | `17 pass, 0 fail` (31 `expect()`, `263 ms`) | **PASS** (`exit 0`) |
| `packages/client` full suite | `336 pass, 3 skip, 0 fail` (1,390 `expect()`) | `336 pass, 3 skip, 0 fail` (1,390 `expect()`, `7.22 s`) | **PASS** (`exit 0`) |
| `packages/desktop/plugins/tsconfig.json` | `exit 0` | `exit 0` | **PASS** (`exit 0`) |
| `packages/desktop` `pwsh scripts/guardrails.ps1` | `14/14 passed in 0.7 s` | `14/14 passed in 0.8 s` | **PASS** (`exit 0`) |
| Internal markdown link check (`README.md`, `SECURITY.md`, `CONTRIBUTING.md`, `docs/*.md`, `docs/engineering/*.md`) | Not run | Verified after adding final 2 reports | **PASS** |

---

## 2. Issues Caught & Fixed During Optimization

1. **`multi-folder.ts` `ProjectWorkspace.FolderStatus` narrowing**: `Effect.map` narrowed `status` to `"active" | "missing"` instead of `ProjectWorkspace.FolderStatus`; fixed with explicit return annotation.
2. **Effect 4.1.0 API mismatch (`Schema.UnknownFromJsonString`)**: `tsc` and `bun run check` caught that Effect 4.1.0 uses `Schema.fromJsonString(Schema.Unknown)`; updated in `mcp/manager.ts`, `plugin/adapter.ts`, and `registry.ts`.
3. **Greedy `SEC-ENV-EXFIL` regex**: Benchmark revealed greedy `[\s\S]{0,120}` bridged across line 1002 and missed line 1003; switched to non-greedy `[\s\S]{0,120}?` and added a regression test in `security.test.ts`.

---

## 3. Not Re-Executed in This Pass

- `cargo check -p opencode-desktop` (no `.rs` files were modified during this optimization pass; previous pass exited `0` in `7.04 s`).
- `cargo clippy`, `cargo build --profile release-quick`, `scripts/web.ps1 -NoServe`, interactive Desktop GUI launch.
- Full upstream `packages/core`, `packages/server`, `packages/cli-rs`, and `packages/ai-rs` suites (`project-icon.test.ts` has 3 pre-existing Windows unprivileged symlink `EPERM` failures documented earlier).
- `bun audit` / `cargo audit` vulnerability scans.
