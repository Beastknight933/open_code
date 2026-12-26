# Licensing Provenance Matrix — Zevrik

**Base Upstream Commit**: `956e41fd17c85a2260ffe0a5ce9348c75e46240c`  
**Integrated Upstream Release**: `v2.6.7` (`e78283a2217c8c7501c5b45a4687ab1781f8e8c2`)  
**Custom Commit Author (`956e41fd17..54e04b39f0`)**: `Beastknight933` (`129516969+Beastknight933@users.noreply.github.com`)  
**Active Dual License**: `MIT` (upstream) + `LicenseRef-MITNC-1.1` (original Zevrik)

---

## Classification Key

- **Category 1 — Original Upstream MIT**: Inherited from `anomalyco/opencode` without Zevrik modifications. Retain `MIT`.
- **Category 2 — Original Zevrik (`LicenseRef-MITNC-1.1`)**: Independently authored in Zevrik / Enhanced OpenCode by `Beastknight933`. Eligible for `Copyright (c) 2026 Zevrik Contributors / Beastknight933` under `LicenseRef-MITNC-1.1`.
- **Category 3 — Mixed (Upstream MIT + Zevrik Modifications)**: Upstream file modified with Zevrik code. **Retain upstream `MIT` grant** on inherited code; Zevrik additions carry `LicenseRef-MITNC-1.1`.
- **Category 4 — Third-Party Material**: Governed by original third-party licenses (`THIRD_PARTY_NOTICES.md`).
- **Category 5 — Generated Material**: Derived from mixed or upstream inputs; licensing follows its inputs and generator terms (never claim exclusive Zevrik ownership over upstream-derived outputs).

---

## File & Directory Matrix

| Path / Scope | Category | Original Owner / Provenance | Custom Contribution | Applicable License | Copyright Notice | Notes / Uncertainties |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| Unmodified files from `anomalyco/opencode` `v2.6.7` (18,400+ files) | Cat 1 | `opencode` / upstream contributors | None | `MIT` | `Copyright (c) 2025 opencode` | Do not relicense or add MITNC headers. |
| `packages/core/src/extension/{adapter-generator,detector,github,index,registry,security}.ts`, `{mcp/manager,plugin/adapter,rules/adapter,skills/adapter}.ts` | Cat 2 | `Beastknight933` | UECE (10 files) | `LicenseRef-MITNC-1.1` | `Zevrik Contributors / Beastknight933` | SPDX header added. |
| `packages/core/src/workspace-manager/{attachments,config-migration,conversations,index,multi-folder,project}.ts` | Cat 2 | `Beastknight933` | Workspace/Attachments/Migration (6 files) | `LicenseRef-MITNC-1.1` | `Zevrik Contributors / Beastknight933` | SPDX header added. |
| `packages/core/src/tool/plugin/{attachment,universal-extension,workspace-folder}.ts` | Cat 2 | `Beastknight933` | Custom agent tools (3 files) | `LicenseRef-MITNC-1.1` | `Zevrik Contributors / Beastknight933` | SPDX header added. |
| `packages/schema/src/{extension,project-workspace}.ts` | Cat 2 | `Beastknight933` | CIR & Workspace schemas (2 files) | `LicenseRef-MITNC-1.1` | `Zevrik Contributors / Beastknight933` | SPDX header added. |
| `packages/protocol/src/groups/extension.ts` | Cat 2 | `Beastknight933` | Extension HTTP API group (1 file) | `LicenseRef-MITNC-1.1` | `Zevrik Contributors / Beastknight933` | SPDX header added. |
| `packages/server/src/handlers/extension.ts` | Cat 2 | `Beastknight933` | Extension HTTP handler (1 file) | `LicenseRef-MITNC-1.1` | `Zevrik Contributors / Beastknight933` | SPDX header added. |
| `packages/core/test/{extension,workspace-manager,integration}/*.test.ts` | Cat 2 | `Beastknight933` | Custom test suites (12 files) | `LicenseRef-MITNC-1.1` | `Zevrik Contributors / Beastknight933` | SPDX header documented here. |
| `packages/desktop/plugins/{customization-center,workspace-folders,project-attachments}/*` | Cat 2 | `Beastknight933` / Zevrik | 3 native Rune plugins (12 files) | `LicenseRef-MITNC-1.1` | `Zevrik Contributors / Beastknight933` | SPDX comment in `init.js`/`view.js` (recompute prebaked hashes). |
| `.github/assets/zevrik-*.svg` and generated Zevrik icons | Cat 2 | Zevrik | New vector brand identity & icons | `LicenseRef-MITNC-1.1` | `Zevrik Contributors / Beastknight933` | Original geometry; upstream `logo-ornate-*.svg` remains Cat 1. |
| `ARCHITECTURE.md`, `COMPATIBILITY_MATRIX.md`, `FINAL_DELIVERY_REPORT.md`, `IMPLEMENTATION_PLAN.md`, `TESTING.md`, `docs/*.md` (added by Zevrik/Enhanced OpenCode) | Cat 2 | `Beastknight933` / Zevrik | Project & migration docs (34+ files) | `LicenseRef-MITNC-1.1` | `Zevrik Contributors / Beastknight933` | Historical audit docs remain intact. |
| `README.md`, `SECURITY.md`, `CONTRIBUTING.md`, `package.json` | Cat 3 | `opencode` + `Beastknight933` | Rebranded/rewritten root docs & manifest | Dual (`MIT` + `LicenseRef-MITNC-1.1`) | Both retained | New prose by Zevrik; retained upstream instructions remain MIT. |
| `packages/core/src/{file-access,file-write,filesystem/search,plugin/internal,tool/runtime}.ts` | Cat 3 | `opencode` + `Beastknight933` | Multi-root VFS & plugin wiring | Dual (`MIT` + `LicenseRef-MITNC-1.1`) | Upstream MIT preserved | **Mixed-file uncertainty**: legal review recommended before asserting MITNC separately on interleaved lines. |
| `packages/core/src/tool/plugin/{edit,glob,grep,patch,read,write}.ts` | Cat 3 | `opencode` + `Beastknight933` | Multi-root VFS hooks | Dual (`MIT` + `LicenseRef-MITNC-1.1`) | Upstream MIT preserved | Same mixed-file caveat. |
| `packages/core/src/config/plugin/instruction.ts` | Cat 3 | `opencode` + `Beastknight933` | `RulesAdapter` bridge (~15 lines) | Dual (`MIT` + `LicenseRef-MITNC-1.1`) | Upstream MIT preserved | Small additive bridge. |
| `packages/schema/src/index.ts`, `packages/protocol/src/{api,client,groups/project}.ts`, `packages/server/src/{handlers,handlers/project,routes}.ts` | Cat 3 | `opencode` + `Beastknight933` | Custom exports/routes/handlers | Dual (`MIT` + `LicenseRef-MITNC-1.1`) | Upstream MIT preserved | Route definitions mix upstream + custom. |
| `packages/util/src/global.ts`, `packages/client/src/service-probe.ts`, `packages/desktop/apps/desktop/src/workspace/system/{dirs,install}.rs`, `plugin_host/runtime/sources.rs`, `surfaces/glitch/split.rs`, `crates/win-install/src/product.rs`, `workspace/lifecycle/launch/boot.rs`, `plugin_host/aux_windows/host.rs`, `crates/terminal/build.rs`, `apps/web/{index.html,pwa/manifest.webmanifest}` | Cat 3 | `opencode` + `Beastknight933` | Identity, fallback, Windows Zig retry | Dual (`MIT` + `LicenseRef-MITNC-1.1`) | Upstream MIT preserved | Identity/config adaptations. |
| `.github/workflows/{check,check-desktop,check-bot-scope,triage-close-issues,triage-close-prs,triage-compliance-close,triage-pr-standards}.yml`, `script/github/{close-issues,close-prs}.ts` | Cat 3 | `opencode` + `Beastknight933` | Repo targeting & Node 24 pins | Dual (`MIT` + `LicenseRef-MITNC-1.1`) | Upstream MIT preserved | Maintenance edits. |
| `packages/cli/bin/zevrik.cjs` | Cat 2 | Zevrik | CLI shim forwarding to `opencode.cjs` | `LicenseRef-MITNC-1.1` | `Zevrik Contributors / Beastknight933` | Minimal shim. |
| `packages/core/src/runtime/dsh-protocol.ts` | Cat 3 / Cat 4 | DeepSeek (`e018ed8b99`) + Zevrik | DSH SDK `0.4.0-alpha.1` JSON-RPC wire types + framing/scrub helpers | `MIT` (DeepSeek protocol types) | `Copyright (c) 2026 DeepSeek` (+ Zevrik helpers) | MITNC-1.1 is **not** applied to DeepSeek-derived wire definitions. |
| `packages/schema/src/runtime.ts`, `packages/core/src/runtime/{index,types,security-gate,session-bridge,model-router,zevrik-native,deepseek-cordis,registry}.ts`, `packages/core/src/orchestration/{index,orchestrator}.ts`, `packages/protocol/src/groups/runtime.ts`, `packages/server/src/handlers/runtime.ts`, `packages/cli/src/commands/handlers/{runtime/*,agent/*,session/inspect.ts}`, `packages/desktop/plugins/runtime-hub/*`, `packages/core/test/runtime/*` | Cat 2 | Zevrik | Multi-runtime abstraction, DSH stdio adapter, DAG orchestrator, security gate, API/CLI/Rune hub | `LicenseRef-MITNC-1.1` | `Zevrik Contributors / Beastknight933` | Concepts informed by MIT DSH docs/source; code authored independently in Effect 4.1.0 / Rune. |
| `packages/schema/src/{index,config/flag}.ts`, `packages/protocol/src/groups/experimental.ts`, `packages/server/src/{routes,handlers/persistent-pty}.ts`, `packages/cli/src/{index,commands/commands}.ts` | Cat 3 | `opencode` + Zevrik | Additive `multi_runtime` flag, `RuntimeEndpoints`, CLI command wiring | Dual (`MIT` + `LicenseRef-MITNC-1.1`) | Upstream MIT preserved | Small additive hooks only. |
| `docs/{architecture,development,user-guide}/*.md`, `docs/engineering/{DEEPSEEK_HARNESS_ARCHITECTURE_AUDIT,ZEVRIK_RUNTIME_ARCHITECTURE_AUDIT,ZEVRIK_DEEPSEEK_INTEGRATION_DESIGN,DEEPSEEK_HARNESS_INTEGRATION_REPORT}.md` | Cat 2 | Zevrik | Architecture audits, design, report, and public docs | `LicenseRef-MITNC-1.1` | `Zevrik Contributors / Beastknight933` | Historical docs preserved intact. |
| `packages/cli/package.json` | Cat 3 | `opencode` + Zevrik | Added `"zevrik"` bin alias | Dual (`MIT` + `LicenseRef-MITNC-1.1`) | Upstream MIT preserved | Package manifest. |
| `LICENSES/MITNC-1.1.txt` | Cat 4 | `the-shop/mitnc` (`v1.1`) | None (verbatim copy) | License text itself | `Copyright (c) 2026 The Shop` | Verified SHA-256 `0949c239...`. |
| `LICENSES/MIT.txt` | Cat 4 | OpenCode upstream | None (verbatim copy) | License text itself | `Copyright (c) 2025 opencode` | Preserved verbatim. |
| `packages/desktop/vendor/*`, `packages/desktop/apps/desktop/assets/fonts/*`, `patches/*`, `script/oxlint/anti-slop/vendor/*`, npm/Cargo deps | Cat 4 | Third parties | None | Original third-party licenses | Per component | See `THIRD_PARTY_NOTICES.md` & `packages/desktop/THIRD_PARTY_NOTICES.md`. |
| `packages/protocol/openapi.json`, `packages/core/src/plugin/skill/opencode/api*.md`, `packages/client/src/{effect,promise}/generated/*`, `packages/cli-rs/crates/{api,api-types,plugin}/...generated...`, `prebaked_en.json`, `web-plugin-records-en.json` | Cat 5 | Generated from Cat 1–3 inputs | Regenerated from merged APIs | Inherits input licenses (mixed `MIT` + `LicenseRef-MITNC-1.1`) | Both upstream and Zevrik | Do NOT claim exclusive Zevrik ownership of generated files. |

---

## Remaining Legal Uncertainties Requiring Review

1. **Interleaved Mixed Files (Cat 3)**: Line-level boundary separation between upstream MIT code and small Zevrik modifications inside `file-access.ts`, `glob.ts`, `grep.ts`, etc. is legally complex; review before asserting MITNC remedies on mixed files.
2. **Generated SDKs & OpenAPI Specs (Cat 5)**: Derived simultaneously from upstream and Zevrik endpoints; recipients relying on MIT portions should confirm downstream obligations with counsel.
3. **Historical Audit Commits**: Commit `a9bd8bf3c4` (`Merge opencode source into main`) and `36fafa8cf5` (`feat(ecosystem): ...`) contain inherited upstream code alongside `Beastknight933`'s additions — Git blame/diff against `956e41fd17` is the authoritative boundary.
4. **Contributor Policy**: No CLA exists. Any future external contributor contributions should explicitly note whether they target MIT-inherited files or Zevrik-original MITNC-1.1 files.
