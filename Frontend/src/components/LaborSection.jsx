import { memo, useEffect, useMemo, useState } from "react";
import { translateUiLabel } from "../i18n.js";
import WorkspaceAide, { AideButton } from "./WorkspaceAide.jsx";

const STORAGE_EMPLOYEES = "reno-employees";
const STORAGE_TIMESHEETS = "reno-timesheets";
const STORAGE_INVOICES = "reno-invoices";
const STORAGE_CLIENTS = "reno-clients";

const ROLES = [
    { id: "menuisier", label: "Menuisier", icon: "🔨" },
    { id: "plombier", label: "Plombier", icon: "🚿" },
    { id: "electricien", label: "Électricien", icon: "⚡" },
    { id: "peintre", label: "Peintre", icon: "🎨" },
    { id: "carreleur", label: "Carreleur", icon: "🧱" },
    { id: "manoeuvre", label: "Manœuvre", icon: "👷" },
    { id: "chef", label: "Chef de chantier", icon: "🛠️" },
    { id: "autre", label: "Autre", icon: "👤" }
];

function getRoleConfig(id) {
    return ROLES.find((r) => r.id === id) || ROLES[ROLES.length - 1];
}

function todayIso() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function uid(p) {
    return `${p}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function fmtMoney(n) {
    return new Intl.NumberFormat("fr-CA", { style: "currency", currency: "CAD", minimumFractionDigits: 2 }).format(n || 0);
}

function fmtDate(iso, lang) {
    if (!iso) return "—";
    const d = new Date(iso + "T00:00");
    return new Intl.DateTimeFormat(lang === "en" ? "en-CA" : "fr-CA", { day: "numeric", month: "short", year: "numeric" }).format(d);
}

function fmtHours(n) {
    const h = Number(n) || 0;
    return `${h.toFixed(2)} h`;
}

function loadJson(key, fallback) {
    if (typeof window === "undefined") return fallback;
    try {
        const raw = window.localStorage.getItem(key);
        return raw ? JSON.parse(raw) : fallback;
    } catch { return fallback; }
}

function saveJson(key, val) {
    if (typeof window === "undefined") return;
    try { window.localStorage.setItem(key, JSON.stringify(val)); } catch { /* ignore */ }
}

// hh:mm → decimal hours
function parseTime(t) {
    if (!t) return null;
    const m = String(t).match(/^(\d{1,2}):(\d{2})$/);
    if (!m) return null;
    return Number(m[1]) + Number(m[2]) / 60;
}

function computeHours(start, end, breakMin) {
    const s = parseTime(start);
    const e = parseTime(end);
    if (s == null || e == null) return 0;
    let diff = e - s;
    if (diff < 0) diff += 24; // overnight
    diff -= (Number(breakMin) || 0) / 60;
    return Math.max(0, diff);
}

// ─── Employee form ─────────────────────────────────────────────────
const EmployeeForm = memo(function EmployeeForm({ initial, onSave, onCancel, onDelete, language }) {
    const tx = (l) => translateUiLabel(language, l);
    const [draft, setDraft] = useState(() => ({
        name: initial?.name || "",
        role: initial?.role || "menuisier",
        hourlyRate: initial?.hourlyRate ?? 28,
        chargesMultiplier: initial?.chargesMultiplier ?? 1.15,
        phone: initial?.phone || "",
        email: initial?.email || "",
        active: initial?.active !== false,
        notes: initial?.notes || ""
    }));
    const [error, setError] = useState("");
    const update = (f, v) => setDraft((d) => ({ ...d, [f]: v }));

    const submit = (e) => {
        e.preventDefault();
        if (!draft.name.trim()) { setError(tx("Le nom est requis.")); return; }
        if (!draft.hourlyRate || Number.isNaN(Number(draft.hourlyRate))) { setError(tx("Le taux horaire est requis.")); return; }
        setError("");
        onSave({
            ...draft,
            name: draft.name.trim(),
            hourlyRate: Number(draft.hourlyRate),
            chargesMultiplier: Number(draft.chargesMultiplier) || 1
        });
    };

    return (
        <form className="lab-form" onSubmit={submit}>
            <h3 className="lab-form-title">{initial?.id ? tx("Modifier l'employé") : tx("Nouvel employé")}</h3>
            <div className="lab-form-grid">
                <label className="lab-form-field lab-form-field--full">
                    <span>{tx("Nom complet")} *</span>
                    <input className="lab-input" value={draft.name} onChange={(e) => update("name", e.target.value)} placeholder="Jean Tremblay" />
                </label>
                <label className="lab-form-field">
                    <span>{tx("Rôle")}</span>
                    <select className="lab-input" value={draft.role} onChange={(e) => update("role", e.target.value)}>
                        {ROLES.map((r) => <option key={r.id} value={r.id}>{r.icon} {tx(r.label)}</option>)}
                    </select>
                </label>
                <label className="lab-form-field">
                    <span>{tx("Statut")}</span>
                    <select className="lab-input" value={draft.active ? "1" : "0"} onChange={(e) => update("active", e.target.value === "1")}>
                        <option value="1">{tx("Actif")}</option>
                        <option value="0">{tx("Inactif")}</option>
                    </select>
                </label>
                <label className="lab-form-field">
                    <span>{tx("Taux horaire ($)")} *</span>
                    <input type="number" step="0.01" className="lab-input" value={draft.hourlyRate} onChange={(e) => update("hourlyRate", e.target.value)} />
                </label>
                <label className="lab-form-field">
                    <span>{tx("Coeff. charges (CNESST/RREGOP)")}</span>
                    <input type="number" step="0.01" className="lab-input" value={draft.chargesMultiplier} onChange={(e) => update("chargesMultiplier", e.target.value)} />
                </label>
                <label className="lab-form-field">
                    <span>{tx("Téléphone")}</span>
                    <input className="lab-input" value={draft.phone} onChange={(e) => update("phone", e.target.value)} />
                </label>
                <label className="lab-form-field">
                    <span>{tx("Courriel")}</span>
                    <input type="email" className="lab-input" value={draft.email} onChange={(e) => update("email", e.target.value)} />
                </label>
                <label className="lab-form-field lab-form-field--full">
                    <span>{tx("Notes")}</span>
                    <textarea className="lab-input lab-textarea" rows="2" value={draft.notes} onChange={(e) => update("notes", e.target.value)} />
                </label>
            </div>
            <div className="lab-form-summary">
                <div><span>{tx("Coût horaire chargé")}</span><strong>{fmtMoney((Number(draft.hourlyRate) || 0) * (Number(draft.chargesMultiplier) || 1))}</strong></div>
            </div>
            {error && <p className="lab-error">{error}</p>}
            <div className="lab-form-actions">
                {initial?.id && onDelete && <button type="button" className="lab-btn lab-btn--danger" onClick={() => onDelete(initial.id)}>{tx("Supprimer")}</button>}
                <button type="button" className="lab-btn lab-btn--ghost" onClick={onCancel}>{tx("Annuler")}</button>
                <button type="submit" className="lab-btn lab-btn--primary">{initial?.id ? tx("Enregistrer") : tx("Ajouter")}</button>
            </div>
        </form>
    );
});

// ─── Timesheet form ────────────────────────────────────────────────
const TimesheetForm = memo(function TimesheetForm({ initial, employees, projects, onSave, onCancel, onDelete, language }) {
    const tx = (l) => translateUiLabel(language, l);
    const [draft, setDraft] = useState(() => ({
        date: initial?.date || todayIso(),
        employeeId: initial?.employeeId || (employees[0]?.id || ""),
        projectKey: initial?.projectKey || "",
        startTime: initial?.startTime || "08:00",
        endTime: initial?.endTime || "16:30",
        breakMin: initial?.breakMin ?? 30,
        description: initial?.description || ""
    }));
    const [error, setError] = useState("");
    const update = (f, v) => setDraft((d) => ({ ...d, [f]: v }));

    const hours = computeHours(draft.startTime, draft.endTime, draft.breakMin);
    const employee = employees.find((e) => e.id === draft.employeeId);
    const cost = hours * (Number(employee?.hourlyRate) || 0) * (Number(employee?.chargesMultiplier) || 1);

    const submit = (e) => {
        e.preventDefault();
        if (!draft.employeeId) { setError(tx("Sélectionne un employé.")); return; }
        if (hours <= 0) { setError(tx("Heures invalides.")); return; }
        setError("");
        onSave({ ...draft, hours, cost, breakMin: Number(draft.breakMin) || 0 });
    };

    return (
        <form className="lab-form" onSubmit={submit}>
            <h3 className="lab-form-title">{initial?.id ? tx("Modifier la feuille de temps") : tx("Nouvelle feuille de temps")}</h3>
            <div className="lab-form-grid">
                <label className="lab-form-field">
                    <span>{tx("Date")}</span>
                    <input type="date" className="lab-input" value={draft.date} onChange={(e) => update("date", e.target.value)} />
                </label>
                <label className="lab-form-field">
                    <span>{tx("Employé")} *</span>
                    <select className="lab-input" value={draft.employeeId} onChange={(e) => update("employeeId", e.target.value)}>
                        <option value="">— {tx("Choisir")} —</option>
                        {employees.filter((e) => e.active !== false).map((e) => (
                            <option key={e.id} value={e.id}>{e.name} ({fmtMoney(e.hourlyRate)}/h)</option>
                        ))}
                    </select>
                </label>
                <label className="lab-form-field lab-form-field--full">
                    <span>{tx("Projet / Client")}</span>
                    <select className="lab-input" value={draft.projectKey} onChange={(e) => update("projectKey", e.target.value)}>
                        <option value="">— {tx("Aucun projet associé")} —</option>
                        {projects.map((p) => <option key={p.key} value={p.key}>{p.label}</option>)}
                    </select>
                </label>
                <label className="lab-form-field">
                    <span>{tx("Début")}</span>
                    <input type="time" className="lab-input" value={draft.startTime} onChange={(e) => update("startTime", e.target.value)} />
                </label>
                <label className="lab-form-field">
                    <span>{tx("Fin")}</span>
                    <input type="time" className="lab-input" value={draft.endTime} onChange={(e) => update("endTime", e.target.value)} />
                </label>
                <label className="lab-form-field">
                    <span>{tx("Pause (min)")}</span>
                    <input type="number" min="0" className="lab-input" value={draft.breakMin} onChange={(e) => update("breakMin", e.target.value)} />
                </label>
                <label className="lab-form-field lab-form-field--full">
                    <span>{tx("Description du travail")}</span>
                    <input className="lab-input" value={draft.description} onChange={(e) => update("description", e.target.value)} placeholder={tx("Ex: Pose des armoires de cuisine")} />
                </label>
            </div>
            <div className="lab-form-summary lab-form-summary--cost">
                <div><span>{tx("Heures travaillées")}</span><strong>{fmtHours(hours)}</strong></div>
                <div><span>{tx("Coût total chargé")}</span><strong>{fmtMoney(cost)}</strong></div>
            </div>
            {error && <p className="lab-error">{error}</p>}
            <div className="lab-form-actions">
                {initial?.id && onDelete && <button type="button" className="lab-btn lab-btn--danger" onClick={() => onDelete(initial.id)}>{tx("Supprimer")}</button>}
                <button type="button" className="lab-btn lab-btn--ghost" onClick={onCancel}>{tx("Annuler")}</button>
                <button type="submit" className="lab-btn lab-btn--primary">{initial?.id ? tx("Enregistrer") : tx("Ajouter")}</button>
            </div>
        </form>
    );
});

// ─── Main ──────────────────────────────────────────────────────────
const LaborSection = memo(function LaborSection({ language }) {
    const tx = (l) => translateUiLabel(language, l);
    const [employees, setEmployees] = useState(() => loadJson(STORAGE_EMPLOYEES, []));
    const [timesheets, setTimesheets] = useState(() => loadJson(STORAGE_TIMESHEETS, []));
    const [view, setView] = useState("timesheets"); // timesheets | employees | by-project | by-employee
    const [editingEmpId, setEditingEmpId] = useState(null);
    const [editingTsId, setEditingTsId] = useState(null);
    const [showEmpForm, setShowEmpForm] = useState(false);
    const [showTsForm, setShowTsForm] = useState(false);
    const [filterEmp, setFilterEmp] = useState("");
    const [filterProject, setFilterProject] = useState("");
    const [filterMonth, setFilterMonth] = useState("");
    const [isAideOpen, setIsAideOpen] = useState(false);

    useEffect(() => { saveJson(STORAGE_EMPLOYEES, employees); }, [employees]);
    useEffect(() => { saveJson(STORAGE_TIMESHEETS, timesheets); }, [timesheets]);

    // Build project list from invoices + clients
    const projects = useMemo(() => {
        const map = new Map();
        const invoices = loadJson(STORAGE_INVOICES, []);
        invoices.forEach((inv) => {
            const name = (inv.clientName || "").trim();
            if (!name) return;
            const key = `client:${name.toLowerCase()}`;
            if (!map.has(key)) map.set(key, { key, label: name, type: "client" });
        });
        const clients = loadJson(STORAGE_CLIENTS, []);
        clients.forEach((c) => {
            const name = (c.name || "").trim();
            if (!name) return;
            const key = `client:${name.toLowerCase()}`;
            if (!map.has(key)) map.set(key, { key, label: name, type: "client" });
        });
        return Array.from(map.values()).sort((a, b) => a.label.localeCompare(b.label));
    }, [timesheets]); // refresh when ts changes (e.g. after cross-page nav)

    const employeeMap = useMemo(() => {
        const m = new Map();
        employees.forEach((e) => m.set(e.id, e));
        return m;
    }, [employees]);

    const projectMap = useMemo(() => {
        const m = new Map();
        projects.forEach((p) => m.set(p.key, p));
        return m;
    }, [projects]);

    // Save employee
    const saveEmployee = (data) => {
        if (editingEmpId) {
            setEmployees((list) => list.map((e) => e.id === editingEmpId ? { ...e, ...data, id: editingEmpId } : e));
        } else {
            setEmployees((list) => [{ ...data, id: uid("emp") }, ...list]);
        }
        setShowEmpForm(false);
        setEditingEmpId(null);
    };

    const deleteEmployee = (id) => {
        if (!window.confirm(tx("Supprimer cet employé ? Ses feuilles de temps resteront mais seront orphelines."))) return;
        setEmployees((list) => list.filter((e) => e.id !== id));
        setShowEmpForm(false);
        setEditingEmpId(null);
    };

    // Save timesheet
    const saveTimesheet = (data) => {
        if (editingTsId) {
            setTimesheets((list) => list.map((t) => t.id === editingTsId ? { ...t, ...data, id: editingTsId } : t));
        } else {
            setTimesheets((list) => [{ ...data, id: uid("ts") }, ...list]);
        }
        setShowTsForm(false);
        setEditingTsId(null);
    };

    const deleteTimesheet = (id) => {
        if (!window.confirm(tx("Supprimer cette feuille de temps ?"))) return;
        setTimesheets((list) => list.filter((t) => t.id !== id));
        setShowTsForm(false);
        setEditingTsId(null);
    };

    // Filter timesheets
    const filteredTimesheets = useMemo(() => {
        return timesheets.filter((t) => {
            if (filterEmp && t.employeeId !== filterEmp) return false;
            if (filterProject && t.projectKey !== filterProject) return false;
            if (filterMonth && !(t.date || "").startsWith(filterMonth)) return false;
            return true;
        }).sort((a, b) => (b.date || "").localeCompare(a.date || ""));
    }, [timesheets, filterEmp, filterProject, filterMonth]);

    // KPIs
    const monthIso = todayIso().slice(0, 7);
    const kpis = useMemo(() => {
        let totalHoursAll = 0, totalCostAll = 0;
        let monthHours = 0, monthCost = 0;
        let filteredHours = 0, filteredCost = 0;
        timesheets.forEach((t) => {
            const h = Number(t.hours) || 0;
            const c = Number(t.cost) || 0;
            totalHoursAll += h; totalCostAll += c;
            if ((t.date || "").startsWith(monthIso)) { monthHours += h; monthCost += c; }
        });
        filteredTimesheets.forEach((t) => { filteredHours += Number(t.hours) || 0; filteredCost += Number(t.cost) || 0; });
        return { totalHoursAll, totalCostAll, monthHours, monthCost, filteredHours, filteredCost };
    }, [timesheets, filteredTimesheets, monthIso]);

    // By-project aggregation
    const byProject = useMemo(() => {
        const groups = new Map();
        filteredTimesheets.forEach((t) => {
            const key = t.projectKey || "__none__";
            const label = projectMap.get(t.projectKey)?.label || tx("(aucun projet)");
            if (!groups.has(key)) groups.set(key, { key, label, hours: 0, cost: 0, entries: 0 });
            const g = groups.get(key);
            g.hours += Number(t.hours) || 0;
            g.cost += Number(t.cost) || 0;
            g.entries += 1;
        });
        return Array.from(groups.values()).sort((a, b) => b.cost - a.cost);
    }, [filteredTimesheets, projectMap, tx]);

    // By-employee aggregation
    const byEmployee = useMemo(() => {
        const groups = new Map();
        filteredTimesheets.forEach((t) => {
            const key = t.employeeId || "__none__";
            const emp = employeeMap.get(t.employeeId);
            const label = emp?.name || tx("(employé supprimé)");
            if (!groups.has(key)) groups.set(key, { key, label, role: emp?.role, hours: 0, cost: 0, entries: 0 });
            const g = groups.get(key);
            g.hours += Number(t.hours) || 0;
            g.cost += Number(t.cost) || 0;
            g.entries += 1;
        });
        return Array.from(groups.values()).sort((a, b) => b.cost - a.cost);
    }, [filteredTimesheets, employeeMap, tx]);

    const startNewTs = () => {
        if (employees.filter((e) => e.active !== false).length === 0) {
            window.alert(tx("Ajoute au moins un employé actif avant de saisir une feuille de temps."));
            setView("employees");
            return;
        }
        setEditingTsId(null);
        setShowTsForm(true);
    };

    const editingTs = editingTsId ? timesheets.find((t) => t.id === editingTsId) : null;
    const editingEmp = editingEmpId ? employees.find((e) => e.id === editingEmpId) : null;

    return (
        <section className="editor-section lab-section">
            <header className="lab-header">
                <div>
                    <h2 className="lab-title">⚒️ {tx("Main-d'œuvre interne")}</h2>
                    <p className="lab-subtitle">{tx("Suivi des heures et coût réel de la main-d'œuvre par projet — interne uniquement.")}</p>
                </div>
                <AideButton onClick={() => setIsAideOpen(true)} language={language} />
            </header>

            <div className="lab-kpis">
                <div className="lab-kpi"><span>{tx("Heures ce mois")}</span><strong>{fmtHours(kpis.monthHours)}</strong></div>
                <div className="lab-kpi"><span>{tx("Coût ce mois")}</span><strong>{fmtMoney(kpis.monthCost)}</strong></div>
                <div className="lab-kpi"><span>{tx("Heures filtrées")}</span><strong>{fmtHours(kpis.filteredHours)}</strong></div>
                <div className="lab-kpi"><span>{tx("Coût filtré")}</span><strong>{fmtMoney(kpis.filteredCost)}</strong></div>
                <div className="lab-kpi lab-kpi--accent"><span>{tx("Employés actifs")}</span><strong>{employees.filter((e) => e.active !== false).length}</strong></div>
            </div>

            <div className="lab-tabs">
                <button className={`lab-tab ${view === "timesheets" ? "lab-tab--active" : ""}`} onClick={() => setView("timesheets")}>📋 {tx("Feuilles de temps")}</button>
                <button className={`lab-tab ${view === "by-project" ? "lab-tab--active" : ""}`} onClick={() => setView("by-project")}>🏗️ {tx("Par projet")}</button>
                <button className={`lab-tab ${view === "by-employee" ? "lab-tab--active" : ""}`} onClick={() => setView("by-employee")}>👤 {tx("Par employé")}</button>
                <button className={`lab-tab ${view === "employees" ? "lab-tab--active" : ""}`} onClick={() => setView("employees")}>⚒️ {tx("Employés")}</button>
                <div className="lab-tabs-spacer" />
                {view === "employees" ? (
                    <button className="lab-btn lab-btn--primary" onClick={() => { setEditingEmpId(null); setShowEmpForm(true); }}>+ {tx("Nouvel employé")}</button>
                ) : (
                    <button className="lab-btn lab-btn--primary" onClick={startNewTs}>+ {tx("Nouvelle feuille")}</button>
                )}
            </div>

            {view !== "employees" && (
                <div className="lab-filters">
                    <select className="lab-input lab-filter" value={filterEmp} onChange={(e) => setFilterEmp(e.target.value)}>
                        <option value="">{tx("Tous les employés")}</option>
                        {employees.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}
                    </select>
                    <select className="lab-input lab-filter" value={filterProject} onChange={(e) => setFilterProject(e.target.value)}>
                        <option value="">{tx("Tous les projets")}</option>
                        {projects.map((p) => <option key={p.key} value={p.key}>{p.label}</option>)}
                    </select>
                    <input type="month" className="lab-input lab-filter" value={filterMonth} onChange={(e) => setFilterMonth(e.target.value)} />
                    {(filterEmp || filterProject || filterMonth) && (
                        <button className="lab-btn lab-btn--ghost" onClick={() => { setFilterEmp(""); setFilterProject(""); setFilterMonth(""); }}>✕ {tx("Réinitialiser")}</button>
                    )}
                </div>
            )}

            {/* TIMESHEETS LIST */}
            {view === "timesheets" && (
                <div className="lab-list">
                    {filteredTimesheets.length === 0 ? (
                        <div className="lab-empty">
                            <p>{timesheets.length === 0 ? tx("Aucune feuille de temps. Commence par ajouter un employé puis saisis une feuille.") : tx("Aucun résultat avec ces filtres.")}</p>
                        </div>
                    ) : (
                        <table className="lab-table">
                            <thead>
                                <tr>
                                    <th>{tx("Date")}</th>
                                    <th>{tx("Employé")}</th>
                                    <th>{tx("Projet")}</th>
                                    <th>{tx("Horaire")}</th>
                                    <th className="lab-th-num">{tx("Heures")}</th>
                                    <th className="lab-th-num">{tx("Coût")}</th>
                                    <th></th>
                                </tr>
                            </thead>
                            <tbody>
                                {filteredTimesheets.map((t) => {
                                    const emp = employeeMap.get(t.employeeId);
                                    const proj = projectMap.get(t.projectKey);
                                    return (
                                        <tr key={t.id} onClick={() => { setEditingTsId(t.id); setShowTsForm(true); }} className="lab-row-click">
                                            <td>{fmtDate(t.date, language)}</td>
                                            <td><strong>{emp?.name || "—"}</strong>{emp?.role && <span className="lab-role-tag">{getRoleConfig(emp.role).icon}</span>}</td>
                                            <td>{proj?.label || <span className="lab-muted">—</span>}</td>
                                            <td className="lab-muted-sm">{t.startTime}–{t.endTime} {t.breakMin > 0 && `(−${t.breakMin}m)`}</td>
                                            <td className="lab-td-num">{fmtHours(t.hours)}</td>
                                            <td className="lab-td-num"><strong>{fmtMoney(t.cost)}</strong></td>
                                            <td className="lab-td-action">›</td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    )}
                </div>
            )}

            {/* BY-PROJECT */}
            {view === "by-project" && (
                <div className="lab-cards">
                    {byProject.length === 0 ? (
                        <div className="lab-empty"><p>{tx("Aucune donnée pour cette période.")}</p></div>
                    ) : byProject.map((p) => {
                        const max = byProject[0]?.cost || 1;
                        return (
                            <div key={p.key} className="lab-card">
                                <div className="lab-card-head">
                                    <h3>{p.label}</h3>
                                    <span className="lab-card-meta">{p.entries} {tx("entrées")}</span>
                                </div>
                                <div className="lab-card-bar">
                                    <div className="lab-card-bar-fill" style={{ width: `${(p.cost / max) * 100}%` }} />
                                </div>
                                <div className="lab-card-stats">
                                    <div><span>{tx("Heures")}</span><strong>{fmtHours(p.hours)}</strong></div>
                                    <div><span>{tx("Coût total")}</span><strong>{fmtMoney(p.cost)}</strong></div>
                                    <div><span>{tx("Coût moyen/h")}</span><strong>{fmtMoney(p.hours > 0 ? p.cost / p.hours : 0)}</strong></div>
                                </div>
                            </div>
                        );
                    })}
                </div>
            )}

            {/* BY-EMPLOYEE */}
            {view === "by-employee" && (
                <div className="lab-cards">
                    {byEmployee.length === 0 ? (
                        <div className="lab-empty"><p>{tx("Aucune donnée pour cette période.")}</p></div>
                    ) : byEmployee.map((e) => {
                        const max = byEmployee[0]?.cost || 1;
                        const r = e.role ? getRoleConfig(e.role) : null;
                        return (
                            <div key={e.key} className="lab-card">
                                <div className="lab-card-head">
                                    <h3>{r?.icon} {e.label}</h3>
                                    <span className="lab-card-meta">{r ? tx(r.label) : ""} · {e.entries} {tx("entrées")}</span>
                                </div>
                                <div className="lab-card-bar">
                                    <div className="lab-card-bar-fill" style={{ width: `${(e.cost / max) * 100}%` }} />
                                </div>
                                <div className="lab-card-stats">
                                    <div><span>{tx("Heures")}</span><strong>{fmtHours(e.hours)}</strong></div>
                                    <div><span>{tx("Coût total")}</span><strong>{fmtMoney(e.cost)}</strong></div>
                                    <div><span>{tx("Coût moyen/h")}</span><strong>{fmtMoney(e.hours > 0 ? e.cost / e.hours : 0)}</strong></div>
                                </div>
                            </div>
                        );
                    })}
                </div>
            )}

            {/* EMPLOYEES LIST */}
            {view === "employees" && (
                <div className="lab-list">
                    {employees.length === 0 ? (
                        <div className="lab-empty"><p>{tx("Aucun employé. Clique sur « Nouvel employé » pour commencer.")}</p></div>
                    ) : (
                        <table className="lab-table">
                            <thead>
                                <tr>
                                    <th>{tx("Nom")}</th>
                                    <th>{tx("Rôle")}</th>
                                    <th className="lab-th-num">{tx("Taux")}</th>
                                    <th className="lab-th-num">{tx("Coût chargé")}</th>
                                    <th>{tx("Statut")}</th>
                                    <th></th>
                                </tr>
                            </thead>
                            <tbody>
                                {employees.map((e) => {
                                    const r = getRoleConfig(e.role);
                                    return (
                                        <tr key={e.id} onClick={() => { setEditingEmpId(e.id); setShowEmpForm(true); }} className="lab-row-click">
                                            <td><strong>{e.name}</strong></td>
                                            <td>{r.icon} {tx(r.label)}</td>
                                            <td className="lab-td-num">{fmtMoney(e.hourlyRate)}/h</td>
                                            <td className="lab-td-num">{fmtMoney((Number(e.hourlyRate) || 0) * (Number(e.chargesMultiplier) || 1))}/h</td>
                                            <td>{e.active !== false ? <span className="lab-badge-ok">● {tx("Actif")}</span> : <span className="lab-badge-off">○ {tx("Inactif")}</span>}</td>
                                            <td className="lab-td-action">›</td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    )}
                </div>
            )}

            {/* TIMESHEET MODAL */}
            {showTsForm && (
                <div className="lab-modal-overlay" onClick={() => { setShowTsForm(false); setEditingTsId(null); }}>
                    <div className="lab-modal" onClick={(e) => e.stopPropagation()}>
                        <TimesheetForm
                            initial={editingTs}
                            employees={employees}
                            projects={projects}
                            onSave={saveTimesheet}
                            onCancel={() => { setShowTsForm(false); setEditingTsId(null); }}
                            onDelete={deleteTimesheet}
                            language={language}
                        />
                    </div>
                </div>
            )}

            {/* EMPLOYEE MODAL */}
            {showEmpForm && (
                <div className="lab-modal-overlay" onClick={() => { setShowEmpForm(false); setEditingEmpId(null); }}>
                    <div className="lab-modal" onClick={(e) => e.stopPropagation()}>
                        <EmployeeForm
                            initial={editingEmp}
                            onSave={saveEmployee}
                            onCancel={() => { setShowEmpForm(false); setEditingEmpId(null); }}
                            onDelete={deleteEmployee}
                            language={language}
                        />
                    </div>
                </div>
            )}

            <WorkspaceAide workspaceId="labor" language={language} isOpen={isAideOpen} onClose={() => setIsAideOpen(false)} />
        </section>
    );
});

export default LaborSection;
