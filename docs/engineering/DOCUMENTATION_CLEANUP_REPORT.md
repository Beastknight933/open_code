# Documentation Cleanup Report

**Branch**: `nightly`  
**Date**: 2026-12-25

---

## 1. Classification & Actions Taken

### Category A — Active Public & Identity Docs (Kept in Root & `docs/`)
- Root: `README.md` (updated links to `docs/README.md` and archive), `SECURITY.md`, `CONTRIBUTING.md`, `LICENSE`, `THIRD_PARTY_NOTICES.md`, `AGENTS.md`, `CHANGELOG.md`.
- `docs/README.md` (new unified documentation hub for users, administrators, developers, contributors, and integrators).
- `docs/PROJECT_IDENTITY.md`
- `docs/PROJECT_ORIGIN_AND_ATTRIBUTION.md`
- `docs/LICENSING.md`
- `docs/LICENSING_PROVENANCE_MATRIX.md`
- `docs/LEGACY_IDENTITY_MIGRATION.md`
- `docs/BRANDING_ASSET_INVENTORY.md`

### Category B — Active Engineering Reports (`docs/engineering/`)
All 9 optimization & release-prep reports live under `docs/engineering/`:
1. `REPOSITORY_HEALTH_AUDIT.md`
2. `DEAD_CODE_AND_REDUNDANCY_REPORT.md`
3. `DOCUMENTATION_CLEANUP_REPORT.md`
4. `PERFORMANCE_OPTIMIZATION_REPORT.md`
5. `DEPENDENCY_AND_BUILD_AUDIT.md`
6. `ARCHITECTURE_CLEANUP_REPORT.md`
7. `SECURITY_AND_RELIABILITY_AUDIT.md`
8. `PUBLICATION_READINESS_REPORT.md`
9. `OPTIMIZATION_REGRESSION_REPORT.md`

### Category C — Historical Records Archived (`docs/archive/historical-engineering-records/`)
Preserved intact via `git mv` (zero lost history or decisions):
- **From repo root (4 files)**: `ARCHITECTURE.md` → `root-ARCHITECTURE.md`, `COMPATIBILITY_MATRIX.md` → `root-COMPATIBILITY_MATRIX.md`, `IMPLEMENTATION_PLAN.md` → `root-IMPLEMENTATION_PLAN.md`, `TESTING.md` → `root-TESTING.md`.
- **From `docs/` (23 files + `audit/` directory with 7 files)**: `ARCHITECTURE.md`, `BASELINE_TEST_RESULTS.md`, `BUG_FIX_REPORT.md`, `CUSTOM_FEATURE_PRESERVATION_MATRIX.md`, `DEPENDENCY_REPORT.md`, `DEVELOPMENT_ROADMAP.md`, `FEATURE_STATUS_MATRIX.md`, `FINAL_DELIVERY_REPORT.md`, `GITHUB_ACTIONS_REPAIR_REPORT.md`, `IMPLEMENTATION_PLAN.md`, `INTEGRATION_TEST_REPORT.md`, `PERFORMANCE_REPORT.md`, `PROJECT_BASELINE.md`, `REBRANDING_AUDIT_REPORT.md`, `REBRANDING_TEST_REPORT.md`, `REGRESSION_AND_STABILIZATION_REPORT.md`, `REGRESSION_REPORT.md`, `RELEASE_READINESS.md`, `SECURITY_AUDIT.md`, `TECHNICAL_RISKS.md`, `UPSTREAM_AUDIT.md`, `UPSTREAM_MIGRATION_RECONNAISSANCE.md`, `UPSTREAM_MIGRATION_REPORT.md`, and `audit/*`.

### Category D — Exact Duplicate Removed
- **`FINAL_DELIVERY_REPORT.md` (repo root)**: Verified byte-for-byte identical (`SHA-256 3F4E4979...`) to `docs/FINAL_DELIVERY_REPORT.md` (archived at `docs/archive/historical-engineering-records/FINAL_DELIVERY_REPORT.md`). Removed with `git rm`.

### Retained Review Candidates
- **22 upstream translated `README.*.md` + `screenshot-uk.png`**: Inherited from upstream OpenCode (still branded OpenCode). Left intact pending maintainer decision on whether to remove or re-translate.
- **`packages/desktop/docs/*`, `services/site/*`**: Upstream package documentation retained intact.

---

## 2. Result Summary

- **Root `.md` files reduced**: removed 1 exact duplicate + archived 4 legacy root reports (`5` fewer clutter files at repo root).
- **Top-level `docs/*.md` reduced**: from `29` mixed files down to `7` active docs (`README.md` + 6 core Zevrik docs), with `34` historical records cleanly archived and `9` active engineering reports under `docs/engineering/`.
- **Broken links check**: Updated `README.md` links to reference `docs/README.md`, `docs/engineering/`, and `docs/archive/historical-engineering-records/`.
