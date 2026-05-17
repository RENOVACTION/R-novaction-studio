import { memo, useCallback, useEffect, useMemo, useState } from "react";
import { translateUiLabel } from "../i18n.js";
import WorkspaceAide, { AideButton } from "./WorkspaceAide.jsx";

// ─── Constants ──────────────────────────────────────────────────────
const STORAGE_KEY_EVENTS = "reno-agenda-events";
const STORAGE_KEY_NOTES = "reno-agenda-notes";
const STORAGE_KEY_CLIENTS = "reno-clients";

const EVENT_TYPES = [
    { id: "rdv-client",    label: "RDV client",       color: "#0ea5e9", icon: "👤" },
    { id: "visite",        label: "Visite chantier",  color: "#f59e0b", icon: "🏗" },
    { id: "echeance",      label: "Échéance",         color: "#dc2626", icon: "⏰" },
    { id: "livraison",     label: "Livraison",        color: "#8b5cf6", icon: "🚚" },
    { id: "paiement",      label: "Jalon paiement",   color: "#16a34a", icon: "💰" },
    { id: "inspection",    label: "Inspection",       color: "#6366f1", icon: "🔍" },
    { id: "autre",         label: "Autre",            color: "#94a3b8", icon: "📌" }
];

// ─── Storage helpers ─────────────────────────────────────────────────
function loadEvents() {
    try {
        const raw = localStorage.getItem(STORAGE_KEY_EVENTS);
        return raw ? JSON.parse(raw) : [];
    } catch { return []; }
}
function saveEvents(events) {
    try { localStorage.setItem(STORAGE_KEY_EVENTS, JSON.stringify(events)); } catch { /* ignore */ }
}
function loadNotes() {
    try {
        const raw = localStorage.getItem(STORAGE_KEY_NOTES);
        return raw ? JSON.parse(raw) : {};
    } catch { return {}; }
}
function saveNotes(notes) {
    try { localStorage.setItem(STORAGE_KEY_NOTES, JSON.stringify(notes)); } catch { /* ignore */ }
}
function loadClients() {
    try {
        const raw = localStorage.getItem(STORAGE_KEY_CLIENTS);
        return raw ? JSON.parse(raw) : [];
    } catch { return []; }
}

function uid() {
    return `evt_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

function getTypeConfig(typeId) {
    return EVENT_TYPES.find((t) => t.id === typeId) || EVENT_TYPES[EVENT_TYPES.length - 1];
}

// ─── Date helpers ───────────────────────────────────────────────────
function isoDay(date) {
    // YYYY-MM-DD locale-safe
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, "0");
    const d = String(date.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
}
function todayIso() { return isoDay(new Date()); }
function startOfMonth(year, month) { return new Date(year, month, 1); }
function endOfMonth(year, month) { return new Date(year, month + 1, 0); }
function daysInMonth(year, month) { return endOfMonth(year, month).getDate(); }
function addDays(date, n) { const d = new Date(date); d.setDate(d.getDate() + n); return d; }
function startOfWeek(date) {
    // Sunday-based grid for the calendar (commonly accepted)
    const d = new Date(date);
    d.setDate(d.getDate() - d.getDay());
    return d;
}

const FR_MONTHS = ["Janvier","Février","Mars","Avril","Mai","Juin","Juillet","Août","Septembre","Octobre","Novembre","Décembre"];
const EN_MONTHS = ["January","February","March","April","May","June","July","August","September","October","November","December"];
const FR_DAYS = ["Dim","Lun","Mar","Mer","Jeu","Ven","Sam"];
const EN_DAYS = ["Sun","Mon","Tue","Wed","Thu","Fri","Sat"];

function formatMonthLabel(date, language) {
    const months = language === "en" ? EN_MONTHS : FR_MONTHS;
    return `${months[date.getMonth()]} ${date.getFullYear()}`;
}
function formatDayLong(date, language) {
    return new Intl.DateTimeFormat(language === "en" ? "en-CA" : "fr-CA", {
        weekday: "long", year: "numeric", month: "long", day: "numeric"
    }).format(date);
}

// ─── EventForm ──────────────────────────────────────────────────────
const EventForm = memo(function EventForm({ initial, defaultDate, clients, onSave, onCancel, onDelete, language }) {
    const tx = (l) => translateUiLabel(language, l);
    const [draft, setDraft] = useState(() => ({
        title: initial?.title || "",
        type: initial?.type || "rdv-client",
        date: initial?.date || defaultDate || todayIso(),
        time: initial?.time || "",
        clientId: initial?.clientId || "",
        location: initial?.location || "",
        notes: initial?.notes || "",
        done: Boolean(initial?.done)
    }));
    const [error, setError] = useState("");
    const update = (f, v) => setDraft((d) => ({ ...d, [f]: v }));

    const submit = (e) => {
        e.preventDefault();
        if (!draft.title.trim()) { setError(tx("Le titre est requis.")); return; }
        if (!draft.date) { setError(tx("La date est requise.")); return; }
        setError("");
        onSave({ ...draft, title: draft.title.trim() });
    };

    return (
        <form className="cli-form" onSubmit={submit}>
            <div className="cli-form-grid">
                <label className="cli-form-field cli-form-field--full">
                    <span className="cli-form-label">{tx("Titre")} *</span>
                    <input className="cli-form-input" type="text" value={draft.title} onChange={(e) => update("title", e.target.value)} autoFocus placeholder={tx("Ex. Rencontre M. Tremblay – métré salle de bain")} />
                </label>

                <label className="cli-form-field">
                    <span className="cli-form-label">{tx("Type")}</span>
                    <select className="cli-form-input" value={draft.type} onChange={(e) => update("type", e.target.value)}>
                        {EVENT_TYPES.map((t) => <option key={t.id} value={t.id}>{t.icon} {tx(t.label)}</option>)}
                    </select>
                </label>

                <label className="cli-form-field">
                    <span className="cli-form-label">{tx("Date")} *</span>
                    <input className="cli-form-input" type="date" value={draft.date} onChange={(e) => update("date", e.target.value)} />
                </label>

                <label className="cli-form-field">
                    <span className="cli-form-label">{tx("Heure")}</span>
                    <input className="cli-form-input" type="time" value={draft.time} onChange={(e) => update("time", e.target.value)} />
                </label>

                <label className="cli-form-field">
                    <span className="cli-form-label">{tx("Client")}</span>
                    <select className="cli-form-input" value={draft.clientId} onChange={(e) => update("clientId", e.target.value)}>
                        <option value="">— {tx("Aucun")} —</option>
                        {clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                    </select>
                </label>

                <label className="cli-form-field cli-form-field--full">
                    <span className="cli-form-label">{tx("Lieu / adresse")}</span>
                    <input className="cli-form-input" type="text" value={draft.location} onChange={(e) => update("location", e.target.value)} placeholder={tx("Adresse du chantier ou lieu de RDV")} />
                </label>

                <label className="cli-form-field cli-form-field--full">
                    <span className="cli-form-label">{tx("Notes")}</span>
                    <textarea className="cli-form-input cli-form-textarea" rows={3} value={draft.notes} onChange={(e) => update("notes", e.target.value)} placeholder={tx("Détails, points à apporter, mesures à prendre…")} />
                </label>

                {initial && (
                    <label className="cli-form-field cli-form-field--full" style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                        <input type="checkbox" checked={draft.done} onChange={(e) => update("done", e.target.checked)} style={{ width: 18, height: 18 }} />
                        <span className="cli-form-label" style={{ marginBottom: 0 }}>{tx("Terminé")}</span>
                    </label>
                )}
            </div>

            {error && <div className="cli-form-error">{error}</div>}

            <div className="cli-form-actions">
                {initial && onDelete && (
                    <button type="button" className="sub-toolbar-btn" style={{ marginRight: "auto", color: "#fca5a5", borderColor: "rgba(220,38,38,0.4)" }} onClick={onDelete}>
                        🗑 {tx("Supprimer")}
                    </button>
                )}
                <button type="button" className="sub-toolbar-btn" onClick={onCancel}>{tx("Annuler")}</button>
                <button type="submit" className="sub-toolbar-btn sub-toolbar-btn--primary">{initial ? tx("Mettre à jour") : tx("Créer")}</button>
            </div>
        </form>
    );
});

// ─── EventChip (item in calendar cell) ────────────────────────────
const EventChip = memo(function EventChip({ event, onClick }) {
    const cfg = getTypeConfig(event.type);
    return (
        <button
            type="button"
            className={`agd-event-chip${event.done ? " agd-event-chip--done" : ""}`}
            onClick={(e) => { e.stopPropagation(); onClick(event); }}
            style={{ "--chip-color": cfg.color }}
            title={`${cfg.icon} ${event.title}${event.time ? " · " + event.time : ""}`}
        >
            {event.time && <span className="agd-event-time">{event.time}</span>}
            <span className="agd-event-title">{event.title}</span>
        </button>
    );
});

// ─── Main ─────────────────────────────────────────────────────────
function AgendaSection({ language }) {
    const tx = useCallback((l) => translateUiLabel(language, l), [language]);

    const [events, setEvents] = useState(() => loadEvents());
    const [notes, setNotes] = useState(() => loadNotes());
    const [clients] = useState(() => loadClients());
    const [view, setView] = useState("month"); // month | week | list
    const [cursor, setCursor] = useState(() => new Date());
    const [editingEvent, setEditingEvent] = useState(null); // null | "new" | event obj
    const [defaultDateForNew, setDefaultDateForNew] = useState(null);
    const [selectedDay, setSelectedDay] = useState(() => todayIso());
    const [filterType, setFilterType] = useState("all");
    const [isAideOpen, setIsAideOpen] = useState(false);
    const [isNoteModalOpen, setIsNoteModalOpen] = useState(false);

    useEffect(() => { saveEvents(events); }, [events]);
    useEffect(() => { saveNotes(notes); }, [notes]);

    // Index events by ISO day
    const eventsByDay = useMemo(() => {
        const map = {};
        for (const ev of events) {
            if (filterType !== "all" && ev.type !== filterType) continue;
            const day = ev.date;
            if (!map[day]) map[day] = [];
            map[day].push(ev);
        }
        // Sort each day by time
        for (const day of Object.keys(map)) {
            map[day].sort((a, b) => (a.time || "99:99").localeCompare(b.time || "99:99"));
        }
        return map;
    }, [events, filterType]);

    // Filter events upcoming (today + future)
    const upcomingEvents = useMemo(() => {
        const t = todayIso();
        return events
            .filter((e) => !e.done && e.date >= t && (filterType === "all" || e.type === filterType))
            .sort((a, b) => (a.date + (a.time || "00:00")).localeCompare(b.date + (b.time || "00:00")));
    }, [events, filterType]);

    const todayEvents = eventsByDay[todayIso()] || [];
    const overdueEvents = useMemo(() => {
        const t = todayIso();
        return events.filter((e) => !e.done && e.date < t).sort((a, b) => b.date.localeCompare(a.date));
    }, [events]);

    const selectedDayEvents = eventsByDay[selectedDay] || [];

    // ── Calendar grid (month view) ────────────────────────────────
    const monthGrid = useMemo(() => {
        const firstOfMonth = startOfMonth(cursor.getFullYear(), cursor.getMonth());
        const gridStart = startOfWeek(firstOfMonth);
        // Show 6 weeks = 42 cells (covers all month layouts)
        const cells = [];
        for (let i = 0; i < 42; i++) {
            const d = addDays(gridStart, i);
            cells.push({
                date: d,
                iso: isoDay(d),
                inCurrentMonth: d.getMonth() === cursor.getMonth()
            });
        }
        return cells;
    }, [cursor]);

    // ── Handlers ──────────────────────────────────────────────────
    const handleSave = useCallback((draft) => {
        const now = new Date().toISOString();
        if (editingEvent && editingEvent !== "new") {
            setEvents((prev) => prev.map((e) => e.id === editingEvent.id ? { ...e, ...draft, updatedAt: now } : e));
        } else {
            const ev = { id: uid(), ...draft, createdAt: now, updatedAt: now };
            setEvents((prev) => [...prev, ev]);
        }
        setEditingEvent(null);
        setDefaultDateForNew(null);
    }, [editingEvent]);

    const handleDelete = useCallback(() => {
        if (!editingEvent || editingEvent === "new") return;
        if (!window.confirm(tx("Supprimer cet événement ?"))) return;
        setEvents((prev) => prev.filter((e) => e.id !== editingEvent.id));
        setEditingEvent(null);
    }, [editingEvent, tx]);

    const toggleDone = useCallback((eventId) => {
        setEvents((prev) => prev.map((e) => e.id === eventId ? { ...e, done: !e.done } : e));
    }, []);

    const goPrev = () => { const d = new Date(cursor); d.setMonth(d.getMonth() - 1); setCursor(d); };
    const goNext = () => { const d = new Date(cursor); d.setMonth(d.getMonth() + 1); setCursor(d); };
    const goToday = () => { setCursor(new Date()); setSelectedDay(todayIso()); };

    const dayLabels = language === "en" ? EN_DAYS : FR_DAYS;

    // Notes for selected day
    const dayNote = notes[selectedDay] || "";
    const updateDayNote = (val) => {
        setNotes((prev) => {
            const next = { ...prev };
            if (val.trim()) next[selectedDay] = val;
            else delete next[selectedDay];
            return next;
        });
    };

    // KPIs
    const kpiToday = todayEvents.length;
    const kpiOverdue = overdueEvents.length;
    const kpiUpcoming = upcomingEvents.length;

    return (
        <section className="submission-section agd-section">
            {/* ── Header ─────────────────────────────────────────── */}
            <div className="submission-toolbar agd-toolbar no-print">
                <div className="sub-toolbar-left">
                    <div className="cli-title-block">
                        <span className="lux-eyebrow">{tx("Organisation")}</span>
                        <span className="proj-page-title">{tx("Agenda")}</span>
                        <span className="dash-title-sub">
                            {`${kpiToday} ${tx("aujourd'hui")} · ${kpiUpcoming} ${tx("à venir")}${kpiOverdue ? ` · ${kpiOverdue} ${tx("en retard")}` : ""}`}
                        </span>
                    </div>
                </div>
                <div className="sub-toolbar-right">
                    <div className="agd-view-switch">
                        <button type="button" className={`agd-view-btn${view === "month" ? " agd-view-btn--active" : ""}`} onClick={() => setView("month")}>{tx("Mois")}</button>
                        <button type="button" className={`agd-view-btn${view === "list" ? " agd-view-btn--active" : ""}`} onClick={() => setView("list")}>{tx("Liste")}</button>
                    </div>
                    <select className="cli-sort-select" value={filterType} onChange={(e) => setFilterType(e.target.value)} title={tx("Filtrer")}>
                        <option value="all">{tx("Tous les types")}</option>
                        {EVENT_TYPES.map((t) => <option key={t.id} value={t.id}>{t.icon} {tx(t.label)}</option>)}
                    </select>
                    <button type="button" className="sub-toolbar-btn sub-toolbar-btn--primary" onClick={() => { setDefaultDateForNew(selectedDay); setEditingEvent("new"); }}>
                        + {tx("Nouvel événement")}
                    </button>
                    <AideButton language={language} onClick={() => setIsAideOpen(true)} />
                </div>
            </div>
            <WorkspaceAide workspaceId="agenda" language={language} isOpen={isAideOpen} onClose={() => setIsAideOpen(false)} />

            {/* ── Body ──────────────────────────────────────────── */}
            <div className="agd-body">
                {/* KPI strip */}
                <div className="agd-kpi-strip">
                    <div className={`agd-kpi-pill agd-kpi-pill--today`}>
                        <span className="agd-kpi-pill-icon">📌</span>
                        <span className="agd-kpi-pill-value">{kpiToday}</span>
                        <span className="agd-kpi-pill-label">{tx("Aujourd'hui")}</span>
                    </div>
                    <div className={`agd-kpi-pill agd-kpi-pill--upcoming`}>
                        <span className="agd-kpi-pill-icon">⏭</span>
                        <span className="agd-kpi-pill-value">{kpiUpcoming}</span>
                        <span className="agd-kpi-pill-label">{tx("À venir")}</span>
                    </div>
                    <div className={`agd-kpi-pill agd-kpi-pill--overdue${kpiOverdue ? " agd-kpi-pill--alert" : ""}`}>
                        <span className="agd-kpi-pill-icon">⚠</span>
                        <span className="agd-kpi-pill-value">{kpiOverdue}</span>
                        <span className="agd-kpi-pill-label">{tx("En retard")}</span>
                    </div>
                </div>

                <div className={`agd-layout agd-layout--${view}`}>
                    {/* ── Calendar / list pane ─────────────────────── */}
                    <div className="agd-pane agd-pane--main">
                        {view === "month" && (
                            <>
                                <div className="agd-cal-head">
                                    <button type="button" className="agd-nav-btn" onClick={goPrev} aria-label={tx("Mois précédent")}>‹</button>
                                    <h3 className="agd-cal-title">{formatMonthLabel(cursor, language)}</h3>
                                    <button type="button" className="agd-nav-btn" onClick={goNext} aria-label={tx("Mois suivant")}>›</button>
                                    <button type="button" className="agd-today-btn" onClick={goToday}>{tx("Aujourd'hui")}</button>
                                </div>

                                <div className="agd-cal-grid">
                                    {dayLabels.map((d) => (
                                        <div key={d} className="agd-cal-dayhead">{d}</div>
                                    ))}
                                    {monthGrid.map((cell) => {
                                        const dayEvents = eventsByDay[cell.iso] || [];
                                        const isToday = cell.iso === todayIso();
                                        const isSelected = cell.iso === selectedDay;
                                        return (
                                            <div
                                                key={cell.iso}
                                                className={`agd-cal-cell${cell.inCurrentMonth ? "" : " agd-cal-cell--out"}${isToday ? " agd-cal-cell--today" : ""}${isSelected ? " agd-cal-cell--selected" : ""}`}
                                                onClick={() => setSelectedDay(cell.iso)}
                                                onDoubleClick={() => { setDefaultDateForNew(cell.iso); setEditingEvent("new"); }}
                                            >
                                                <div className="agd-cal-cell-head">
                                                    <span className="agd-cal-day-num">{cell.date.getDate()}</span>
                                                    {dayEvents.length > 0 && <span className="agd-cal-count">{dayEvents.length}</span>}
                                                </div>
                                                <div className="agd-cal-events">
                                                    {dayEvents.slice(0, 3).map((ev) => (
                                                        <EventChip key={ev.id} event={ev} onClick={(e) => setEditingEvent(e)} />
                                                    ))}
                                                    {dayEvents.length > 3 && (
                                                        <span className="agd-cal-more">+{dayEvents.length - 3}</span>
                                                    )}
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>
                            </>
                        )}

                        {view === "list" && (
                            <div className="agd-list">
                                <h3 className="agd-list-title">{tx("Tous les événements à venir")}</h3>
                                {upcomingEvents.length === 0 ? (
                                    <div className="inv-empty-state">
                                        <h3>{tx("Aucun événement à venir")}</h3>
                                        <p>{tx("Ajoutez un RDV, une visite chantier ou une échéance pour démarrer.")}</p>
                                    </div>
                                ) : (
                                    <ul className="agd-list-items">
                                        {upcomingEvents.map((ev) => {
                                            const cfg = getTypeConfig(ev.type);
                                            const client = clients.find((c) => c.id === ev.clientId);
                                            return (
                                                <li key={ev.id} className="agd-list-item" style={{ "--item-color": cfg.color }} onClick={() => setEditingEvent(ev)}>
                                                    <div className="agd-list-item-date">
                                                        <span className="agd-list-item-day">{new Date(ev.date + "T00:00").getDate()}</span>
                                                        <span className="agd-list-item-month">{(language === "en" ? EN_MONTHS : FR_MONTHS)[new Date(ev.date + "T00:00").getMonth()].slice(0, 3)}</span>
                                                    </div>
                                                    <div className="agd-list-item-body">
                                                        <div className="agd-list-item-title-row">
                                                            <span className="agd-list-item-icon">{cfg.icon}</span>
                                                            <span className="agd-list-item-title">{ev.title}</span>
                                                            {ev.time && <span className="agd-list-item-time">{ev.time}</span>}
                                                        </div>
                                                        <div className="agd-list-item-meta">
                                                            <span className="agd-list-item-type">{tx(cfg.label)}</span>
                                                            {client && <span> · 👤 {client.name}</span>}
                                                            {ev.location && <span> · 📍 {ev.location}</span>}
                                                        </div>
                                                    </div>
                                                    <button type="button" className="agd-list-item-check" onClick={(e) => { e.stopPropagation(); toggleDone(ev.id); }} title={tx("Marquer terminé")}>
                                                        {ev.done ? "✓" : "○"}
                                                    </button>
                                                </li>
                                            );
                                        })}
                                    </ul>
                                )}
                            </div>
                        )}
                    </div>

                    {/* ── Day detail pane ─────────────────────────── */}
                    <aside className="agd-pane agd-pane--day">
                        <div className="agd-day-head">
                            <span className="lux-eyebrow">{tx("Jour sélectionné")}</span>
                            <button
                                type="button"
                                className="agd-day-title agd-day-title--btn"
                                onClick={() => setIsNoteModalOpen(true)}
                                title={tx("Voir la note complète")}
                            >
                                {formatDayLong(new Date(selectedDay + "T00:00"), language)}
                                {dayNote && <span className="agd-day-title-badge" aria-hidden="true">📝</span>}
                            </button>
                        </div>

                        <div className="agd-day-section">
                            <div className="agd-day-section-head">
                                <span className="cli-detail-eyebrow">{tx("Événements")}</span>
                                <button type="button" className="agd-mini-btn" onClick={() => { setDefaultDateForNew(selectedDay); setEditingEvent("new"); }}>+ {tx("Ajouter")}</button>
                            </div>
                            {selectedDayEvents.length === 0 ? (
                                <p className="agd-day-empty">{tx("Aucun événement ce jour-là.")}</p>
                            ) : (
                                <ul className="agd-day-events">
                                    {selectedDayEvents.map((ev) => {
                                        const cfg = getTypeConfig(ev.type);
                                        const client = clients.find((c) => c.id === ev.clientId);
                                        return (
                                            <li key={ev.id} className={`agd-day-event${ev.done ? " agd-day-event--done" : ""}`} style={{ "--ev-color": cfg.color }}>
                                                <button type="button" className="agd-day-event-check" onClick={() => toggleDone(ev.id)}>
                                                    {ev.done ? "✓" : "○"}
                                                </button>
                                                <button type="button" className="agd-day-event-body" onClick={() => setEditingEvent(ev)}>
                                                    <div className="agd-day-event-line">
                                                        {ev.time && <span className="agd-day-event-time">{ev.time}</span>}
                                                        <span className="agd-day-event-icon">{cfg.icon}</span>
                                                        <span className="agd-day-event-title">{ev.title}</span>
                                                    </div>
                                                    {(client || ev.location) && (
                                                        <div className="agd-day-event-meta">
                                                            {client && <span>👤 {client.name}</span>}
                                                            {ev.location && <span>📍 {ev.location}</span>}
                                                        </div>
                                                    )}
                                                </button>
                                            </li>
                                        );
                                    })}
                                </ul>
                            )}
                        </div>

                        <div className="agd-day-section">
                            <div className="agd-day-section-head">
                                <span className="cli-detail-eyebrow">{tx("Notes du jour")}</span>
                                <button type="button" className="agd-mini-btn" onClick={() => setIsNoteModalOpen(true)}>⤢ {tx("Agrandir")}</button>
                            </div>
                            <textarea
                                className="cli-form-input cli-form-textarea agd-day-notes"
                                value={dayNote}
                                onChange={(e) => updateDayNote(e.target.value)}
                                placeholder={tx("Pensées, rappels, choses à ne pas oublier pour ce jour…")}
                                rows={4}
                            />
                            <span className="agd-day-notes-hint">{tx("Sauvegarde automatique · cliquez sur la date pour agrandir")}</span>
                        </div>
                    </aside>
                </div>

                {/* ── Note modal (full day note) ───────────────── */}
                {isNoteModalOpen && (
                    <div className="cli-modal-overlay" onClick={() => setIsNoteModalOpen(false)}>
                        <div className="cli-modal agd-note-modal" onClick={(e) => e.stopPropagation()}>
                            <div className="cli-modal-head">
                                <h3 className="cli-modal-title" style={{ textTransform: "capitalize" }}>
                                    📝 {formatDayLong(new Date(selectedDay + "T00:00"), language)}
                                </h3>
                                <button className="cli-icon-btn" onClick={() => setIsNoteModalOpen(false)} title={tx("Fermer")}>✕</button>
                            </div>
                            <div style={{ padding: "4px 22px 22px" }}>
                                <textarea
                                    className="cli-form-input cli-form-textarea agd-note-modal-textarea"
                                    value={dayNote}
                                    onChange={(e) => updateDayNote(e.target.value)}
                                    placeholder={tx("Pensées, rappels, choses à ne pas oublier pour ce jour…")}
                                    autoFocus
                                />
                                <div style={{ marginTop: 10, display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                                    <span className="agd-day-notes-hint">{tx("Sauvegarde automatique")}</span>
                                    <button type="button" className="sub-toolbar-btn sub-toolbar-btn--primary" onClick={() => setIsNoteModalOpen(false)}>{tx("Fermer")}</button>
                                </div>
                            </div>
                        </div>
                    </div>
                )}

                {/* ── Modal ────────────────────────────────────── */}
                {editingEvent && (
                    <div className="cli-modal-overlay" onClick={() => { setEditingEvent(null); setDefaultDateForNew(null); }}>
                        <div className="cli-modal" onClick={(e) => e.stopPropagation()}>
                            <div className="cli-modal-head">
                                <h3 className="cli-modal-title">
                                    {editingEvent === "new" ? tx("Nouvel événement") : tx("Modifier l'événement")}
                                </h3>
                                <button className="cli-icon-btn" onClick={() => { setEditingEvent(null); setDefaultDateForNew(null); }} title={tx("Fermer")}>✕</button>
                            </div>
                            <EventForm
                                initial={editingEvent === "new" ? null : editingEvent}
                                defaultDate={defaultDateForNew}
                                clients={clients}
                                onSave={handleSave}
                                onCancel={() => { setEditingEvent(null); setDefaultDateForNew(null); }}
                                onDelete={handleDelete}
                                language={language}
                            />
                        </div>
                    </div>
                )}
            </div>
        </section>
    );
}

export default memo(AgendaSection);
