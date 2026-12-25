# Zevrik Rebranding Audit Report

**Branch**: `nightly`  
**Recovery Point**: `backup-pre-zevrik` (`06d8bd915c`)  
**Upstream Base**: OpenCode `v2.6.7` (`e78283a2217c8c7501c5b45a4687ab1781f8e8c2`)  
**Date**: 2026-12-25

---

## 1. Automated Scan Results (Excluding `docs/`)

| Search Term | Matching Files | Classification |
| :--- | ---: | :--- |
| `Enhanced OpenCode` | **4** | Historical attribution / migration comment (`ARCHITECTURE.md`, `FINAL_DELIVERY_REPORT.md`, `IMPLEMENTATION_PLAN.md`, `packages/core/src/workspace-manager/config-migration.ts`) — **0 unintended UI/source branding** |
| `opencode-enhanced` | **6** | Backward compatibility & migration (`README.md`, `SECURITY.md`, `FINAL_DELIVERY_REPORT.md`, `config-migration.ts`, `config-migration.test.ts`, `sources.rs`) |
| `rune-opencode` | **10** | Backward compatibility, comments & upstream redaction/updater lists (`README.md`, `sources.rs`, `dirs.rs`, `install.rs`, `opencode-plugin-spec/docs/writing-a-plugin.md`, `opencode-storage/src/native/{mod.rs,import/mod.rs}`, `export-logs/src/redact/paths.rs`, `updater/src/config_os.rs`, `services/site/.../gui/index.mdx`) |
| `OPENCODE_ENHANCED_` | **7** | Backward-compatible env-var fallback (`README.md`, `global.ts`, `service-probe.ts`, `service-fallback.test.ts`, `config-migration.ts`, `config-migration.test.ts`, `sources.rs`) |
| `Beastknight933/open_code` | **6** | Active GitHub repository slug retained until manual repo rename (`README.md`, `SECURITY.md`, `package.json`, `product.rs`, `close-issues.ts`, `close-prs.ts`) |
| `opencode` (case-insensitive) | `9,820` | Inherited upstream identifiers (`@opencode/*`, `opencode-*` crates, `opencode`/`opencode2` CLI aliases, `opencode`/`opencode-go` provider IDs, `.opencode/` project dir, upstream MIT copyright/docs/tests/i18n catalogs) |

---

## 2. Classification Summary

1. **Historical Attribution**: `ARCHITECTURE.md`, `FINAL_DELIVERY_REPORT.md`, `IMPLEMENTATION_PLAN.md`, `docs/UPSTREAM_*`, `docs/REGRESSION_*`, `docs/RELEASE_READINESS.md`, `README.md`, `SECURITY.md`, `docs/PROJECT_ORIGIN_AND_ATTRIBUTION.md`. Retained untouched so repository history stays accurate.
2. **Upstream Copyright / License Requirement**: `LICENSES/MIT.txt`, `packages/desktop/LICENSE`, `packages/desktop/THIRD_PARTY_NOTICES.md`, `packages/ai-rs`, `packages/http-recorder`, `packages/process-daemon`, `packages/ui`, upstream `Copyright (c) 2025 opencode` notices.
3. **Backward Compatibility**:
   - `ZEVRIK_*` → `OPENCODE_ENHANCED_*` → `OPENCODE_CONFIG_DIR` env fallbacks.
   - `rune-opencode-enhanced/plugins` & `rune-opencode/plugins` read-only plugin search fallbacks.
   - `opencode` & `opencode2` CLI bin aliases alongside `zevrik`.
   - `OPENCODE_SCHEME = "opencode"` retained in `win-install/src/product.rs`.
   - Project-local `.opencode/` workspace directories unchanged.
   - `export-logs` redaction list & `updater` legacy list still include `rune-opencode` so logs from older installs are redacted safely.
4. **Third-Party / External API Compatibility**: `@opencode/*` internal workspace packages, `opencode-*` Rust crate/binary names (including `opencode-desktop`), OpenCode/Anomaly provider IDs (`opencode`, `opencode-go`), upstream `anomalyco/opencode` workflow guards (preventing accidental triggers against upstream infrastructure).
5. **Active Repository Slug (Pending Rename)**: `Beastknight933/open_code` remains active in scripts/manifests until the maintainer manually renames the GitHub repo to `Beastknight933/zevrik` (steps documented in `docs/LEGACY_IDENTITY_MIGRATION.md`).
6. **Unintended Old Branding**: **None remaining in Zevrik-owned active UI, desktop titles, PWA shell, CLI shim, custom Rune plugins, or root documentation.** *(Note: upstream `plugins/browser` i18n strings across 63 locales and upstream Storybook fixtures still contain "OpenCode" — tracked as upstream-inherited Cat 1 material and not mass-replaced to avoid churn on upstream merges.)*
