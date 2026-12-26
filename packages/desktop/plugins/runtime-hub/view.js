// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Copyright (c) 2026 Zevrik Contributors / Beastknight933
// Pure view module for the Agent Runtimes Rune plugin. Semantic theme tokens only.

const ui = require("@opencode/ui");

function healthVariant(status) {
    if (status === "ready") return "success";
    if (status === "unavailable") return "danger";
    if (status === "degraded") return "warning";
    return "neutral";
}

function renderBanner(message, isError) {
    if (!message) return null;
    return ui.frame(
        {
            w: "full",
            pad: 10,
            radius: 6,
            fill: isError ? "status-danger-bg" : "status-success-bg",
            border: isError ? "status-danger" : "status-success",
        },
        [ui.text(message, { size: 12, color: isError ? "status-danger-strong" : "status-success" })],
    );
}

function renderRuntimeCard(rt, actions, busy) {
    const caps = rt.capabilities || {};
    const health = rt.health || { status: "unknown" };
    const usage = rt.usage || {};
    return ui.frame(
        {
            key: rt.id,
            w: "full",
            pad: 12,
            gap: 8,
            radius: 8,
            fill: "surface-1",
            border: rt.isSelected ? "border-accent" : "border-weak",
        },
        [
            ui.row({ w: "full", align: "center", justify: "between", gap: 8 }, [
                ui.row({ align: "center", gap: 8, grow: 1, shrink: true }, [
                    ui.text(rt.name, { size: 13, weight: "semibold", color: "text-strong" }),
                    ui.badge({ text: rt.id, variant: "subtle", mono: true }),
                    ui.badge({ text: `v${rt.version}`, variant: "neutral", mono: true }),
                    ui.badge({ text: health.status, variant: healthVariant(health.status) }),
                    rt.isSelected ? ui.badge({ text: "Selected", variant: "accent" }) : null,
                ]),
                !rt.isSelected
                    ? ui.button({
                          text: "Set Default",
                          size: "small",
                          variant: "outline",
                          disabled: busy,
                          onPress: () => {
                              void actions.selectRuntime(rt.id);
                          },
                      })
                    : null,
            ]),
            ui.text(rt.description, { size: 12, color: "text-weak" }),
            health.message ? ui.text(health.message, { size: 11, color: "text-weaker" }) : null,
            ui.row({ align: "center", gap: 6, wrap: true }, [
                caps.cordisPlugins ? ui.badge({ text: "Cordis Plugins", variant: "accent" }) : null,
                caps.nativeSkills ? ui.badge({ text: "Skills", variant: "neutral" }) : null,
                caps.mcpServers ? ui.badge({ text: "MCP", variant: "neutral" }) : null,
                caps.wireCancellation
                    ? ui.badge({ text: "Wire Cancel", variant: "success" })
                    : ui.badge({ text: "Process-Recycle Cancel", variant: "warning" }),
                ui.badge({ text: `Sandbox: ${caps.sandboxEnforcement || "none"}`, variant: "subtle" }),
            ]),
            ui.text(
                `Requests: ${usage.requests || 0} | Tools: ${usage.toolCalls || 0} | Tokens in/out: ${usage.inputTokens || 0}/${usage.outputTokens || 0} | Errors: ${usage.errors || 0}`,
                { size: 11, color: "text-weaker" },
            ),
            rt.pinnedCommit
                ? ui.text(`Pinned upstream commit: ${rt.pinnedCommit}`, { size: 10, color: "text-weaker" })
                : null,
        ],
    );
}

function renderAgentRow(agent) {
    return ui.frame(
        {
            key: `${agent.runtimeID}:${agent.id}`,
            w: "full",
            pad: 10,
            gap: 4,
            radius: 6,
            fill: "surface-1",
            border: "border-weak",
        },
        [
            ui.row({ align: "center", gap: 8 }, [
                ui.text(agent.name, { size: 13, weight: "semibold", color: "text-strong" }),
                ui.badge({ text: agent.runtimeID, variant: "accent", mono: true }),
                ui.badge({ text: agent.mode, variant: "neutral" }),
                ui.badge({ text: agent.source, variant: "subtle" }),
            ]),
            agent.description ? ui.text(agent.description, { size: 12, color: "text-weak" }) : null,
        ],
    );
}

function renderAuditRow(entry) {
    return ui.frame(
        {
            key: entry.id,
            w: "full",
            pad: 8,
            gap: 4,
            radius: 6,
            fill: "surface-1",
            border: "border-weak",
        },
        [
            ui.row({ align: "center", gap: 8, wrap: true }, [
                ui.badge({
                    text: entry.decision,
                    variant: entry.decision === "allow" ? "success" : entry.decision === "deny" ? "danger" : "warning",
                }),
                ui.badge({ text: entry.runtimeID, variant: "subtle", mono: true }),
                ui.text(`${entry.action} -> ${entry.resource}`, { size: 12, color: "text-strong" }),
                entry.guardID ? ui.badge({ text: entry.guardID, variant: "neutral", mono: true }) : null,
            ]),
            entry.reason ? ui.text(entry.reason, { size: 11, color: "text-weak" }) : null,
        ],
    );
}

function renderPage(_view, state, actions, I18n) {
    const header = ui.row({ w: "full", align: "center", justify: "between", gap: 8 }, [
        ui.col({ gap: 2 }, [
            ui.text(I18n.T("title"), { size: 18, weight: "semibold", color: "text-strong" }),
            ui.text(I18n.T("description"), { size: 12, color: "text-weak" }),
        ]),
        ui.button({
            text: I18n.T("action.refresh"),
            size: "small",
            variant: "outline",
            disabled: state.loading || state.busy,
            onPress: () => {
                void actions.refresh();
            },
        }),
    ]);

    const tabs = ui.row({ gap: 6 }, [
        ui.button({
            text: I18n.T("tab.runtimes"),
            size: "small",
            variant: state.activeTab === "runtimes" ? "primary" : "ghost",
            onPress: () => actions.setTab("runtimes"),
        }),
        ui.button({
            text: I18n.T("tab.agents"),
            size: "small",
            variant: state.activeTab === "agents" ? "primary" : "ghost",
            onPress: () => actions.setTab("agents"),
        }),
        ui.button({
            text: I18n.T("tab.audit"),
            size: "small",
            variant: state.activeTab === "audit" ? "primary" : "ghost",
            onPress: () => actions.setTab("audit"),
        }),
    ]);

    const body =
        state.activeTab === "runtimes"
            ? state.runtimes.map((rt) => renderRuntimeCard(rt, actions, state.busy))
            : state.activeTab === "agents"
              ? state.agents.map(renderAgentRow)
              : state.audit.map(renderAuditRow);

    return ui.col({ w: "full", gap: 12, pad: 16 }, [
        header,
        renderBanner(state.error, true),
        renderBanner(state.notice, false),
        tabs,
        ...(body.length > 0 ? body : [ui.text("No entries available yet.", { size: 12, color: "text-weak" })]),
    ]);
}

module.exports = { renderPage };
