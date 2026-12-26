# Release Readiness Report — Enhanced OpenCode (`v2.6.7` Sync)

**Date**: 2026-12-25  
**Repository**: `Beastknight933/open_code` (`c:\Users\gaumi\Documents\GitHub\open_codeV2`)  
**Current Branch**: `nightly` (tracking `origin/nightly`; `main` untouched at `54e04b39f0`)  
**Upstream Target Release**: `v2.6.7` (`e78283a2217c8c7501c5b45a4687ab1781f8e8c2`, published `2026-12-22`)  
**Runtime Identity**: `opencode-enhanced` (Desktop: `rune-opencode-enhanced`)  
**Merge Commit**: `41609c1aaa` (`Merge tag 'v2.6.7' into nightly`) + follow-up stabilization commit on `nightly`

---

## 1. Status Matrix

| Gate | Status | Evidence |
| :--- | :--- | :--- |
| Upstream `v2.6.7` synchronized via 3-way merge | **PASS** | `41609c1aaa` (10,166 upstream commits, 17 conflicts resolved, 0 unmerged) |
| Protected `main` & backups untouched | **PASS** | `main` = `54e04b39f0`, `backup-v225` = `54e04b39f0`, `backup-pre-sync` = `786d2969ef` |
| Monorepo lint + typecheck (`bun run check`) | **PASS** | `35/35` tasks successful (`exit 0`, 23.119s) |
| `packages/core` `typecheck:tsc` | **PASS** | `exit 0` |
| Rune Desktop compile (`cargo check -p opencode-desktop`) | **PASS** | `exit 0` (5m 09s; 16 pre-existing upstream warnings) |
| Rune Desktop guardrails (`guardrails.ps1`) | **PASS** | `14/14` passed (`exit 0`, 24.7s) |
| Rune plugin TypeScript checks (`plugins/tsconfig.json`) | **PASS** | `exit 0` |
| Protocol / Client / `cli-rs` SDK regeneration | **PASS** | `openapi.json`, API skill, TS clients, and Rust client (`234 endpoints`) regenerated |
| Custom feature tests (`extension`, `workspace-manager`, `integration`) | **PASS** | `79/79` pass (475 `expect()` calls) |
| `packages/util` / `protocol` / `client` full suites | **PASS** | Util `223 pass, 1 skip, 0 fail`; Protocol `17 pass, 0 fail`; Client `335 pass, 3 skip, 0 fail` |
| `packages/core` `snapshot.test.ts` + targeted `server` tests | **PASS** | Snapshot `15/15` (15s timeout); Server targeted `27/27` |
| Triage workflow targeting & Node 24 pins | **PASS (offline)** | Repo-targeting fixed, `checkout@v6.0.2`, `github-script@v8.0.0`, offline checks green |
| Live desktop runtime launch / visual UI check | **PENDING** | Not executed yet (`cargo check` only) |
| Authenticated CI run log verification & live dry-run | **PENDING** | Requires `gh auth login` and push to `origin/nightly` |

---

## 2. Outstanding Issues & Honest Limitations

1. **Runtime UI verification pending**: All three Rune plugins (`customization-center`, `workspace-folders`, `project-attachments`) pass `tsc`, `plugin-props`, `tables-check`, `guardrails.ps1`, and `cargo check`, but have not yet been launched interactively against a live `opencode-enhanced` server or captured via `--snap`.
2. **GitHub Actions live validation pending**: Run `gh auth login`, inspect raw logs from `triage-close-prs` `#55` and `triage-close-issues` `#54`, push `nightly`, and verify `check.yml`, `check-desktop.yml`, and dry-run triage workflows on GitHub.
3. **Unauthenticated / unexecuted suites**: Full `packages/core`, `packages/server`, `packages/cli-rs`, and `packages/ai-rs` Cargo suites, Web bundle (`web.ps1 -NoServe`), and Windows release installer packaging were not run locally.
4. **Known functional scope limits**:
   - `PluginAdapter` emits JS shim strings without an isolated worker/VM execution sandbox host.
   - `ExtensionSecurity` is an enhanced pattern/path scanner, not a full JS/TS AST parser.
   - `UniversalMcpManager.testServer` verifies `Bun.which` / HTTP `HEAD` rather than full MCP JSON-RPC handshake/tool listing.
   - `ConfigInstructionPlugin` scans `RulesAdapter.discoverRules(start)` on load/refresh without dedicated `.cursorrules` file watchers.
   - Rune plugins currently ship `locales/en.json` only and use path inputs rather than OS file/folder pickers.
   - 3 `packages/core/test/project-icon.test.ts` symlink tests require Windows Developer Mode or elevation (`EPERM`).
   - Leftover untracked cache directories `packages/posts/` and `services/www/` remain uncommitted on disk.
   - Other `packages/cli-rs/script/*.ts` scripts outside `generate:api` still use `.pathname` on Windows.

---

## 3. Promotion Recommendation

**Ready for `nightly` push and staging/runtime verification — HOLD promotion to `main` until the following final checks pass**:

1. Push `nightly` to `origin/nightly` (after user review) and verify `check.yml` and `check-desktop.yml` pass on GitHub.
2. Run `gh auth login`, inspect raw logs for `triage-close-prs` `#55` / `triage-close-issues` `#54`, and run a safe `--dry-run` on `Beastknight933/open_code`.
3. Build and launch `opencode-desktop` (`cd packages/desktop; cargo run -p opencode-desktop`) against a local `opencode-enhanced` server and smoke-test all three custom Rune plugins end-to-end.
4. Review the full `main..nightly` diff and open a pull request from `nightly` → `main` with these six reports attached.
