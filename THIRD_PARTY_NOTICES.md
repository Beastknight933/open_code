# Third-Party Notices — Zevrik

Zevrik incorporates inherited upstream OpenCode code alongside third-party software, fonts, icons, patches, and vendored libraries. Each component retains its own original copyright and license terms.

---

## 1. Upstream OpenCode Foundation

- **OpenCode** (`https://github.com/anomalyco/opencode`, baseline `v2.6.7`, commit `e78283a2217c8c7501c5b45a4687ab1781f8e8c2`)
  - License: **MIT License** ([`LICENSES/MIT.txt`](./LICENSES/MIT.txt))
  - Copyright (c) 2025 opencode

## 2. License Text Included Verbatim

- **MIT + No Capture License (`MITNC-1.1`)** (`https://github.com/the-shop/mitnc`, tag `v1.1`)
  - Saved verbatim at [`LICENSES/MITNC-1.1.txt`](./LICENSES/MITNC-1.1.txt)
  - SHA-256: `0949c23956044756098dd944286457dcaceb2d894a81a5b9e5705468c3a9b35b`

## 3. Desktop Fonts, Dictionaries, Vendored Crates & Embedded Libraries

Full verbatim license texts for UI/terminal fonts (Inter, OpenMono, Nerd Fonts icon sets, CommitMono), dictionaries, and desktop third-party dependencies are maintained in:

- [`packages/desktop/THIRD_PARTY_NOTICES.md`](./packages/desktop/THIRD_PARTY_NOTICES.md)
- [`packages/desktop/LICENSE`](./packages/desktop/LICENSE)
- [`packages/desktop/vendor/libmimalloc-sys/LICENSE.txt`](./packages/desktop/vendor/libmimalloc-sys/LICENSE.txt) (`c_src/mimalloc/v2/LICENSE`, `c_src/mimalloc/v3/LICENSE`)

## 4. Additional Subpackage & Vendored Notices

- [`packages/ai-rs/crates/opencode-ai/LICENSE`](./packages/ai-rs/crates/opencode-ai/LICENSE)
- [`packages/http-recorder/LICENSE`](./packages/http-recorder/LICENSE)
- [`packages/process-daemon/LICENSE`](./packages/process-daemon/LICENSE) & [`packages/process-daemon/src/ghostty/LICENSE`](./packages/process-daemon/src/ghostty/LICENSE)
- [`packages/ui/LICENSE`](./packages/ui/LICENSE)
- [`packages/plugins/figma/skills/NOTICE.md`](./packages/plugins/figma/skills/NOTICE.md)
- [`script/oxlint/anti-slop/vendor/eslint-stylistic/LICENSE`](./script/oxlint/anti-slop/vendor/eslint-stylistic/LICENSE)

## 5. Package Dependencies (npm / Bun / Cargo)

All transitive JavaScript, TypeScript, and Rust dependencies declared in `package.json`, `bun.lock`, `packages/desktop/Cargo.toml`, `packages/desktop/Cargo.lock`, `packages/ai-rs/Cargo.toml`, `packages/cli-rs/Cargo.toml`, and `packages/process-daemon/Cargo.toml` remain governed by their respective upstream licenses. Patches under `patches/` modify dependencies solely as permitted by each dependency's license.
