// Pure view module for the Workspace Folders Rune plugin.
// Semantic theme tokens only.

const ui = require("@opencode/ui");

function renderBanner(message, isError) {
    if (!message) {
        return null;
    }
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

function renderFolderCard(folder, actions, busy) {
    return ui.frame(
        {
            key: folder.id,
            w: "full",
            pad: 12,
            gap: 6,
            radius: 8,
            fill: "surface-1",
            border: "border-weak",
        },
        [
            ui.row({ w: "full", align: "center", justify: "between", gap: 8 }, [
                ui.row({ align: "center", gap: 8, grow: 1, shrink: true }, [
                    ui.text(folder.name, { size: 13, weight: "semibold", color: "text-strong" }),
                    folder.isPrimary ? ui.badge({ text: "Primary", variant: "accent" }) : null,
                    ui.badge({
                        text: folder.status,
                        variant: folder.status === "active" ? "success" : "danger",
                    }),
                    folder.drive ? ui.badge({ text: folder.drive, variant: "subtle", mono: true }) : null,
                ]),
                ui.row({ gap: 6 }, [
                    !folder.isPrimary
                        ? ui.button({
                              text: "Set Primary",
                              size: "small",
                              variant: "outline",
                              disabled: busy,
                              onPress: () => {
                                  void actions.setPrimary(folder);
                              },
                          })
                        : null,
                    ui.button({
                        text: "Relink",
                        size: "small",
                        variant: "ghost",
                        disabled: busy,
                        onPress: () => actions.openRelink(folder),
                    }),
                    !folder.isPrimary
                        ? ui.button({
                              text: "Detach",
                              size: "small",
                              variant: "danger",
                              disabled: busy,
                              onPress: () => {
                                  void actions.detachFolder(folder);
                              },
                          })
                        : null,
                ]),
            ]),
            ui.text(folder.path, { size: 11, color: "text-weak" }),
        ],
    );
}

function renderTreeNode(node, expanded, actions, query, depth) {
    const q = query.trim().toLowerCase();
    const matches = !q || node.name.toLowerCase().includes(q) || node.path.toLowerCase().includes(q);
    const children = Array.isArray(node.children) ? node.children : [];
    const childNodes = children
        .map((child) => renderTreeNode(child, expanded, actions, query, depth + 1))
        .filter((n) => n !== null);
    if (!matches && childNodes.length === 0) {
        return null;
    }
    const isOpen = expanded[node.path] === true || Boolean(q) || depth === 0;
    return ui.col({ key: node.path, w: "full", gap: 2, pl: depth > 0 ? 14 : 0 }, [
        ui.row({ w: "full", align: "center", gap: 6 }, [
            node.type === "directory"
                ? ui.button({
                      text: isOpen ? "▾" : "▸",
                      size: "small",
                      variant: "ghost-muted",
                      onPress: () => actions.toggleExpand(node.path),
                  })
                : ui.text("•", { size: 11, color: "text-weaker" }),
            ui.text(node.name, {
                size: 12,
                weight: node.isRootFolder ? "semibold" : "regular",
                color: node.isRootFolder ? "text-strong" : "text-base",
            }),
            node.status
                ? ui.badge({
                      text: node.status,
                      variant: node.status === "active" ? "success" : "danger",
                  })
                : null,
        ]),
        isOpen && childNodes.length > 0 ? ui.col({ w: "full", gap: 2 }, childNodes) : null,
    ]);
}

function renderPage(_view, state, editors, actions, I18n) {
    const projectOptions = state.projects.map((p) => ({
        value: p.id,
        label: p.name ? `${p.name} (${p.worktree})` : p.worktree,
    }));

    const tabItems = [
        { id: "roots", label: I18n.T("tab.roots"), badge: String(state.folders.length) },
        { id: "explorer", label: I18n.T("tab.explorer"), badge: String(state.tree.length) },
        { id: "conversations", label: I18n.T("tab.conversations"), badge: String(state.conversations.length) },
    ];

    let body = [];
    if (state.activeTab === "roots") {
        body =
            state.folders.length === 0
                ? [ui.text("No workspace folders found for this project.", { size: 12, color: "text-weak" })]
                : state.folders.map((folder) => renderFolderCard(folder, actions, state.busy));
    } else if (state.activeTab === "explorer") {
        const query = editors.filterEditor.Text();
        const nodes = state.tree
            .map((node) => renderTreeNode(node, state.expanded, actions, query, 0))
            .filter((n) => n !== null);
        body = [
            ui.field({
                w: "full",
                editor: editors.filterEditor,
                placeholder: "Filter unified workspace tree…",
                variant: "filter",
                clearable: true,
            }),
            ...(nodes.length === 0
                ? [ui.text("No matching entries in unified tree.", { size: 12, color: "text-weak" })]
                : nodes),
        ];
    } else {
        body = [
            ui.row({ w: "full", gap: 8 }, [
                ui.row({ grow: 1 }, [
                    ui.field({
                        w: "full",
                        editor: editors.convTitleEditor,
                        placeholder: "New conversation title (optional)…",
                    }),
                ]),
                ui.button({
                    text: "New Conversation",
                    size: "small",
                    variant: "primary",
                    disabled: state.busy || !state.selectedProjectId,
                    onPress: () => {
                        void actions.createConversation();
                    },
                }),
            ]),
            ...(state.conversations.length === 0
                ? [ui.text("No active conversations for this project yet.", { size: 12, color: "text-weak" })]
                : state.conversations.map((conv) =>
                      ui.frame(
                          {
                              key: conv.sessionID,
                              w: "full",
                              pad: 10,
                              radius: 8,
                              fill: "surface-1",
                              border: "border-weak",
                          },
                          [
                              ui.row({ w: "full", align: "center", justify: "between", gap: 8 }, [
                                  ui.col({ gap: 2, grow: 1, shrink: true }, [
                                      ui.text(conv.title, { size: 13, weight: "medium", color: "text-strong" }),
                                      ui.text(`${conv.messageCount} message(s) · ${conv.status}`, {
                                          size: 11,
                                          color: "text-weaker",
                                      }),
                                  ]),
                                  ui.row({ gap: 6 }, [
                                      ui.button({
                                          text: "Rename",
                                          size: "small",
                                          variant: "ghost",
                                          onPress: () => {
                                              void actions.renameConversation(conv);
                                          },
                                      }),
                                      ui.button({
                                          text: "Archive",
                                          size: "small",
                                          variant: "outline",
                                          onPress: () => {
                                              void actions.archiveConversation(conv);
                                          },
                                      }),
                                  ]),
                              ]),
                          ],
                      ),
                  )),
        ];
    }

    return ui.col({ w: "full", gap: 12 }, [
        ui.row({ w: "full", align: "center", justify: "between", gap: 8, wrap: true }, [
            ui.row({ grow: 1, minW: 220 }, [
                ui.select({
                    value: state.selectedProjectId,
                    placeholder: "Select project…",
                    options: projectOptions,
                    onChange: (ev) => {
                        if (ev && typeof ev.value === "string") {
                            void actions.selectProject(ev.value);
                        }
                    },
                }),
            ]),
            ui.row({ gap: 6 }, [
                ui.button({
                    text: I18n.T("action.refresh"),
                    size: "small",
                    variant: "ghost",
                    loading: state.loading,
                    onPress: () => {
                        void actions.refresh();
                    },
                }),
                ui.button({
                    text: I18n.T("action.createProject"),
                    size: "small",
                    variant: "outline",
                    onPress: () => actions.openCreateProject(),
                }),
                ui.button({
                    text: I18n.T("action.attach"),
                    size: "small",
                    variant: "primary",
                    disabled: !state.selectedProjectId,
                    onPress: () => actions.openAttach(),
                }),
                ui.button({
                    text: "Delete Project",
                    size: "small",
                    variant: "danger",
                    disabled: !state.selectedProjectId || state.busy,
                    onPress: () => {
                        void actions.deleteProject();
                    },
                }),
            ]),
        ]),
        renderBanner(state.error, true),
        renderBanner(state.notice, false),
        ui.tabs({
            items: tabItems,
            value: state.activeTab,
            variant: "underline",
            size: "small",
            onChange: (ev) => {
                if (ev && typeof ev.value === "string") {
                    actions.setTab(ev.value);
                }
            },
        }),
        ui.col({ w: "full", gap: 8 }, body),
    ]);
}

function renderAttachDialog(state, editors, actions) {
    return ui.col({ w: "full", pad: 16, gap: 10 }, [
        renderBanner(state.error, true),
        ui.text("Folder Directory Path", { size: 12, color: "text-weak" }),
        ui.field({ w: "full", editor: editors.attachPathEditor, placeholder: "D:\\shared-lib or /path/to/repo" }),
        ui.text("Display Name (optional)", { size: 12, color: "text-weak" }),
        ui.field({ w: "full", editor: editors.attachNameEditor, placeholder: "shared-lib" }),
        ui.button({
            text: "Attach Folder",
            variant: "primary",
            loading: state.busy,
            onPress: () => {
                void actions.attachFolder();
            },
        }),
    ]);
}

function renderCreateProjectDialog(state, editors, actions) {
    return ui.col({ w: "full", pad: 16, gap: 10 }, [
        renderBanner(state.error, true),
        ui.text("Project Name", { size: 12, color: "text-weak" }),
        ui.field({ w: "full", editor: editors.projectNameEditor, placeholder: "my-workspace" }),
        ui.text("Primary Directory Path", { size: 12, color: "text-weak" }),
        ui.field({ w: "full", editor: editors.projectDirEditor, placeholder: "C:\\path\\to\\project" }),
        ui.button({
            text: "Create Project",
            variant: "primary",
            loading: state.busy,
            onPress: () => {
                void actions.createProject();
            },
        }),
    ]);
}

function renderRelinkDialog(state, editors, actions) {
    const label = state.relinkTarget ? `${state.relinkTarget.name} (${state.relinkTarget.path})` : "";
    return ui.col({ w: "full", pad: 16, gap: 10 }, [
        renderBanner(state.error, true),
        label ? ui.text(`Current: ${label}`, { size: 12, color: "text-weak" }) : null,
        ui.text("New Directory Path", { size: 12, color: "text-weak" }),
        ui.field({ w: "full", editor: editors.relinkPathEditor, placeholder: "D:\\moved-repo" }),
        ui.button({
            text: "Relink Folder",
            variant: "primary",
            loading: state.busy,
            onPress: () => {
                void actions.relinkFolder();
            },
        }),
    ]);
}

module.exports = {
    renderPage,
    renderAttachDialog,
    renderCreateProjectDialog,
    renderRelinkDialog,
};
