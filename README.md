<p align="center">
  <a href="https://github.com/Beastknight933/open_code">
    <picture>
      <source srcset=".github/assets/zevrik-logo-dark.svg" media="(prefers-color-scheme: dark)">
      <source srcset=".github/assets/zevrik-logo-light.svg" media="(prefers-color-scheme: light)">
      <img src=".github/assets/zevrik-logo-light.svg" alt="Zevrik logo" width="320">
    </picture>
  </a>
</p>

# Zevrik

**An independent AI Development Environment and Universal Agent Ecosystem.**

> Zevrik is an independently developed AI development environment originally built using the [OpenCode](https://github.com/anomalyco/opencode) codebase (`v2.6.7`) as its foundation. It is not affiliated with, endorsed by, or maintained by the OpenCode project or its maintainers.

---

## 1. What Is Zevrik?

Modern AI-assisted development has fragmented across incompatible agent ecosystems—each with its own format for skills, MCP tool servers, project rules, plugins, and workspace conventions. **Zevrik** unifies those ecosystems into one extensible platform built for developers, teams, and power users working across multi-repository codebases and multiple AI coding tools.

---

## 2. Core Capabilities

- **Universal Agent Extension Compatibility Engine (UECE)**: Normalizes foreign extensions into a typed Common Intermediate Representation (CIR), decomposes composite packages, runs AI-assisted gap analysis, synthesizes non-destructive compatibility adapters, and manages versioned installations with atomic rollback.
- **Cross-Ecosystem Compatibility**:
  - **Google Antigravity** skills, rules, and composite bundles.
  - **Claude Code** `CLAUDE.md` and Claude Desktop MCP configurations.
  - **Cursor** `.cursorrules` and `.cursor/rules/*.mdc` with frontmatter targeting.
  - **OpenAI Codex** and native **OpenCode** extensions.
- **Unified Customization Center (Native Rune Plugins)**: Six management surfaces integrated into the Desktop and Web UI (`packages/desktop/plugins/customization-center/`): Skills, MCP Servers, Rules & Instructions, Plugins, Imported Packages, and Compatibility Adapters.
- **Dynamic Multi-Folder Workspaces & Multi-Root VFS**: Attach independent directories across unrelated paths and drives, switch primary roots, relink moved paths, and browse a unified workspace tree with active/missing status detection and traversal/symlink escape protection (`packages/desktop/plugins/workspace-folders/`).
- **Project Attachments Engine**: Attach, full-text index, search, preview, and remove project specifications, diagrams, and documentation under `.opencode/attachments/` (`packages/desktop/plugins/project-attachments/`).
- **Persistent Multi-Conversation Management**: Run independent conversations within a shared project context of roots and attachments.
- **Native Desktop & WebGPU Architecture**: Built on the native Rust/WGPU Rune Desktop (`packages/desktop`) and WebGPU browser target (`packages/desktop/apps/web`) alongside a Bun/TypeScript backend and CLI/TUI (`zevrik`, with legacy `opencode` / `opencode2` aliases).

---

## 3. Quick Start

```bash
# Install dependencies
bun install

# Start the CLI / TUI (backend + terminal UI)
bun dev [directory]

# Start the native Rune Desktop app (window title: Zevrik Dev)
bun run dev:desktop

# Run the HTTP backend standalone
bun dev serve --port 4096
```

CLI binary alias: `packages/cli` exposes `zevrik` alongside backward-compatible `opencode` and `opencode2` shims.

---

## 4. Architecture

```mermaid
flowchart TD
    subgraph UI["Zevrik Desktop / Web (Rune)"]
        CC["customization-center (6 Tabs)"]
        WF["workspace-folders (Roots & Explorer)"]
        PA["project-attachments (Docs & Preview)"]
    end

    subgraph Core["Zevrik Core Engine"]
        DET["ExtensionDetector & Decomposer"]
        SEC["ExtensionSecurity (Pattern & Path Scanner)"]
        CIR["Common Intermediate Representation"]
        REG["ExtensionRegistry (Rollback & Audit)"]
        MFW["MultiFolderWorkspace & Multi-Root VFS"]
        ATT["ProjectAttachments Engine"]
        MIG["ConfigMigration (Legacy & Upstream)"]
    end

    subgraph Host["Runtime & Services"]
        RT["Agent Core & Tool Registry"]
        PERM["Host Permission Gatekeeper"]
        MCP["MCP Servers & Native Tools"]
    end

    UI --> Core
    Core --> Host
    PERM --> TOOLS["File / Shell / Extension Execution"]
```

---

## 5. Security Architecture

Zevrik treats third-party extensions, repositories, and archives as untrusted inputs:

- **Pre-Install Static Pattern & Path Scanning** (`packages/core/src/extension/security.ts`): Flags destructive commands, hardcoded secrets (`github_pat_`, `AIza`, `AKIA`, `xox*`, etc.), dynamic execution (`eval`, `Function(`, dynamic `import()`), remote execution pipelines, and multi-line environment exfiltration. *(Note: this is a multi-layer regex/structural scanner, not a full JS/TS AST parser.)*
- **Path Traversal & Symlink Containment**: Enforces `isPathSafe`, null-byte rejection, Windows drive/mixed-slash checks, and resolved-root containment across `github.ts`, `handlers/extension.ts`, `skills/adapter.ts`, and `file-access.ts`.
- **Credential Hygiene**: GitHub ingestion uses ephemeral `GIT_CONFIG_COUNT=1` `http.https://github.com/.extraheader` environment configuration instead of embedding PATs in clone URLs.
- **Host-Level Permission Boundaries**: Prompt instructions are never treated as security boundaries; runtime execution enforces host-level permissions.
- **Current Limitation**: `PluginAdapter` generates JS shim strings without an isolated worker/VM execution sandbox host.

See [`SECURITY.md`](./SECURITY.md) for the full threat model and honest scope notes.

---

## 6. Independent Runtime Identity & Migration

Zevrik stores data separately from both official OpenCode and the earlier `opencode-enhanced` intermediate identity:

- **Config**: `~/.config/zevrik` (`ZEVRIK_CONFIG_DIR`)
- **Data**: `~/.local/share/zevrik` (`ZEVRIK_DATA_DIR`)
- **Cache**: `~/.cache/zevrik` (`ZEVRIK_CACHE_DIR`)
- **State**: `~/.local/state/zevrik` (`ZEVRIK_STATE_DIR`)
- **Desktop (Rune)**: `rune-zevrik` (`%APPDATA%\rune-zevrik`, `~/Library/Application Support/rune-zevrik`, `$XDG_DATA_HOME/rune-zevrik`)

Legacy environment variables (`OPENCODE_ENHANCED_*`, `OPENCODE_CONFIG_DIR`) and plugin folders (`rune-opencode-enhanced/plugins`, `rune-opencode/plugins`) remain supported as read fallbacks. Non-destructive copy-only migration with rollback backups is provided by `ConfigMigration` — see [`docs/LEGACY_IDENTITY_MIGRATION.md`](./docs/LEGACY_IDENTITY_MIGRATION.md).

---

## 7. Project Origin & Attribution

Zevrik originated from the [OpenCode](https://github.com/anomalyco/opencode) codebase and integrates upstream `v2.6.7` (`e78283a2217c8c7501c5b45a4687ab1781f8e8c2`) via a controlled three-way Git merge from shared ancestry `956e41fd17`. Extensive independent engineering—including UECE, multi-folder workspaces, project attachments, native Rune plugins, and security hardening—lives on top of that foundation.

See [`docs/PROJECT_ORIGIN_AND_ATTRIBUTION.md`](./docs/PROJECT_ORIGIN_AND_ATTRIBUTION.md) for the full history.

---

## 8. Licensing (Mixed-License Repository)

Zevrik uses a **dual/mixed licensing structure**:

- **Inherited upstream OpenCode code**: Standard **MIT License** ([`LICENSES/MIT.txt`](./LICENSES/MIT.txt)) — `Copyright (c) 2025 opencode`. Existing MIT grants remain intact and are never retroactively revoked.
- **Independently authored Zevrik contributions**: **MIT + No Capture License (`MITNC-1.1`)** ([`LICENSES/MITNC-1.1.txt`](./LICENSES/MITNC-1.1.txt), SPDX `LicenseRef-MITNC-1.1`) — `Copyright (c) 2026 Zevrik Contributors / Beastknight933`. This is a **source-available** license with conduct-based exclusions, **not** OSI-approved open source.
- **Third-party dependencies & assets**: Original licenses listed in [`THIRD_PARTY_NOTICES.md`](./THIRD_PARTY_NOTICES.md) and [`packages/desktop/THIRD_PARTY_NOTICES.md`](./packages/desktop/THIRD_PARTY_NOTICES.md).

See [`LICENSE`](./LICENSE), [`docs/LICENSING.md`](./docs/LICENSING.md), and [`docs/LICENSING_PROVENANCE_MATRIX.md`](./docs/LICENSING_PROVENANCE_MATRIX.md).

---

## 9. Documentation Index

Start at [`docs/README.md`](./docs/README.md) for the full documentation hub.

- [`docs/PROJECT_IDENTITY.md`](./docs/PROJECT_IDENTITY.md) — Identity, paths, env vars, and compatibility boundaries
- [`docs/PROJECT_ORIGIN_AND_ATTRIBUTION.md`](./docs/PROJECT_ORIGIN_AND_ATTRIBUTION.md) — OpenCode origin and attribution
- [`docs/LICENSING.md`](./docs/LICENSING.md) & [`docs/LICENSING_PROVENANCE_MATRIX.md`](./docs/LICENSING_PROVENANCE_MATRIX.md) — Dual licensing guide and provenance table
- [`docs/LEGACY_IDENTITY_MIGRATION.md`](./docs/LEGACY_IDENTITY_MIGRATION.md) — Migrating from `opencode-enhanced` and `opencode`
- [`docs/BRANDING_ASSET_INVENTORY.md`](./docs/BRANDING_ASSET_INVENTORY.md) — Vector logos, icons, and design decisions
- [`docs/engineering/REPOSITORY_HEALTH_AUDIT.md`](./docs/engineering/REPOSITORY_HEALTH_AUDIT.md) — Optimization & technical debt audit reports
- [`docs/archive/historical-engineering-records/`](./docs/archive/historical-engineering-records/) — Archived migration, rebranding, and audit records
- [`CONTRIBUTING.md`](./CONTRIBUTING.md) — Contribution guidelines
