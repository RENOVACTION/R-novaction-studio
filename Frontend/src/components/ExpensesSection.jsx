import { memo, useEffect, useMemo, useState } from "react";
import { translateUiLabel } from "../i18n.js";
import WorkspaceAide, { AideButton } from "./WorkspaceAide.jsx";

const STORAGE_KEY = "reno-expenses";
const STORAGE_KEY_INVOICES = "reno-invoices";
const STORAGE_KEY_CLIENTS = "reno-clients";

const TPS_RATE = 0.05;
const TVQ_RATE = 0.09975;

const CATEGORIES = [
    { id: "materiaux", label: "Matériaux", icon: "🧱", color: "#d8b86a" },
    { id: "outillage", label: "Outillage", icon: "🔧", color: "#fbbf24" },
    { id: "sous-traitant", label: "Sous-traitant", icon: "👷", color: "#a78bfa" },
    { id: "transport", label: "Transport", icon: "🚚", color: "#60a5fa" },
    { id: "permis", label: "Permis & frais", icon: "📋", color: "#34d399" },
    { id: "location", label: "Location équipement", icon: "🛠️", color: "#f472b6" },
    { id: "autre", label: "Autre", icon: "📦", color: "#94a3b8" }
];

function getCategoryConfig(catId) {
    return CATEGORIES.find((c) => c.id === catId) || CATEGORIES[CATEGORIES.length - 1];
}

function todayIso() {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
}

function loadExpenses() {
    if (typeof window === "undefined") return [];
    try {
        const raw = window.localStorage.getItem(STORAGE_KEY);
        return raw ? JSON.parse(raw) : [];
    } catch { return []; }
}

function saveExpenses(list) {
    if (typeof window === "undefined") return;
    try { window.localStorage.setItem(STORAGE_KEY, JSON.stringify(list)); } catch { /* ignore */ }
}

function loadInvoices() {
    if (typeof window === "undefined") return [];
    try {
        const raw = window.localStorage.getItem(STORAGE_KEY_INVOICES);
        return raw ? JSON.parse(raw) : [];
    } catch { return []; }
}

function loadClients() {
    if (typeof window === "undefined") return [];
    try {
        const raw = window.localStorage.getItem(STORAGE_KEY_CLIENTS);
        return raw ? JSON.parse(raw) : [];
    } catch { return []; }
}

function fmtMoney(n) {
    return new Intl.NumberFormat("fr-CA", { style: "currency", currency: "CAD", minimumFractionDigits: 2 }).format(n || 0);
}

function fmtDate(iso, lang) {
    if (!iso) return "—";
    const d = new Date(iso + "T00:00");
    return new Intl.DateTimeFormat(lang === "en" ? "en-CA" : "fr-CA", { day: "numeric", month: "short", year: "numeric" }).format(d);
}

function uid() {
    return `exp-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function deriveTaxes(amount, mode) {
    const n = Number(amount) || 0;
    if (mode === "with-taxes") {
        // amount entered as TTC, derive HT
        const ht = n / (1 + TPS_RATE + TVQ_RATE);
        return { ht, tps: ht * TPS_RATE, tvq: ht * TVQ_RATE, total: n };
    }
    if (mode === "no-taxes") {
        return { ht: n, tps: 0, tvq: 0, total: n };
    }
    // default: ht entered, taxes added
    return { ht: n, tps: n * TPS_RATE, tvq: n * TVQ_RATE, total: n * (1 + TPS_RATE + TVQ_RATE) };
}

// ─── ExpenseForm ───────────────────────────────────────────────────
const ExpenseForm = memo(function ExpenseForm({ initial, projects, onSave, onCancel, onDelete, language }) {
    const tx = (l) => translateUiLabel(language, l);
    const [draft, setDraft] = useState(() => ({
        date: initial?.date || todayIso(),
        category: initial?.category || "materiaux",
        vendor: initial?.vendor || "",
        description: initial?.description || "",
        projectKey: initial?.projectKey || "",
        amount: initial?.amount ?? "",
        taxMode: initial?.taxMode || "ht-plus",
        receiptUrl: initial?.receiptUrl || "",
        notes: initial?.notes || ""
    }));
    const [error, setError] = useState("");

    const update = (f, v) => setDraft((d) => ({ ...d, [f]: v }));
    const taxes = deriveTaxes(draft.amount, draft.taxMode);

    const submit = (e) => {
        e.preventDefault();
        if (!draft.vendor.trim()) { setError(tx("Le fournisseur est requis.")); return; }
        if (!draft.amount || Number.isNaN(Number(draft.amount))) { setError(tx("Le montant est requis.")); return; }
        setError("");
        onSave({
            ...draft,
            vendor: draft.vendor.trim(),
            description: draft.description.trim(),
            amount: Number(draft.amount),
            ht: taxes.ht,
            tps: taxes.tps,
            tvq: taxes.tvq,
            total: taxes.total
        });
    };

    return (
        <form className="cli-form" onSubmit={submit}>
            <div className="cli-form-grid">
                <label className="cli-form-field">
                    <span className="cli-form-label">{tx("Date")} *</span>
                    <input className="cli-form-input" type="date" value={draft.date} onChange={(e) => update("date", e.target.value)} />
                </label>

                <label className="cli-form-field">
                    <span className="cli-form-label">{tx("Catégorie")}</span>
                    <select className="cli-form-input" value={draft.category} onChange={(e) => update("category", e.target.value)}>
                        {CATEGORIES.map((c) => <option key={c.id} value={c.id}>{c.icon} {tx(c.label)}</option>)}
                    </select>
                </label>

                <label className="cli-form-field cli-form-field--full">
                    <span className="cli-form-label">{tx("Fournisseur / commerce")} *</span>
                    <input className="cli-form-input" type="text" value={draft.vendor} onChange={(e) => update("vendor", e.target.value)} placeholder={tx("Ex. Home Depot, Rona, BMR…")} autoFocus />
                </label>

                <label className="cli-form-field cli-form-field--full">
                    <span className="cli-form-label">{tx("Description")}</span>
                    <input className="cli-form-input" type="text" value={draft.description} onChange={(e) => update("description", e.target.value)} placeholder={tx("Détails de l'achat (vis, peinture, céramique…)")} />
                </label>

                <label className="cli-form-field cli-form-field--full">
                    <span className="cli-form-label">{tx("Projet associé")}</span>
                    <select className="cli-form-input" value={draft.projectKey} onChange={(e) => update("projectKey", e.target.value)}>
                        <option value="">— {tx("Aucun (frais généraux)")} —</option>
                        {projects.map((p) => <option key={p.key} value={p.key}>{p.label}</option>)}
                    </select>
                </label>

                <label className="cli-form-field">
                    <span className="cli-form-label">{tx("Montant")} *</span>
                    <input className="cli-form-input" type="number" step="0.01" value={draft.amount} onChange={(e) => update("amount", e.target.value)} placeholder="0.00" />
                </label>

                <label className="cli-form-field">
                    <span className="cli-form-label">{tx("Mode taxes")}</span>
                    <select className="cli-form-input" value={draft.taxMode} onChange={(e) => update("taxMode", e.target.value)}>
                        <option value="ht-plus">{tx("Avant taxes (calcul auto)")}</option>
                        <option value="with-taxes">{tx("Toutes taxes incluses")}</option>
                        <option value="no-taxes">{tx("Pas de taxes")}</option>
                    </select>
                </label>

                <div className="cli-form-field cli-form-field--full">
                    <div className="exp-tax-summary">
                        <span><strong>{tx("Sous-total")} :</strong> {fmtMoney(taxes.ht)}</span>
                        <span>TPS : {fmtMoney(taxes.tps)}</span>
                        <span>TVQ : {fmtMoney(taxes.tvq)}</span>
                        <span className="exp-tax-summary-total"><strong>{tx("Total TTC")} :</strong> {fmtMoney(taxes.total)}</span>
                    </div>
                </div>

                <label className="cli-form-field cli-form-field--full">
                    <span className="cli-form-label">{tx("Lien reçu / facture (URL)")}</span>
                    <input className="cli-form-input" type="url" value={draft.receiptUrl} onChange={(e) => update("receiptUrl", e.target.value)} placeholder="https://..." />
                </label>

                <label className="cli-form-field cli-form-field--full">
                    <span className="cli-form-label">{tx("Notes")}</span>
                    <textarea className="cli-form-input cli-form-textarea" rows={2} value={draft.notes} onChange={(e) => update("notes", e.target.value)} placeholder={tx("Détails additionnels…")} />
                </label>
            </div>

            {error && <div className="cli-form-error">{error}</div>}

            <div className="cli-form-actions">
                {initial && onDelete && (
                    <button type="button" className="sub-toolbar-btn" style={{ marginRight: "auto", color: "#fca5a5", borderColor: "rgba(220,38,38,0.4)" }} onClick={onDelete}>
                        🗑 {tx("Supprimer")}
                    </button>
                )}
                <button type="button" className="sub-toolbar-btn" onClick={onCancel}>{tx("Annuler")}</button>
                <button type="submit" className="sub-toolbar-btn sub-toolbar-btn--primary">{initial ? tx("Mettre à jour") : tx("Enregistrer")}</button>
            </div>
        </form>
    );
});

// ─── Main ───────────────────────────────────────────────────────────
function ExpensesSection({ language = "fr" }) {
    const tx = (l) => translateUiLabel(language, l);

    const [expenses, setExpenses] = useState(() => loadExpenses());
    const [invoices] = useState(() => loadInvoices());
    const [clients] = useState(() => loadClients());
    const [editing, setEditing] = useState(null); // null | "new" | obj
    const [filterCategory, setFilterCategory] = useState("all");
    const [filterProject, setFilterProject] = useState("all");
    const [filterMonth, setFilterMonth] = useState("all"); // "all" | YYYY-MM
    const [search, setSearch] = useState("");
    const [view, setView] = useState("list"); // list | by-project
    const [isAideOpen, setIsAideOpen] = useState(false);

    useEffect(() => { saveExpenses(expenses); }, [expenses]);

    // Build project list from invoices (group by clientName)
    const projects = useMemo(() => {
        const map = new Map();
        for (const inv of invoices) {
            const name = inv.clientName?.trim();
            if (!name) continue;
            const key = name.toLowerCase();
            if (!map.has(key)) {
                map.set(key, { key, label: name, count: 0, totalBilled: 0 });
            }
            const proj = map.get(key);
            proj.count += 1;
            proj.totalBilled += Number(inv.total) || 0;
        }
        // Also include clients without invoices yet
        for (const c of clients) {
            const key = c.name?.toLowerCase();
            if (key && !map.has(key)) {
                map.set(key, { key, label: c.name, count: 0, totalBilled: 0 });
            }
        }
        return Array.from(map.values()).sort((a, b) => a.label.localeCompare(b.label));
    }, [invoices, clients]);

    // Filtered expenses
    const filteredExpenses = useMemo(() => {
        const s = search.trim().toLowerCase();
        return expenses
            .filter((e) => {
                if (filterCategory !== "all" && e.category !== filterCategory) return false;
                if (filterProject !== "all" && e.projectKey !== filterProject) return false;
                if (filterMonth !== "all" && !e.date?.startsWith(filterMonth)) return false;
                if (s && !(
                    e.vendor?.toLowerCase().includes(s) ||
                    e.description?.toLowerCase().includes(s) ||
                    e.notes?.toLowerCase().includes(s)
                )) return false;
                return true;
            })
            .sort((a, b) => (b.date || "").localeCompare(a.date || ""));
    }, [expenses, filterCategory, filterProject, filterMonth, search]);

    // KPIs
    const kpis = useMemo(() => {
        const totalAll = expenses.reduce((s, e) => s + (e.total || 0), 0);
        const today = new Date();
        const thisMonth = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}`;
        const totalMonth = expenses
            .filter((e) => e.date?.startsWith(thisMonth))
            .reduce((s, e) => s + (e.total || 0), 0);
        const totalFiltered = filteredExpenses.reduce((s, e) => s + (e.total || 0), 0);
        return { totalAll, totalMonth, totalFiltered, count: filteredExpenses.length };
    }, [expenses, filteredExpenses]);

    // Aggregate by project
    const byProject = useMemo(() => {
        const map = new Map();
        for (const e of expenses) {
            const key = e.projectKey || "__none__";
            if (!map.has(key)) {
                const proj = projects.find((p) => p.key === key);
                map.set(key, {
                    key,
                    label: proj?.label || tx("Frais généraux"),
                    totalBilled: proj?.totalBilled || 0,
                    items: [],
                    total: 0,
                    byCategory: {}
                });
            }
            const bucket = map.get(key);
            bucket.items.push(e);
            bucket.total += e.total || 0;
            bucket.byCategory[e.category] = (bucket.byCategory[e.category] || 0) + (e.total || 0);
        }
        return Array.from(map.values()).sort((a, b) => b.total - a.total);
    }, [expenses, projects, language]);

    // Available months for filter
    const months = useMemo(() => {
        const set = new Set();
        for (const e of expenses) {
            if (e.date) set.add(e.date.slice(0, 7));
        }
        return Array.from(set).sort().reverse();
    }, [expenses]);

    const handleSave = (data) => {
        if (editing === "new") {
            const item = { ...data, id: uid(), createdAt: Date.now() };
            setExpenses((arr) => [item, ...arr]);
        } else if (editing) {
            setExpenses((arr) => arr.map((e) => (e.id === editing.id ? { ...e, ...data } : e)));
        }
        setEditing(null);
    };

    const handleDelete = () => {
        if (!editing || editing === "new") return;
        if (window.confirm(tx("Supprimer cette dépense définitivement ?"))) {
            setExpenses((arr) => arr.filter((e) => e.id !== editing.id));
            setEditing(null);
        }
    };

    const monthLabel = (ym) => {
        const [y, m] = ym.split("-");
        const d = new Date(Number(y), Number(m) - 1, 1);
        return new Intl.DateTimeFormat(language === "en" ? "en-CA" : "fr-CA", { month: "long", year: "numeric" }).format(d);
    };

    return (
        <section className="editor-section cli-section exp-section">
            <div className="submission-toolbar cli-toolbar exp-toolbar">
                <div className="submission-toolbar-left">
                    <span className="lux-eyebrow">{tx("Dépenses & budget")}</span>
                    <h2 className="submission-toolbar-title">{tx("Dépenses matériaux")}</h2>
                </div>
                <div className="submission-toolbar-actions">
                    <div className="agd-view-switch">
                        <button type="button" className={`agd-view-btn${view === "list" ? " agd-view-btn--active" : ""}`} onClick={() => setView("list")}>{tx("Liste")}</button>
                        <button type="button" className={`agd-view-btn${view === "by-project" ? " agd-view-btn--active" : ""}`} onClick={() => setView("by-project")}>{tx("Par projet")}</button>
                    </div>
                    <button type="button" className="sub-toolbar-btn sub-toolbar-btn--primary" onClick={() => setEditing("new")}>+ {tx("Nouvelle dépense")}</button>
                    <AideButton onClick={() => setIsAideOpen(true)} />
                </div>
            </div>

            <WorkspaceAide workspaceId="expenses" language={language} isOpen={isAideOpen} onClose={() => setIsAideOpen(false)} />

            <div className="exp-body">
                {/* KPI strip */}
                <div className="exp-kpi-strip">
                    <div className="exp-kpi">
                        <span className="exp-kpi-label">{tx("Total cumulatif")}</span>
                        <span className="exp-kpi-value">{fmtMoney(kpis.totalAll)}</span>
                    </div>
                    <div className="exp-kpi exp-kpi--month">
                        <span className="exp-kpi-label">{tx("Ce mois-ci")}</span>
                        <span className="exp-kpi-value">{fmtMoney(kpis.totalMonth)}</span>
                    </div>
                    <div className="exp-kpi exp-kpi--filtered">
                        <span className="exp-kpi-label">{tx("Vue filtrée")}</span>
                        <span className="exp-kpi-value">{fmtMoney(kpis.totalFiltered)}</span>
                        <span className="exp-kpi-sub">{kpis.count} {tx("entrée(s)")}</span>
                    </div>
                </div>

                {/* Filters */}
                <div className="exp-filters">
                    <input
                        type="search"
                        className="cli-search-input"
                        placeholder={tx("Rechercher fournisseur, description…")}
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                    />
                    <select className="cli-sort-select" value={filterCategory} onChange={(e) => setFilterCategory(e.target.value)}>
                        <option value="all">{tx("Toutes catégories")}</option>
                        {CATEGORIES.map((c) => <option key={c.id} value={c.id}>{c.icon} {tx(c.label)}</option>)}
                    </select>
                    <select className="cli-sort-select" value={filterProject} onChange={(e) => setFilterProject(e.target.value)}>
                        <option value="all">{tx("Tous projets")}</option>
                        <option value="">{tx("Frais généraux")}</option>
                        {projects.map((p) => <option key={p.key} value={p.key}>{p.label}</option>)}
                    </select>
                    <select className="cli-sort-select" value={filterMonth} onChange={(e) => setFilterMonth(e.target.value)}>
                        <option value="all">{tx("Tous mois")}</option>
                        {months.map((m) => <option key={m} value={m}>{monthLabel(m)}</option>)}
                    </select>
                </div>

                {/* List view */}
                {view === "list" && (
                    <div className="exp-list-pane">
                        {filteredExpenses.length === 0 ? (
                            <div className="inv-empty-state">
                                <h3>{tx("Aucune dépense")}</h3>
                                <p>{tx("Enregistre ta première dépense pour démarrer le suivi du budget.")}</p>
                            </div>
                        ) : (
                            <div className="exp-table-wrap">
                                <table className="exp-table">
                                    <thead>
                                        <tr>
                                            <th>{tx("Date")}</th>
                                            <th>{tx("Catégorie")}</th>
                                            <th>{tx("Fournisseur")}</th>
                                            <th>{tx("Description")}</th>
                                            <th>{tx("Projet")}</th>
                                            <th className="exp-th-num">{tx("HT")}</th>
                                            <th className="exp-th-num">TPS+TVQ</th>
                                            <th className="exp-th-num">{tx("Total")}</th>
                                            <th></th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {filteredExpenses.map((e) => {
                                            const cat = getCategoryConfig(e.category);
                                            const proj = projects.find((p) => p.key === e.projectKey);
                                            return (
                                                <tr key={e.id} className="exp-row" onClick={() => setEditing(e)}>
                                                    <td>{fmtDate(e.date, language)}</td>
                                                    <td>
                                                        <span className="exp-cat-pill" style={{ "--cat-color": cat.color }}>
                                                            <span>{cat.icon}</span>
                                                            <span>{tx(cat.label)}</span>
                                                        </span>
                                                    </td>
                                                    <td className="exp-cell-strong">{e.vendor}</td>
                                                    <td className="exp-cell-desc">{e.description || "—"}</td>
                                                    <td>{proj?.label || <span className="exp-cell-muted">{tx("Frais généraux")}</span>}</td>
                                                    <td className="exp-td-num">{fmtMoney(e.ht)}</td>
                                                    <td className="exp-td-num exp-cell-muted">{fmtMoney((e.tps || 0) + (e.tvq || 0))}</td>
                                                    <td className="exp-td-num exp-cell-strong">{fmtMoney(e.total)}</td>
                                                    <td className="exp-td-actions">
                                                        {e.receiptUrl && (
                                                            <a href={e.receiptUrl} target="_blank" rel="noreferrer" className="exp-receipt-link" onClick={(ev) => ev.stopPropagation()} title={tx("Voir le reçu")}>📎</a>
                                                        )}
                                                    </td>
                                                </tr>
                                            );
                                        })}
                                    </tbody>
                                </table>
                            </div>
                        )}
                    </div>
                )}

                {/* By project view */}
                {view === "by-project" && (
                    <div className="exp-projects">
                        {byProject.length === 0 ? (
                            <div className="inv-empty-state">
                                <h3>{tx("Aucune dépense enregistrée")}</h3>
                                <p>{tx("Commence par ajouter quelques dépenses.")}</p>
                            </div>
                        ) : byProject.map((proj) => {
                            const overrun = proj.totalBilled > 0 && proj.total > proj.totalBilled * 0.55;
                            return (
                                <div key={proj.key} className={`exp-project-card${overrun ? " exp-project-card--alert" : ""}`}>
                                    <div className="exp-project-head">
                                        <h3 className="exp-project-title">{proj.label}</h3>
                                        <div className="exp-project-totals">
                                            <span className="exp-project-spent">
                                                <span className="exp-project-mini-label">{tx("Dépensé")}</span>
                                                <strong>{fmtMoney(proj.total)}</strong>
                                            </span>
                                            {proj.totalBilled > 0 && (
                                                <>
                                                    <span className="exp-project-billed">
                                                        <span className="exp-project-mini-label">{tx("Facturé")}</span>
                                                        <strong>{fmtMoney(proj.totalBilled)}</strong>
                                                    </span>
                                                    <span className="exp-project-ratio">
                                                        <span className="exp-project-mini-label">{tx("Ratio")}</span>
                                                        <strong>{Math.round((proj.total / proj.totalBilled) * 100)}%</strong>
                                                    </span>
                                                </>
                                            )}
                                        </div>
                                    </div>
                                    <div className="exp-project-cats">
                                        {Object.entries(proj.byCategory)
                                            .sort((a, b) => b[1] - a[1])
                                            .map(([catId, total]) => {
                                                const cfg = getCategoryConfig(catId);
                                                const pct = proj.total > 0 ? (total / proj.total) * 100 : 0;
                                                return (
                                                    <div key={catId} className="exp-cat-bar" style={{ "--cat-color": cfg.color }}>
                                                        <div className="exp-cat-bar-head">
                                                            <span>{cfg.icon} {tx(cfg.label)}</span>
                                                            <span className="exp-cat-bar-amount">{fmtMoney(total)}</span>
                                                        </div>
                                                        <div className="exp-cat-bar-track">
                                                            <div className="exp-cat-bar-fill" style={{ width: `${pct}%` }} />
                                                        </div>
                                                    </div>
                                                );
                                            })}
                                    </div>
                                    <div className="exp-project-items-head">
                                        <span>{proj.items.length} {tx("dépense(s)")}</span>
                                    </div>
                                    <ul className="exp-project-items">
                                        {proj.items.slice(0, 6).map((e) => {
                                            const cat = getCategoryConfig(e.category);
                                            return (
                                                <li key={e.id} className="exp-project-item" onClick={() => setEditing(e)} style={{ "--cat-color": cat.color }}>
                                                    <span className="exp-project-item-date">{fmtDate(e.date, language)}</span>
                                                    <span className="exp-project-item-icon">{cat.icon}</span>
                                                    <span className="exp-project-item-vendor">{e.vendor}</span>
                                                    <span className="exp-project-item-desc">{e.description}</span>
                                                    <span className="exp-project-item-total">{fmtMoney(e.total)}</span>
                                                </li>
                                            );
                                        })}
                                        {proj.items.length > 6 && (
                                            <li className="exp-project-item-more">+ {proj.items.length - 6} {tx("autres")}</li>
                                        )}
                                    </ul>
                                </div>
                            );
                        })}
                    </div>
                )}
            </div>

            {/* Modal */}
            {editing && (
                <div className="cli-modal-overlay" onClick={() => setEditing(null)}>
                    <div className="cli-modal" onClick={(e) => e.stopPropagation()}>
                        <div className="cli-modal-head">
                            <h3 className="cli-modal-title">
                                {editing === "new" ? tx("Nouvelle dépense") : tx("Modifier la dépense")}
                            </h3>
                            <button className="cli-icon-btn" onClick={() => setEditing(null)} title={tx("Fermer")}>✕</button>
                        </div>
                        <ExpenseForm
                            initial={editing === "new" ? null : editing}
                            projects={projects}
                            onSave={handleSave}
                            onCancel={() => setEditing(null)}
                            onDelete={handleDelete}
                            language={language}
                        />
                    </div>
                </div>
            )}
        </section>
    );
}

export default memo(ExpensesSection);
