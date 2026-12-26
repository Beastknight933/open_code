# GitHub Actions & CI/CD Repair Report

**Repository**: `Beastknight933/open_code`  
**Branch**: `nightly`  
**Date**: 2026-12-25

---

## 1. Historical Failure Summary (GitHub API)

Public GitHub Actions metadata inspected prior to stabilization showed **333 recorded workflow runs**:

| Workflow | Total Runs | Success | Failure | Skipped | Notes |
| :--- | ---: | ---: | ---: | ---: | :--- |
| `triage-compliance-close` | 171 | 171 | 0 | 0 | Uses `context.repo` rather than hardcoded upstream repo slug. |
| `triage-close-prs` | 55 | 1 | **54** | 0 | Run `#49` (`2026-12-19`) succeeded (likely zero matching PRs / no write call); latest failure `#55` (`2026-12-25T02:14:20Z`). |
| `triage-close-issues` | 54 | 33 | **21** | 0 | Intermittent failure matching write attempts; latest failure `#54` (`2026-12-25T08:25:33Z`). |
| `nightly-beta` | 53 | 0 | 0 | 53 | Guarded by `if: github.repository == 'anomalyco/opencode'`. |

> **Log Access Limitation**: `gh` CLI v2.108.0 was installed locally, but `gh auth login` was not performed in this session. Raw archived step logs could therefore not be downloaded. The failure mechanism below is established from public run metadata, the observed `Process completed with exit code 1.` + Node.js 20 deprecation warnings, and direct source inspection of the scripts and workflows (where `"anomalyco/opencode"` remained hardcoded even in upstream `v2.6.7`).

---

## 2. Root Causes Identified

1. **Hardcoded Upstream Repository Slug (Primary Cause — `triage-close-issues` & `triage-close-prs`)**:
   - `script/github/close-issues.ts` hardcoded `"anomalyco/opencode"`.
   - `script/github/close-prs.ts` hardcoded `defaultRepo = "anomalyco/opencode"`.
   - On `Beastknight933/open_code`, write operations using the repository's `GITHUB_TOKEN` target `anomalyco/opencode`, triggering authorization errors (HTTP 403) whenever any candidate issue/PR exists. Runs with zero writes can appear green, explaining the alternating success/failure pattern.
2. **Deprecated Node.js 20 Action Pins**:
   - `actions/checkout@v4.3.1` and `actions/github-script@v7.1.0` emitted Node.js 20 deprecation warnings under GitHub Actions' Node 24 runner transition.
3. **Upstream Branch & Runner Assumptions**:
   - `check.yml` and `check-desktop.yml` targeted `branches: [dev]` and proprietary `blacksmith-4vcpu-ubuntu-2404` runners unavailable to independent repositories.

---

## 3. Repairs Applied (9 Files, Automation Preserved)

No workflow was disabled, no `continue-on-error` suppression was added, and no real GitHub issues or pull requests were closed during validation.

| File | Repair |
| :--- | :--- |
| `script/github/close-issues.ts` | Replaced hardcoded `"anomalyco/opencode"` with `--repo` CLI flag defaulting to `process.env.GITHUB_REPOSITORY \|\| "Beastknight933/open_code"` with `owner/name` format validation. |
| `script/github/close-prs.ts` | Replaced hardcoded `defaultRepo = "anomalyco/opencode"` with `process.env.GITHUB_REPOSITORY \|\| "Beastknight933/open_code"`. |
| `.github/workflows/triage-close-issues.yml` | Passed `--repo "${{ github.repository }}"` to `close-issues.ts`; upgraded `actions/checkout` to repo-verified Node 24 pin `de0fac2e4500dabe0009e67214ff5f5447ce83dd # v6.0.2`. |
| `.github/workflows/triage-close-prs.yml` | Passed `--repo "${{ github.repository }}"` to `close-prs.ts`; upgraded `actions/checkout` to `de0fac2e4500dabe0009e67214ff5f5447ce83dd # v6.0.2`. |
| `.github/workflows/triage-compliance-close.yml` | Upgraded `actions/github-script` from `v7.1.0` to repo-verified `ed597411d8f924073f98dfc5c65a23a2325f34cd # v8.0.0`. |
| `.github/workflows/triage-pr-standards.yml` | Upgraded both `actions/github-script` steps from `v7.1.0` to `ed597411d8f924073f98dfc5c65a23a2325f34cd # v8.0.0`. |
| `.github/workflows/check-bot-scope.yml` | Upgraded `actions/checkout` to `v6.0.2`. |
| `.github/workflows/check.yml` | Updated branch trigger `[dev]` → `[main, nightly]`, concurrency ref guard to `refs/heads/main`, runner `blacksmith-4vcpu-ubuntu-2404` → `ubuntu-latest`, and `actions/checkout` to `v6.0.2`. |
| `.github/workflows/check-desktop.yml` | Updated branch trigger `[dev]` → `[main, nightly]`, runner `blacksmith-4vcpu-ubuntu-2404` → `ubuntu-latest`, and `actions/checkout` to `v6.0.2`. |

---

## 4. Verification Performed (Safe / Offline)

- `bun script/github/close-prs.ts --help`: verified default repository is `Beastknight933/open_code` (dry-run default preserved).
- `.github/TEAM_MEMBERS`: confirmed present (`Test-Path` returned `True`).
- `shouldCloseIssue` sanity test via `bun -e` against synthetic fixtures (zero network calls): stale non-team `needs info` issue → `true`, fresh issue → `false`, team-authored issue → `false`.

---

## 5. Remaining Upstream Workflows Requiring Review (Unmodified)

These upstream `v2.6.7` workflows still reference `anomalyco/opencode` guards, `branches: [dev]`, `blacksmith-*` runners, or older Node 20 action pins (`checkout@v3.6.0/v4.2.2/v4.3.1`, `setup-node@v4.4.0`, `upload-artifact@v4.6.2`, `download-artifact@v4.3.0`, `cache@v4.3.0`):

- **Check workflows**: `check-ai-rs.yml`, `check-cli-rs.yml`, `check-docs.yml`, `check-nix.yml`, `check-process-daemon.yml`, `check-test.yml`
- **Bot/release/deploy workflows (intentionally gated on `anomalyco/opencode`)**: `bot-catalog-refresh.yml`, `bot-nix-hashes.yml`, `deploy-files.yml`, `deploy-site.yml`, `deploy-update.yml`, `deploy.yml`, `release-ai-rs.yml`, `release-cli-rs.yml`, `release-process-daemon.yml`, `release.yml`, `_build-desktop.yml`, `_build-engines.yml`
- **Triage workflows already on `github-script@v8.0.0` (gated on `anomalyco/opencode`)**: `triage-close-linked.yml`, `triage-slop.yml`

Keeping upstream publish/deploy/release workflows gated on `anomalyco/opencode` prevents accidental publishes against upstream infrastructure. After running `gh auth login`, the maintainer should inspect raw logs for `triage-close-prs` run `#55` and `triage-close-issues` run `#54`, and run a live `--dry-run` against `Beastknight933/open_code` once `nightly` is pushed.
