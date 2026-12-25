# Zevrik — Project Identity Specification

**Effective Branch**: `nightly`  
**Previous Intermediate Identity**: `Enhanced OpenCode` (`opencode-enhanced` / `rune-opencode-enhanced`)  
**Upstream Foundation**: [OpenCode](https://github.com/anomalyco/opencode) `v2.6.7` (`e78283a2217c8c7501c5b45a4687ab1781f8e8c2`)  
**Current Repository**: `https://github.com/Beastknight933/open_code` (planned rename: `Beastknight933/zevrik`)

---

## 1. Official Identity

| Attribute | Value |
| :--- | :--- |
| Official Name | **Zevrik** |
| Short Name | **Zevrik** |
| Product Category | AI Development Environment & Universal Agent Ecosystem |
| Root Package Name | `zevrik` |
| CLI Command | `zevrik` (with legacy `opencode` and `opencode2` aliases retained) |
| Runtime App Identifier | `zevrik` |
| Desktop Window Title | `Zevrik` (stable) / `Zevrik Beta` (beta) / `Zevrik Dev` (dev/local) |
| Desktop Publisher | `Zevrik` |
| Desktop App/Folder ID | `rune-zevrik` (`rune-zevrik.stable`, `rune-zevrik.beta`, `rune-zevrik.pr-<N>`, `rune-zevrik.debug`) |
| Desktop Bundle IDs | `dev.zevrik.desktop`, `dev.zevrik.desktop.dev`, `dev.zevrik.desktop.local` |
| Copyright Holder (original work) | `Zevrik Contributors / Beastknight933` |
| Active Dual License | `MIT` (inherited OpenCode) + `LicenseRef-MITNC-1.1` (original Zevrik work) |

---

## 2. Cross-Platform Runtime Paths

| Purpose | Linux / XDG | macOS | Windows |
| :--- | :--- | :--- | :--- |
| Config | `$XDG_CONFIG_HOME/zevrik` (`~/.config/zevrik`) | `~/Library/Application Support/zevrik` or `~/.config/zevrik` | `%USERPROFILE%\.config\zevrik` |
| Data | `$XDG_DATA_HOME/zevrik` (`~/.local/share/zevrik`) | `~/.local/share/zevrik` | `%USERPROFILE%\.local\share\zevrik` |
| Cache | `$XDG_CACHE_HOME/zevrik` (`~/.cache/zevrik`) | `~/.cache/zevrik` | `%USERPROFILE%\.cache\zevrik` |
| State | `$XDG_STATE_HOME/zevrik` (`~/.local/state/zevrik`) | `~/.local/state/zevrik` | `%USERPROFILE%\.local\state\zevrik` |
| Desktop App Data | `$XDG_DATA_HOME/rune-zevrik` | `~/Library/Application Support/rune-zevrik` | `%APPDATA%\rune-zevrik` |
| Desktop Cache / Logs | `$XDG_CACHE_HOME/rune-zevrik` | `~/Library/Caches/rune-zevrik` | `%LOCALAPPDATA%\rune-zevrik\{Cache,Logs}` |
| Desktop User Plugins | `<data>/plugins`, `<parent>/rune-zevrik/plugins`, `$ZEVRIK_CONFIG_DIR/plugins` | Same (+ legacy fallbacks) | Same (+ legacy fallbacks) |

---

## 3. Environment Variable Precedence

| Purpose | Primary (Zevrik) | Legacy Fallback 1 | Legacy Fallback 2 |
| :--- | :--- | :--- | :--- |
| Config directory | `ZEVRIK_CONFIG_DIR` | `OPENCODE_ENHANCED_CONFIG_DIR` | `OPENCODE_CONFIG_DIR` |
| Data directory | `ZEVRIK_DATA_DIR` | `OPENCODE_ENHANCED_DATA_DIR` | — |
| Cache directory | `ZEVRIK_CACHE_DIR` | `OPENCODE_ENHANCED_CACHE_DIR` | — |
| State directory | `ZEVRIK_STATE_DIR` | `OPENCODE_ENHANCED_STATE_DIR` | — |

Legacy `rune-opencode-enhanced/plugins` and `rune-opencode/plugins` remain read-only fallback plugin search roots so existing plugins stay discoverable without moving or deleting user files.

---

## 4. Compatibility Boundary: What Is Renamed vs Retained

- **Renamed**: Root `package.json` (`zevrik`), visible Desktop/Web/PWA/CLI titles, runtime app/folder/bundle IDs (`zevrik` / `rune-zevrik` / `dev.zevrik.desktop`), env var primary names (`ZEVRIK_*`), Zevrik-owned Rune plugins (`customization-center`, `workspace-folders`, `project-attachments`), `README.md`, `SECURITY.md`, `CONTRIBUTING.md`, root `LICENSE`, new logo/icon suite.
- **Retained for Upstream Compatibility**:
  - `@opencode/*` npm workspace scopes (33 internal packages) and `opencode-*` Rust crate/binary names (50+ crates, including `opencode-desktop` crate/binary target) to keep future upstream `anomalyco/opencode` merges clean and avoid churning 18,000+ inherited files.
  - `opencode` and `opencode2` CLI binary aliases alongside the new `zevrik` bin.
  - `OPENCODE_*` internal protocol/CLI variables and `OPENCODE_ENHANCED_*` migration fallback aliases.
  - Project-local `.opencode/` config/attachment directories (so existing workspaces continue loading cleanly).
  - External OpenCode/Anomaly provider IDs (`opencode`, `opencode-go`) and upstream copyright/license notices.
