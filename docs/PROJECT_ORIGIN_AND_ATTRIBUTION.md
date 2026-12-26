# Project Origin and Upstream Attribution

**Product Name**: Zevrik  
**Upstream Foundation**: [OpenCode](https://github.com/anomalyco/opencode)  
**Shared Merge Base**: `956e41fd17c85a2260ffe0a5ce9348c75e46240c`  
**Integrated Upstream Release**: `v2.6.7` (`e78283a2217c8c7501c5b45a4687ab1781f8e8c2`, published `2026-12-22`)

---

## Origin Statement

Zevrik is an independently developed AI development environment originally built using the OpenCode codebase as its foundation.

Since its initial development, Zevrik has undergone extensive independent engineering, architectural modifications, original feature development, integration work, and substantial changes to its application architecture.

Although Zevrik retains portions of its original upstream foundation, it is an independent software project with its own development direction, functionality, and identity.

Zevrik maintains appropriate attribution to the original OpenCode project and its contributors in accordance with applicable licensing requirements.

Zevrik is not affiliated with, endorsed by, or maintained by the OpenCode project or its maintainers.

---

## Historical Timeline

1. **Upstream Base (`956e41fd17`)**: Repository originated from a post-`v2.2.5` OpenCode snapshot (earlier `package.json` declared `2.2.5`).
2. **Enhanced OpenCode Phase (`54e04b39f0`)**: `Beastknight933` authored 63 new files and 26 modified files introducing UECE, dynamic multi-folder workspaces, project attachments, multi-conversation management, and security scanning.
3. **Upstream `v2.6.7` Synchronization (`41609c1aaa`)**: Controlled three-way Git merge bringing in 10,166 upstream commits (including the native Rust/WGPU Rune Desktop architecture), resolving 17 conflicts while preserving all custom features and migrating the 3 custom UI panels into native Rune Lane A plugins.
4. **Stabilization & Identity Isolation (`20e1c38c30`, `06d8bd915c`)**: Repaired unwired runtime bridges, security hardening, missing HTTP routes, OpenAPI/SDK/CLI-RS codegen, Windows Zig retry, and CI repo targeting.
5. **Zevrik Rebranding (`nightly`)**: Established independent **Zevrik** identity, `zevrik` CLI shim, `rune-zevrik` desktop identity, non-destructive `opencode-enhanced` → `zevrik` migration with rollback, vector branding assets, rewritten docs, and dual `MIT` + `LicenseRef-MITNC-1.1` licensing structure.

---

## Original Zevrik Additions (Beyond Upstream OpenCode)

- Universal Agent Extension Compatibility Engine (UECE) & CIR schema
- Antigravity, Claude Code, Codex, and Cursor compatibility adapters
- Extension registry with versioned storage, provenance, and rollback
- Dynamic multi-folder workspaces and Multi-Root VFS tool integration
- Project attachments engine and multi-conversation manager
- Custom backend HTTP routes and agent tools (`project_attachment`, `universal_extension`, `workspace_folder`)
- Three native Rune Desktop plugins (`customization-center`, `workspace-folders`, `project-attachments`)
- Non-destructive upstream & legacy identity migration with rollback backups
- Zevrik visual branding assets and documentation

---

## Copyright Distinction

- **Inherited upstream OpenCode code**: `Copyright (c) 2025 opencode` — **MIT License** ([`LICENSES/MIT.txt`](../LICENSES/MIT.txt)).
- **Independently authored Zevrik contributions**: `Copyright (c) 2026 Zevrik Contributors / Beastknight933` — **MITNC-1.1** ([`LICENSES/MITNC-1.1.txt`](../LICENSES/MITNC-1.1.txt), SPDX `LicenseRef-MITNC-1.1`).
- **Third-party libraries, fonts, and assets**: Original notices preserved in [`THIRD_PARTY_NOTICES.md`](../THIRD_PARTY_NOTICES.md) and [`packages/desktop/THIRD_PARTY_NOTICES.md`](../packages/desktop/THIRD_PARTY_NOTICES.md).
