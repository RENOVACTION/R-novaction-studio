import { memo, useCallback, useEffect, useMemo, useState } from "react";
import { translateUiLabel } from "../i18n.js";
import WorkspaceAide, { AideButton } from "./WorkspaceAide.jsx";

// ─── Constants ──────────────────────────────────────────────────────
const STORAGE_KEY_INVOICES = "reno-invoices";
const STORAGE_KEY_STATUSES = "reno-project-statuses";
const TPS = 0.05;
const TVQ = 0.09975;

const MONTH_LABELS_FR = ["Jan", "Fév", "Mar", "Avr", "Mai", "Jun", "Jul", "Aoû", "Sep", "Oct", "Nov", "Déc"];
const QUARTER_LABELS = ["T1 (Jan–Mar)", "T2 (Avr–Jun)", "T3 (Jul–Sep)", "T4 (Oct–Déc)"];
const QUARTER_MONTHS = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [9, 10, 11]];

const FUNNEL_STAGES = [
    { id: "soumission", label: "Soumission", color: "#6366f1" },
    { id: "accepté",    label: "Accepté",    color: "#0ea5e9" },
    { id: "en_cours",   label: "En cours",   color: "#f59e0b" },
    { id: "facturé",    label: "Facturé",    color: "#8b5cf6" },
    { id: "payé",       label: "Payé",       color: "#16a34a" },
];

// ─── Storage ──────────────────────────────────────────────────────────
function loadInvoices() {
    try {
        const raw = localStorage.getItem(STORAGE_KEY_INVOICES);
        return raw ? JSON.parse(raw) : [];
    } catch { return []; }
}

function loadStatuses() {
    try {
        const raw = localStorage.getItem(STORAGE_KEY_STATUSES);
        return raw ? JSON.parse(raw) : {};
    } catch { return {}; }
}

// ─── Invoice calculation ──────────────────────────────────────────────
/* Subtotal AFTER contractor-granted discounts (escomptes).
   Each invoice line carries `discountPercent` (0-100); the contractor
   absorbs that discount, so the realized revenue is gross × (1 - d/100).
   Previously this function ignored discountPercent, causing the dashboard
   to over-report revenue and hide the true escompte cost. */
function getInvoiceSubtotal(inv) {
    const lines = [...(inv.lines?.labor || []), ...(inv.lines?.material || []), ...(inv.lines?.misc || [])];
    return lines.reduce((s, l) => {
        const qty = Number(l.qty) || 0;
        const unitPrice = Number(l.unitPrice) || 0;
        const disc = Math.max(0, Math.min(100, Number(l.discountPercent) || 0));
        return s + Math.round(qty * unitPrice * (1 - disc / 100));
    }, 0);
}

/* Gross subtotal BEFORE escomptes (used to compute total discounts given). */
function getInvoiceGross(inv) {
    const lines = [...(inv.lines?.labor || []), ...(inv.lines?.material || []), ...(inv.lines?.misc || [])];
    return lines.reduce((s, l) => s + Math.round((Number(l.qty) || 0) * (Number(l.unitPrice) || 0)), 0);
}

function getInvoiceDiscount(inv) {
    return Math.max(0, getInvoiceGross(inv) - getInvoiceSubtotal(inv));
}

function getInvoiceTotal(inv) {
    const sub = getInvoiceSubtotal(inv);
    const taxes = inv.taxesIncluded ? Math.round(sub * (TPS + TVQ)) : 0;
    return sub + taxes;
}

function getInvoicePaid(inv) {
    return (inv.payments || []).reduce((sum, p) => sum + (Number(p.amount) || 0), 0);
}

function formatCAD(value) {
    return new Intl.NumberFormat("fr-CA", { style: "currency", currency: "CAD", maximumFractionDigits: 0 }).format(Number(value) || 0);
}

// ─── Build monthly data (last 12 months) ─────────────────────────────
function buildMonthlyData(invoices) {
    const now = new Date();
    const result = Array.from({ length: 12 }, (_, i) => {
        const d = new Date(now.getFullYear(), now.getMonth() - (11 - i), 1);
        return { year: d.getFullYear(), month: d.getMonth(), label: MONTH_LABELS_FR[d.getMonth()], invoiced: 0, paid: 0, count: 0 };
    });

    for (const inv of invoices) {
        if (!inv.dateIssued) continue;
        const d = new Date(inv.dateIssued);
        const idx = result.findIndex((r) => r.year === d.getFullYear() && r.month === d.getMonth());
        if (idx === -1) continue;
        result[idx].invoiced += getInvoiceTotal(inv);
        result[idx].paid += getInvoicePaid(inv);
        result[idx].count += 1;
    }

    return result;
}

// ─── Build quarterly data for current year ───────────────────────────
function buildQuarterlyData(invoices) {
    const year = new Date().getFullYear();
    return QUARTER_LABELS.map((label, qi) => {
        const months = QUARTER_MONTHS[qi];
        let invoiced = 0, paid = 0, count = 0;
        for (const inv of invoices) {
            if (!inv.dateIssued) continue;
            const d = new Date(inv.dateIssued);
            if (d.getFullYear() === year && months.includes(d.getMonth())) {
                invoiced += getInvoiceTotal(inv);
                paid += getInvoicePaid(inv);
                count++;
            }
        }
        return { label, invoiced, paid, count };
    });
}

// ─── SVG Bar Chart ────────────────────────────────────────────────────
function BarChart({ data, valueKey = "invoiced", colorFill = "#c8960c", colorSecondary = "#16a34a", showSecondary = true, height = 160 }) {
    const W = 600, H = height, PADDING = { top: 16, right: 12, bottom: 32, left: 56 };
    const innerW = W - PADDING.left - PADDING.right;
    const innerH = H - PADDING.top - PADDING.bottom;
    const maxVal = Math.max(...data.map((d) => Math.max(d[valueKey] || 0, showSecondary ? (d.paid || 0) : 0)), 1);
    const barGroupW = innerW / data.length;
    const barW = showSecondary ? Math.max(6, barGroupW * 0.34) : Math.max(10, barGroupW * 0.62);
    const gap = showSecondary ? 2 : 0;

    function scaleY(val) { return innerH - (val / maxVal) * innerH; }
    function barH(val) { return (val / maxVal) * innerH; }

    // Y-axis ticks
    const ticks = [0, 0.25, 0.5, 0.75, 1].map((t) => Math.round(maxVal * t));

    return (
        <svg viewBox={`0 0 ${W} ${H}`} style={{ width: "100%", maxWidth: W, height: "auto", overflow: "visible" }}>
            {/* Grid lines */}
            {ticks.map((t, i) => (
                <g key={i}>
                    <line
                        x1={PADDING.left} y1={PADDING.top + scaleY(t)}
                        x2={PADDING.left + innerW} y2={PADDING.top + scaleY(t)}
                        stroke="#e5e7eb" strokeWidth="1"
                    />
                    <text x={PADDING.left - 6} y={PADDING.top + scaleY(t) + 4} textAnchor="end" fontSize="10" fill="#9ca3af">
                        {t >= 1000 ? `${Math.round(t / 1000)}k` : t}
                    </text>
                </g>
            ))}

            {/* Bars */}
            {data.map((d, i) => {
                const cx = PADDING.left + i * barGroupW + barGroupW / 2;
                const x1 = showSecondary ? cx - barW - gap / 2 : cx - barW / 2;
                const x2 = cx + gap / 2;
                const h1 = barH(d[valueKey] || 0);
                const h2 = barH(d.paid || 0);

                return (
                    <g key={i}>
                        {/* Primary bar (invoiced) */}
                        <rect
                            x={x1} y={PADDING.top + scaleY(d[valueKey] || 0)}
                            width={barW} height={h1}
                            fill={colorFill} rx="3" opacity="0.85"
                        />
                        {/* Secondary bar (paid) */}
                        {showSecondary && (
                            <rect
                                x={x2} y={PADDING.top + scaleY(d.paid || 0)}
                                width={barW} height={h2}
                                fill={colorSecondary} rx="3" opacity="0.75"
                            />
                        )}
                        {/* X label */}
                        <text x={cx} y={H - 6} textAnchor="middle" fontSize="11" fill="#6b7280">{d.label}</text>
                        {/* Value on bar */}
                        {h1 > 18 && (
                            <text x={x1 + barW / 2} y={PADDING.top + scaleY(d[valueKey] || 0) - 3} textAnchor="middle" fontSize="9" fill={colorFill} fontWeight="600">
                                {d[valueKey] >= 1000 ? `${Math.round(d[valueKey] / 1000)}k` : d[valueKey]}
                            </text>
                        )}
                    </g>
                );
            })}
        </svg>
    );
}

// ─── CSV export ───────────────────────────────────────────────────────
function exportCSV(invoices) {
    const rows = [
        ["Facture", "Date", "Échéance", "Client", "Projet", "Statut", "Total ($)", "Payé ($)", "Solde ($)"]
    ];
    for (const inv of invoices) {
        const total = getInvoiceTotal(inv);
        const paid = getInvoicePaid(inv);
        rows.push([
            inv.number || "",
            inv.dateIssued || "",
            inv.dueDate || "",
            inv.clientName || "",
            inv.projectDescription || "",
            inv.status || "",
            total.toFixed(2),
            paid.toFixed(2),
            Math.max(0, total - paid).toFixed(2)
        ]);
    }
    const csv = rows.map((r) => r.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(",")).join("\n");
    const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `factures-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
}

// ─── Build conversion funnel data ─────────────────────────────────────
// Cumulative funnel : each stage counts all projects that reached it or beyond.
// Stage order : soumission → accepté → en_cours → facturé → payé.
// "annulé" and "refusée" projects are tracked separately as lost deals.
function buildFunnelData(statuses) {
    const STAGE_ORDER = ["soumission", "accepté", "en_cours", "facturé", "payé"];
    const perStage = Object.fromEntries(STAGE_ORDER.map((id) => [id, 0]));
    let refused = 0;
    let cancelled = 0;
    let totalSent = 0; // toutes les soumissions envoyées (incl. refusées)
    for (const status of Object.values(statuses)) {
        if (status === "refusée") { refused++; totalSent++; continue; }
        if (status === "annulé") { cancelled++; continue; }
        if (perStage[status] !== undefined) {
            perStage[status]++;
            totalSent++;
        }
    }
    // Cumulative : stage[i] = sum(perStage[i..end]) — projets actifs uniquement
    let cumulative = 0;
    const cumulativeMap = {};
    for (let i = STAGE_ORDER.length - 1; i >= 0; i--) {
        cumulative += perStage[STAGE_ORDER[i]];
        cumulativeMap[STAGE_ORDER[i]] = cumulative;
    }
    const stages = FUNNEL_STAGES.map((stage) => ({
        ...stage,
        count: cumulativeMap[stage.id] || 0,
        atStage: perStage[stage.id] || 0,
    }));
    stages.refused = refused;
    stages.cancelled = cancelled;
    stages.totalSent = totalSent;
    return stages;
}

// ─── SVG Funnel Chart ─────────────────────────────────────────────────
function FunnelChart({ data }) {
    const total = data[0]?.count || 1;
    const W = 560, STEP_H = 56, GAP = 6;
    const fullH = data.length * STEP_H + (data.length - 1) * GAP;
    const MIN_BAR_PCT = 0.18; // minimum bar width so empty stages stay visible

    return (
        <svg viewBox={`0 0 ${W} ${fullH}`} style={{ width: "100%", maxWidth: W, height: "auto", overflow: "visible" }}>
            {data.map((stage, i) => {
                const pct = total > 0 ? Math.max(MIN_BAR_PCT, stage.count / total) : MIN_BAR_PCT;
                const barW = W * 0.62 * pct + W * 0.18; // tapered effect: min 18% always
                const x = (W - barW) / 2;
                const y = i * (STEP_H + GAP);
                const rawConv = i === 0 ? 100 : data[i - 1].count > 0 ? (stage.count / data[i - 1].count) * 100 : 0;
                const convRate = Number.isInteger(rawConv) ? rawConv : Number(rawConv.toFixed(1));

                return (
                    <g key={stage.id}>
                        {/* Bar */}
                        <rect x={x} y={y} width={barW} height={STEP_H - 2} rx="8"
                            fill={stage.color} opacity="0.88" />
                        {/* Subtle inner glow */}
                        <rect x={x} y={y} width={barW} height={14} rx="8"
                            fill="rgba(255,255,255,0.10)" />

                        {/* Stage label */}
                        <text x={W / 2} y={y + STEP_H / 2 - 4}
                            textAnchor="middle" fontSize="13" fontWeight="800"
                            fill="#fff" letterSpacing="0.02em">
                            {stage.label}
                        </text>
                        {/* Count */}
                        <text x={W / 2} y={y + STEP_H / 2 + 12}
                            textAnchor="middle" fontSize="11" fontWeight="600"
                            fill="rgba(255,255,255,0.78)">
                            {stage.count} projet{stage.count !== 1 ? "s" : ""}
                        </text>

                        {/* Conversion arrow + rate (between stages) */}
                        {i > 0 && (
                            <>
                                <text x={W - 28} y={y - GAP / 2 + 1}
                                    textAnchor="end" fontSize="11" fontWeight="700"
                                    fill={convRate >= 50 ? "#4ade80" : convRate >= 25 ? "#fbbf24" : "#f87171"}>
                                    {convRate}%
                                </text>
                                <text x={W - 26} y={y - GAP / 2 + 1}
                                    textAnchor="start" fontSize="10" fill="rgba(148,163,184,0.6)">
                                    ↓
                                </text>
                            </>
                        )}
                    </g>
                );
            })}
        </svg>
    );
}

// ─── KPI Card ─────────────────────────────────────────────────────────
function KpiCard({ label, value, sub, accent = "gold", icon }) {
    return (
        <div className={`dash-kpi-card dash-kpi-card--${accent}`}>
            {icon && <span className="dash-kpi-icon" aria-hidden>{icon}</span>}
            <div className="dash-kpi-label">{label}</div>
            <div className="dash-kpi-value">{value}</div>
            {sub && <div className="dash-kpi-sub">{sub}</div>}
        </div>
    );
}

// ─── Main Component ───────────────────────────────────────────────────
const DashboardSection = memo(function DashboardSection({ language, model }) {
    const tx = useCallback((label) => translateUiLabel(language, label), [language]);
    /* Single source of truth lives in App.jsx — we consume `model.invoices`
       and `model.statuses`, and mutate them via the App-level setters.
       The previous local `useState(loadInvoices())` + `storage`/custom-event
       listeners caused dashboard / invoice / kanban totals to drift because
       the cache was rebuilt only on events that didn't fire reliably in
       same-tab scenarios. Now React state propagation handles every refresh
       automatically. */
    const invoicesFromModel = Array.isArray(model?.invoices) ? model.invoices : [];
    const statusesFromModel = model?.statuses && typeof model.statuses === "object" && !Array.isArray(model.statuses) ? model.statuses : {};
    const onInvoicesChange = typeof model?.onInvoicesChange === "function" ? model.onInvoicesChange : (() => {});
    const onStatusesChange = typeof model?.onStatusesChange === "function" ? model.onStatusesChange : (() => {});
    const { projectLibrary = [], projectVersions = [] } = model || {};

    /* Per-project filter: lets the user narrow the dashboard to a single
       project's facturation. Default = "all" so first-load behaviour is
       unchanged. Persisted in localStorage so the choice survives reloads. */
    const [projectFilter, setProjectFilter] = useState(() => {
        try { return window.localStorage.getItem("reno-dashboard-project-filter") || "all"; } catch { return "all"; }
    });
    useEffect(() => {
        try { window.localStorage.setItem("reno-dashboard-project-filter", projectFilter); } catch { /* ignore */ }
    }, [projectFilter]);

    const invoices = useMemo(() => {
        if (projectFilter === "all") return invoicesFromModel;
        if (projectFilter === "__untagged__") return invoicesFromModel.filter((inv) => !inv.projectId);
        return invoicesFromModel.filter((inv) => String(inv.projectId || "") === projectFilter);
    }, [invoicesFromModel, projectFilter]);
    const statuses = statusesFromModel;

    const [chartMode, setChartMode] = useState("monthly"); // "monthly" | "quarterly"
    const [isAideOpen, setIsAideOpen] = useState(false);

    /* Lookup table: projectId -> friendly name + client name, used to render
       the per-project status list so the user knows which entry to delete. */
    const projectMeta = useMemo(() => {
        const map = {};
        if (Array.isArray(projectLibrary)) {
            for (const p of projectLibrary) {
                const latestVersion = Array.isArray(projectVersions)
                    ? projectVersions.filter((v) => v.projectId === p.id).sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0))[0]
                    : null;
                map[p.id] = {
                    name: p.projectName || latestVersion?.submissionDraft?.projectDescription || "Projet sans nom",
                    clientName: latestVersion?.submissionDraft?.clientName || "",
                    updatedAt: p.updatedAt || latestVersion?.createdAt || ""
                };
            }
        }
        return map;
    }, [projectLibrary, projectVersions]);

    const handleDeleteInvoice = useCallback((invoiceId) => {
        const inv = invoices.find((i) => i.id === invoiceId);
        const label = inv?.number ? `${inv.number} — ${inv.clientName || ""}` : (inv?.clientName || invoiceId);
        if (!window.confirm(tx("Supprimer définitivement cette facture ?") + `\n\n${label}`)) return;
        onInvoicesChange((prev) => (Array.isArray(prev) ? prev : []).filter((i) => i.id !== invoiceId));
    }, [invoices, tx, onInvoicesChange]);

    const handleDeleteProjectStatus = useCallback((projectId) => {
        const label = projectMeta[projectId]?.name || projectId;
        if (!window.confirm(tx("Retirer ce projet du pipeline du dashboard ?") + `\n\n${label}\n\n` + tx("(Le projet lui-même n'est pas supprimé, seul son statut est effacé.)"))) return;
        onStatusesChange((prev) => {
            const next = { ...(prev && typeof prev === "object" ? prev : {}) };
            delete next[projectId];
            return next;
        });
    }, [projectMeta, tx, onStatusesChange]);

    const monthlyData = useMemo(() => buildMonthlyData(invoices), [invoices]);
    const quarterlyData = useMemo(() => buildQuarterlyData(invoices), [invoices]);

    // Funnel data from project statuses
    const funnelData = useMemo(() => buildFunnelData(statuses), [statuses]);

    const totals = useMemo(() => {
        let totalInvoiced = 0, totalPaid = 0, totalBalance = 0, totalDiscount = 0;
        for (const inv of invoices) {
            const t = getInvoiceTotal(inv);
            const p = getInvoicePaid(inv);
            totalInvoiced += t;
            totalPaid += p;
            totalBalance += Math.max(0, t - p);
            totalDiscount += getInvoiceDiscount(inv);
        }
        const paidCount = invoices.filter((i) => i.status === "payée").length;
        const pendingCount = invoices.filter((i) => i.status !== "payée" && i.status !== "brouillon").length;
        return { totalInvoiced, totalPaid, totalBalance, totalDiscount, paidCount, pendingCount, count: invoices.length };
    }, [invoices]);

    // Current year total
    const currentYear = new Date().getFullYear();
    const yearTotal = useMemo(() => {
        return invoices
            .filter((inv) => inv.dateIssued && new Date(inv.dateIssued).getFullYear() === currentYear)
            .reduce((sum, inv) => sum + getInvoiceTotal(inv), 0);
    }, [invoices, currentYear]);

    const chartData = chartMode === "monthly" ? monthlyData : quarterlyData;

    if (invoices.length === 0) {
        return (
            <section className="submission-section">
                <div className="inv-empty-state">
                    <div className="inv-empty-icon">📊</div>
                    <h2 className="inv-empty-title">{tx("Aucune donnée financière")}</h2>
                    <p className="inv-empty-hint">{tx("Crée des factures dans la section Factures pour voir les graphiques et rapports ici.")}</p>
                </div>
            </section>
        );
    }

    return (
        <section className="submission-section dash-section">
            {/* ── Header ─────────────────────────────────────────── */}
            <div className="submission-toolbar dash-toolbar no-print">
                <div className="sub-toolbar-left">
                    <div className="dash-title-block">
                        <span className="lux-eyebrow">{tx("Rapports financiers")}</span>
                        <span className="proj-page-title">{tx("Tableau de bord")}</span>
                        <span className="dash-title-sub">{tx("Pulse de revenus, conversions & encaissements")}</span>
                    </div>
                </div>
                <div className="sub-toolbar-right">
                    <select
                        className="sub-toolbar-btn"
                        value={projectFilter}
                        onChange={(e) => setProjectFilter(e.target.value)}
                        title={tx("Filtrer par projet")}
                        style={{ minWidth: 180 }}
                    >
                        <option value="all">{tx("Tous les projets")}</option>
                        <option value="__untagged__">{tx("Sans projet (legacy)")}</option>
                        {Array.isArray(projectLibrary) && projectLibrary
                            .slice()
                            .sort((a, b) => String(a.projectName || "").localeCompare(String(b.projectName || "")))
                            .map((p) => (
                                <option key={p.id} value={p.id}>{p.projectName || tx("Projet sans nom")}</option>
                            ))}
                    </select>
                    <button className="sub-toolbar-btn sub-toolbar-btn--primary" type="button" onClick={() => exportCSV(invoices)}>
                        📥 {tx("Exporter CSV")}
                    </button>
                    <AideButton language={language} onClick={() => setIsAideOpen(true)} />
                </div>
            </div>
            <WorkspaceAide workspaceId="dashboard" language={language} isOpen={isAideOpen} onClose={() => setIsAideOpen(false)} />

            <div className="dash-body">
                {/* ── Sales KPIs (soumissions / acceptation) ─────── */}
                {(() => {
                    const totalSent = funnelData.totalSent || 0;
                    const sold = funnelData[1].count;             // cumulative @ "accepté"
                    const closed = funnelData[4].count;           // cumulative @ "payé"
                    const refused = funnelData.refused || 0;
                    if (totalSent === 0) return null;
                    const winRate = (sold / totalSent) * 100;
                    const lossRate = (refused / totalSent) * 100;
                    const closeRate = (closed / totalSent) * 100;
                    const fmt = (n) => Number.isInteger(n) ? `${n}%` : `${n.toFixed(1)}%`;
                    return (
                        <div className="dash-kpi-row dash-kpi-row--sales">
                            <KpiCard
                                accent="indigo"
                                icon="∑"
                                label={tx("Soumissions envoyées")}
                                value={String(totalSent)}
                                sub={tx("Total (vendues + perdues + actives)")}
                            />
                            <KpiCard
                                accent="gold"
                                icon="✦"
                                label={tx("Taux d'acceptation")}
                                value={fmt(winRate)}
                                sub={`${sold}/${totalSent} ${tx("vendues")}`}
                            />
                            <KpiCard
                                accent="emerald"
                                icon="★"
                                label={tx("Vendues / signées")}
                                value={String(sold)}
                                sub={tx("Acceptées par le client")}
                            />
                            <KpiCard
                                accent="crimson"
                                icon="✕"
                                label={tx("Soumissions refusées")}
                                value={String(refused)}
                                sub={`${fmt(lossRate)} ${tx("de perte")}`}
                            />
                        </div>
                    );
                })()}

                {/* ── Financial KPI cards ────────────────────────── */}
                <div className="dash-kpi-row">
                    <KpiCard accent="gold"   icon="◆" label={tx("Facturé total")} value={formatCAD(totals.totalInvoiced)} sub={`${totals.count} facture(s)`} />
                    <KpiCard accent="indigo" icon="◇" label={tx(`Facturé ${currentYear}`)} value={formatCAD(yearTotal)} sub={tx("Année courante")} />
                    <KpiCard accent="emerald" icon="✓" label={tx("Encaissé")} value={formatCAD(totals.totalPaid)} sub={`${totals.paidCount} payée(s)`} />
                    <KpiCard accent="crimson" icon="⚠" label={tx("En attente")} value={formatCAD(totals.totalBalance)} sub={`${totals.pendingCount} en cours`} />
                </div>

                {/* Escomptes accordés — visible only when the contractor has given any */}
                {totals.totalDiscount > 0 && (
                    <div className="dash-kpi-row">
                        <KpiCard
                            accent="crimson"
                            icon="↓"
                            label={tx("Escomptes accordés au client")}
                            value={`− ${formatCAD(totals.totalDiscount)}`}
                            sub={tx("Profit non réalisé (rabais entrepreneur)")}
                        />
                    </div>
                )}

                {/* ── Chart ──────────────────────────────────────── */}
                <div className="dash-chart-block">
                    <div className="dash-chart-header">
                        <h3 className="dash-chart-title">
                            {chartMode === "monthly" ? tx("Revenus mensuels (12 derniers mois)") : tx(`Revenus trimestriels ${currentYear}`)}
                        </h3>
                        <div className="dash-chart-tabs">
                            <button
                                className={`sub-toolbar-btn${chartMode === "monthly" ? " sub-toolbar-btn--active" : ""}`}
                                type="button"
                                onClick={() => setChartMode("monthly")}
                            >{tx("Mensuel")}</button>
                            <button
                                className={`sub-toolbar-btn${chartMode === "quarterly" ? " sub-toolbar-btn--active" : ""}`}
                                type="button"
                                onClick={() => setChartMode("quarterly")}
                            >{tx("Trimestriel")}</button>
                        </div>
                    </div>
                    <div className="dash-chart-legend">
                        <span className="dash-legend-dot" style={{ background: "#c8960c" }}></span>
                        <span>{tx("Facturé")}</span>
                        <span className="dash-legend-dot" style={{ background: "#16a34a" }}></span>
                        <span>{tx("Encaissé")}</span>
                    </div>
                    <div className="dash-chart-canvas">
                        <BarChart data={chartData} valueKey="invoiced" />
                    </div>
                </div>

                {/* ── Conversion funnel ──────────────────────────── */}
                {Object.keys(statuses).length > 0 && (() => {
                    const totalProjects = funnelData.totalSent || funnelData[0].count;
                    const acceptedProjects = funnelData[1].count;
                    const paidProjects = funnelData[4].count;
                    const rawClose = totalProjects > 0 ? (paidProjects / totalProjects) * 100 : 0;
                    const rawAccept = totalProjects > 0 ? (acceptedProjects / totalProjects) * 100 : 0;
                    const overallRate = Number.isInteger(rawClose) ? rawClose : Number(rawClose.toFixed(1));
                    const acceptRate = Number.isInteger(rawAccept) ? rawAccept : Number(rawAccept.toFixed(1));

                    return (
                        <div className="dash-funnel-block">
                            <div className="dash-chart-header">
                                <h3 className="dash-chart-title">{tx("Entonnoir de conversion des projets")}</h3>
                            </div>
                            <div className="dash-funnel-layout">
                                {/* Funnel SVG */}
                                <div className="dash-funnel-svg-wrap">
                                    <FunnelChart data={funnelData} />
                                </div>
                                {/* Conversion KPIs */}
                                <div className="dash-funnel-kpis">
                                    <div className="dash-conv-kpi-card">
                                        <div className="dash-conv-kpi-label">{tx("Projets total (pipeline)")}</div>
                                        <div className="dash-conv-kpi-value" style={{ color: "#6366f1" }}>{Object.keys(statuses).length}</div>
                                    </div>
                                    <div className="dash-conv-kpi-card">
                                        <div className="dash-conv-kpi-label">{tx("Taux d'acceptation")}</div>
                                        <div className="dash-conv-kpi-value" style={{ color: acceptRate >= 50 ? "#4ade80" : "#fbbf24" }}>
                                            {acceptRate}%
                                        </div>
                                        <div className="dash-conv-kpi-sub">{acceptedProjects} accepté{acceptedProjects !== 1 ? "s" : ""}</div>
                                    </div>
                                    <div className="dash-conv-kpi-card">
                                        <div className="dash-conv-kpi-label">{tx("Taux de clôture (payé)")}</div>
                                        <div className="dash-conv-kpi-value" style={{ color: overallRate >= 40 ? "#4ade80" : overallRate >= 20 ? "#fbbf24" : "#f87171" }}>
                                            {overallRate}%
                                        </div>
                                        <div className="dash-conv-kpi-sub">{paidProjects} projet{paidProjects !== 1 ? "s" : ""} payé{paidProjects !== 1 ? "s" : ""}</div>
                                    </div>
                                    {/* Stage breakdown */}
                                    <div className="dash-funnel-stage-list">
                                        {funnelData.slice(1).map((stage, i) => {
                                            const prev = funnelData[i];
                                            const rawRate = prev.count > 0 ? (stage.count / prev.count) * 100 : 0;
                                            const rate = Number.isInteger(rawRate) ? rawRate : Number(rawRate.toFixed(1));
                                            return (
                                                <div key={stage.id} className="dash-funnel-stage-row">
                                                    <span className="dash-funnel-stage-arrow">↓</span>
                                                    <span className="dash-funnel-stage-name" style={{ color: stage.color }}>
                                                        {stage.label}
                                                    </span>
                                                    <span className="dash-funnel-stage-rate"
                                                        style={{ color: rate >= 50 ? "#4ade80" : rate >= 25 ? "#fbbf24" : "#f87171" }}>
                                                        {rate}%
                                                    </span>
                                                </div>
                                            );
                                        })}
                                    </div>
                                </div>
                            </div>

                            {/* ─── Per-project status list with delete buttons ───────
                               Lets the contractor remove stale/incorrect status entries
                               (e.g. an old "accepté" that's actually not signed) so the
                               funnel and KPIs reflect reality. */}
                            <div className="dash-pipeline-list" style={{ marginTop: "20px", padding: "16px 18px", background: "#f8fafc", border: "1px solid #e2e8f0", borderRadius: "12px" }}>
                                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "10px", gap: "12px", flexWrap: "wrap" }}>
                                    <h4 style={{ margin: 0, fontSize: "0.92rem", color: "#1e293b", fontWeight: 700 }}>
                                        {tx("Projets dans le pipeline")} ({Object.keys(statuses).length})
                                    </h4>
                                    <span style={{ fontSize: "0.74rem", color: "#64748b" }}>
                                        {tx("Retire les statuts incorrects pour corriger les KPIs.")}
                                    </span>
                                </div>
                                <div style={{ display: "flex", flexDirection: "column", gap: "6px", maxHeight: "320px", overflowY: "auto" }}>
                                    {Object.entries(statuses).map(([projectId, status]) => {
                                        const meta = projectMeta[projectId];
                                        const stage = FUNNEL_STAGES.find((s) => s.id === status);
                                        const stageColor = stage?.color || (status === "refusée" ? "#dc2626" : status === "annulé" ? "#9ca3af" : "#6b7280");
                                        const stageLabel = stage?.label || status;
                                        return (
                                            <div key={projectId} style={{ display: "flex", alignItems: "center", gap: "10px", padding: "8px 12px", background: "#fff", border: "1px solid #e2e8f0", borderRadius: "8px" }}>
                                                <div style={{ flex: 1, minWidth: 0 }}>
                                                    <div style={{ fontSize: "0.85rem", fontWeight: 600, color: "#1f2937", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                                                        {meta?.name || tx("Projet inconnu")}
                                                    </div>
                                                    {meta?.clientName && (
                                                        <div style={{ fontSize: "0.74rem", color: "#64748b", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                                                            {meta.clientName}
                                                        </div>
                                                    )}
                                                </div>
                                                <span style={{
                                                    display: "inline-block",
                                                    padding: "3px 10px",
                                                    borderRadius: "999px",
                                                    background: stageColor + "18",
                                                    color: stageColor,
                                                    border: `1px solid ${stageColor}44`,
                                                    fontSize: "0.72rem",
                                                    fontWeight: 600,
                                                    whiteSpace: "nowrap"
                                                }}>
                                                    {stageLabel}
                                                </span>
                                                <button
                                                    type="button"
                                                    className="sub-payment-row-remove"
                                                    onClick={() => handleDeleteProjectStatus(projectId)}
                                                    title={tx("Retirer ce projet du pipeline")}
                                                    aria-label="Remove"
                                                >×</button>
                                            </div>
                                        );
                                    })}
                                    {Object.keys(statuses).length === 0 && (
                                        <div style={{ fontSize: "0.82rem", color: "#94a3b8", fontStyle: "italic", textAlign: "center", padding: "12px" }}>
                                            {tx("Aucun projet dans le pipeline.")}
                                        </div>
                                    )}
                                </div>
                            </div>
                        </div>
                    );
                })()}

                {/* ── Factures table ──────────────────────────────── */}
                <div className="dash-invoice-table-block">
                    <h3 className="dash-chart-title">{tx("Détail des factures")}</h3>
                    <div className="dash-invoice-table-scroll">
                        <table className="dash-invoice-table">
                            <thead>
                                <tr>
                                    <th className="dash-inv-th">{tx("Facture")}</th>
                                    <th className="dash-inv-th">{tx("Client")}</th>
                                    <th className="dash-inv-th">{tx("Date")}</th>
                                    <th className="dash-inv-th">{tx("Statut")}</th>
                                    <th className="dash-inv-th dash-inv-th--num">{tx("Total")}</th>
                                    <th className="dash-inv-th dash-inv-th--num">{tx("Payé")}</th>
                                    <th className="dash-inv-th dash-inv-th--num">{tx("Solde")}</th>
                                    <th className="dash-inv-th" style={{ width: "40px" }} aria-label="actions"></th>
                                </tr>
                            </thead>
                            <tbody>
                                {[...invoices].sort((a, b) => new Date(b.dateIssued || 0) - new Date(a.dateIssued || 0)).map((inv) => {
                                    const total = getInvoiceTotal(inv);
                                    const paid = getInvoicePaid(inv);
                                    const balance = Math.max(0, total - paid);
                                    const STATUS_COLOR = { brouillon: "#6b7280", envoyée: "#2563eb", partielle: "#d97706", payée: "#16a34a", souffrance: "#dc2626" };
                                    const sColor = STATUS_COLOR[inv.status] || "#6b7280";
                                    return (
                                        <tr key={inv.id} className="dash-inv-row">
                                            <td className="dash-inv-td">{inv.number}</td>
                                            <td className="dash-inv-td">{inv.clientName || "—"}</td>
                                            <td className="dash-inv-td">{inv.dateIssued || "—"}</td>
                                            <td className="dash-inv-td">
                                                <span className="dash-status-badge" style={{ color: sColor, background: sColor + "18", border: `1px solid ${sColor}44` }}>
                                                    {inv.status || "brouillon"}
                                                </span>
                                            </td>
                                            <td className="dash-inv-td dash-inv-td--num">{formatCAD(total)}</td>
                                            <td className="dash-inv-td dash-inv-td--num" style={{ color: "#16a34a" }}>{formatCAD(paid)}</td>
                                            <td className="dash-inv-td dash-inv-td--num" style={{ color: balance > 0 ? "#dc2626" : "#16a34a", fontWeight: 700 }}>{formatCAD(balance)}</td>
                                            <td className="dash-inv-td" style={{ textAlign: "center" }}>
                                                <button
                                                    type="button"
                                                    className="sub-payment-row-remove"
                                                    onClick={() => handleDeleteInvoice(inv.id)}
                                                    title={tx("Supprimer cette facture")}
                                                    aria-label="Remove"
                                                >×</button>
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                            <tfoot>
                                <tr className="dash-inv-foot">
                                    <td colSpan="4" className="dash-inv-td">{tx("Total")}</td>
                                    <td className="dash-inv-td dash-inv-td--num">{formatCAD(totals.totalInvoiced)}</td>
                                    <td className="dash-inv-td dash-inv-td--num" style={{ color: "#16a34a" }}>{formatCAD(totals.totalPaid)}</td>
                                    <td className="dash-inv-td dash-inv-td--num" style={{ color: totals.totalBalance > 0 ? "#dc2626" : "#16a34a", fontWeight: 700 }}>{formatCAD(totals.totalBalance)}</td>
                                    <td className="dash-inv-td"></td>
                                </tr>
                            </tfoot>
                        </table>
                    </div>
                </div>
            </div>
        </section>
    );
});

export default DashboardSection;
