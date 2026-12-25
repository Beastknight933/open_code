// Pure view module for the Customization Center Rune plugin.
// Uses semantic theme tokens only (no raw hex values).

const ui = require("@opencode/ui");

function statusVariant(status) {
    if (status === "enabled" || status === "installed") {
        return "success";
    }
    if (status === "failed" || status === "incompatible" || status === "quarantined") {
        return "danger";
    }
    if (status === "needs_auth" || status === "adapted") {
        return "warning";
    }
    return "neutral";
}

function filterExtensions(extensions, query) {
    const q = query.trim().toLowerCase();
    if (!q) {
        return extensions;
    }
    return extensions.filter((ext) => {
        const hay = [ext.name, ext.id, ext.description || "", ext.originPlatform, ext.category]
            .join(" ")
            .toLowerCase();
        return hay.includes(q);
    });
}

function groupByPackage(extensions) {
    const groups = {};
    for (let i = 0; i < extensions.length; i++) {
        const ext = extensions[i];
        const key = ext.packageId || ext.id;
        if (!groups[key]) {
            groups[key] = {
                id: key,
                originPlatform: ext.originPlatform,
                location: ext.source ? ext.source.location : "",
                items: [],
            };
        }
        groups[key].items.push(ext);
    }
    return Object.keys(groups).map((k) => groups[k]);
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
        [
            ui.text(message, {
                size: 12,
                color: isError ? "status-danger-strong" : "status-success",
            }),
        ],
    );
}

function renderExtensionCard(ext, actions, busy, showAdapter) {
    const findingCount = ext.security && Array.isArray(ext.security.findings) ? ext.security.findings.length : 0;
    const isSafe = !ext.security || ext.security.safe;

    return ui.frame(
        {
            key: ext.id,
            w: "full",
            pad: 12,
            gap: 8,
            radius: 8,
            fill: "surface-1",
            border: "border-weak",
        },
        [
            ui.row({ w: "full", align: "center", justify: "between", gap: 8 }, [
                ui.row({ align: "center", gap: 8, grow: 1, shrink: true }, [
                    ui.text(ext.name, { size: 13, weight: "semibold", color: "text-strong" }),
                    ui.badge({ text: `v${ext.version}`, variant: "subtle", mono: true }),
                    ui.badge({ text: ext.originPlatform, variant: "accent" }),
                    ui.badge({ text: ext.status, variant: statusVariant(ext.status) }),
                    ui.badge({ text: ext.scope, variant: "neutral" }),
                    findingCount > 0
                        ? ui.badge({
                              text: isSafe ? `${findingCount} warning(s)` : `${findingCount} risk(s)`,
                              variant: isSafe ? "warning" : "danger",
                          })
                        : null,
                ]),
                ui.row({ align: "center", gap: 8 }, [
                    ui.switch({
                        checked: ext.enabled === true,
                        disabled: busy === true,
                        label: `Enable ${ext.name}`,
                        onChange: (ev) => {
                            void actions.toggleExtension(ext, ev && ev.checked === true);
                        },
                    }),
                ]),
            ]),
            ext.description ? ui.text(ext.description, { size: 12, color: "text-weak" }) : null,
            ext.source && ext.source.location
                ? ui.text(`Source: ${ext.source.location}`, { size: 11, color: "text-weaker" })
                : null,
            ext.error ? ui.text(ext.error, { size: 11, color: "status-danger" }) : null,
            ui.row({ align: "center", gap: 6, wrap: true }, [
                showAdapter
                    ? ui.button({
                          text: "Analyze Gaps",
                          size: "small",
                          variant: "outline",
                          onPress: () => {
                              void actions.proposeAdapter(ext);
                          },
                      })
                    : null,
                ui.button({
                    text: "Rollback",
                    size: "small",
                    variant: "ghost",
                    onPress: () => {
                        void actions.rollbackExtension(ext);
                    },
                }),
                ui.button({
                    text: "Remove",
                    size: "small",
                    variant: "danger",
                    onPress: () => {
                        void actions.removeExtension(ext);
                    },
                }),
            ]),
        ],
    );
}

function renderPackageCard(pkg) {
    return ui.frame(
        {
            key: pkg.id,
            w: "full",
            pad: 12,
            gap: 6,
            radius: 8,
            fill: "surface-1",
            border: "border-weak",
        },
        [
            ui.row({ w: "full", align: "center", justify: "between" }, [
                ui.text(pkg.id, { size: 13, weight: "semibold", color: "text-strong" }),
                ui.row({ gap: 6 }, [
                    ui.badge({ text: pkg.originPlatform, variant: "accent" }),
                    ui.badge({ text: `${pkg.items.length} component(s)`, variant: "subtle" }),
                ]),
            ]),
            pkg.location ? ui.text(pkg.location, { size: 11, color: "text-weaker" }) : null,
            ui.col(
                { gap: 4 },
                pkg.items.map((item) =>
                    ui.row({ key: item.id, align: "center", gap: 6 }, [
                        ui.badge({ text: item.category, variant: "neutral" }),
                        ui.text(`${item.name} (v${item.version})`, { size: 12, color: "text-base" }),
                    ]),
                ),
            ),
        ],
    );
}

function renderEmpty(label) {
    return ui.frame(
        { w: "full", pad: 20, radius: 8, fill: "surface-1", border: "border-weak" },
        [ui.text(label, { size: 12, color: "text-weak" })],
    );
}

function renderPage(view, state, editors, actions, I18n) {
    const filtered = filterExtensions(state.extensions, editors.searchEditor.Text());
    const skills = filtered.filter((e) => e.category === "skill");
    const mcps = filtered.filter((e) => e.category === "mcp");
    const rules = filtered.filter((e) => e.category === "rule");
    const plugins = filtered.filter((e) => e.category === "plugin");
    const packages = groupByPackage(filtered);

    const tabItems = [
        { id: "skills", label: I18n.T("tab.skills"), badge: String(skills.length) },
        { id: "mcps", label: I18n.T("tab.mcps"), badge: String(mcps.length) },
        { id: "rules", label: I18n.T("tab.rules"), badge: String(rules.length) },
        { id: "plugins", label: I18n.T("tab.plugins"), badge: String(plugins.length) },
        { id: "packages", label: I18n.T("tab.packages"), badge: String(packages.length) },
        { id: "adapters", label: I18n.T("tab.adapters"), badge: String(filtered.length) },
    ];

    let body = [];
    if (state.activeTab === "skills") {
        body =
            skills.length === 0
                ? [renderEmpty(I18n.T("empty.generic"))]
                : skills.map((ext) => renderExtensionCard(ext, actions, state.busyAction, true));
    } else if (state.activeTab === "mcps") {
        body = [
            ui.row({ align: "center", gap: 8 }, [
                ui.button({
                    text: I18n.T("action.testMcp"),
                    size: "small",
                    variant: "outline",
                    onPress: () => actions.openMcpTest(),
                }),
            ]),
            ...(mcps.length === 0
                ? [renderEmpty(I18n.T("empty.generic"))]
                : mcps.map((ext) => renderExtensionCard(ext, actions, state.busyAction, true))),
        ];
    } else if (state.activeTab === "rules") {
        body =
            rules.length === 0
                ? [renderEmpty(I18n.T("empty.generic"))]
                : rules.map((ext) => renderExtensionCard(ext, actions, state.busyAction, true));
    } else if (state.activeTab === "plugins") {
        body =
            plugins.length === 0
                ? [renderEmpty(I18n.T("empty.generic"))]
                : plugins.map((ext) => renderExtensionCard(ext, actions, state.busyAction, true));
    } else if (state.activeTab === "packages") {
        body =
            packages.length === 0
                ? [renderEmpty("No composite packages imported yet.")]
                : packages.map((pkg) => renderPackageCard(pkg));
    } else {
        body =
            filtered.length === 0
                ? [renderEmpty("Install an extension to inspect compatibility gaps and generate adapters.")]
                : filtered.map((ext) => renderExtensionCard(ext, actions, state.busyAction, true));
    }

    return ui.col({ w: "full", gap: 12 }, [
        ui.row({ w: "full", align: "center", justify: "between", gap: 8, wrap: true }, [
            ui.row({ grow: 1, minW: 200 }, [
                ui.field({
                    w: "full",
                    editor: editors.searchEditor,
                    placeholder: "Search extensions by name, platform, or category…",
                    variant: "filter",
                    clearable: true,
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
                    text: I18n.T("action.import"),
                    size: "small",
                    variant: "primary",
                    onPress: () => actions.openImport(),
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

function renderImportDialog(_view, state, editors, actions, I18n) {
    return ui.col({ w: "full", pad: 16, gap: 12, scrollY: true }, [
        renderBanner(state.error, true),
        ui.text("Local Directory or Git Repository URL", { size: 12, color: "text-weak" }),
        ui.field({
            w: "full",
            editor: editors.sourceEditor,
            placeholder: "https://github.com/owner/repo or C:\\path\\to\\extension",
        }),
        ui.row({ w: "full", gap: 8 }, [
            ui.col({ grow: 1, gap: 4 }, [
                ui.text("Subpath (optional)", { size: 11, color: "text-weaker" }),
                ui.field({ w: "full", editor: editors.subpathEditor, placeholder: "skills/my-skill" }),
            ]),
            ui.col({ grow: 1, gap: 4 }, [
                ui.text("Ref / Branch / SHA (optional)", { size: 11, color: "text-weaker" }),
                ui.field({ w: "full", editor: editors.refEditor, placeholder: "main" }),
            ]),
        ]),
        ui.row({ w: "full", gap: 8 }, [
            ui.col({ grow: 1, gap: 4 }, [
                ui.text("Override Name (optional)", { size: 11, color: "text-weaker" }),
                ui.field({ w: "full", editor: editors.nameEditor, placeholder: "my-extension" }),
            ]),
            ui.col({ grow: 1, gap: 4 }, [
                ui.text("Target Scope", { size: 11, color: "text-weaker" }),
                ui.select({
                    value: state.targetScope,
                    options: [
                        { value: "project", label: "Project (.opencode)" },
                        { value: "global", label: "Global (~/.config/opencode-enhanced)" },
                    ],
                    onChange: (ev) => {
                        if (ev && typeof ev.value === "string") {
                            actions.setScope(ev.value);
                        }
                    },
                }),
            ]),
        ]),
        ui.col({ gap: 4 }, [
            ui.text("Category (optional auto-detect)", { size: 11, color: "text-weaker" }),
            ui.select({
                value: state.expectedCategory,
                options: [
                    { value: "", label: "Auto-detect" },
                    { value: "skill", label: "Skill" },
                    { value: "mcp", label: "MCP Server" },
                    { value: "rule", label: "Rule / Instructions" },
                    { value: "plugin", label: "Plugin" },
                ],
                onChange: (ev) => {
                    if (ev && typeof ev.value === "string") {
                        actions.setCategory(ev.value);
                    }
                },
            }),
        ]),
        ui.row({ gap: 8 }, [
            ui.button({
                text: I18n.T("action.inspect"),
                variant: "outline",
                loading: state.busyAction,
                onPress: () => {
                    void actions.inspectSource();
                },
            }),
            ui.button({
                text: I18n.T("action.install"),
                variant: "primary",
                loading: state.busyAction,
                onPress: () => {
                    void actions.installSource();
                },
            }),
        ]),
        state.inspection
            ? ui.code({
                  w: "full",
                  language: "json",
                  wrap: true,
                  maxLines: 14,
                  content: JSON.stringify(state.inspection, null, 2),
              })
            : null,
    ]);
}

function renderMcpTestDialog(_view, state, editors, actions, I18n) {
    return ui.col({ w: "full", pad: 16, gap: 12, scrollY: true }, [
        renderBanner(state.error, true),
        ui.text("MCP Server Name", { size: 12, color: "text-weak" }),
        ui.field({ w: "full", editor: editors.mcpNameEditor, placeholder: "sqlite" }),
        ui.text("ServerConfig JSON (local stdio or remote http)", { size: 12, color: "text-weak" }),
        ui.field({
            w: "full",
            editor: editors.mcpConfigEditor,
            multiline: true,
            mono: true,
            placeholder: '{"type":"local","command":["uvx","mcp-server-sqlite"]}',
        }),
        ui.row({ gap: 8 }, [
            ui.button({
                text: I18n.T("action.testMcp"),
                variant: "primary",
                loading: state.busyAction,
                onPress: () => {
                    void actions.testMcpServer();
                },
            }),
        ]),
        state.mcpDiagnostic
            ? ui.code({
                  w: "full",
                  language: "json",
                  wrap: true,
                  maxLines: 14,
                  content: JSON.stringify(state.mcpDiagnostic, null, 2),
              })
            : null,
    ]);
}

function renderProposalDialog(_view, state) {
    if (!state.proposal) {
        return ui.col({ w: "full", pad: 16 }, [ui.text("No proposal available.", { color: "text-weak" })]);
    }
    return ui.col({ w: "full", pad: 16, gap: 10, scrollY: true }, [
        ui.row({ align: "center", gap: 8 }, [
            ui.text(state.proposal.extensionId, { size: 13, weight: "semibold", color: "text-strong" }),
            ui.badge({
                text: `Score: ${Math.round(state.proposal.compatibilityScore * 100)}%`,
                variant: state.proposal.compatible ? "success" : "warning",
            }),
            ui.badge({ text: state.proposal.validationStatus, variant: "subtle" }),
        ]),
        ui.code({
            w: "full",
            language: "json",
            wrap: true,
            maxLines: 18,
            content: JSON.stringify(state.proposal, null, 2),
        }),
    ]);
}

module.exports = {
    renderPage,
    renderImportDialog,
    renderMcpTestDialog,
    renderProposalDialog,
};
