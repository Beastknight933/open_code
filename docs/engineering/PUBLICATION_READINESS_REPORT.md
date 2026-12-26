# Publication Readiness Report — Zevrik

**Branch**: `nightly`  
**Protected Branch**: `main` (`54e04b39f0`, untouched)  
**Upstream Base**: OpenCode `v2.6.7` (`e78283a2217c8c7501c5b45a4687ab1781f8e8c2`)  
**Date**: 2026-12-25

---

## 1. Public Release Checklist

| Area | Status | Notes |
| :--- | :--- | :--- |
| Independent Zevrik identity (`zevrik` / `rune-zevrik`) | **READY** | Window titles, PWA, root `package.json`, CLI shim (`zevrik`), env vars (`ZEVRIK_*` with legacy fallbacks). |
| Vector & raster branding assets | **READY (Win/Linux/Web)** | 4 SVGs, 7 Web PWA PNGs, `icon.ico`, `icon-1024.png`, `art-512.png`, 8 Linux PNGs. macOS `.icns` deferred to macOS host. |
| Dual licensing (`MIT` + `LicenseRef-MITNC-1.1`) | **READY (legal review recommended)** | Verbatim `LICENSES/MIT.txt` and `LICENSES/MITNC-1.1.txt` (SHA-256 verified), `THIRD_PARTY_NOTICES.md`, `docs/LICENSING*.md`, 27 SPDX-stamped Category 2 files. |
| Documentation architecture | **READY** | Clean `docs/README.md` index, exact duplicate removed, 27 historical files + `audit/` archived intact. |
| Upstream attribution & origin transparency | **READY** | `README.md`, `docs/PROJECT_ORIGIN_AND_ATTRIBUTION.md`, original MIT notices intact. |
| `CONTRIBUTING.md`, `SECURITY.md`, PR/Issue templates | **READY** | Updated for Zevrik identity, dual licensing, and no-CLA policy. `CODE_OF_CONDUCT.md` not yet authored (optional). |
| Interactive Desktop GUI smoke test | **PENDING** | Build/launch `cargo run -p opencode-desktop` and verify all 3 custom Rune plugins visually. |
| Release binary / installer / WebGPU packaging | **PENDING** | `cargo build --profile release-quick`, `apps/installer`, `scripts/web.ps1 -NoServe` not run yet. |
| GitHub repository rename & live CI check | **PENDING** | Manual rename `Beastknight933/open_code` → `Beastknight933/zevrik`, `gh auth login`, push `nightly`, and verify live workflows. |
| Dependency audit (`bun audit` / `cargo audit`) | **PENDING** | Recommended prior to public release tag. |

---

## 2. Platform Support Matrix (Tested Status)

| Platform | Runtime / Build Status |
| :--- | :--- |
| Windows x64 | `bun run check`, `guardrails.ps1`, `cargo check -p opencode-desktop`, `util`/`protocol`/`client`/`core` suites verified. Interactive GUI & installer build pending. |
| Linux / macOS | Upstream `v2.6.7` supported; **not executed locally** on this Windows host (macOS `.icns` assets deferred). |
| Web (WebGPU/WASM) | Title/manifest/PWA icons updated; `scripts/web.ps1 -NoServe` build **not executed locally**. |

---

## 3. Release Notes Template (Draft — Do Not Publish Without Approval)

```markdown
## Zevrik vX.Y.Z

First public release of **Zevrik**, an independent AI development environment and Universal Agent Ecosystem built on OpenCode v2.6.7.

### Highlights
- Universal Agent Extension Compatibility Engine (UECE) & CIR
- Native Rune Desktop plugins: Customization Center (6 tabs), Workspace Folders, Project Attachments
- Dynamic Multi-Folder Workspaces & Multi-Root VFS
- Non-destructive migration from `opencode-enhanced` and `opencode` with rollback backups
- Dual licensing: `MIT` (inherited OpenCode) + `LicenseRef-MITNC-1.1` (original Zevrik contributions)

### Checksums & Verification
- Attach SHA-256 checksums for every release binary, archive, and installer.
- Ship `LICENSE`, `LICENSES/MIT.txt`, `LICENSES/MITNC-1.1.txt`, and `THIRD_PARTY_NOTICES.md`.
```
