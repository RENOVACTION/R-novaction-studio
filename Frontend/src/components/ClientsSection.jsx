import { memo, useCallback, useEffect, useMemo, useState } from "react";
import { translateUiLabel } from "../i18n.js";
import WorkspaceAide, { AideButton } from "./WorkspaceAide.jsx";

// ─── Constants ──────────────────────────────────────────────────────
const STORAGE_KEY_CLIENTS = "reno-clients";
const STORAGE_KEY_INVOICES = "reno-invoices";

// ─── Storage helpers ─────────────────────────────────────────────────
function loadClients() {
    try {
        const raw = localStorage.getItem(STORAGE_KEY_CLIENTS);
        return raw ? JSON.parse(raw) : [];
    } catch { return []; }
}

function saveClients(clients) {
    try { localStorage.setItem(STORAGE_KEY_CLIENTS, JSON.stringify(clients)); } catch { /* ignore */ }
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

function uid() {
    return `cli_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

function isValidUrl(value) {
    if (!value) return true; // empty is OK
    try { new URL(value); return true; } catch { return false; }
}

// Compute total invoiced for a given client (matching by name)
function computeClientStats(invoices, clientName) {
    if (!clientName) return { count: 0, total: 0, paid: 0 };
    const TPS = 0.05, TVQ = 0.09975;
    const lc = clientName.toLowerCase().trim();
    const matched = invoices.filter((inv) => (inv.clientName || "").toLowerCase().trim() === lc);
    let total = 0, paid = 0;
    for (const inv of matched) {
        const sub = [...(inv.lines?.labor || []), ...(inv.lines?.material || []), ...(inv.lines?.misc || [])]
            .reduce((s, l) => s + Math.round((Number(l.qty) || 0) * (Number(l.unitPrice) || 0)), 0);
        const taxes = inv.taxesIncluded ? Math.round(sub * (TPS + TVQ)) : 0;
        const grand = sub + taxes;
        total += grand;
        const payments = (inv.payments || []).reduce((s, p) => s + (Number(p.amount) || 0), 0);
        paid += Math.min(payments, grand);
    }
    return { count: matched.length, total, paid };
}

// ─── ClientForm ───────────────────────────────────────────────────────
const ClientForm = memo(function ClientForm({ initial, onSave, onCancel, language }) {
    const tx = (l) => translateUiLabel(language, l);
    const [draft, setDraft] = useState(() => ({
        name: initial?.name || "",
        email: initial?.email || "",
        phone: initial?.phone || "",
        address: initial?.address || "",
        city: initial?.city || "",
        postal: initial?.postal || "",
        dropboxUrl: initial?.dropboxUrl || "",
        notes: initial?.notes || "",
        tags: initial?.tags || ""
    }));
    const [error, setError] = useState("");

    const update = (field, value) => setDraft((d) => ({ ...d, [field]: value }));

    const handleSubmit = (e) => {
        e.preventDefault();
        const name = draft.name.trim();
        if (!name) { setError(tx("Le nom du client est requis.")); return; }
        if (draft.dropboxUrl && !isValidUrl(draft.dropboxUrl.trim())) {
            setError(tx("Le lien Dropbox n'est pas une URL valide."));
            return;
        }
        setError("");
        onSave({ ...draft, name, dropboxUrl: draft.dropboxUrl.trim() });
    };

    return (
        <form className="cli-form" onSubmit={handleSubmit}>
            <div className="cli-form-grid">
                <label className="cli-form-field cli-form-field--full">
                    <span className="cli-form-label">{tx("Nom du client")} *</span>
                    <input
                        className="cli-form-input"
                        type="text"
                        value={draft.name}
                        onChange={(e) => update("name", e.target.value)}
                        placeholder={tx("Ex. Jean Tremblay ou Construction ABC inc.")}
                        autoFocus
                    />
                </label>

                <label className="cli-form-field">
                    <span className="cli-form-label">{tx("Téléphone")}</span>
                    <input
                        className="cli-form-input"
                        type="tel"
                        value={draft.phone}
                        onChange={(e) => update("phone", e.target.value)}
                        placeholder="514-555-1234"
                    />
                </label>

                <label className="cli-form-field">
                    <span className="cli-form-label">{tx("Courriel")}</span>
                    <input
                        className="cli-form-input"
                        type="email"
                        value={draft.email}
                        onChange={(e) => update("email", e.target.value)}
                        placeholder="client@example.com"
                    />
                </label>

                <label className="cli-form-field cli-form-field--full">
                    <span className="cli-form-label">{tx("Adresse")}</span>
                    <input
                        className="cli-form-input"
                        type="text"
                        value={draft.address}
                        onChange={(e) => update("address", e.target.value)}
                        placeholder="123 rue Principale"
                    />
                </label>

                <label className="cli-form-field">
                    <span className="cli-form-label">{tx("Ville")}</span>
                    <input
                        className="cli-form-input"
                        type="text"
                        value={draft.city}
                        onChange={(e) => update("city", e.target.value)}
                        placeholder="Montréal"
                    />
                </label>

                <label className="cli-form-field">
                    <span className="cli-form-label">{tx("Code postal")}</span>
                    <input
                        className="cli-form-input"
                        type="text"
                        value={draft.postal}
                        onChange={(e) => update("postal", e.target.value)}
                        placeholder="H1A 1A1"
                    />
                </label>

                <label className="cli-form-field cli-form-field--full">
                    <span className="cli-form-label">{tx("Lien Dropbox (photos & factures matériaux)")}</span>
                    <input
                        className="cli-form-input"
                        type="url"
                        value={draft.dropboxUrl}
                        onChange={(e) => update("dropboxUrl", e.target.value)}
                        placeholder="https://www.dropbox.com/scl/fo/..."
                    />
                </label>

                <label className="cli-form-field cli-form-field--full">
                    <span className="cli-form-label">{tx("Étiquettes (séparées par des virgules)")}</span>
                    <input
                        className="cli-form-input"
                        type="text"
                        value={draft.tags}
                        onChange={(e) => update("tags", e.target.value)}
                        placeholder={tx("résidentiel, fidèle, recommandation")}
                    />
                </label>

                <label className="cli-form-field cli-form-field--full">
                    <span className="cli-form-label">{tx("Notes internes")}</span>
                    <textarea
                        className="cli-form-input cli-form-textarea"
                        value={draft.notes}
                        onChange={(e) => update("notes", e.target.value)}
                        rows={4}
                        placeholder={tx("Préférences du client, contexte du projet, points à retenir…")}
                    />
                </label>
            </div>

            {error && <div className="cli-form-error">{error}</div>}

            <div className="cli-form-actions">
                <button type="button" className="sub-toolbar-btn" onClick={onCancel}>
                    {tx("Annuler")}
                </button>
                <button type="submit" className="sub-toolbar-btn sub-toolbar-btn--primary">
                    {initial ? tx("Mettre à jour") : tx("Créer le client")}
                </button>
            </div>
        </form>
    );
});

// ─── ClientCard ───────────────────────────────────────────────────────
const ClientCard = memo(function ClientCard({ client, stats, onOpen, onEdit, onDelete, language }) {
    const tx = (l) => translateUiLabel(language, l);
    const initials = (client.name || "?").split(/\s+/).slice(0, 2).map((w) => w[0]).join("").toUpperCase();
    const tagList = (client.tags || "").split(",").map((t) => t.trim()).filter(Boolean);

    return (
        <div className="cli-card" onClick={onOpen} role="button" tabIndex={0}
             onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") onOpen(); }}>
            <div className="cli-card-header">
                <div className="cli-card-avatar">{initials}</div>
                <div className="cli-card-id">
                    <span className="cli-card-name">{client.name}</span>
                    <span className="cli-card-meta">
                        {client.city || tx("—")}
                        {client.phone ? ` · ${client.phone}` : ""}
                    </span>
                </div>
                <div className="cli-card-actions" onClick={(e) => e.stopPropagation()}>
                    <button className="cli-icon-btn" onClick={onEdit} title={tx("Modifier")}>✎</button>
                    <button className="cli-icon-btn cli-icon-btn--danger" onClick={onDelete} title={tx("Supprimer")}>🗑</button>
                </div>
            </div>

            <div className="cli-card-stats">
                <div className="cli-stat">
                    <span className="cli-stat-value">{stats.count}</span>
                    <span className="cli-stat-label">{tx("facture(s)")}</span>
                </div>
                <div className="cli-stat">
                    <span className="cli-stat-value">{formatCAD(stats.total)}</span>
                    <span className="cli-stat-label">{tx("facturé")}</span>
                </div>
                <div className="cli-stat">
                    <span className="cli-stat-value">{formatCAD(stats.paid)}</span>
                    <span className="cli-stat-label">{tx("encaissé")}</span>
                </div>
            </div>

            {tagList.length > 0 && (
                <div className="cli-card-tags">
                    {tagList.map((t) => <span key={t} className="cli-tag">{t}</span>)}
                </div>
            )}

            <div className="cli-card-footer">
                {client.email && <a className="cli-link" href={`mailto:${client.email}`} onClick={(e) => e.stopPropagation()}>✉ {client.email}</a>}
                {client.dropboxUrl && (
                    <a className="cli-link cli-link--dropbox" href={client.dropboxUrl} target="_blank" rel="noopener noreferrer" onClick={(e) => e.stopPropagation()}>
                        📦 {tx("Dropbox")}
                    </a>
                )}
            </div>
        </div>
    );
});

// ─── ClientDetail (panneau latéral) ───────────────────────────────────
const ClientDetail = memo(function ClientDetail({ client, stats, invoices, onClose, onEdit, language }) {
    const tx = (l) => translateUiLabel(language, l);
    const lc = (client.name || "").toLowerCase().trim();
    const matched = invoices.filter((inv) => (inv.clientName || "").toLowerCase().trim() === lc);

    return (
        <aside className="cli-detail" onClick={(e) => e.stopPropagation()}>
            <div className="cli-detail-head">
                <h3 className="cli-detail-name">{client.name}</h3>
                <div className="cli-detail-actions">
                    <button className="sub-toolbar-btn" onClick={onEdit}>{tx("Modifier")}</button>
                    <button className="cli-icon-btn" onClick={onClose} title={tx("Fermer")}>✕</button>
                </div>
            </div>

            <div className="cli-detail-section">
                <span className="cli-detail-eyebrow">{tx("Coordonnées")}</span>
                <dl className="cli-detail-grid">
                    {client.phone && <><dt>{tx("Téléphone")}</dt><dd><a href={`tel:${client.phone}`}>{client.phone}</a></dd></>}
                    {client.email && <><dt>{tx("Courriel")}</dt><dd><a href={`mailto:${client.email}`}>{client.email}</a></dd></>}
                    {client.address && <><dt>{tx("Adresse")}</dt><dd>{client.address}{client.city ? `, ${client.city}` : ""}{client.postal ? ` ${client.postal}` : ""}</dd></>}
                </dl>
            </div>

            {client.dropboxUrl && (
                <div className="cli-detail-section">
                    <span className="cli-detail-eyebrow">{tx("Dossier Dropbox")}</span>
                    <a className="cli-dropbox-card" href={client.dropboxUrl} target="_blank" rel="noopener noreferrer">
                        <span className="cli-dropbox-icon">📦</span>
                        <span className="cli-dropbox-text">
                            <strong>{tx("Ouvrir le dossier Dropbox")}</strong>
                            <small>{tx("Photos de projet et factures de matériaux")}</small>
                        </span>
                        <span className="cli-dropbox-arrow">↗</span>
                    </a>
                </div>
            )}

            <div className="cli-detail-section">
                <span className="cli-detail-eyebrow">{tx("Statistiques")}</span>
                <div className="cli-detail-stats">
                    <div className="cli-detail-stat">
                        <span className="cli-detail-stat-value">{stats.count}</span>
                        <span className="cli-detail-stat-label">{tx("Factures")}</span>
                    </div>
                    <div className="cli-detail-stat">
                        <span className="cli-detail-stat-value">{formatCAD(stats.total)}</span>
                        <span className="cli-detail-stat-label">{tx("Facturé")}</span>
                    </div>
                    <div className="cli-detail-stat">
                        <span className="cli-detail-stat-value">{formatCAD(stats.paid)}</span>
                        <span className="cli-detail-stat-label">{tx("Encaissé")}</span>
                    </div>
                    <div className="cli-detail-stat">
                        <span className="cli-detail-stat-value">{formatCAD(Math.max(0, stats.total - stats.paid))}</span>
                        <span className="cli-detail-stat-label">{tx("Solde")}</span>
                    </div>
                </div>
            </div>

            {matched.length > 0 && (
                <div className="cli-detail-section">
                    <span className="cli-detail-eyebrow">{tx("Factures liées")}</span>
                    <ul className="cli-detail-invoices">
                        {matched.map((inv) => (
                            <li key={inv.id || inv.number} className="cli-detail-invoice">
                                <span className="cli-detail-invoice-num">№ {inv.number || "—"}</span>
                                <span className="cli-detail-invoice-desc">{inv.projectDescription || tx("Facture")}</span>
                            </li>
                        ))}
                    </ul>
                </div>
            )}

            {client.notes && (
                <div className="cli-detail-section">
                    <span className="cli-detail-eyebrow">{tx("Notes")}</span>
                    <p className="cli-detail-notes">{client.notes}</p>
                </div>
            )}
        </aside>
    );
});

// ─── Main Component ───────────────────────────────────────────────────
function ClientsSection({ language }) {
    const tx = useCallback((l) => translateUiLabel(language, l), [language]);

    const [clients, setClients] = useState(() => loadClients());
    const [invoices] = useState(() => loadInvoices());
    const [searchQuery, setSearchQuery] = useState("");
    const [sortBy, setSortBy] = useState("name"); // name | recent | revenue
    const [editingClient, setEditingClient] = useState(null); // null | "new" | client object
    const [selectedId, setSelectedId] = useState(null);
    const [isAideOpen, setIsAideOpen] = useState(false);

    // Persist clients on change
    useEffect(() => { saveClients(clients); }, [clients]);

    // Auto-import clients from invoices that don't yet exist
    useEffect(() => {
        if (clients.length > 0) return; // only on initial empty state
        const fromInvoices = new Map();
        for (const inv of invoices) {
            const name = (inv.clientName || "").trim();
            if (!name) continue;
            const key = name.toLowerCase();
            if (!fromInvoices.has(key)) {
                fromInvoices.set(key, {
                    id: uid(),
                    name,
                    email: inv.clientEmail || "",
                    phone: inv.clientPhone || "",
                    address: inv.clientAddress || "",
                    city: "",
                    postal: "",
                    dropboxUrl: "",
                    notes: tx("Importé automatiquement depuis vos factures."),
                    tags: "",
                    createdAt: new Date().toISOString(),
                    updatedAt: new Date().toISOString()
                });
            }
        }
        if (fromInvoices.size > 0) {
            setClients(Array.from(fromInvoices.values()));
        }
    }, [clients.length, invoices, tx]);

    // Compute stats per client
    const clientsWithStats = useMemo(() => {
        return clients.map((c) => ({ ...c, stats: computeClientStats(invoices, c.name) }));
    }, [clients, invoices]);

    // Filter + sort
    const visibleClients = useMemo(() => {
        const q = searchQuery.toLowerCase().trim();
        let list = clientsWithStats;
        if (q) {
            list = list.filter((c) =>
                c.name.toLowerCase().includes(q)
                || (c.email || "").toLowerCase().includes(q)
                || (c.phone || "").toLowerCase().includes(q)
                || (c.city || "").toLowerCase().includes(q)
                || (c.tags || "").toLowerCase().includes(q)
            );
        }
        list = [...list];
        if (sortBy === "name") list.sort((a, b) => a.name.localeCompare(b.name, "fr"));
        else if (sortBy === "recent") list.sort((a, b) => (b.updatedAt || "").localeCompare(a.updatedAt || ""));
        else if (sortBy === "revenue") list.sort((a, b) => b.stats.total - a.stats.total);
        return list;
    }, [clientsWithStats, searchQuery, sortBy]);

    // Aggregate stats for header
    const totals = useMemo(() => {
        const billed = clientsWithStats.reduce((s, c) => s + c.stats.total, 0);
        const paid = clientsWithStats.reduce((s, c) => s + c.stats.paid, 0);
        return { count: clients.length, billed, paid };
    }, [clientsWithStats, clients.length]);

    // ── handlers ───────────────────────────────────────────────────
    const handleSave = useCallback((draft) => {
        const now = new Date().toISOString();
        if (editingClient && editingClient !== "new") {
            setClients((prev) => prev.map((c) => c.id === editingClient.id ? { ...c, ...draft, updatedAt: now } : c));
        } else {
            const newClient = { id: uid(), ...draft, createdAt: now, updatedAt: now };
            setClients((prev) => [newClient, ...prev]);
        }
        setEditingClient(null);
    }, [editingClient]);

    const handleDelete = useCallback((client) => {
        if (!window.confirm(tx(`Supprimer le client « ${client.name} » ? Cette action ne supprime pas les factures liées.`))) return;
        setClients((prev) => prev.filter((c) => c.id !== client.id));
        if (selectedId === client.id) setSelectedId(null);
    }, [selectedId, tx]);

    const selectedClient = useMemo(
        () => clientsWithStats.find((c) => c.id === selectedId) || null,
        [clientsWithStats, selectedId]
    );

    return (
        <section className="submission-section cli-section">
            {/* ── Header ─────────────────────────────────────────── */}
            <div className="submission-toolbar cli-toolbar no-print">
                <div className="sub-toolbar-left">
                    <div className="cli-title-block">
                        <span className="lux-eyebrow">{tx("Base de données")}</span>
                        <span className="proj-page-title">{tx("Clients")}</span>
                        <span className="dash-title-sub">
                            {`${totals.count} ${tx("client(s)")} · ${formatCAD(totals.billed)} ${tx("facturé au total")}`}
                        </span>
                    </div>
                </div>
                <div className="sub-toolbar-right">
                    <input
                        className="proj-search-input"
                        type="search"
                        placeholder={tx("Rechercher (nom, courriel, ville, tag)…")}
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                    />
                    <select className="cli-sort-select" value={sortBy} onChange={(e) => setSortBy(e.target.value)} title={tx("Trier")}>
                        <option value="name">{tx("Tri : Nom")}</option>
                        <option value="recent">{tx("Tri : Récents")}</option>
                        <option value="revenue">{tx("Tri : Facturé")}</option>
                    </select>
                    <button
                        type="button"
                        className="sub-toolbar-btn sub-toolbar-btn--primary"
                        onClick={() => setEditingClient("new")}
                    >
                        + {tx("Nouveau client")}
                    </button>
                    <AideButton language={language} onClick={() => setIsAideOpen(true)} />
                </div>
            </div>
            <WorkspaceAide workspaceId="clients" language={language} isOpen={isAideOpen} onClose={() => setIsAideOpen(false)} />

            {/* ── Body ─────────────────────────────────────────── */}
            <div className="cli-body">
                {visibleClients.length === 0 ? (
                    <div className="inv-empty-state">
                        <h3>{searchQuery ? tx("Aucun résultat") : tx("Votre base clients est vide")}</h3>
                        <p>
                            {searchQuery
                                ? tx("Essayez un autre terme de recherche.")
                                : tx("Ajoutez votre premier client manuellement, ou créez une facture — un client sera importé automatiquement.")}
                        </p>
                        {!searchQuery && (
                            <button
                                type="button"
                                className="sub-toolbar-btn sub-toolbar-btn--primary"
                                onClick={() => setEditingClient("new")}
                                style={{ marginTop: 12 }}
                            >
                                + {tx("Créer un premier client")}
                            </button>
                        )}
                    </div>
                ) : (
                    <div className="cli-grid">
                        {visibleClients.map((client) => (
                            <ClientCard
                                key={client.id}
                                client={client}
                                stats={client.stats}
                                onOpen={() => setSelectedId(client.id)}
                                onEdit={() => setEditingClient(client)}
                                onDelete={() => handleDelete(client)}
                                language={language}
                            />
                        ))}
                    </div>
                )}

                {/* ── Detail panel ───────────────────────────────── */}
                {selectedClient && (
                    <div className="cli-detail-overlay" onClick={() => setSelectedId(null)}>
                        <ClientDetail
                            client={selectedClient}
                            stats={selectedClient.stats}
                            invoices={invoices}
                            onClose={() => setSelectedId(null)}
                            onEdit={() => { setEditingClient(selectedClient); setSelectedId(null); }}
                            language={language}
                        />
                    </div>
                )}

                {/* ── Modal form ─────────────────────────────────── */}
                {editingClient && (
                    <div className="cli-modal-overlay" onClick={() => setEditingClient(null)}>
                        <div className="cli-modal" onClick={(e) => e.stopPropagation()}>
                            <div className="cli-modal-head">
                                <h3 className="cli-modal-title">
                                    {editingClient === "new" ? tx("Nouveau client") : tx("Modifier le client")}
                                </h3>
                                <button className="cli-icon-btn" onClick={() => setEditingClient(null)} title={tx("Fermer")}>✕</button>
                            </div>
                            <ClientForm
                                initial={editingClient === "new" ? null : editingClient}
                                onSave={handleSave}
                                onCancel={() => setEditingClient(null)}
                                language={language}
                            />
                        </div>
                    </div>
                )}
            </div>
        </section>
    );
}

export default memo(ClientsSection);
