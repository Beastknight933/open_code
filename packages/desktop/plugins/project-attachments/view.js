// Pure view module for the Project Attachments Rune plugin.
// Semantic theme tokens only.

const ui = require("@opencode/ui");

function categoryVariant(category) {
    if (category === "document") {
        return "success";
    }
    if (category === "source") {
        return "accent";
    }
    if (category === "data" || category === "archive") {
        return "warning";
    }
    return "neutral";
}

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

function renderPage(_view, state, editors, actions, I18n) {
    const projectOptions = state.projects.map((p) => ({
        value: p.id,
        label: p.name ? `${p.name} (${p.worktree})` : p.worktree,
    }));

    const filtered = state.attachments.filter((item) => {
        if (state.category !== "all" && item.category !== state.category) {
            return false;
        }
        return true;
    });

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
                    text: I18n.T("action.add"),
                    size: "small",
                    variant: "primary",
                    disabled: !state.selectedProjectId,
                    onPress: () => actions.openAdd(),
                }),
            ]),
        ]),
        ui.row({ w: "full", gap: 8, wrap: true }, [
            ui.row({ grow: 1, minW: 200 }, [
                ui.field({
                    w: "full",
                    editor: editors.searchEditor,
                    placeholder: "Search attachments by name or summary…",
                    variant: "filter",
                    clearable: true,
                    onSubmit: () => actions.runSearch(),
                }),
            ]),
            ui.button({
                text: "Search",
                size: "small",
                variant: "outline",
                onPress: () => actions.runSearch(),
            }),
            ui.select({
                value: state.category,
                options: [
                    { value: "all", label: "All Categories" },
                    { value: "document", label: "Documents" },
                    { value: "source", label: "Source Code" },
                    { value: "data", label: "Data" },
                    { value: "image", label: "Images" },
                    { value: "archive", label: "Archives" },
                    { value: "other", label: "Other" },
                ],
                onChange: (ev) => {
                    if (ev && typeof ev.value === "string") {
                        actions.setCategory(ev.value);
                    }
                },
            }),
        ]),
        renderBanner(state.error, true),
        renderBanner(state.notice, false),
        filtered.length === 0
            ? ui.frame(
                  { w: "full", pad: 20, radius: 8, fill: "surface-1", border: "border-weak" },
                  [ui.text("No matching project attachments found.", { size: 12, color: "text-weak" })],
              )
            : ui.col(
                  { w: "full", gap: 8 },
                  filtered.map((item) =>
                      ui.frame(
                          {
                              key: item.id,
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
                                      ui.text(item.name, { size: 13, weight: "semibold", color: "text-strong" }),
                                      ui.badge({ text: item.category, variant: categoryVariant(item.category) }),
                                      ui.badge({ text: `${item.size} B`, variant: "subtle", mono: true }),
                                      item.indexed ? ui.badge({ text: "indexed", variant: "success" }) : null,
                                  ]),
                                  ui.row({ gap: 6 }, [
                                      ui.button({
                                          text: "Preview",
                                          size: "small",
                                          variant: "outline",
                                          disabled: state.busy,
                                          onPress: () => {
                                              void actions.previewAttachment(item);
                                          },
                                      }),
                                      ui.button({
                                          text: "Remove",
                                          size: "small",
                                          variant: "danger",
                                          disabled: state.busy,
                                          onPress: () => {
                                              void actions.removeAttachment(item);
                                          },
                                      }),
                                  ]),
                              ]),
                              item.extractedSummary
                                  ? ui.text(item.extractedSummary, { size: 11, color: "text-weak" })
                                  : null,
                          ],
                      ),
                  ),
              ),
    ]);
}

function renderAddDialog(state, editors, actions) {
    return ui.col({ w: "full", pad: 16, gap: 10 }, [
        renderBanner(state.error, true),
        ui.text("File Path on Disk", { size: 12, color: "text-weak" }),
        ui.field({ w: "full", editor: editors.filePathEditor, placeholder: "C:\\docs\\spec.md" }),
        ui.text("Display Name (optional)", { size: 12, color: "text-weak" }),
        ui.field({ w: "full", editor: editors.nameEditor, placeholder: "spec.md" }),
        ui.text("MIME Type (optional)", { size: 12, color: "text-weak" }),
        ui.field({ w: "full", editor: editors.mimeEditor, placeholder: "text/markdown" }),
        ui.button({
            text: "Add Attachment",
            variant: "primary",
            loading: state.busy,
            onPress: () => {
                void actions.addAttachment();
            },
        }),
    ]);
}

function renderPreviewDialog(state) {
    const item = state.previewItem;
    const content = state.previewContent || "";
    if (!item) {
        return ui.col({ w: "full", pad: 16 }, [ui.text("No attachment selected.", { color: "text-weak" })]);
    }
    const isMarkdown = item.name.toLowerCase().endsWith(".md");
    return ui.col({ w: "full", pad: 16, gap: 10, scrollY: true }, [
        ui.row({ align: "center", gap: 8 }, [
            ui.text(item.name, { size: 13, weight: "semibold", color: "text-strong" }),
            ui.badge({ text: item.category, variant: categoryVariant(item.category) }),
        ]),
        isMarkdown
            ? ui.markdown({ source: content, size: "small", selectable: true })
            : ui.code({ w: "full", content, wrap: true, lineNumbers: true, maxLines: 24 }),
    ]);
}

module.exports = {
    renderPage,
    renderAddDialog,
    renderPreviewDialog,
};
