# Zevrik Licensing Guide

Zevrik is a **mixed-license repository**. Do **not** describe or redistribute the entire codebase as purely MIT or purely MITNC.

---

## 1. Summary of Licenses

| Material | License | SPDX Identifier | Copyright Notice | Full Text |
| :--- | :--- | :--- | :--- | :--- |
| Inherited upstream OpenCode code (`v2.6.7`, base `956e41fd17`) | MIT License | `MIT` | `Copyright (c) 2025 opencode` | [`LICENSES/MIT.txt`](../LICENSES/MIT.txt) |
| DeepSeek Harness wire-protocol types (`e018ed8b99`, `packages/core/src/runtime/dsh-protocol.ts`) | MIT License (MITNC-1.1 NOT applied) | `MIT` | `Copyright (c) 2026 DeepSeek` | [`THIRD_PARTY_NOTICES.md`](../THIRD_PARTY_NOTICES.md) |
| Independently authored Zevrik contributions | MIT + No Capture License (MITNC-1.1) | `LicenseRef-MITNC-1.1` | `Copyright (c) 2026 Zevrik Contributors / Beastknight933` | [`LICENSES/MITNC-1.1.txt`](../LICENSES/MITNC-1.1.txt) |
| Mixed files (inherited MIT + Zevrik additions) | Dual-interest (MIT on upstream portions; MITNC-1.1 on original Zevrik additions) | See provenance matrix | Both notices retained | Both files above |
| Third-party dependencies, fonts, vendored crates, patches | Respective original licenses | Per component | Per component | [`THIRD_PARTY_NOTICES.md`](../THIRD_PARTY_NOTICES.md) |

---

## 2. Verified MITNC Version

Authoritative repository: [`https://github.com/the-shop/mitnc`](https://github.com/the-shop/mitnc)

Two official releases were verified on 2026-12-25:

- **`v1.1` — MIT + No Capture License (`MITNC-1.1`)** (published `2026-12-24T14:35:45Z`) — **ACTIVE for Zevrik original contributions**
  - SPDX: `LicenseRef-MITNC-1.1`
  - SHA-256 of verbatim `LICENSES/MITNC-1.1.txt`: `0949c23956044756098dd944286457dcaceb2d894a81a5b9e5705468c3a9b35b`
  - Conduct-based exclusion ("Excluded Party"): covers entities whose Controlled Group trains/commissions foundation AI models on publicly available third-party works and imposes asymmetric lawful-research restrictions (§ 2(a)(i)) or asymmetric VIP gating (§ 2(a)(ii)), with explicit safe harbors (§ 2(b)), ephemeral independent-user inference safe harbor (§ 2(d)), and a 30-day publicly verifiable cure/exit ramp (§ 2(e)).
  - Note: Unlike frozen `MITNC-1.0`, `MITNC-1.1` does **not** single out Anthropic, PBC by name — it applies neutrally based on conduct.
- **`v1.0` — MIT + NO CLAUDE License (`MITNC-1.0`)** (frozen archival tag, SHA-256 `2090f6c6012b88de074e5c60de0a0fcd54bccae4b6250be747ebe0e90c9dfb71`) — **NOT active here**; referenced solely for historical comparison.

`LICENSES/MITNC-1.1.txt` is stored **verbatim without modification** to preserve authenticity.

---

## 3. Package Manager & Distribution Metadata

Standard npm/Cargo SPDX validators do not accept bare `MITNC-1.1` and cannot express mixed per-file licensing cleanly with a single `MIT` string:

- Root `package.json` and mixed workspace manifests declare `"license": "SEE LICENSE IN LICENSE"`.
- Unmodified upstream-only packages keep `"license": "MIT"` matching their upstream contents.
- Binary releases, installers, Docker images, source archives, and plugin bundles must ship `LICENSE`, `LICENSES/MIT.txt`, `LICENSES/MITNC-1.1.txt`, and `THIRD_PARTY_NOTICES.md` alongside the artifact.

---

## 4. Important Legal Limitations

1. **Not OSI-Approved Open Source**: `MITNC-1.1` is a **source-available** license with conduct-based exclusions. It does not satisfy the Open Source Definition.
2. **No Retroactive Revocation**: `MITNC-1.1` cannot revoke, restrict, or supersede standard `MIT` rights already granted on upstream OpenCode code.
3. **No Technical Access Barrier**: Publishing source code publicly does not physically prevent third parties from reading it; the license reserves legal rights rather than implementing DRM.
4. **Jurisdictional Enforceability**: Enforceability of TDM opt-outs, flow-down clauses, and excluded-party restrictions varies by jurisdiction.
5. **Third-Party Boundaries**: Dependencies retain their own licenses regardless of Zevrik's licensing of original code.
6. **Legal Review Recommended**: Because this repository mixes `MIT` and `LicenseRef-MITNC-1.1` within the same tree (and in a small set of modified upstream files), obtain qualified legal review before commercial licensing, patent assertions, or enforcement actions.

See [`docs/LICENSING_PROVENANCE_MATRIX.md`](./LICENSING_PROVENANCE_MATRIX.md) for file-level classifications.
