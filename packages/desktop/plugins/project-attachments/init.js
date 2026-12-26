// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Copyright (c) 2026 Zevrik Contributors / Beastknight933
// Zevrik — Project Attachments Engine (Rune Lane A Plugin)
// Replaces Solid.js `packages/app/src/settings/workspaces/project-attachments.tsx`.
// Fixes payload contract bugs (`filePath`) and wires real DELETE/GET content/search routes.

const plugin = require("@opencode/plugin");

let _view = null;
function getView() {
    return _view || (_view = require("./view.js"));
}

const PALETTE_ORDER = 580;

module.exports = plugin.defineWindow((ctx) => {
    const I18n = ctx.GetService("I18n");
    const Server = ctx.GetService("Server");
    const Dialog = ctx.GetService("Dialog");
    const Layout = ctx.GetService("Layout");
    const Toast = ctx.GetService("Toast");
    const rev = ctx.CreateSignal();

    const searchEditor = ctx.CreateEditor("");
    const filePathEditor = ctx.CreateEditor("");
    const nameEditor = ctx.CreateEditor("");
    const mimeEditor = ctx.CreateEditor("");

    const state = {
        projects: [],
        selectedProjectId: "",
        attachments: [],
        category: "all",
        previewItem: null,
        previewContent: null,
        loading: false,
        busy: false,
        loadedOnce: false,
        error: null,
        notice: null,
    };

    function bump() {
        rev.Fire();
    }

    function version() {
        return [
            rev.Version(),
            searchEditor.Version(),
            filePathEditor.Version(),
            nameEditor.Version(),
            mimeEditor.Version(),
            state.selectedProjectId,
            state.category,
            state.loading ? "1" : "0",
            state.busy ? "1" : "0",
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

    async function loadAttachments(projectId) {
        if (!projectId) {
            state.attachments = [];
            bump();
            return;
        }
        const encoded = Server.EncodeUri(projectId);
        const query = searchEditor.Text().trim();
        const url = query
            ? `/api/project/${encoded}/attachments/search?q=${Server.EncodeUri(query)}`
            : `/api/project/${encoded}/attachments`;
        const res = await Server.RequestAsync("GET", url);
        if (!res || !res.ok || !Array.isArray(res.json)) {
            state.error = parseError(res, "Failed to load project attachments.");
            bump();
            return;
        }
        state.attachments = res.json;
        bump();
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
        const res = await Server.RequestAsync("GET", "/api/project");
        state.loadedOnce = true;
        if (!res || !res.ok || !Array.isArray(res.json)) {
            state.loading = false;
            state.error = parseError(res, "Failed to load projects.");
            bump();
            return;
        }
        state.projects = res.json;
        if (!state.selectedProjectId || !state.projects.some((p) => p.id === state.selectedProjectId)) {
            state.selectedProjectId = state.projects.length > 0 ? state.projects[0].id : "";
        }
        await loadAttachments(state.selectedProjectId);
        state.loading = false;
        bump();
    }

    async function selectProject(projectId) {
        state.selectedProjectId = projectId;
        state.error = null;
        state.notice = null;
        bump();
        await loadAttachments(projectId);
    }

    async function addAttachment() {
        const filePath = filePathEditor.Text().trim();
        if (!filePath || !state.selectedProjectId) {
            state.error = "Select a project and enter a file path on disk.";
            bump();
            return;
        }
        const parts = filePath.split(/[\\/]/);
        const fallbackName = parts[parts.length - 1] || "attachment";
        const name = nameEditor.Text().trim() || fallbackName;
        const mimeType = mimeEditor.Text().trim();
        const body = { name, filePath };
        if (mimeType) {
            body.mimeType = mimeType;
        }
        state.busy = true;
        state.error = null;
        bump();
        const res = await Server.RequestAsync(
            "POST",
            `/api/project/${Server.EncodeUri(state.selectedProjectId)}/attachments`,
            body,
        );
        state.busy = false;
        if (!res || !res.ok) {
            state.error = parseError(res, "Failed to add attachment.");
            bump();
            return;
        }
        state.notice = `Attached and indexed "${name}".`;
        Toast.Show(state.notice, { variant: "success" });
        Dialog.Close("add");
        await loadAttachments(state.selectedProjectId);
    }

    async function previewAttachment(item) {
        if (!state.selectedProjectId) {
            return;
        }
        state.busy = true;
        state.error = null;
        state.previewItem = item;
        state.previewContent = null;
        bump();
        const res = await Server.RequestAsync(
            "GET",
            `/api/project/${Server.EncodeUri(state.selectedProjectId)}/attachments/${Server.EncodeUri(item.id)}/content`,
        );
        state.busy = false;
        if (!res || !res.ok) {
            state.error = parseError(res, `Failed to read "${item.name}".`);
            bump();
            return;
        }
        state.previewContent =
            res.json && typeof res.json.content === "string"
                ? res.json.content
                : item.extractedSummary || "(No readable text preview available.)";
        Dialog.Open("preview");
        bump();
    }

    async function removeAttachment(item) {
        if (!state.selectedProjectId) {
            return;
        }
        const confirmed = await Dialog.ConfirmAsync({
            title: `Remove ${item.name}?`,
            message: "Deletes the stored attachment copy from .opencode/attachments/. Original source files are untouched.",
            confirmLabel: "Remove",
            destructive: true,
        });
        if (!confirmed) {
            return;
        }
        state.busy = true;
        state.error = null;
        bump();
        const res = await Server.RequestAsync(
            "DELETE",
            `/api/project/${Server.EncodeUri(state.selectedProjectId)}/attachments/${Server.EncodeUri(item.id)}`,
        );
        state.busy = false;
        if (!res || !res.ok) {
            state.error = parseError(res, `Failed to remove "${item.name}".`);
            bump();
            return;
        }
        state.notice = `Removed "${item.name}".`;
        await loadAttachments(state.selectedProjectId);
    }

    const actions = {
        refresh,
        selectProject,
        runSearch() {
            void loadAttachments(state.selectedProjectId);
        },
        setCategory(category) {
            state.category = category;
            bump();
        },
        openAdd() {
            state.error = null;
            Dialog.Open("add");
            bump();
        },
        addAttachment,
        previewAttachment,
        removeAttachment,
    };

    const editors = {
        searchEditor,
        filePathEditor,
        nameEditor,
        mimeEditor,
    };

    searchEditor.Changed.Connect(bump);
    filePathEditor.Changed.Connect(bump);
    nameEditor.Changed.Connect(bump);
    mimeEditor.Changed.Connect(bump);

    Server.Connected.Connect((connected) => {
        if (connected) {
            void refresh();
        }
    });

    ctx.AddSettingsPage({
        id: "project-attachments",
        icon: "doc",
        title: I18n.T("title"),
        description: I18n.T("description"),
        entries: [
            { id: "project-attachments", title: I18n.T("title"), keywords: "attachments documents index search preview" },
        ],
        render: (view) => {
            if (!state.loadedOnce && !state.loading && Server.IsLive()) {
                void refresh();
            }
            return view.Memo("page", version(), () => getView().renderPage(view, state, editors, actions, I18n));
        },
    });

    ctx.AddDialog({
        id: "add",
        title: I18n.T("action.add"),
        size: "normal",
        render: (view) => view.Memo("add", version(), () => getView().renderAddDialog(state, editors, actions)),
    });

    ctx.AddDialog({
        id: "preview",
        title: "Attachment Preview",
        size: "large",
        render: (view) => view.Memo("preview", version(), () => getView().renderPreviewDialog(state)),
    });

    ctx.AddCommand({
        id: "open",
        title: I18n.T("command.open"),
        order: PALETTE_ORDER,
        slash: { name: "attachments" },
        run: () => {
            Layout.OpenSettings("project-attachments");
        },
    });
});
