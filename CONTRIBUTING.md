# Contributing to Zevrik

Thank you for your interest in contributing to **Zevrik**, an independent AI development environment and Universal Agent Ecosystem originally built on the [OpenCode](https://github.com/anomalyco/opencode) codebase.

---

## 1. Branch Workflow

- **`nightly`**: Active integration, development, migration, and stabilization branch. Target pull requests here.
- **`main`**: Protected stable release branch. Do not commit directly to `main`.

---

## 2. Licensing for Contributions (Mixed-License Repository)

Zevrik uses a **mixed-license structure** — see [`LICENSE`](./LICENSE), [`docs/LICENSING.md`](./docs/LICENSING.md), and [`docs/LICENSING_PROVENANCE_MATRIX.md`](./docs/LICENSING_PROVENANCE_MATRIX.md):

- **Inherited upstream OpenCode files** (Category 1) remain under the **MIT License** (`LICENSES/MIT.txt`). Contributions to those files should remain MIT-compatible.
- **Independently authored Zevrik files** (Category 2) are offered under **MIT + No Capture License (`MITNC-1.1`)** (`LICENSES/MITNC-1.1.txt`, SPDX `LicenseRef-MITNC-1.1`), a source-available license (**not** OSI-approved open source).
- **Mixed files** (Category 3) retain upstream `MIT` grants on inherited portions while documenting Zevrik additions separately.

**No Contributor License Agreement (CLA)** is required or enforced. Existing third-party or contributor-owned code is never silently relicensed. When opening a PR, note if any new file introduces third-party code or a different license.

---

## 3. Development Setup

Zevrik requires the Bun version declared in `packageManager` in [`package.json`](./package.json) and Rust `1.99.1` (for `packages/desktop`).

```bash
bun install
bun dev [directory]        # CLI / TUI
bun run dev:desktop        # Native Rune Desktop (runs from packages/desktop)
bun dev serve --port 4096  # HTTP backend
```

For **Rune Desktop** (`packages/desktop`), always run Cargo and `scripts/*` commands with `packages/desktop` as the working directory—never pass `--manifest-path packages/desktop/Cargo.toml` from the monorepo root.

### Verification

- Root check: `bun run check`
- Desktop guardrails: `cd packages/desktop && pwsh scripts/guardrails.ps1` (or `scripts/guardrails.sh`)
- Package tests: run `bun test` from individual package directories (e.g., `packages/core`, `packages/client`, `packages/protocol`, `packages/util`), never from repo root.
- After modifying Protocol or Server `HttpApi`, run `bun run generate` in `packages/protocol` and `bun run generate` in `packages/client` (never hand-edit generated files).

---

## 4. Pull Requests

- Keep each PR focused on one logical change.
- Follow conventional commits: `type(scope): summary`.
- Reference the relevant issue for `fix`, `chore`, and `test` PRs.
- Preserve existing upstream copyright notices and Zevrik SPDX headers where applicable.
