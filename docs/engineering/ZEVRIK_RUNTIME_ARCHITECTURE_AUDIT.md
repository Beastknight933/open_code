<!-- SPDX-License-Identifier: LicenseRef-MITNC-1.1 -->
<!-- Copyright (c) 2026 Zevrik Contributors / Beastknight933 -->

# Zevrik Runtime Architecture Audit (Phase II)

**Repository**: `https://github.com/Beastknight933/open_code.git`  
**Branch**: `nightly`  
**Baseline Commit SHA**: `fcdba7c5d4640cf78e819695c60e429753fdd802`  
**Recovery Checkpoint Branch**: `backup-pre-deepseek-harness` (`fcdba7c5d4640cf78e819695c60e429753fdd802`)  
**Protected Branch**: `main` (`54e04b39f0`, untouched)  
**Derived Foundation**: OpenCode `v2.6.7` (`e78283a2217c8c7501c5b45a4687ab1781f8e8c2`)  
**Licensing**: Dual `MIT` (inherited OpenCode) + `LicenseRef-MITNC-1.1` (original Zevrik additions)  
**Audit Date**: `2026-12-25`

---

## 1. Monorepo Architecture & Dependency Direction

Zevrik runs on **Bun `1.4.4`** with **Effect `4.1.0`**, **SQLite / Drizzle ORM**, **SolidJS** (Web/TUI), and a self-contained **Rust / WGPU Rune Desktop** workspace (`packages/desktop`).

Strict runtime dependency direction (enforced by workspace conventions):

```text
Schema (@opencode/schema)
  ├── Core (@opencode/core)
  └── Protocol (@opencode/protocol)
        ├── Client (@opencode/client)   [never imports Core or Server]
        └── Server (@opencode/server)   [composes Core + Protocol]
              └── SDK / CLI / CLI-RS / Desktop (Rune Lane A plugins)
```

---

## 2. Package-by-Package Inventory

| Package | Role | Preserve / Extend / Adapt |
| :--- | :--- | :--- |
| `packages/schema` | Effect `Schema` contracts (`extension.ts`, `project-workspace.ts`, `session.ts`, `config/flag.ts`, `permission.ts`, `model.ts`, `provider.ts`) | **Extend** additively with `runtime.ts`, `orchestration.ts`, versioned CIR v2 optional fields, `multi_runtime` feature flag |
| `packages/core` | Business logic, durable SQLite/Drizzle store, `SessionExecution`, `SessionRunner`, `Permission`, `Tool`, `Mcp`, `PluginInternal`, UECE, `workspace-manager`, AI SDK bridge | **Preserve all existing modules**; **Extend** with `src/runtime/` and `src/orchestration/` + additive Cordis platform detection in `src/extension/` |
| `packages/protocol` | Effect `HttpApi` groups (`api.ts`, `client.ts`, `groups/extension.ts`, `groups/project.ts`, experimental identifier invariant test) | **Extend** with `groups/runtime.ts` under `/api/experimental/runtime/...` (`experimental.runtime.*` IDs) |
| `packages/server` | HTTP handlers (`handlers.ts`, `handlers/extension.ts`, `handlers/project.ts`, `routes.ts`), auth, CORS, SSE event feed | **Extend** with `handlers/runtime.ts` and register runtime/orchestration service nodes in `routes.ts` |
| `packages/client` | Generated Effect & Promise SDK clients (`bun run generate` also updates `packages/cli-rs`) | **Regenerate** via `bun run generate` after `HttpApi` changes (never hand-edit) |
| `packages/cli` | Bun CLI (`bin/zevrik.cjs`, `src/commands/commands.ts`, `handlers/*`) | **Preserve `zevrik` shim & commands**; **Extend** with `runtime` (`list`, `status`, `select`) and `agent` (`list`, `run`) / `session inspect` where aligned |
| `packages/cli-rs` | Generated Rust client & CLI crates | **Regenerate** via `packages/client` codegen |
| `packages/desktop` | Self-contained Rust/WGPU Rune Desktop workspace (`crates/*`, `apps/*`, `plugins/*`) | **Preserve** all crates & 3 custom Lane A plugins (`customization-center`, `workspace-folders`, `project-attachments`); **Extend** carefully with runtime visibility plugin |
| `packages/data` | Separate data app/core/server (stats/share) | **Leave untouched** |
| `packages/plugin` | OpenCode plugin authoring SDK (`effect`, `promise`, `tui`) | **Preserve** untouched |

---

## 3. Existing Custom Zevrik Features (Preservation Map)

| Feature | Files | Must Preserve |
| :--- | :--- | :--- |
| **UECE & CIR v1** | `packages/schema/src/extension.ts`, `packages/core/src/extension/{index,detector,registry,security,adapter-generator,github}.ts`, `{mcp/manager,plugin/adapter,rules/adapter,skills/adapter}.ts` | Yes — extend additively without breaking CIR v1 records |
| **Multi-Folder Workspaces & Multi-Root VFS** | `packages/core/src/workspace-manager/{multi-folder,project}.ts`, `file-access.ts`, `file-write.ts`, `filesystem/search.ts`, `tool/plugin/{edit,glob,grep,patch,read,write,workspace-folder}.ts` | Yes — preserve O(N) batched `addFolders`, single-stat concurrent `listFoldersInternal` |
| **Project Attachments & Conversations** | `packages/core/src/workspace-manager/{attachments,conversations}.ts`, `tool/plugin/attachment.ts` | Yes — untouched |
| **Config Migration & Identity** | `packages/core/src/workspace-manager/config-migration.ts`, `packages/cli/bin/zevrik.cjs`, `packages/util/src/global.ts` | Yes — `zevrik` command & rollback backups intact |
| **Security Scanner** | `packages/core/src/extension/security.ts` (global non-greedy `matchAll`, Windows drive-letter & symlink traversal guards) | Yes — preserve & document honestly (pattern scanner, not AST parser) |
| **Extension HTTP API & Tool** | `packages/protocol/src/groups/extension.ts`, `packages/server/src/handlers/extension.ts`, `packages/core/src/tool/plugin/universal-extension.ts` | Yes — preserve all 8 routes & tool contract |
| **Custom Rune Desktop Plugins (3)** | `packages/desktop/plugins/{customization-center,workspace-folders,project-attachments}/` | Yes — all 3 stay intact and registered |
| **Dual Licensing & Provenance** | `LICENSE`, `LICENSES/{MIT,MITNC-1.1}.txt`, `THIRD_PARTY_NOTICES.md`, `docs/LICENSING*.md`, 27 SPDX-stamped Cat 2 files | Yes — add DeepSeek Harness MIT attribution separately |

---

## 4. Deep Dive: Native Execution, Permissions, Plugins, Sessions & Providers

### 4.1 Native Agent Execution Loop (`SessionExecution` + `SessionRunner` + `SessionStep`)

- **`SessionExecution` (`packages/core/src/session/execution.ts`)**: Process-global, Session-ID-based service backed by `SessionRunCoordinator`, `SessionDoorbell`, `SessionInbox`, `Job`, and `SubagentReport`. Uses a write-ahead execution claim (`time_suspended` column on `session_v2`) committed with `session.execution.started`. Terminal completion/failure/user-interrupt releases the claim; shutdown interrupt/crash preserves it for restart recovery.
- **`SessionRunner` (`packages/core/src/session/runner/index.ts`)**: Location-scoped (`Instance.provide(session)`). Drains eligible inbox work (`Fresh`, `Continue`, `BetweenTurns`) and returns `Complete | Moved | Reloaded`.
- **`SessionStep` (`packages/core/src/session/runner/step.ts`)**: Single `llm.stream` call with parallel start snapshot capture, `createStreamEventPublisher`, concurrent tool fibers with cooperative `cancel` (5 s grace before hard interrupt), retry/compaction/media-trim/signature recovery, and uninterruptible final tool/step settlement.
- **Subagent Model (`packages/core/src/tool/plugin/subagent.ts`)**: Spawns child `Session` rows in background via `SubagentJob`, respecting `experimental.subagent_depth` and `Permission.assert({ action: "subagent", resources: [agent.id] })`, reporting back via `<background-result kind="subagent">`.

### 4.2 Foreign Runtime Precedent (`packages/core/src/plugin/provider/claude-agent/`)

Zevrik (via OpenCode `v2.6.7`) **already demonstrates** how to integrate a separate agent runtime safely:
- Skips activation when `Environment.local` is false (cannot spawn local processes).
- Manages child process lifecycle outside setup scope so reloads adopt running sessions.
- Subscribes to `session.execution.{succeeded,failed,interrupted}` and `session.deleted` for cleanup/retirement.
- Registers through `ctx.aisdk.hook("sdk", ...)`, `ctx.session.hook("retry", ...)`, etc.
- **Why DeepSeek Harness differs**: Claude Agent is wrapped only as a *model provider* (`LanguageModel`), hiding its internal tools/sessions/plugins/approval/subagents. DeepSeek Harness must ALSO be accessible as a **first-class `AgentRuntime`** so Zevrik can orchestrate runtimes, negotiate capabilities, bridge approvals, stream raw runtime events, and host Cordis plugins explicitly.

### 4.3 Permission & Security Model (`packages/core/src/permission.ts`, `permission/policy.ts`)

- Composable `Policy` ADT: `rules` | `override` (last-match-wins: defaults → agent → session) | `fallback` (settles `ask` via saved approvals without overriding `deny` or `allow`).
- Effect lattice: `deny > ask > allow`.
- Case-sensitivity rules for POSIX, Windows (`C:/`, `\\server\`), `local:`, `wrk_...`, and paired machines.
- Explicit actions (`artifact_publish`) require naming the action explicitly (blanket `"allow"` still asks).
- `Permission.Unattended` reference settles `ask` → `deny` for unattended/scheduled runs.
- `BlockedError`, `DeclinedError`, `CancelledError`, `CorrectedError` typed Effect errors.
- **Note**: `ExtensionSecurity` is a static pattern scanner and `PluginAdapter` generates shim strings without an isolated VM/worker sandbox host — retained honest limitations documented in `SECURITY_AND_RELIABILITY_AUDIT.md`.

### 4.4 Persistence & Session Storage (`packages/core/src/session/sql.ts`)

- `session_v2` SQLite table already includes a JSON `metadata` column (`Session.Metadata`), `parent_id`, `fork_session_id`, `agent`, `model`, `permission`, token/cost totals, `outcome`, `time_busy`, `time_idle`, `time_suspended`, `doorbell`.
- **Key reuse insight**: Runtime binding (`runtimeId`, `externalSessionId`, `runtimeVersion`, `lineage`) can be stored safely in `session_v2.metadata` (or companion tables only if needed) with **zero destructive Drizzle migration** on existing user databases!

### 4.5 Native Plugin System (`packages/core/src/plugin/internal.ts`)

- Registers built-in `pre` and `post` internal plugins receiving `Requirements` (exact picked Effect service nodes, including Zevrik's `ProjectAttachments.node`, `MultiFolderWorkspace.node`, `ExtensionRegistry.node`).
- `guarded` set (`OpencodePlugin`, `ConfigPolicyPlugin`) prevents repo config from disabling policy enforcement.
- **Invariant (`AGENTS.md`)**: Plugins load asynchronously; server handlers never wait for `Plugin.awaitActivation`.

### 4.6 Model & Provider Architecture

- `packages/core/src/plugin/provider/` hosts 30+ providers (`openai`, `anthropic`, `google-vertex`, `openrouter`, `ollama`, `vllm`, `litellm`, `portkey`, `bifrost`, `amazon-bedrock`, `azure`, `github-copilot`, `claude-agent`, etc.) plus `models-dev.ts` catalog metadata (including `deepseek` models).
- Reuse `Model.Service` and `Provider.Service` for capability metadata and routing — do **not** create a duplicate provider catalog.

### 4.7 Existing Known Gaps & Technical Debt (Honest Baseline)

1. `ExtensionRegistry` & `MultiFolderWorkspace` write JSON manifests non-atomically (no temp+rename).
2. `packages/core/src/extension/plugin/adapter.ts` `generateGenericShim` has an unescaped `${id}` in the log string literal (though `safeId` is escaped for `id:` and line 171 currently interpolates raw `${id}` inside double quotes — we should fix that too when touching `extension/`!).
3. `packages/core/src/workspace-manager/project.ts` retains `row.vcs as any`.
4. `packages/cli-rs/script/gen/*.ts` (14 secondary scripts outside `generate:api`) still use `.pathname` on Windows.
5. `packages/core/src/extension/detector.ts` currently uses raw `JSON.parse` inside `try/catch` (can stay minimal or clean up opportunistically).
6. **12 orphaned pre-`v2.6.7` cache directories** (`packages/posts/`, `services/www/`, etc.) remain untouched pending user authorization.
7. `packages/cli/src/commands/commands.ts` still says `"OpenCode command line interface"` in descriptions (preserve behavior; keep changes focused).
