# Security Architecture — Zevrik

## 1. Threat Model & Security Posture

Third-party extensions, skills, rules, MCP servers, and attached repositories originate from external or untrusted sources and must be treated as **untrusted inputs**. Zevrik enforces defense-in-depth across five layers:

1. **Pre-Install Static Pattern & Path Inspection**: Checks incoming extensions before registration.
2. **Host-Level Permission Boundaries**: Prompt instructions are never treated as security boundaries; tool execution is gated by host permissions.
3. **Filesystem Containment**: Multi-root VFS, traversal blocking, null-byte rejection, and resolved symlink containment.
4. **Credential Hygiene**: Ephemeral HTTP header auth for GitHub ingestion; redacted diagnostics.
5. **Transactional Rollback**: Non-destructive config migration backups and versioned extension registry rollback.

---

## 2. Static Security Inspection

Before importing an extension (local folder, Git repository, or archive), `packages/core/src/extension/security.ts` executes automated checks:

- **Path Traversal & Zip-Slip Protection**: Rejects `..`, null bytes, Windows drive-letter/mixed-slash tricks, leading slashes, and escapes outside the target root (`isPathSafe`, `isContainedWithin`).
- **Dangerous Command & Execution Patterns**: Flags destructive operations (e.g. `rm -rf /`, `format`, `pwsh`, `spawnSync`), dynamic code execution (`eval`, `Function(`, dynamic `import()`), and remote curl-to-bash execution.
- **Credential & Secret Detection**: Detects embedded tokens (`github_pat_`, `AIza`, `AKIA`, `xox[baprs]-`, private keys, generic secrets).
- **Environment Exfiltration**: Bounded multi-line scan for patterns sending environment values over outbound network calls.

> **Honest Scope Note**: `ExtensionSecurity` is an enhanced multi-layer regex and structural path scanner—not a full TypeScript/JavaScript AST parser.

---

## 3. Execution & Sandboxing Status

- **MCP Servers & External Scripts**: Run as child processes with explicit working directories and host permission checks.
- **Plugin Adapter Limitation**: `packages/core/src/extension/plugin/adapter.ts` currently produces JavaScript shim strings without an isolated worker/VM execution sandbox host. Do not treat foreign plugin execution as sandboxed.
- **Host Permissions**: Filesystem and shell actions continue to require real host-level approval rules rather than prompt guidance.

---

## 4. Credential Protection

- GitHub extension fetching (`packages/core/src/extension/github.ts`) passes personal access tokens via ephemeral `GIT_CONFIG_COUNT=1` `http.https://github.com/.extraheader` environment variables rather than interpolating tokens into clone URLs.
- Temporary clone directories are removed via `Effect.ensuring(fetched.cleanup)`.

---

## 5. Safe Migration & Rollback

- `ConfigMigration` copies upstream OpenCode and legacy `opencode-enhanced` files non-destructively without modifying or deleting source directories.
- Overwriting pre-existing Zevrik files captures a timestamped rollback snapshot under `<config>/migration-backups/<timestamp>/` restorable via `rollbackLastMigration()`.

---

## 6. Reporting Vulnerabilities

Please report security issues privately to the repository maintainer via GitHub Security Advisories on `Beastknight933/open_code` (planned rename: `Beastknight933/zevrik`).
