# Legacy Identity Migration Guide (`opencode-enhanced` → `zevrik`)

Zevrik introduces its own runtime identity (`zevrik` / `rune-zevrik`) while preserving full backward compatibility with both the intermediate `opencode-enhanced` identity and original `opencode` installations.

---

## 1. Directory Mapping

| Scope | Legacy Upstream (`opencode`) | Legacy Intermediate (`opencode-enhanced`) | New Zevrik (`zevrik`) |
| :--- | :--- | :--- | :--- |
| Config | `~/.config/opencode` | `~/.config/opencode-enhanced` | `~/.config/zevrik` |
| Data | `~/.local/share/opencode` | `~/.local/share/opencode-enhanced` | `~/.local/share/zevrik` |
| Cache | `~/.cache/opencode` | `~/.cache/opencode-enhanced` | `~/.cache/zevrik` |
| State | `~/.local/state/opencode` | `~/.local/state/opencode-enhanced` | `~/.local/state/zevrik` |
| Desktop (Rune) | `rune-opencode` | `rune-opencode-enhanced` | `rune-zevrik` |
| Desktop User Plugins | `<parent>/rune-opencode/plugins` | `<parent>/rune-opencode-enhanced/plugins` | `<parent>/rune-zevrik/plugins` |

---

## 2. Environment Variable Fallbacks

Runtime resolution checks Zevrik variables first and transparently falls back to legacy overrides so existing setups keep working without reconfiguration:

- `ZEVRIK_CONFIG_DIR` → `OPENCODE_ENHANCED_CONFIG_DIR` → `OPENCODE_CONFIG_DIR` → `~/.config/zevrik`
- `ZEVRIK_DATA_DIR` → `OPENCODE_ENHANCED_DATA_DIR` → `~/.local/share/zevrik`
- `ZEVRIK_CACHE_DIR` → `OPENCODE_ENHANCED_CACHE_DIR` → `~/.cache/zevrik`
- `ZEVRIK_STATE_DIR` → `OPENCODE_ENHANCED_STATE_DIR` → `~/.local/state/zevrik`

The Desktop plugin host (`packages/desktop/apps/desktop/src/plugin_host/runtime/sources.rs`) also retains read-only fallback discovery for `rune-opencode-enhanced/plugins`, `rune-opencode/plugins`, and `~/.config/opencode-enhanced/plugins`.

---

## 3. Non-Destructive Copy-Only Migration & Rollback

`ConfigMigration` (`packages/core/src/workspace-manager/config-migration.ts`) provides:

- `getZevrikPaths()` (with legacy `getEnhancedPaths()` alias)
- `detectLegacyEnhanced()` — inspects `opencode-enhanced` config, data, state, `opencode.json`, `extensions.json`, `skills/`, and `AGENTS.md`
- `importFromLegacyEnhanced(options)` — copies config (merging MCP/model keys without overwriting existing Zevrik entries unless `overwriteExisting: true`), `extensions.json`, `AGENTS.md`, `skills/`, `plugins/`, data files (SQLite/workspaces/attachments/conversations), and state files **without modifying or deleting the source directory**
- `detectUpstream()` / `importUpstream(options)` — non-destructive import from standard OpenCode locations
- `rollbackLastMigration()` — restores overwritten files from `<config>/migration-backups/<timestamp>/` recorded in `migration-history.json`
- `verifyPersistence(projectID)` — verifies isolation and real on-disk existence of config/data directories

### Safety Guarantees

- Legacy directories are **never deleted or altered**.
- Existing Zevrik entries are **preserved by default** (`overwriteExisting` defaults to `false`).
- Overwrites capture timestamped backups before replacing any file.

---

## 4. Planned GitHub Repository Rename (`Beastknight933/open_code` → `Beastknight933/zevrik`)

No GitHub repository rename or remote change has been performed yet. When you are ready to rename on GitHub:

1. Rename `Beastknight933/open_code` to `Beastknight933/zevrik` in GitHub Repository Settings (GitHub automatically redirects old clone/web URLs until another repo takes the old name).
2. Update local git remote: `git remote set-url origin https://github.com/Beastknight933/zevrik.git`.
3. Update `defaultRepo` in `script/github/close-issues.ts` and `script/github/close-prs.ts`, `repository.url` in root `package.json`, `HOMEPAGE` in `packages/desktop/crates/win-install/src/product.rs`, and README/docs links.
