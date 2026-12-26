// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Copyright (c) 2026 Zevrik Contributors / Beastknight933
// Zevrik — Unified Customization Center (Rune Lane A Plugin)
// Replaces Solid.js `packages/app/src/settings/workspaces/project-extensions.tsx`.
// Covers all 6 tabs: Skills, MCP Servers, Rules, Plugins, Packages, and Compatibility Adapters.

const plugin = require("@opencode/plugin");

let _view = null;
function getView() {
    return _view || (_view = require("./view.js"));
}

const PALETTE_ORDER = 570;

module.exports = plugin.defineWindow((ctx) => {
    const I18n = ctx.GetService("I18n");
    const Server = ctx.GetService("Server");
    const Dialog = ctx.GetService("Dialog");
    const Layout = ctx.GetService("Layout");
    const Toast = ctx.GetService("Toast");
    const rev = ctx.CreateSignal();

    // Fixed editor allocation order preserves text/caret/undo across hot reloads.
    const searchEditor = ctx.CreateEditor("");
    const sourceEditor = ctx.CreateEditor("");
    const subpathEditor = ctx.CreateEditor("");
    const refEditor = ctx.CreateEditor("");
    const nameEditor = ctx.CreateEditor("");
    const mcpNameEditor = ctx.CreateEditor("");
    const mcpConfigEditor = ctx.CreateEditor("");

    const state = {
        activeTab: "skills",
        loading: false,
        loadedOnce: false,
        extensions: [],
        error: null,
        notice: null,
        targetScope: "project",
        expectedCategory: "",
        inspection: null,
        mcpDiagnostic: null,
        proposal: null,
        busyAction: false,
    };

    function bump() {
        rev.Fire();
    }

    function version() {
        return [
            rev.Version(),
            searchEditor.Version(),
            sourceEditor.Version(),
            subpathEditor.Version(),
            refEditor.Version(),
            nameEditor.Version(),
            mcpNameEditor.Version(),
            mcpConfigEditor.Version(),
            state.activeTab,
            state.loading ? "1" : "0",
            state.busyAction ? "1" : "0",
            state.targetScope,
        ].join("|");
    }

    function parseError(res, fallback) {
        if (!res) {
            return fallback;
        }
        if (res.json && typeof res.json.message === "string" && res.json.message) {
            return res.json.message;
        }
        if (res.json && typeof res.json.error === "string" && res.json.error) {
            return res.json.error;
        }
        if (typeof res.error === "string" && res.error) {
            return res.error;
        }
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
        const res = await Server.RequestAsync("GET", "/api/extension");
        state.loading = false;
        state.loadedOnce = true;
        if (!res || !res.ok) {
            state.error = parseError(res, "Failed to load installed extensions.");
            bump();
            return;
        }
        state.extensions = Array.isArray(res.json) ? res.json : [];
        bump();
    }

    async function inspectSource() {
        const sourceUrlOrPath = sourceEditor.Text().trim();
        if (!sourceUrlOrPath) {
            state.error = "Enter a local directory path or Git repository URL.";
            bump();
            return;
        }
        state.busyAction = true;
        state.error = null;
        state.inspection = null;
        bump();
        const body = { sourceUrlOrPath };
        const subpath = subpathEditor.Text().trim();
        const ref = refEditor.Text().trim();
        if (subpath) {
            body.subpath = subpath;
        }
        if (ref) {
            body.ref = ref;
        }
        const res = await Server.RequestAsync("POST", "/api/extension/inspect", body);
        state.busyAction = false;
        if (!res || !res.ok) {
            state.error = parseError(res, "Extension inspection failed.");
            bump();
            return;
        }
        state.inspection = res.json || null;
        bump();
    }

    async function installSource() {
        const sourceUrlOrPath = sourceEditor.Text().trim();
        if (!sourceUrlOrPath) {
            state.error = "Enter a local directory path or Git repository URL.";
            bump();
            return;
        }
        state.busyAction = true;
        state.error = null;
        state.notice = null;
        bump();
        const body = {
            sourceUrlOrPath,
            targetScope: state.targetScope,
        };
        const subpath = subpathEditor.Text().trim();
        const ref = refEditor.Text().trim();
        const overrideName = nameEditor.Text().trim();
        if (subpath) {
            body.subpath = subpath;
        }
        if (ref) {
            body.ref = ref;
        }
        if (overrideName) {
            body.overrideName = overrideName;
        }
        if (state.expectedCategory) {
            body.expectedCategory = state.expectedCategory;
        }
        const res = await Server.RequestAsync("POST", "/api/extension/install", body);
        state.busyAction = false;
        if (!res || !res.ok) {
            state.error = parseError(res, "Extension install failed.");
            bump();
            return;
        }
        const installed = res.json;
        if (installed && installed.status === "failed") {
            state.error = installed.error || "Extension installed with failed status.";
        } else {
            state.notice = `Installed ${installed && installed.name ? installed.name : sourceUrlOrPath}.`;
            Toast.Show(state.notice, { variant: "success" });
        }
        Dialog.Close("import");
        await refresh();
    }

    async function toggleExtension(ext, enabled) {
        state.busyAction = true;
        state.error = null;
        bump();
        const res = await Server.RequestAsync("POST", `/api/extension/${Server.EncodeUri(ext.id)}/toggle`, { enabled });
        state.busyAction = false;
        if (!res || !res.ok) {
            state.error = parseError(res, `Failed to toggle ${ext.name}.`);
            bump();
            return;
        }
        await refresh();
    }

    async function removeExtension(ext) {
        const confirmed = await Dialog.ConfirmAsync({
            title: `Remove ${ext.name}?`,
            message: "This removes the extension registration from OpenCode Enhanced.",
            confirmLabel: "Remove",
            destructive: true,
        });
        if (!confirmed) {
            return;
        }
        state.busyAction = true;
        state.error = null;
        bump();
        const res = await Server.RequestAsync("DELETE", `/api/extension/${Server.EncodeUri(ext.id)}`);
        state.busyAction = false;
        if (!res || !res.ok) {
            state.error = parseError(res, `Failed to remove ${ext.name}.`);
            bump();
            return;
        }
        state.notice = `Removed ${ext.name}.`;
        await refresh();
    }

    async function rollbackExtension(ext) {
        const targetVersion = await Dialog.PromptAsync({
            title: `Rollback ${ext.name}`,
            message: `Current version: ${ext.version}. Enter target version:`,
            placeholder: ext.version,
            confirmLabel: "Rollback",
        });
        if (!targetVersion || !targetVersion.trim()) {
            return;
        }
        state.busyAction = true;
        state.error = null;
        bump();
        const res = await Server.RequestAsync("POST", `/api/extension/${Server.EncodeUri(ext.id)}/rollback`, {
            targetVersion: targetVersion.trim(),
        });
        state.busyAction = false;
        if (!res || !res.ok) {
            state.error = parseError(res, `Failed to rollback ${ext.name}.`);
            bump();
            return;
        }
        state.notice = `Rolled back ${ext.name} to ${targetVersion.trim()}.`;
        await refresh();
    }

    async function testMcpServer() {
        const serverName = mcpNameEditor.Text().trim();
        const rawConfig = mcpConfigEditor.Text().trim();
        if (!serverName || !rawConfig) {
            state.error = "Provide both an MCP server name and a JSON ServerConfig.";
            bump();
            return;
        }
        let parsedConfig = null;
        try {
            parsedConfig = JSON.parse(rawConfig);
        } catch (err) {
            state.error = `Invalid MCP config JSON: ${err && err.message ? err.message : String(err)}`;
            bump();
            return;
        }
        state.busyAction = true;
        state.error = null;
        state.mcpDiagnostic = null;
        bump();
        const res = await Server.RequestAsync("POST", "/api/extension/mcp/test", {
            name: serverName,
            config: parsedConfig,
        });
        state.busyAction = false;
        if (!res || !res.ok) {
            state.error = parseError(res, `MCP diagnostic failed for ${serverName}.`);
            bump();
            return;
        }
        state.mcpDiagnostic = res.json || null;
        bump();
    }

    async function proposeAdapter(ext) {
        state.busyAction = true;
        state.error = null;
        state.proposal = null;
        bump();
        const res = await Server.RequestAsync("POST", "/api/extension/adapter/propose", { cir: ext });
        state.busyAction = false;
        if (!res || !res.ok) {
            state.error = parseError(res, `Gap analysis failed for ${ext.name}.`);
            bump();
            return;
        }
        state.proposal = res.json || null;
        Dialog.Open("proposal");
        bump();
    }

    const actions = {
        refresh,
        setTab(tabId) {
            state.activeTab = tabId;
            state.error = null;
            bump();
        },
        setScope(scope) {
            state.targetScope = scope;
            bump();
        },
        setCategory(category) {
            state.expectedCategory = category;
            bump();
        },
        openImport() {
            state.inspection = null;
            state.error = null;
            Dialog.Open("import");
            bump();
        },
        openMcpTest() {
            state.mcpDiagnostic = null;
            state.error = null;
            Dialog.Open("mcp-test");
            bump();
        },
        inspectSource,
        installSource,
        toggleExtension,
        removeExtension,
        rollbackExtension,
        testMcpServer,
        proposeAdapter,
    };

    const editors = {
        searchEditor,
        sourceEditor,
        subpathEditor,
        refEditor,
        nameEditor,
        mcpNameEditor,
        mcpConfigEditor,
    };

    searchEditor.Changed.Connect(bump);
    sourceEditor.Changed.Connect(bump);
    subpathEditor.Changed.Connect(bump);
    refEditor.Changed.Connect(bump);
    nameEditor.Changed.Connect(bump);
    mcpNameEditor.Changed.Connect(bump);
    mcpConfigEditor.Changed.Connect(bump);

    Server.Connected.Connect((connected) => {
        if (connected) {
            void refresh();
        }
    });

    ctx.AddSettingsPage({
        id: "customization-center",
        icon: "cube",
        title: I18n.T("title"),
        description: I18n.T("description"),
        entries: [
            { id: "customization-center", title: I18n.T("title"), keywords: "skills mcp rules plugins packages adapters uece" },
            { id: "customization-skills", title: I18n.T("tab.skills"), keywords: "skill antigravity claude codex" },
            { id: "customization-mcps", title: I18n.T("tab.mcps"), keywords: "mcp server diagnostics stdio http" },
            { id: "customization-rules", title: I18n.T("tab.rules"), keywords: "rules claude cursor mdc agents" },
            { id: "customization-plugins", title: I18n.T("tab.plugins"), keywords: "plugin shim capability" },
            { id: "customization-packages", title: I18n.T("tab.packages"), keywords: "package bundle composite" },
            { id: "customization-adapters", title: I18n.T("tab.adapters"), keywords: "compatibility adapter gap" },
        ],
        render: (view) => {
            if (!state.loadedOnce && !state.loading && Server.IsLive()) {
                void refresh();
            }
            return view.Memo("page", version(), () => getView().renderPage(view, state, editors, actions, I18n));
        },
    });

    ctx.AddDialog({
        id: "import",
        title: I18n.T("action.import"),
        size: "large",
        render: (view) =>
            view.Memo("import", version(), () => getView().renderImportDialog(view, state, editors, actions, I18n)),
    });

    ctx.AddDialog({
        id: "mcp-test",
        title: I18n.T("action.testMcp"),
        size: "large",
        render: (view) =>
            view.Memo("mcp-test", version(), () => getView().renderMcpTestDialog(view, state, editors, actions, I18n)),
    });

    ctx.AddDialog({
        id: "proposal",
        title: "Compatibility Gap Proposal",
        size: "large",
        render: (view) =>
            view.Memo("proposal", version(), () => getView().renderProposalDialog(view, state)),
    });

    ctx.AddCommand({
        id: "open",
        title: I18n.T("command.open"),
        order: PALETTE_ORDER,
        slash: { name: "extensions" },
        run: () => {
            Layout.OpenSettings("customization-center");
        },
    });

    ctx.AddCommand({
        id: "import",
        title: I18n.T("command.import"),
        order: PALETTE_ORDER + 1,
        run: () => {
            actions.openImport();
        },
    });
});
