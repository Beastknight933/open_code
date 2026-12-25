<!-- SPDX-License-Identifier: LicenseRef-MITNC-1.1 -->
<!-- Copyright (c) 2026 Zevrik Contributors / Beastknight933 -->

# Session & Event Envelope System

Zevrik keeps its durable SQLite `session_v2` store (`Session.ID`) as the canonical session identity across runtimes with zero destructive database migrations.

## Runtime Binding (`RuntimeSessionBridge`)

- Stored under `session_v2.metadata.runtime`: `{ runtimeID, externalSessionID?, pinnedCommit?, switchedFrom?, boundAt }`.
- **Switch-safety guard**: `assertSwitchSafe()` rejects switching runtimes on a session that already has history bound to a different runtime unless the caller explicitly creates a new session or sets `allowRuntimeSwitch: true`.

## Canonical Event Envelope (`AgentRuntime.EventEnvelope`)

Every runtime event is emitted as `{ id, runtimeID, sessionID, externalSessionID?, agentID?, taskID?, timestamp, kind, summary?, rawEvent? }`.

Original runtime events (such as DeepSeek Harness `session.event` payloads) are preserved losslessly inside `rawEvent` so runtime-specific fidelity is never destroyed by translation.

## Isolation

- Each project keeps its own context and directory boundaries.
- DeepSeek Harness runs with an isolated `DSH_HOME` separate from Zevrik's configuration directories.
