// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Copyright (c) 2026 Zevrik Contributors / Beastknight933
// Zevrik — Unified Agent Runtimes & Orchestration Hub (Rune Lane A Plugin)

const plugin = require("@opencode/plugin");

let _view = null;
function getView() {
    return _view || (_view = require("./view.js"));
}

const PALETTE_ORDER = 580;

module.exports = plugin.defineWindow((ctx) => {
    const I18n = ctx.GetService("I18n");
    const Server = ctx.GetService("Server");
    const Layout = ctx.GetService("Layout");
    const Toast = ctx.GetService("Toast");
    const rev = ctx.CreateSignal();

    const state = {
        activeTab: "runtimes",
        loading: false,
        loadedOnce: false,
        busy: false,
        selectedRuntime: "zevrik-native",
        runtimes: [],
        agents: [],
        audit: [],
        error: null,
        notice: null,
    };

    function bump() {
        rev.Fire();
    }

    function version() {
        return [
            rev.Version(),
            state.activeTab,
            state.loading ? "1" : "0",
            state.busy ? "1" : "0",
            state.selectedRuntime,
            state.runtimes.length,
            state.agents.length,
            state.audit.length,
        ].join("|");
    }

    function parseError(res, fallback) {
        if (!res) return fallback;
        if (res.json && typeof res.json.message === "string" && res.json.message) return res.json.message;
        if (typeof res.error === "string" && res.error) return res.error;
        return fallback;
    }

    async function refresh() {
        if (!Server.IsLive()) {
            state.error = "No live server connected.";
            state.loading = false;
            bump();
            return;
        }
        state.loading = true;
        state.error = null;
        bump();

        const [rtRes, agRes, auRes] = await Promise.all([
            Server.RequestAsync("GET", "/api/experimental/runtime"),
            Server.RequestAsync("GET", "/api/experimental/runtime/agents"),
            Server.RequestAsync("GET", "/api/experimental/runtime/audit?limit=50"),
        ]);

        state.loading = false;
        state.loadedOnce = true;

        if (!rtRes || !rtRes.ok) {
            state.error = parseError(rtRes, "Failed to load agent runtimes.");
            bump();
            return;
        }
        state.selectedRuntime = rtRes.json && rtRes.json.selected ? rtRes.json.selected : "zevrik-native";
        state.runtimes = rtRes.json && Array.isArray(rtRes.json.data) ? rtRes.json.data : [];
        state.agents = agRes && agRes.ok && agRes.json && Array.isArray(agRes.json.data) ? agRes.json.data : [];
        state.audit = auRes && auRes.ok && auRes.json && Array.isArray(auRes.json.data) ? auRes.json.data : [];
        bump();
    }

    async function selectRuntime(runtimeID) {
        state.busy = true;
        state.error = null;
        state.notice = null;
        bump();
        const res = await Server.RequestAsync("POST", "/api/experimental/runtime/select", {
            body: JSON.stringify({ runtimeID }),
        });
        state.busy = false;
        if (!res || !res.ok) {
            state.error = parseError(res, `Failed to select runtime ${runtimeID}.`);
            bump();
            return;
        }
        state.selectedRuntime = runtimeID;
        state.notice = `Default runtime set to ${runtimeID}.`;
        Toast.Show(state.notice);
        await refresh();
    }

    const actions = {
        setTab: (tab) => {
            state.activeTab = tab;
            bump();
        },
        refresh,
        selectRuntime,
    };

    Server.Connected.Connect((connected) => {
        if (connected) {
            void refresh();
        }
    });

    ctx.AddSettingsPage({
        id: "runtime-hub",
        icon: "cpu",
        title: I18n.T("title"),
        description: I18n.T("description"),
        entries: [
            { id: "runtime-hub", title: I18n.T("title"), keywords: "runtime deepseek cordis harness orchestration" },
            { id: "runtime-agents", title: I18n.T("tab.agents"), keywords: "agents native cordis subagent" },
            { id: "runtime-audit", title: I18n.T("tab.audit"), keywords: "security audit guard approval permission" },
        ],
        render: (view) => {
            if (!state.loadedOnce && !state.loading && Server.IsLive()) {
                void refresh();
            }
            return view.Memo("page", version(), () => getView().renderPage(view, state, actions, I18n));
        },
    });

    ctx.AddCommand({
        id: "open",
        title: I18n.T("command.open"),
        order: PALETTE_ORDER,
        slash: { name: "runtimes" },
        run: () => {
            Layout.OpenSettings("runtime-hub");
        },
    });
});
