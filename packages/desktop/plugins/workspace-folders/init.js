// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Copyright (c) 2026 Zevrik Contributors / Beastknight933
// Zevrik — Dynamic Multi-Folder Workspaces (Rune Lane A Plugin)
// Replaces Solid.js `packages/app/src/settings/workspaces/project-folders.tsx`.
// Uses real typed routes on `/api/project/:projectID/folders/*` and `/conversations/*`.

const plugin = require("@opencode/plugin");

let _view = null;
function getView() {
    return _view || (_view = require("./view.js"));
}

const PALETTE_ORDER = 575;

module.exports = plugin.defineWindow((ctx) => {
    const I18n = ctx.GetService("I18n");
    const Server = ctx.GetService("Server");
    const Dialog = ctx.GetService("Dialog");
    const Layout = ctx.GetService("Layout");
    const Toast = ctx.GetService("Toast");
    const rev = ctx.CreateSignal();

    const attachPathEditor = ctx.CreateEditor("");
    const attachNameEditor = ctx.CreateEditor("");
    const relinkPathEditor = ctx.CreateEditor("");
    const projectNameEditor = ctx.CreateEditor("");
    const projectDirEditor = ctx.CreateEditor("");
    const convTitleEditor = ctx.CreateEditor("");
    const filterEditor = ctx.CreateEditor("");

    const state = {
        activeTab: "roots",
        projects: [],
        selectedProjectId: "",
        folders: [],
        tree: [],
        conversations: [],
        relinkTarget: null,
        expanded: {},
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
            attachPathEditor.Version(),
            attachNameEditor.Version(),
            relinkPathEditor.Version(),
            projectNameEditor.Version(),
            projectDirEditor.Version(),
            convTitleEditor.Version(),
            filterEditor.Version(),
            state.activeTab,
            state.selectedProjectId,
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

    async function loadProjectDetails(projectId) {
        if (!projectId) {
            state.folders = [];
            state.tree = [];
            state.conversations = [];
            bump();
            return;
        }
        const encoded = Server.EncodeUri(projectId);
        const [fRes, tRes, cRes] = await Promise.all([
            Server.RequestAsync("GET", `/api/project/${encoded}/folders`),
            Server.RequestAsync("GET", `/api/project/${encoded}/folders/tree`),
            Server.RequestAsync("GET", `/api/project/${encoded}/conversations`),
        ]);
        if (fRes && fRes.ok && Array.isArray(fRes.json)) {
            state.folders = fRes.json;
        } else {
            state.error = parseError(fRes, "Failed to load attached folders.");
        }
        if (tRes && tRes.ok && Array.isArray(tRes.json)) {
            state.tree = tRes.json;
        }
        if (cRes && cRes.ok && Array.isArray(cRes.json)) {
            state.conversations = cRes.json;
        }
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
        await loadProjectDetails(state.selectedProjectId);
        state.loading = false;
        bump();
    }

    async function selectProject(projectId) {
        state.selectedProjectId = projectId;
        state.error = null;
        state.notice = null;
        bump();
        await loadProjectDetails(projectId);
    }

    async function createProject() {
        const name = projectNameEditor.Text().trim();
        const directory = projectDirEditor.Text().trim();
        if (!name || !directory) {
            state.error = "Provide both a project name and directory path.";
            bump();
            return;
        }
        state.busy = true;
        state.error = null;
        bump();
        const res = await Server.RequestAsync("POST", "/api/project", { name, directory });
        state.busy = false;
        if (!res || !res.ok) {
            state.error = parseError(res, "Failed to create project.");
            bump();
            return;
        }
        state.notice = `Created project "${name}".`;
        Toast.Show(state.notice, { variant: "success" });
        if (res.json && res.json.id) {
            state.selectedProjectId = res.json.id;
        }
        Dialog.Close("create-project");
        await refresh();
    }

    async function attachFolder() {
        const directory = attachPathEditor.Text().trim();
        if (!directory || !state.selectedProjectId) {
            state.error = "Select a project and enter a directory path.";
            bump();
            return;
        }
        state.busy = true;
        state.error = null;
        bump();
        const body = { directory };
        const name = attachNameEditor.Text().trim();
        if (name) {
            body.name = name;
        }
        const res = await Server.RequestAsync(
            "POST",
            `/api/project/${Server.EncodeUri(state.selectedProjectId)}/folders`,
            body,
        );
        state.busy = false;
        if (!res || !res.ok) {
            state.error = parseError(res, "Failed to attach folder.");
            bump();
            return;
        }
        state.notice = `Attached folder "${name || directory}".`;
        Toast.Show(state.notice, { variant: "success" });
        Dialog.Close("attach");
        await loadProjectDetails(state.selectedProjectId);
    }

    async function detachFolder(folder) {
        if (!state.selectedProjectId) {
            return;
        }
        if (folder.isPrimary) {
            state.error = "Cannot detach the primary workspace root. Switch primary first.";
            bump();
            return;
        }
        const confirmed = await Dialog.ConfirmAsync({
            title: `Detach ${folder.name}?`,
            message: "Files on disk are preserved and will not be deleted.",
            confirmLabel: "Detach",
            destructive: false,
        });
        if (!confirmed) {
            return;
        }
        state.busy = true;
        state.error = null;
        bump();
        const res = await Server.RequestAsync(
            "DELETE",
            `/api/project/${Server.EncodeUri(state.selectedProjectId)}/folders`,
            { directory: folder.path },
        );
        state.busy = false;
        if (!res || !res.ok) {
            state.error = parseError(res, `Failed to detach "${folder.name}".`);
            bump();
            return;
        }
        state.notice = `Detached "${folder.name}". Source files were preserved.`;
        await loadProjectDetails(state.selectedProjectId);
    }

    async function setPrimary(folder) {
        if (!state.selectedProjectId) {
            return;
        }
        state.busy = true;
        state.error = null;
        bump();
        const res = await Server.RequestAsync(
            "POST",
            `/api/project/${Server.EncodeUri(state.selectedProjectId)}/folders/primary`,
            { directory: folder.path },
        );
        state.busy = false;
        if (!res || !res.ok) {
            state.error = parseError(res, `Failed to switch primary root to "${folder.name}".`);
            bump();
            return;
        }
        state.notice = `"${folder.name}" is now the primary workspace root.`;
        await loadProjectDetails(state.selectedProjectId);
    }

    async function relinkFolder() {
        const target = state.relinkTarget;
        const newDirectory = relinkPathEditor.Text().trim();
        if (!target || !newDirectory || !state.selectedProjectId) {
            state.error = "Enter the new directory path to relink.";
            bump();
            return;
        }
        state.busy = true;
        state.error = null;
        bump();
        const res = await Server.RequestAsync(
            "POST",
            `/api/project/${Server.EncodeUri(state.selectedProjectId)}/folders/relink`,
            { oldDirectory: target.path, newDirectory },
        );
        state.busy = false;
        if (!res || !res.ok) {
            state.error = parseError(res, `Failed to relink "${target.name}".`);
            bump();
            return;
        }
        state.notice = `Relinked "${target.name}" to ${newDirectory}.`;
        state.relinkTarget = null;
        Dialog.Close("relink");
        await loadProjectDetails(state.selectedProjectId);
    }

    async function deleteProject() {
        if (!state.selectedProjectId) {
            return;
        }
        const confirmed = await Dialog.ConfirmAsync({
            title: "Delete project metadata?",
            message: "Removes the project from OpenCode Enhanced while keeping all files on disk untouched.",
            confirmLabel: "Delete Metadata",
            destructive: true,
        });
        if (!confirmed) {
            return;
        }
        state.busy = true;
        state.error = null;
        bump();
        const res = await Server.RequestAsync("DELETE", `/api/project/${Server.EncodeUri(state.selectedProjectId)}`);
        state.busy = false;
        if (!res || !res.ok) {
            state.error = parseError(res, "Failed to delete project.");
            bump();
            return;
        }
        state.notice = "Project metadata removed safely; source folders were preserved.";
        state.selectedProjectId = "";
        await refresh();
    }

    async function createConversation() {
        if (!state.selectedProjectId) {
            return;
        }
        const title = convTitleEditor.Text().trim();
        state.busy = true;
        state.error = null;
        bump();
        const res = await Server.RequestAsync(
            "POST",
            `/api/project/${Server.EncodeUri(state.selectedProjectId)}/conversations`,
            title ? { title } : {},
        );
        state.busy = false;
        if (!res || !res.ok) {
            state.error = parseError(res, "Failed to create conversation.");
            bump();
            return;
        }
        state.notice = "Created new project conversation.";
        await loadProjectDetails(state.selectedProjectId);
    }

    async function renameConversation(conv) {
        const nextTitle = await Dialog.PromptAsync({
            title: "Rename conversation",
            placeholder: conv.title,
            confirmLabel: "Save",
        });
        if (!nextTitle || !nextTitle.trim()) {
            return;
        }
        state.busy = true;
        state.error = null;
        bump();
        const res = await Server.RequestAsync(
            "PATCH",
            `/api/project/${Server.EncodeUri(state.selectedProjectId)}/conversations/${Server.EncodeUri(conv.sessionID)}`,
            { title: nextTitle.trim() },
        );
        state.busy = false;
        if (!res || !res.ok) {
            state.error = parseError(res, "Failed to rename conversation.");
            bump();
            return;
        }
        await loadProjectDetails(state.selectedProjectId);
    }

    async function archiveConversation(conv) {
        state.busy = true;
        state.error = null;
        bump();
        const res = await Server.RequestAsync(
            "POST",
            `/api/project/${Server.EncodeUri(state.selectedProjectId)}/conversations/${Server.EncodeUri(conv.sessionID)}/archive`,
        );
        state.busy = false;
        if (!res || !res.ok) {
            state.error = parseError(res, "Failed to archive conversation.");
            bump();
            return;
        }
        state.notice = `Archived "${conv.title}".`;
        await loadProjectDetails(state.selectedProjectId);
    }

    const actions = {
        refresh,
        selectProject,
        setTab(id) {
            state.activeTab = id;
            bump();
        },
        toggleExpand(folderPath) {
            state.expanded[folderPath] = !state.expanded[folderPath];
            bump();
        },
        openAttach() {
            state.error = null;
            Dialog.Open("attach");
            bump();
        },
        openCreateProject() {
            state.error = null;
            Dialog.Open("create-project");
            bump();
        },
        openRelink(folder) {
            state.relinkTarget = folder;
            state.error = null;
            Dialog.Open("relink");
            bump();
        },
        createProject,
        attachFolder,
        detachFolder,
        setPrimary,
        relinkFolder,
        deleteProject,
        createConversation,
        renameConversation,
        archiveConversation,
    };

    const editors = {
        attachPathEditor,
        attachNameEditor,
        relinkPathEditor,
        projectNameEditor,
        projectDirEditor,
        convTitleEditor,
        filterEditor,
    };

    attachPathEditor.Changed.Connect(bump);
    attachNameEditor.Changed.Connect(bump);
    relinkPathEditor.Changed.Connect(bump);
    projectNameEditor.Changed.Connect(bump);
    projectDirEditor.Changed.Connect(bump);
    convTitleEditor.Changed.Connect(bump);
    filterEditor.Changed.Connect(bump);

    Server.Connected.Connect((connected) => {
        if (connected) {
            void refresh();
        }
    });

    ctx.AddSettingsPage({
        id: "workspace-folders",
        icon: "folder",
        title: I18n.T("title"),
        description: I18n.T("description"),
        entries: [
            { id: "workspace-folders", title: I18n.T("title"), keywords: "multi-folder roots relink primary workspace project" },
            { id: "workspace-explorer", title: I18n.T("tab.explorer"), keywords: "unified tree explorer files" },
            { id: "workspace-conversations", title: I18n.T("tab.conversations"), keywords: "conversations sessions project" },
        ],
        render: (view) => {
            if (!state.loadedOnce && !state.loading && Server.IsLive()) {
                void refresh();
            }
            return view.Memo("page", version(), () => getView().renderPage(view, state, editors, actions, I18n));
        },
    });

    ctx.AddDialog({
        id: "attach",
        title: I18n.T("action.attach"),
        size: "normal",
        render: (view) => view.Memo("attach", version(), () => getView().renderAttachDialog(state, editors, actions)),
    });

    ctx.AddDialog({
        id: "create-project",
        title: I18n.T("action.createProject"),
        size: "normal",
        render: (view) =>
            view.Memo("create-project", version(), () => getView().renderCreateProjectDialog(state, editors, actions)),
    });

    ctx.AddDialog({
        id: "relink",
        title: "Relink Workspace Folder",
        size: "normal",
        render: (view) => view.Memo("relink", version(), () => getView().renderRelinkDialog(state, editors, actions)),
    });

    ctx.AddCommand({
        id: "open",
        title: I18n.T("command.open"),
        order: PALETTE_ORDER,
        slash: { name: "folders" },
        run: () => {
            Layout.OpenSettings("workspace-folders");
        },
    });
});
