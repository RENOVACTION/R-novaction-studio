import { memo, useCallback, useEffect, useMemo, useState } from "react";
import { translateUiLabel } from "../i18n.js";
import WorkspaceAide, { AideButton } from "./WorkspaceAide.jsx";

// ─── Constants ──────────────────────────────────────────────────────
const STORAGE_KEY_STATUSES = "reno-project-statuses";
const STORAGE_KEY_INVOICES = "reno-invoices";

const PIPELINE = [
    { id: "soumission",  label: "Soumission",  color: "#6366f1", icon: "📋" },
    { id: "accepté",     label: "Accepté",      color: "#0ea5e9", icon: "✅" },
    { id: "en_cours",    label: "En cours",     color: "#f59e0b", icon: "🔨" },
    { id: "facturé",     label: "Facturé",      color: "#8b5cf6", icon: "🧾" },
    { id: "payé",        label: "Payé",         color: "#16a34a", icon: "💰" },
    { id: "refusée",     label: "Refusée",      color: "#f97316", icon: "🚫" },
    { id: "annulé",      label: "Annulé",       color: "#dc2626", icon: "❌" }
];

const PIPELINE_ORDER = PIPELINE.map((s) => s.id);

// ─── Storage helpers ─────────────────────────────────────────────────
function loadStatuses() {
    try {
        const raw = localStorage.getItem(STORAGE_KEY_STATUSES);
        return raw ? JSON.parse(raw) : {};
    } catch { return {}; }
}

function saveStatuses(statuses) {
    try {
        localStorage.setItem(STORAGE_KEY_STATUSES, JSON.stringify(statuses));
        /* Same-tab event so the dashboard refreshes immediately. */
        try { window.dispatchEvent(new CustomEvent("reno-project-statuses-updated")); } catch { /* ignore */ }
    } catch { /* ignore */ }
}

function loadInvoices() {
    try {
        const raw = localStorage.getItem(STORAGE_KEY_INVOICES);
        return raw ? JSON.parse(raw) : [];
    } catch { return []; }
}

function formatCAD(value) {
    return new Intl.NumberFormat("fr-CA", { style: "currency", currency: "CAD", maximumFractionDigits: 0 }).format(Number(value) || 0);
}

function getInvoiceTotalForProject(invoices, projectId, projectName) {
    /* Match strategy (in order of trust):
       1. Exact projectId match — the only reliable signal because every
          invoice created since the lift-state refactor is tagged with the
          project's cloud id.
       2. Legacy fallback by projectName substring — retained ONLY for
          invoices that lack a projectId (created before the refactor).
          New invoices ALWAYS carry a projectId so they take the fast path. */
    if (!Array.isArray(invoices) || invoices.length === 0) return 0;
    const TPS = 0.05, TVQ = 0.09975;
    const id = String(projectId || "");
    const nameLc = String(projectName || "").toLowerCase().trim();
    const matches = invoices.filter((inv) => {
        const invProjectId = String(inv?.projectId || "");
        if (id && invProjectId) return invProjectId === id;
        // Untagged legacy invoice — only consider name match.
        if (!invProjectId && nameLc) {
            return (inv.projectName || "").toLowerCase().includes(nameLc)
                || (inv.clientName || "").toLowerCase().includes(nameLc)
                || (inv.projectDescription || "").toLowerCase().includes(nameLc);
        }
        return false;
    });
    return matches.reduce((sum, inv) => {
        const sub = [...(inv.lines?.labor || []), ...(inv.lines?.material || []), ...(inv.lines?.misc || [])]
            .reduce((s, l) => s + Math.round((Number(l.qty) || 0) * (Number(l.unitPrice) || 0)), 0);
        const taxes = inv.taxesIncluded ? Math.round(sub * (TPS + TVQ)) : 0;
        return sum + sub + taxes;
    }, 0);
}

// ─── StatusPill ───────────────────────────────────────────────────────
const StatusPill = memo(function StatusPill({ status, onChange }) {
    const cfg = PIPELINE.find((s) => s.id === status) || PIPELINE[0];
    return (
        <select
            className="proj-status-pill"
            value={status}
            onChange={(e) => onChange(e.target.value)}
            style={{ background: cfg.color + "18", color: cfg.color, border: `1.5px solid ${cfg.color}55`, borderRadius: "999px", fontWeight: 700, fontSize: "0.72rem", padding: "2px 10px", cursor: "pointer" }}
        >
            {PIPELINE.map((s) => (
                <option key={s.id} value={s.id}>{s.icon} {s.label}</option>
            ))}
        </select>
    );
});

// ─── ProjectCard ──────────────────────────────────────────────────────
const ProjectCard = memo(function ProjectCard({ project, status, invoiceTotal, onStatusChange, onOpen, language }) {
    const tx = (label) => translateUiLabel(language, label);
    const cfg = PIPELINE.find((s) => s.id === status) || PIPELINE[0];
    const createdAt = project.createdAt ? new Date(project.createdAt).toLocaleDateString("fr-CA") : "—";
    const updatedAt = project.updatedAt ? new Date(project.updatedAt).toLocaleDateString("fr-CA") : "—";

    return (
        <div className="proj-card" style={{ borderLeft: `4px solid ${cfg.color}` }}>
            <div className="proj-card-top">
                <div className="proj-card-info">
                    <span className="proj-card-name">{project.name || project.projectName || tx("Projet sans nom")}</span>
                    {project.clientName && <span className="proj-card-client">👤 {project.clientName}</span>}
                    {invoiceTotal > 0 && <span className="proj-card-amount">{formatCAD(invoiceTotal)}</span>}
                </div>
                <div className="proj-card-actions">
                    <StatusPill status={status} onChange={(nextStatus) => onStatusChange(project.id, nextStatus)} />
                </div>
            </div>
            <div className="proj-card-meta">
                <span>{tx("Créé")} {createdAt}</span>
                <span>·</span>
                <span>{tx("Mis à jour")} {updatedAt}</span>
            </div>
        </div>
    );
});

// ─── KanbanColumn ─────────────────────────────────────────────────────
const KanbanColumn = memo(function KanbanColumn({ stage, projects, statuses, invoices, onStatusChange, onOpen, language }) {
    const tx = (label) => translateUiLabel(language, label);
    const projectsInStage = projects.filter((p) => (statuses[p.id] || "soumission") === stage.id);
    return (
        <div className="proj-kanban-col">
            <div className="proj-kanban-col-header" style={{ borderBottom: `3px solid ${stage.color}` }}>
                <span className="proj-kanban-icon">{stage.icon}</span>
                <span className="proj-kanban-label">{stage.label}</span>
                <span className="proj-kanban-count">{projectsInStage.length}</span>
            </div>
            <div className="proj-kanban-cards">
                {projectsInStage.length === 0 && <p className="proj-kanban-empty">{tx("Aucun projet")}</p>}
                {projectsInStage.map((p) => (
                    <ProjectCard
                        key={p.id}
                        project={p}
                        status={statuses[p.id] || "soumission"}
                        invoiceTotal={getInvoiceTotalForProject(invoices, p.id, p.projectName || p.name || "")}
                        onStatusChange={onStatusChange}
                        onOpen={onOpen}
                        language={language}
                    />
                ))}
            </div>
        </div>
    );
});

// ─── Main Component ───────────────────────────────────────────────────
const ProjectsSection = memo(function ProjectsSection({ language, model }) {
    const tx = useCallback((label) => translateUiLabel(language, label), [language]);
    const { projectLibrary = [], projectVersions = [] } = model || {};

    /* Single source of truth lives in App.jsx — consume `model.invoices`
       and `model.statuses`, mutate via callbacks. Removes the duplicate
       localStorage layer that previously made the kanban drift from the
       dashboard / invoice section. */
    const invoices = Array.isArray(model?.invoices) ? model.invoices : [];
    const statuses = model?.statuses && typeof model.statuses === "object" && !Array.isArray(model.statuses) ? model.statuses : {};
    const onStatusesChange = typeof model?.onStatusesChange === "function" ? model.onStatusesChange : (() => {});
    const setStatuses = useCallback((updater) => {
        onStatusesChange((prev) => {
            const base = prev && typeof prev === "object" && !Array.isArray(prev) ? prev : {};
            return typeof updater === "function" ? updater(base) : updater;
        });
    }, [onStatusesChange]);

    const [viewMode, setViewMode] = useState("kanban"); // "kanban" | "list"
    const [filterStatus, setFilterStatus] = useState("all");
    const [searchQuery, setSearchQuery] = useState("");
    const [isAideOpen, setIsAideOpen] = useState(false);

    // Build enriched project list from projectLibrary
    const projects = useMemo(() => {
        if (!Array.isArray(projectLibrary) || projectLibrary.length === 0) return [];
        return projectLibrary.map((p) => {
            // Find latest version for additional info
            const latestVersion = Array.isArray(projectVersions)
                ? projectVersions.filter((v) => v.projectId === p.id).sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))[0]
                : null;
            const submissionDraft = latestVersion?.submissionDraft;
            return {
                id: p.id,
                name: p.projectName || "Projet sans nom",
                clientName: submissionDraft?.clientName || "",
                projectName: p.projectName || "",
                createdAt: p.createdAt || latestVersion?.createdAt || "",
                updatedAt: p.updatedAt || latestVersion?.createdAt || ""
            };
        });
    }, [projectLibrary, projectVersions]);

    const captureAcceptedSubmissionForCalibration = useCallback((projectId) => {
        if (!projectId) return;
        const project = (Array.isArray(projectLibrary) ? projectLibrary : []).find((entry) => entry.id === projectId);
        if (!project) return;
        const latestVersion = Array.isArray(projectVersions)
            ? projectVersions
                .filter((version) => version.projectId === projectId)
                .sort((leftVersion, rightVersion) => new Date(rightVersion.createdAt) - new Date(leftVersion.createdAt))[0]
            : null;
        if (!latestVersion) return;
        const submissionDraft = latestVersion.submissionDraft || {};

        // Sum quoted line items as a calibration signal. The line shape comes
        // from SubmissionSection drafts: { label, qty, unitPrice } or option-
        // backed lines that expose selectedPrice.
        let contractedAmount = 0;
        if (Array.isArray(submissionDraft.lines)) {
            for (const line of submissionDraft.lines) {
                const qty = Number(line?.qty);
                const unitPrice = Number(line?.unitPrice);
                const selectedPrice = Number(line?.selectedPrice);
                const resolvedQty = Number.isFinite(qty) && qty > 0 ? qty : 1;
                const resolvedUnit = Number.isFinite(unitPrice) && unitPrice > 0
                    ? unitPrice
                    : (Number.isFinite(selectedPrice) && selectedPrice > 0 ? selectedPrice : 0);
                contractedAmount += resolvedQty * resolvedUnit;
            }
        }

        // Roll up the latest estimate snapshot across rooms to capture the
        // pre-acceptance estimate range alongside the contracted amount.
        let estimateRange = null;
        const snapshotByRoom = latestVersion.estimateSnapshotsByRoom
            && typeof latestVersion.estimateSnapshotsByRoom === "object"
            ? latestVersion.estimateSnapshotsByRoom
            : null;
        if (snapshotByRoom) {
            const snapshots = Object.values(snapshotByRoom);
            let low = 0;
            let high = 0;
            let hasLow = false;
            let hasHigh = false;
            for (const snapshot of snapshots) {
                const snapshotLow = Number(snapshot?.estimate?.low ?? snapshot?.low);
                const snapshotHigh = Number(snapshot?.estimate?.high ?? snapshot?.high);
                if (Number.isFinite(snapshotLow) && snapshotLow > 0) { low += snapshotLow; hasLow = true; }
                if (Number.isFinite(snapshotHigh) && snapshotHigh > 0) { high += snapshotHigh; hasHigh = true; }
            }
            if (hasLow || hasHigh) {
                estimateRange = { low: hasLow ? low : high, high: hasHigh ? high : low };
            }
        }

        const payload = {
            projectId,
            projectName: project.projectName || "",
            clientName: submissionDraft.clientName || "",
            region: submissionDraft.region || submissionDraft.province || "Quebec",
            city: submissionDraft.city || submissionDraft.municipality || "",
            targetRoomKind: latestVersion.targetRoomKind || "any",
            estimateRange,
            contractedAmount: contractedAmount > 0 ? Math.round(contractedAmount) : null,
            acceptedAt: new Date().toISOString(),
            note: submissionDraft.quoteNumber ? `Soumission #${submissionDraft.quoteNumber}` : ""
        };

        fetch("/api/ai/estimate-real-jobs/capture", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload)
        }).catch((error) => {
            // Non-blocking: dashboard status change must succeed even when
            // the backend is unreachable (e.g. local dev without backend).
            if (typeof console !== "undefined" && console.warn) {
                console.warn("Real-job calibration capture failed:", error?.message || error);
            }
        });
    }, [projectLibrary, projectVersions]);

    const handleStatusChange = useCallback((projectId, nextStatus) => {
        if (!projectId) {
            if (typeof console !== "undefined" && console.warn) {
                console.warn("[ProjectsSection] handleStatusChange called without a projectId; status change ignored.");
            }
            return;
        }
        setStatuses((prev) => {
            const previousStatus = prev[projectId];
            if (previousStatus === nextStatus) return prev;
            const next = { ...prev, [projectId]: nextStatus };
            // Persistence is handled by the useEffect mirror above.

            // When a quote is marked "accepté" (and wasn't already), feed the
            // sale into the real-job calibration staging area so it can enrich
            // the estimate engine once an operator approves it.
            if (nextStatus === "accepté" && previousStatus !== "accepté") {
                captureAcceptedSubmissionForCalibration(projectId);
            }

            return next;
        });
    }, [captureAcceptedSubmissionForCalibration]);

    const filteredProjects = useMemo(() => {
        const q = searchQuery.trim().toLowerCase();
        return projects.filter((p) => {
            if (filterStatus !== "all" && (statuses[p.id] || "soumission") !== filterStatus) return false;
            if (!q) return true;
            return (
                (p.name || "").toLowerCase().includes(q)
                || (p.clientName || "").toLowerCase().includes(q)
            );
        });
    }, [projects, statuses, filterStatus, searchQuery]);

    // Total revenue across all projects (matched via invoices)
    const totalRevenue = useMemo(() => {
        return projects.reduce((sum, p) => sum + getInvoiceTotalForProject(invoices, p.id, p.projectName || p.name || ""), 0);
    }, [projects, invoices]);

    // Stats
    const stats = useMemo(() => {
        const counts = {};
        for (const stage of PIPELINE) counts[stage.id] = 0;
        for (const p of projects) {
            const s = statuses[p.id] || "soumission";
            if (counts[s] !== undefined) counts[s]++;
        }
        return counts;
    }, [projects, statuses]);

    if (projects.length === 0) {
        return (
            <section className="submission-section">
                <div className="inv-empty-state">
                    <div className="inv-empty-icon">🏗️</div>
                    <h2 className="inv-empty-title">{tx("Aucun projet sauvegardé")}</h2>
                    <p className="inv-empty-hint">{tx("Sauvegarde un projet depuis la barre latérale pour le voir apparaître ici avec son pipeline de statut.")}</p>
                </div>
            </section>
        );
    }

    return (
        <section className="submission-section proj-section">
            {/* ── Header ─────────────────────────────────────────── */}
            <div className="submission-toolbar no-print">
                <div className="sub-toolbar-left">
                    <div className="proj-title-block">
                        <span className="lux-eyebrow">{tx("Pipeline d'affaires")}</span>
                        <span className="proj-page-title">{tx("Projets")}</span>
                        <span className="proj-title-sub">
                            {projects.length} {tx("projet(s)")}
                            {totalRevenue > 0 && <> · <span style={{ color: "#e8c882", fontWeight: 700 }}>{formatCAD(totalRevenue)}</span> {tx("au pipeline")}</>}
                        </span>
                    </div>
                </div>
                <div className="sub-toolbar-right">
                    <input
                        className="proj-search-input"
                        type="search"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder={language === "en" ? "Search project or client…" : "Rechercher projet ou client…"}
                    />
                    <button
                        className={`sub-toolbar-btn${viewMode === "kanban" ? " sub-toolbar-btn--active" : ""}`}
                        type="button"
                        onClick={() => setViewMode("kanban")}
                    >⬛ {tx("Kanban")}</button>
                    <button
                        className={`sub-toolbar-btn${viewMode === "list" ? " sub-toolbar-btn--active" : ""}`}
                        type="button"
                        onClick={() => setViewMode("list")}
                    >☰ {tx("Liste")}</button>
                    <AideButton language={language} onClick={() => setIsAideOpen(true)} />
                </div>
            </div>
            <WorkspaceAide workspaceId="projets" language={language} isOpen={isAideOpen} onClose={() => setIsAideOpen(false)} />

            {/* ── Stats bar ──────────────────────────────────────── */}
            <div className="proj-stats-bar">
                {PIPELINE.filter((s) => s.id !== "annulé").map((stage) => (
                    <button
                        key={stage.id}
                        className={`proj-stat-chip${filterStatus === stage.id ? " proj-stat-chip--active" : ""}`}
                        style={{ "--chip-color": stage.color }}
                        type="button"
                        onClick={() => setFilterStatus(filterStatus === stage.id ? "all" : stage.id)}
                    >
                        <span className="proj-stat-icon">{stage.icon}</span>
                        <span className="proj-stat-label">{stage.label}</span>
                        <span className="proj-stat-count">{stats[stage.id]}</span>
                    </button>
                ))}
                {filterStatus !== "all" && (
                    <button className="sub-toolbar-btn" type="button" onClick={() => setFilterStatus("all")} style={{ fontSize: "0.75rem" }}>
                        × {tx("Tout voir")}
                    </button>
                )}
            </div>

            {/* ── Kanban view ─────────────────────────────────────── */}
            {viewMode === "kanban" && (
                <div className="proj-kanban">
                    {PIPELINE.map((stage) => (
                        <KanbanColumn
                            key={stage.id}
                            stage={stage}
                            projects={filteredProjects}
                            statuses={statuses}
                            invoices={invoices}
                            onStatusChange={handleStatusChange}
                            onOpen={() => {}}
                            language={language}
                        />
                    ))}
                </div>
            )}

            {/* ── List view ───────────────────────────────────────── */}
            {viewMode === "list" && (
                <div className="proj-list-view">
                    <table className="proj-list-table">
                        <thead>
                            <tr className="proj-list-head">
                                <th className="proj-list-th">{tx("Projet")}</th>
                                <th className="proj-list-th">{tx("Client")}</th>
                                <th className="proj-list-th">{tx("Statut")}</th>
                                <th className="proj-list-th">{tx("Montant facturé")}</th>
                                <th className="proj-list-th">{tx("Mis à jour")}</th>
                            </tr>
                        </thead>
                        <tbody>
                            {filteredProjects.map((p) => {
                                const cfg = PIPELINE.find((s) => s.id === (statuses[p.id] || "soumission")) || PIPELINE[0];
                                const invTotal = getInvoiceTotalForProject(invoices, p.name);
                                return (
                                    <tr key={p.id} className="proj-list-row">
                                        <td className="proj-list-td proj-list-td--name">{p.name}</td>
                                        <td className="proj-list-td">{p.clientName || "—"}</td>
                                        <td className="proj-list-td">
                                            <StatusPill status={statuses[p.id] || "soumission"} onChange={(next) => handleStatusChange(p.id, next)} />
                                        </td>
                                        <td className="proj-list-td">{invTotal > 0 ? formatCAD(invTotal) : "—"}</td>
                                        <td className="proj-list-td">{p.updatedAt ? new Date(p.updatedAt).toLocaleDateString("fr-CA") : "—"}</td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                </div>
            )}
        </section>
    );
});

export default ProjectsSection;
