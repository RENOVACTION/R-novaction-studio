import { memo, useCallback, useEffect, useMemo, useReducer, useRef, useState } from "react";
import { translateUiLabel } from "../i18n.js";
import WorkspaceAide, { AideButton } from "./WorkspaceAide.jsx";

// ─── Constants ──────────────────────────────────────────────────────
const TPS_RATE = 0.05;
const TVQ_RATE = 0.09975;
const STORAGE_KEY = "reno-invoices";

const STATUS_CONFIG = {
    brouillon:  { label: "Brouillon",   color: "#6b7280" },
    envoyée:    { label: "Envoyée",     color: "#2563eb" },
    partielle:  { label: "Partielle",   color: "#d97706" },
    payée:      { label: "Payée",       color: "#16a34a" },
    souffrance: { label: "En souffrance", color: "#dc2626" }
};

// ─── Helpers ─────────────────────────────────────────────────────────
function generateInvoiceNumber() {
    const now = new Date();
    const yy = String(now.getFullYear()).slice(2);
    const mm = String(now.getMonth() + 1).padStart(2, "0");
    const dd = String(now.getDate()).padStart(2, "0");
    const rnd = String(Math.floor(Math.random() * 9000) + 1000);
    return `FAC-${yy}${mm}${dd}-${rnd}`;
}

function getTodayString() {
    return new Date().toISOString().slice(0, 10);
}

function getDueDateString() {
    const d = new Date();
    d.setDate(d.getDate() + 30);
    return d.toISOString().slice(0, 10);
}

function formatCAD(value) {
    return new Intl.NumberFormat("fr-CA", { style: "currency", currency: "CAD", maximumFractionDigits: 2 }).format(Number(value) || 0);
}

function lineDiscountPercent(line) {
    const v = Number(line?.discountPercent);
    if (!Number.isFinite(v) || v <= 0) return 0;
    return Math.min(100, Math.max(0, v));
}
function lineGrossTotal(line) {
    return Math.round((Number(line?.qty) || 0) * (Number(line?.unitPrice) || 0));
}
function lineDiscountAmount(line) {
    return Math.round(lineGrossTotal(line) * lineDiscountPercent(line) / 100);
}
function lineTotal(line) {
    return lineGrossTotal(line) - lineDiscountAmount(line);
}
function sectionTotal(lines) {
    return lines.reduce((sum, l) => sum + lineTotal(l), 0);
}
function sectionDiscount(lines) {
    return lines.reduce((sum, l) => sum + lineDiscountAmount(l), 0);
}

// ─── Storage helpers ─────────────────────────────────────────────────
function loadInvoices() {
    try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (!raw) return [];
        return JSON.parse(raw) || [];
    } catch {
        return [];
    }
}

function saveInvoicesStorage(invoices) {
    try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(invoices));
        /* Same-tab notification: the browser's `storage` event only fires
           in OTHER tabs, so any panel in this tab (Dashboard, Projets,
           etc.) must listen for this custom event to refresh after a
           save. Without it the dashboard never reflects new factures
           until the user reloads or focuses another window. */
        try { window.dispatchEvent(new CustomEvent("reno-invoices-updated")); } catch { /* ignore */ }
    } catch {
        /* ignore */
    }
}

function loadSavedClients() {
    const seen = new Map();
    // CRM clients (reno-clients) — primary source
    try {
        const raw = localStorage.getItem("reno-clients");
        if (raw) {
            const parsed = JSON.parse(raw);
            if (Array.isArray(parsed)) {
                parsed.forEach((c) => {
                    const name = String(c?.name || "").trim();
                    if (!name) return;
                    const key = name.toLowerCase();
                    if (seen.has(key)) return;
                    seen.set(key, {
                        id: String(c?.id || `crm-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`),
                        name,
                        address: String(c?.address || "").trim(),
                        city: String(c?.city || "").trim(),
                        postalCode: String(c?.postalCode || "").trim(),
                        phone: String(c?.phone || "").trim(),
                        email: String(c?.email || "").trim()
                    });
                });
            }
        }
    } catch { /* ignore */ }
    // Submission directory (desiagn-client-directory) — merged
    try {
        const raw2 = localStorage.getItem("desiagn-client-directory");
        if (raw2) {
            const parsed2 = JSON.parse(raw2);
            if (Array.isArray(parsed2)) {
                parsed2.forEach((c) => {
                    const name = String(c?.name || "").trim();
                    if (!name) return;
                    const key = name.toLowerCase();
                    if (seen.has(key)) {
                        const ex = seen.get(key);
                        if (!ex.address && c?.address) ex.address = String(c.address).trim();
                        if (!ex.phone && c?.phone) ex.phone = String(c.phone).trim();
                        if (!ex.email && c?.email) ex.email = String(c.email).trim();
                        return;
                    }
                    seen.set(key, {
                        id: String(c?.id || `sub-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`),
                        name,
                        address: String(c?.address || "").trim(),
                        city: "",
                        postalCode: "",
                        phone: String(c?.phone || "").trim(),
                        email: String(c?.email || "").trim()
                    });
                });
            }
        }
    } catch { /* ignore */ }
    return Array.from(seen.values());
}

// ─── Create empty invoice ─────────────────────────────────────────────
function createEmptyInvoice({ contractorName = "", contractorAddress = "", contractorPhone = "", contractorEmail = "", contractorRbq = "", logoUrl = "", projectId = "", projectName = "" } = {}) {
    return {
        id: `inv-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        /* Project binding: every invoice is tagged with the project it
           was created under. The Factures panel filters by this id so
           no invoice from another project can ever leak into the wrong
           context. Untagged legacy invoices are hidden from per-project
           views but remain in storage for the dashboard. */
        projectId: String(projectId || ""),
        projectName: String(projectName || ""),
        number: generateInvoiceNumber(),
        status: "brouillon",
        dateIssued: getTodayString(),
        dueDate: getDueDateString(),
        contractorName,
        contractorAddress,
        contractorPhone,
        contractorEmail,
        contractorRbq,
        clientName: "",
        clientAddress: "",
        clientPhone: "",
        clientEmail: "",
        projectDescription: "",
        projectAddress: "",
        lines: { labor: [], material: [], misc: [] },
        taxesIncluded: true,
        notes: "",
        payments: [],
        /* Payment schedule snapshotted from the source submission so the
           invoice can show "prochain versement à prévoir" with the same
           milestones, percentages, and dollar amounts the client agreed
           to when signing the soumission. submissionGrandTotal is the
           reference amount used to compute each milestone's $ (the
           invoice's own grandTotal may differ if the contractor later
           tweaks lines or issues a partial invoice). */
        paymentTerms: [],
        submissionGrandTotal: 0,
        showPaymentSchedule: true,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        sourceQuoteNumber: "",
        logoUrl
    };
}

// ─── Convert submission draft → invoice ──────────────────────────────

function mapSubmissionLineToInvoiceLine(line, prefix) {
    /* Pick the active priceOption (if any) so the invoice unitPrice
       reflects the option the contractor selected on the submission. */
    const options = Array.isArray(line?.priceOptions)
        ? line.priceOptions.filter((o) => o && o.id)
        : [];
    let unitPrice;
    if (options.length >= 2) {
        const selectedId = line.selectedOptionId || options[0].id;
        const sel = options.find((o) => o.id === selectedId) || options[0];
        unitPrice = Number(sel.unitPrice) || 0;
    } else {
        unitPrice = Number(line?.unitPrice) || 0;
    }
    const rawDiscount = Number(line?.discountPercent);
    const discountPercent = Number.isFinite(rawDiscount) && rawDiscount > 0
        ? Math.min(100, Math.max(0, rawDiscount))
        : 0;
    return {
        description: line?.description || "",
        qty: Number(line?.qty) || 0,
        unit: line?.unit || "forfait",
        unitPrice,
        discountPercent, // 0–100; rendered as a discount column + footer row
        note: line?.note || "",
        id: `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`
    };
}

function convertSubmissionToInvoice(draft, logoUrl, projectContext = {}) {
    const invoice = createEmptyInvoice({
        contractorName: draft.contractorName || "",
        contractorAddress: draft.contractorAddress || "",
        contractorPhone: draft.contractorPhone || "",
        contractorEmail: draft.contractorEmail || "",
        contractorRbq: draft.contractorRbq || "",
        logoUrl: logoUrl || draft.logoUrl || "",
        projectId: projectContext.projectId || "",
        projectName: projectContext.projectName || ""
    });
    invoice.clientName = draft.clientName || "";
    invoice.clientAddress = draft.clientAddress || "";
    invoice.clientPhone = draft.clientPhone || "";
    invoice.clientEmail = draft.clientEmail || "";
    invoice.projectDescription = draft.projectDescription || "";
    invoice.projectAddress = draft.projectAddress || "";
    invoice.lines = {
        labor: (draft.lines?.labor || []).map((l) => mapSubmissionLineToInvoiceLine(l, "labor")),
        material: (draft.lines?.material || []).map((l) => mapSubmissionLineToInvoiceLine(l, "mat")),
        misc: (draft.lines?.misc || []).map((l) => mapSubmissionLineToInvoiceLine(l, "biz"))
    };
    invoice.taxesIncluded = Boolean(draft.taxesIncluded);
    invoice.notes = draft.notes || "";
    invoice.sourceQuoteNumber = draft.quoteNumber || "";
    /* Snapshot the payment schedule from the soumission. We also snapshot
       the grand total at the moment of import so the milestone $ amounts
       stay anchored to the soumission contract even if the contractor
       later edits the invoice's own line items. */
    if (Array.isArray(draft.paymentTerms)) {
        invoice.paymentTerms = draft.paymentTerms
            .filter((t) => t && (t.label || t.pct))
            .map((t) => ({ label: String(t.label || ""), pct: Number(t.pct) || 0 }));
    }
    if (typeof draft.showPaymentSchedule === "boolean") {
        invoice.showPaymentSchedule = draft.showPaymentSchedule;
    }
    /* Compute the invoice's grandTotal from the just-mapped lines so we
       have a stable reference value. Uses the same TPS/TVQ rates as
       SubmissionSection. */
    const grossSub = ["labor", "material", "misc"].reduce((sum, key) => (
        sum + invoice.lines[key].reduce((s, l) => s + lineGrossTotal(l), 0)
    ), 0);
    const disc = ["labor", "material", "misc"].reduce((sum, key) => (
        sum + sectionDiscount(invoice.lines[key])
    ), 0);
    const sub = grossSub - disc;
    const tps = invoice.taxesIncluded ? Math.round(sub * TPS_RATE) : 0;
    const tvq = invoice.taxesIncluded ? Math.round(sub * TVQ_RATE) : 0;
    invoice.submissionGrandTotal = sub + tps + tvq;
    return invoice;
}

// ─── Lines reducer ─────────────────────────────────────────────────
function linesReducer(state, action) {
    switch (action.type) {
        case "UPDATE_LINE": {
            const { section, id, field, value } = action;
            return { ...state, [section]: state[section].map((l) => l.id === id ? { ...l, [field]: value } : l) };
        }
        case "ADD_LINE": {
            const { section } = action;
            return { ...state, [section]: [...state[section], { id: `${section}-${Date.now()}`, description: "", qty: 1, unit: "forfait", unitPrice: 0, note: "" }] };
        }
        case "REMOVE_LINE": {
            const { section, id } = action;
            return { ...state, [section]: state[section].filter((l) => l.id !== id) };
        }
        case "RESET":
            return action.payload;
        default:
            return state;
    }
}

// ─── LineRow ─────────────────────────────────────────────────────────
const LineRow = memo(function LineRow({ line, section, onUpdate, onRemove }) {
    const discountPct = lineDiscountPercent(line);
    const hasDiscount = discountPct > 0;
    return (
        <tr className="sub-line-row">
            <td className="sub-cell sub-cell--desc">
                <input className="sub-inline-input" type="text" value={line.description}
                    onChange={(e) => onUpdate(section, line.id, "description", e.target.value)}
                    placeholder="Description du poste" />
            </td>
            <td className="sub-cell sub-cell--qty">
                <input className="sub-inline-input sub-inline-input--num" type="number" min="0" step="0.5"
                    value={line.qty} onChange={(e) => onUpdate(section, line.id, "qty", e.target.value)} />
            </td>
            <td className="sub-cell sub-cell--unit">
                <input className="sub-inline-input" type="text" value={line.unit}
                    onChange={(e) => onUpdate(section, line.id, "unit", e.target.value)} placeholder="un." />
            </td>
            <td className="sub-cell sub-cell--price">
                <input className="sub-inline-input sub-inline-input--num" type="number" min="0" step="1"
                    value={line.unitPrice} onChange={(e) => onUpdate(section, line.id, "unitPrice", e.target.value)} />
            </td>
            <td className="sub-cell sub-cell--discount">
                <input
                    className="sub-inline-input sub-inline-input--num"
                    type="number"
                    min="0"
                    max="100"
                    step="0.5"
                    value={line.discountPercent || ""}
                    placeholder="0"
                    title="Escompte entrepreneur (%)"
                    onChange={(e) => onUpdate(section, line.id, "discountPercent", e.target.value)}
                />
                {hasDiscount && (
                    <span className="inv-line-discount-amount" style={{ display: "block", fontSize: "0.7rem", color: "#16a34a", marginTop: "2px" }}>
                        −{formatCAD(lineDiscountAmount(line))}
                    </span>
                )}
            </td>
            <td className="sub-cell sub-cell--total">
                {hasDiscount ? (
                    <span>
                        <span style={{ textDecoration: "line-through", color: "#9ca3af", fontSize: "0.8em", display: "block" }}>{formatCAD(lineGrossTotal(line))}</span>
                        <span style={{ color: "#16a34a", fontWeight: 600 }}>{formatCAD(lineTotal(line))}</span>
                    </span>
                ) : (
                    formatCAD(lineTotal(line))
                )}
            </td>
            <td className="sub-cell sub-cell--action no-print">
                <button className="sub-line-remove" type="button" onClick={() => onRemove(section, line.id)} title="Supprimer">×</button>
            </td>
        </tr>
    );
});

// ─── PaymentRow ───────────────────────────────────────────────────────
const PaymentRow = memo(function PaymentRow({ payment, onRemove }) {
    return (
        <tr className="inv-payment-row">
            <td className="inv-payment-cell">{payment.date}</td>
            <td className="inv-payment-cell">{payment.method || "—"}</td>
            <td className="inv-payment-cell">{payment.note || "—"}</td>
            <td className="inv-payment-cell inv-payment-cell--amount">{formatCAD(payment.amount)}</td>
            <td className="inv-payment-cell no-print">
                <button className="sub-line-remove" type="button" onClick={() => onRemove(payment.id)} title="Supprimer">×</button>
            </td>
        </tr>
    );
});

// ─── Main Component ───────────────────────────────────────────────────
const InvoiceSection = memo(function InvoiceSection({ language, model }) {
    const tx = useCallback((label) => translateUiLabel(language, label), [language]);
    const { submissionDraft, companyProfile } = model || {};
    /* Project context — every invoice is scoped to the currently-open
       project. Without an active project, the section shows an empty
       state and prevents creating/editing invoices to avoid orphaned
       records that bleed into other projects later. */
    const currentProjectId = String(model?.currentProjectId || "");
    const currentProjectName = String(model?.currentProjectName || "");
    const logoUrl = companyProfile?.logoUrl || "";
    const contractorInfoFromProfile = {
        contractorName: companyProfile?.name || "",
        contractorAddress: companyProfile?.address || "",
        contractorPhone: companyProfile?.phone || "",
        contractorEmail: companyProfile?.email || "",
        contractorRbq: companyProfile?.rbq || "",
        logoUrl
    };

    // ── Help modal ───────────────────────────────────────────────
    const [isAideOpen, setIsAideOpen] = useState(false);

    // ── Saved clients (from CRM module) ──────────────────────────
    const [savedClients, setSavedClients] = useState(() => loadSavedClients());
    const refreshSavedClients = useCallback(() => setSavedClients(loadSavedClients()), []);
    useEffect(() => {
        const onStorage = (e) => { if (e.key === "reno-clients") refreshSavedClients(); };
        if (typeof window !== "undefined") window.addEventListener("storage", onStorage);
        return () => { if (typeof window !== "undefined") window.removeEventListener("storage", onStorage); };
    }, [refreshSavedClients]);

    // ── Invoice list state (shared with App) ─────────────────────────
    /* Single source of truth lives in App.jsx. We consume `model.invoices`
       and call `model.onInvoicesChange` to mutate. The previous local
       `useState(() => loadInvoices())` made this section a private cache
       that drifted from Dashboard / Projets — replaced by a thin wrapper
       that funnels every write through App. */
    const invoices = Array.isArray(model?.invoices) ? model.invoices : [];
    const onInvoicesChange = typeof model?.onInvoicesChange === "function"
        ? model.onInvoicesChange
        : (() => { /* no-op when App did not wire the callback */ });
    const setInvoices = useCallback((updater) => {
        onInvoicesChange((prev) => {
            const base = Array.isArray(prev) ? prev : [];
            return typeof updater === "function" ? updater(base) : updater;
        });
    }, [onInvoicesChange]);
    /* Visible invoices = those tagged with the current project PLUS any
       legacy/untagged invoices (no `projectId`). Untagged entries
       predate the per-project tagging code and would otherwise become
       orphaned and invisible — the contractor sees "ma 3e facture a
       disparu" even though it lives in localStorage. By surfacing them
       in every project view, the user can re-claim them via the
       "Rattacher à ce projet" action in the list. Invoices tagged to a
       DIFFERENT project remain hidden to prevent cross-project bleed. */
    const visibleInvoices = useMemo(() => (
        currentProjectId
            ? invoices.filter((inv) => {
                const tag = String(inv.projectId || "");
                return tag === "" || tag === currentProjectId;
            })
            : []
    ), [invoices, currentProjectId]);
    const [activeInvoiceId, setActiveInvoiceId] = useState(null);
    const [showList, setShowList] = useState(false);
    const [listFilterClient, setListFilterClient] = useState("");
    const [listFilterStatus, setListFilterStatus] = useState("");
    const [listSearch, setListSearch] = useState("");

    /* When the project changes (mount or switch), pick the first invoice
       tagged for THIS project — never carry an activeInvoiceId from a
       different project (which would render that project's data here). */
    useEffect(() => {
        if (!currentProjectId) {
            setActiveInvoiceId(null);
            return;
        }
        const stillVisible = visibleInvoices.some((inv) => inv.id === activeInvoiceId);
        if (!stillVisible) {
            setActiveInvoiceId(visibleInvoices[0]?.id || null);
        }
    }, [currentProjectId, visibleInvoices, activeInvoiceId]);

    // ── Active invoice fields ────────────────────────────────────────
    const activeInvoice = useMemo(() => visibleInvoices.find((inv) => inv.id === activeInvoiceId) || null, [visibleInvoices, activeInvoiceId]);

    // Local field states (synced from activeInvoice)
    const [number, setNumber] = useState("");
    const [status, setStatus] = useState("brouillon");
    const [dateIssued, setDateIssued] = useState(getTodayString());
    const [dueDate, setDueDate] = useState(getDueDateString());
    const [contractorName, setContractorName] = useState("");
    const [contractorAddress, setContractorAddress] = useState("");
    const [contractorPhone, setContractorPhone] = useState("");
    const [contractorEmail, setContractorEmail] = useState("");
    const [contractorRbq, setContractorRbq] = useState("");
    const [clientName, setClientName] = useState("");
    const [clientAddress, setClientAddress] = useState("");
    const [clientPhone, setClientPhone] = useState("");
    const [clientEmail, setClientEmail] = useState("");
    const [projectDescription, setProjectDescription] = useState("");
    const [projectAddress, setProjectAddress] = useState("");
    const [taxesIncluded, setTaxesIncluded] = useState(true);
    const [notes, setNotes] = useState("");
    const [localLogoUrl, setLocalLogoUrl] = useState(logoUrl);
    /* Payment schedule snapshotted from the source submission. */
    const [paymentTerms, setPaymentTerms] = useState([]);
    const [submissionGrandTotal, setSubmissionGrandTotal] = useState(0);
    const [showPaymentSchedule, setShowPaymentSchedule] = useState(true);
    const [lines, dispatchLines] = useReducer(linesReducer, { labor: [], material: [], misc: [] });

    // Payment entry state
    const [newPaymentDate, setNewPaymentDate] = useState(getTodayString());
    const [newPaymentAmount, setNewPaymentAmount] = useState("");
    const [newPaymentMethod, setNewPaymentMethod] = useState("Virement");
    const [newPaymentNote, setNewPaymentNote] = useState("");

    const documentRef = useRef(null);

    /* Tracks which invoice the local field state currently mirrors. The
       debounced auto-save below MUST skip until the load effect has finished
       copying the freshly-active invoice's fields into local state — otherwise
       the timer fires with the previous invoice's state still in closure and
       overwrites the new invoice's lines / paymentTerms / totals. This bug
       manifested when converting a soumission to facture: the new invoice
       appeared in the UI but reload showed the previous invoice's data. */
    const [loadedInvoiceId, setLoadedInvoiceId] = useState(null);

    // ── Load active invoice into local state ─────────────────────────
    useEffect(() => {
        if (!activeInvoice) {
            setLoadedInvoiceId(null);
            return;
        }
        setNumber(activeInvoice.number || "");
        setStatus(activeInvoice.status || "brouillon");
        setDateIssued(activeInvoice.dateIssued || getTodayString());
        setDueDate(activeInvoice.dueDate || getDueDateString());
        // Fall back to companyProfile when an old invoice has empty contractor fields
        setContractorName(activeInvoice.contractorName || contractorInfoFromProfile.contractorName || "");
        setContractorAddress(activeInvoice.contractorAddress || contractorInfoFromProfile.contractorAddress || "");
        setContractorPhone(activeInvoice.contractorPhone || contractorInfoFromProfile.contractorPhone || "");
        setContractorEmail(activeInvoice.contractorEmail || contractorInfoFromProfile.contractorEmail || "");
        setContractorRbq(activeInvoice.contractorRbq || contractorInfoFromProfile.contractorRbq || "");
        setClientName(activeInvoice.clientName || "");
        setClientAddress(activeInvoice.clientAddress || "");
        setClientPhone(activeInvoice.clientPhone || "");
        setClientEmail(activeInvoice.clientEmail || "");
        setProjectDescription(activeInvoice.projectDescription || "");
        setProjectAddress(activeInvoice.projectAddress || "");
        setTaxesIncluded(Boolean(activeInvoice.taxesIncluded));
        setNotes(activeInvoice.notes || "");
        setLocalLogoUrl(activeInvoice.logoUrl || logoUrl);
        setPaymentTerms(Array.isArray(activeInvoice.paymentTerms) ? activeInvoice.paymentTerms : []);
        setSubmissionGrandTotal(Number(activeInvoice.submissionGrandTotal) || 0);
        setShowPaymentSchedule(activeInvoice.showPaymentSchedule !== false);
        dispatchLines({ type: "RESET", payload: activeInvoice.lines || { labor: [], material: [], misc: [] } });
        setLoadedInvoiceId(activeInvoice.id);
    }, [activeInvoice?.id]); // eslint-disable-line react-hooks/exhaustive-deps

    // ── Save helper ──────────────────────────────────────────────────
    const persistInvoice = useCallback((updatedFields) => {
        if (!activeInvoiceId) return;
        setInvoices((prev) => prev.map((inv) => inv.id === activeInvoiceId ? { ...inv, ...updatedFields, updatedAt: new Date().toISOString() } : inv));
    }, [activeInvoiceId, setInvoices]);

    // Debounced auto-save
    const saveTimerRef = useRef(null);
    const buildCurrentSnapshot = useCallback(() => ({
        number, status, dateIssued, dueDate,
        contractorName, contractorAddress, contractorPhone, contractorEmail, contractorRbq,
        clientName, clientAddress, clientPhone, clientEmail,
        projectDescription, projectAddress, taxesIncluded, notes,
        logoUrl: localLogoUrl,
        paymentTerms, submissionGrandTotal, showPaymentSchedule,
        lines
    }), [number, status, dateIssued, dueDate, contractorName, contractorAddress, contractorPhone, contractorEmail, contractorRbq, clientName, clientAddress, clientPhone, clientEmail, projectDescription, projectAddress, taxesIncluded, notes, localLogoUrl, paymentTerms, submissionGrandTotal, showPaymentSchedule, lines]);

    useEffect(() => {
        if (!activeInvoiceId) return;
        /* Skip until the load effect has copied the new invoice's fields
           into local state. Without this guard, switching invoices (or
           importing from a soumission) fires this effect with the previous
           invoice's state in closure and persists stale data 600ms later. */
        if (loadedInvoiceId !== activeInvoiceId) return;
        clearTimeout(saveTimerRef.current);
        saveTimerRef.current = setTimeout(() => {
            persistInvoice(buildCurrentSnapshot());
        }, 600);
        return () => clearTimeout(saveTimerRef.current);
    }, [number, status, dateIssued, dueDate, contractorName, contractorAddress, contractorPhone, contractorEmail, contractorRbq, clientName, clientAddress, clientPhone, clientEmail, projectDescription, projectAddress, taxesIncluded, notes, localLogoUrl, paymentTerms, submissionGrandTotal, showPaymentSchedule, lines, activeInvoiceId, loadedInvoiceId]); // eslint-disable-line react-hooks/exhaustive-deps

    /* Manual save (button) + automatic flush on unmount. Even though the
       auto-save fires every 600ms, the user can switch sections (which
       unmounts InvoiceSection) before the debounce elapses — without this
       flush, the latest edits would be lost. */
    const [savedFlashAt, setSavedFlashAt] = useState(0);
    const flushSave = useCallback(() => {
        if (!activeInvoiceId) return;
        if (loadedInvoiceId !== activeInvoiceId) return; // local state not yet synced; do not overwrite
        clearTimeout(saveTimerRef.current);
        persistInvoice(buildCurrentSnapshot());
        setSavedFlashAt(Date.now());
    }, [activeInvoiceId, loadedInvoiceId, persistInvoice, buildCurrentSnapshot]);

    /* Auto-clear the "Enregistré ✓" flash so the button reverts to "💾". */
    useEffect(() => {
        if (!savedFlashAt) return;
        const t = setTimeout(() => setSavedFlashAt(0), 1500);
        return () => clearTimeout(t);
    }, [savedFlashAt]);

    /* Keep a ref to the latest flushSave so the unmount cleanup can call
       the most recent closure without re-running on every keystroke. */
    const flushSaveRef = useRef(flushSave);
    useEffect(() => { flushSaveRef.current = flushSave; }, [flushSave]);
    useEffect(() => {
        // Runs only on unmount: flush any pending debounced save.
        return () => { try { flushSaveRef.current?.(); } catch { /* ignore */ } };
    }, []);

    // ── Totals ───────────────────────────────────────────────────────
    const grossSubtotal = useMemo(() => (
        lines.labor.reduce((s, l) => s + lineGrossTotal(l), 0)
        + lines.material.reduce((s, l) => s + lineGrossTotal(l), 0)
        + lines.misc.reduce((s, l) => s + lineGrossTotal(l), 0)
    ), [lines]);
    const totalDiscount = useMemo(() => (
        sectionDiscount(lines.labor) + sectionDiscount(lines.material) + sectionDiscount(lines.misc)
    ), [lines]);
    const subtotal = grossSubtotal - totalDiscount;
    const tps = taxesIncluded ? Math.round(subtotal * TPS_RATE) : 0;
    const tvq = taxesIncluded ? Math.round(subtotal * TVQ_RATE) : 0;
    const grandTotal = subtotal + tps + tvq;

    const totalPaid = useMemo(() => {
        if (!activeInvoice) return 0;
        return (activeInvoice.payments || []).reduce((sum, p) => sum + (Number(p.amount) || 0), 0);
    }, [activeInvoice]);

    const balance = grandTotal - totalPaid;

    // ── Handlers ─────────────────────────────────────────────────────
    const handleUpdate = useCallback((section, id, field, value) => {
        dispatchLines({ type: "UPDATE_LINE", section, id, field, value });
    }, []);

    const handleAddLine = useCallback((section) => {
        dispatchLines({ type: "ADD_LINE", section });
    }, []);

    const handleRemoveLine = useCallback((section, id) => {
        dispatchLines({ type: "REMOVE_LINE", section, id });
    }, []);

    const handleNewInvoice = useCallback(() => {
        if (!currentProjectId) {
            alert(tx("Ouvre d'abord un projet pour créer une facture."));
            return;
        }
        const inv = createEmptyInvoice({
            ...contractorInfoFromProfile,
            projectId: currentProjectId,
            projectName: currentProjectName
        });
        setInvoices((prev) => [inv, ...prev]);
        setActiveInvoiceId(inv.id);
        setShowList(false);
    }, [contractorInfoFromProfile, currentProjectId, currentProjectName, tx, setInvoices]);

    const handleImportFromSubmission = useCallback(() => {
        if (!currentProjectId) {
            alert(tx("Ouvre d'abord un projet pour convertir la soumission."));
            return;
        }
        if (!submissionDraft) {
            alert(tx("Aucune soumission active à convertir."));
            return;
        }
        const inv = convertSubmissionToInvoice(submissionDraft, logoUrl, {
            projectId: currentProjectId,
            projectName: currentProjectName
        });
        setInvoices((prev) => [inv, ...prev]);
        setActiveInvoiceId(inv.id);
        setShowList(false);
    }, [submissionDraft, logoUrl, currentProjectId, currentProjectName, tx, setInvoices]);

    const handleDeleteInvoice = useCallback((id) => {
        if (!window.confirm("Supprimer cette facture définitivement ?")) return;
        setInvoices((prev) => prev.filter((inv) => inv.id !== id));
        if (activeInvoiceId === id) {
            // Active will be reconciled by the visibleInvoices effect.
            setActiveInvoiceId(null);
        }
    }, [activeInvoiceId, setInvoices]);

    const handleAddPayment = useCallback(() => {
        const amount = Number(newPaymentAmount);
        if (!amount || amount <= 0) return;
        const payment = { id: `pay-${Date.now()}`, date: newPaymentDate, amount, method: newPaymentMethod, note: newPaymentNote };
        const updatedPayments = [...(activeInvoice?.payments || []), payment];
        // Determine new status
        const newStatus = amount + totalPaid >= grandTotal ? "payée" : "partielle";
        persistInvoice({ payments: updatedPayments, status: newStatus });
        setNewPaymentAmount("");
        setNewPaymentNote("");
    }, [newPaymentDate, newPaymentAmount, newPaymentMethod, newPaymentNote, activeInvoice, totalPaid, grandTotal, persistInvoice]);

    const handleRemovePayment = useCallback((paymentId) => {
        const updatedPayments = (activeInvoice?.payments || []).filter((p) => p.id !== paymentId);
        const newPaid = updatedPayments.reduce((sum, p) => sum + (Number(p.amount) || 0), 0);
        const newStatus = newPaid === 0 ? "envoyée" : newPaid >= grandTotal ? "payée" : "partielle";
        persistInvoice({ payments: updatedPayments, status: newStatus });
    }, [activeInvoice, grandTotal, persistInvoice]);

    /* Re-sync the payment schedule from the currently-active submission
       draft. Used by the "Resynchroniser" button so the user can recover
       from a corrupted/empty schedule, or pull new milestones added on the
       soumission after the invoice was first imported. */
    const handleSyncScheduleFromSubmission = useCallback(() => {
        if (!submissionDraft || !Array.isArray(submissionDraft.paymentTerms) || submissionDraft.paymentTerms.length === 0) {
            alert(tx("Aucun échéancier disponible dans la soumission active."));
            return;
        }
        const terms = submissionDraft.paymentTerms
            .filter((t) => t && (t.label || t.pct))
            .map((t) => ({ label: String(t.label || ""), pct: Number(t.pct) || 0 }));
        const draftLines = submissionDraft.lines || {};
        const grossSub = ["labor", "material", "misc"].reduce((sum, key) => (
            sum + (Array.isArray(draftLines[key]) ? draftLines[key].reduce((s, l) => s + lineGrossTotal(mapSubmissionLineToInvoiceLine(l, key)), 0) : 0)
        ), 0);
        const disc = ["labor", "material", "misc"].reduce((sum, key) => (
            sum + (Array.isArray(draftLines[key]) ? sectionDiscount(draftLines[key].map((l) => mapSubmissionLineToInvoiceLine(l, key))) : 0)
        ), 0);
        const sub = grossSub - disc;
        const taxes = Boolean(submissionDraft.taxesIncluded);
        const tpsAmt = taxes ? Math.round(sub * TPS_RATE) : 0;
        const tvqAmt = taxes ? Math.round(sub * TVQ_RATE) : 0;
        const total = sub + tpsAmt + tvqAmt;
        setPaymentTerms(terms);
        setSubmissionGrandTotal(total);
        setShowPaymentSchedule(true);
    }, [submissionDraft, tx]);

    const handleLogoClick = useCallback(() => {
        const input = document.createElement("input");
        input.type = "file";
        input.accept = "image/*";
        input.onchange = (e) => {
            const file = e.target.files?.[0];
            if (!file) return;
            const reader = new FileReader();
            reader.onload = (ev) => setLocalLogoUrl(ev.target.result);
            reader.readAsDataURL(file);
        };
        input.click();
    }, []);

    const handlePrint = useCallback(() => {
        const doc = documentRef.current;
        if (!doc) return;
        const html = doc.innerHTML;
        const w = window.open("", "_blank");
        if (!w) return;
        w.document.write(`<!DOCTYPE html><html><head><meta charset="utf-8">
<title>Facture ${number}</title>
<style>
  *{box-sizing:border-box;-webkit-print-color-adjust:exact;print-color-adjust:exact}
  body{margin:0;padding:24px;font-family:"Segoe UI",Arial,sans-serif;background:#fff;color:#111}
  .no-print{display:none!important}
  .submission-document{max-width:100%;box-shadow:none;border-radius:0}
  @page{margin:12mm 14mm}
</style></head><body>${html}</body></html>`);
        w.document.close();
        setTimeout(() => { w.print(); w.close(); }, 700);
    }, [number]);

    const [pdfBusy, setPdfBusy] = useState(false);
    const handleDownloadPdf = useCallback(async () => {
        const doc = documentRef.current;
        if (!doc || pdfBusy) return;
        setPdfBusy(true);

        const effectiveLogo = localLogoUrl || companyProfile?.logoUrl || "";

        /* Off-DOM clone so we can strip .no-print elements and render the
           invoice on a white background at a fixed printable width without
           disturbing the live UI. Width 794px ≈ A4 portrait at 96dpi. */
        const host = document.createElement("div");
        host.style.cssText = "position:fixed;left:-10000px;top:0;width:794px;background:#fff;color:#111;padding:0;font-family:'Segoe UI',Arial,sans-serif;z-index:-1;";

        /* Luxe PDF stylesheet — scoped to the off-DOM host so the live UI is
           untouched. Tight spacing, gold accents, clean typography. */
        const pdfStyle = document.createElement("style");
        pdfStyle.textContent = `
            .submission-document, .submission-document * {
                background-image: none !important;
                box-shadow: none !important;
                text-shadow: none !important;
            }
            .submission-document {
                background: #ffffff !important;
                color: #1a1a1a !important;
                border-radius: 0 !important;
                max-width: 100% !important;
                margin: 0 !important;
                padding: 0 !important;
                border: none !important;
            }
            .sub-doc-inner { padding: 28px 32px 24px !important; background: #fff !important; }
            .sub-doc-banner, .sub-doc-title-row, .sub-doc-title-divider { display: none !important; }
            .sub-doc-header {
                display: grid !important;
                grid-template-columns: 1.4fr 1fr !important;
                gap: 28px !important;
                margin-bottom: 22px !important;
            }
            .sub-doc-info-table { width: 100% !important; border-collapse: collapse !important; }
            .sub-doc-info-table td {
                padding: 4px 8px 4px 0 !important;
                font-size: 0.85rem !important;
                color: #1a1a1a !important;
                vertical-align: top !important;
                border: none !important;
            }
            .sub-info-label {
                color: #6b7280 !important;
                font-weight: 600 !important;
                font-size: 0.78rem !important;
                text-transform: none !important;
                letter-spacing: 0 !important;
                width: 110px !important;
                white-space: nowrap !important;
            }
            .sub-info-value { color: #1a1a1a !important; }
            .sub-info-client > * { display: block !important; margin: 0 0 2px !important; padding: 0 !important; font-size: 0.85rem !important; color: #1a1a1a !important; background: transparent !important; border: none !important; }
            .sub-doc-header-right {
                background: #faf6ed !important;
                border: 1px solid #e8d9a8 !important;
                border-radius: 8px !important;
                padding: 14px 16px !important;
            }
            .sub-doc-contact-block > * { display: block !important; margin: 0 0 4px !important; padding: 0 !important; background: transparent !important; border: none !important; font-size: 0.85rem !important; color: #1a1a1a !important; text-align: right !important; }
            .sub-doc-rbq { color: #b48a2c !important; font-size: 0.72rem !important; letter-spacing: 0.08em !important; text-transform: uppercase !important; margin-top: 6px !important; }
            .sub-table-wrapper { margin-bottom: 18px !important; }
            .sub-table { width: 100% !important; border-collapse: collapse !important; font-size: 0.82rem !important; }
            .sub-table thead .sub-th {
                background: #fff !important;
                color: #6b7280 !important;
                font-weight: 600 !important;
                text-transform: uppercase !important;
                letter-spacing: 0.08em !important;
                font-size: 0.7rem !important;
                padding: 8px 6px !important;
                border-bottom: 2px solid #c9a44a !important;
                text-align: left !important;
            }
            .sub-table thead .sub-th--qty,
            .sub-table thead .sub-th--unit,
            .sub-table thead .sub-th--price,
            .sub-table thead .sub-th--discount,
            .sub-table thead .sub-th--total { text-align: right !important; }
            .sub-table tbody td {
                padding: 8px 6px !important;
                border-bottom: 1px solid #f0e7d0 !important;
                vertical-align: top !important;
                color: #1a1a1a !important;
                line-height: 1.35 !important;
            }
            .sub-table tbody td:nth-child(2),
            .sub-table tbody td:nth-child(3),
            .sub-table tbody td:nth-child(4),
            .sub-table tbody td:nth-child(5),
            .sub-table tbody td:nth-child(6) { text-align: right !important; }
            .sub-section-header td {
                background: #f8f1de !important;
                color: #8a6a1a !important;
                font-weight: 700 !important;
                text-transform: uppercase !important;
                letter-spacing: 0.1em !important;
                font-size: 0.78rem !important;
                padding: 8px !important;
                border-bottom: 1px solid #d6b86a !important;
                text-align: left !important;
            }
            .sub-subtotal-row td {
                background: #fbf8ef !important;
                font-weight: 600 !important;
                color: #1a1a1a !important;
                border-top: 1px solid #d6b86a !important;
                border-bottom: 2px solid #d6b86a !important;
                padding: 8px 6px !important;
            }
            .sub-totals-block {
                display: flex !important;
                justify-content: flex-end !important;
                margin-top: 14px !important;
            }
            .sub-totals-table {
                width: 320px !important;
                border-collapse: collapse !important;
                font-size: 0.88rem !important;
            }
            .sub-totals-table td {
                padding: 5px 8px !important;
                border: none !important;
            }
            .sub-total-label {
                color: #4b5563 !important;
                text-align: left !important;
                font-weight: 500 !important;
            }
            .sub-total-value { color: #1a1a1a !important; text-align: right !important; font-weight: 600 !important; }
            .sub-total-row--grand td {
                border-top: 2px solid #c9a44a !important;
                padding-top: 8px !important;
                padding-bottom: 8px !important;
                font-size: 1.05rem !important;
            }
            .sub-total-row--grand .sub-total-label { color: #1a1a1a !important; font-weight: 700 !important; text-transform: uppercase !important; letter-spacing: 0.06em !important; }
            .sub-total-value--grand {
                font-family: "Georgia", "Times New Roman", serif !important;
                font-style: italic !important;
                font-size: 1.25rem !important;
                color: #b48a2c !important;
                font-weight: 400 !important;
            }
            .inv-paid-label { color: #16a34a !important; }
            .inv-paid-value { color: #16a34a !important; }
            .inv-balance-row td { border-top: 1px solid #e5e7eb !important; padding-top: 6px !important; }
            .inv-balance-zero { color: #16a34a !important; }
            .inv-balance-owing { color: #dc2626 !important; font-weight: 700 !important; }
            .inv-payments-section {
                margin-top: 22px !important;
                background: #1a1f2e !important;
                color: #f3e8c4 !important;
                border-radius: 10px !important;
                padding: 16px 18px !important;
            }
            .inv-payments-title {
                margin: 0 0 10px !important;
                color: #e8c882 !important;
                font-size: 0.78rem !important;
                text-transform: uppercase !important;
                letter-spacing: 0.12em !important;
                font-weight: 700 !important;
            }
            .inv-payments-table { width: 100% !important; border-collapse: collapse !important; font-size: 0.82rem !important; }
            .inv-payment-th {
                color: #c9a44a !important;
                font-size: 0.7rem !important;
                text-transform: uppercase !important;
                letter-spacing: 0.08em !important;
                font-weight: 600 !important;
                padding: 6px 8px !important;
                border-bottom: 1px solid #3a3f50 !important;
                text-align: left !important;
            }
            .inv-payment-th--amount { text-align: right !important; }
            .inv-payment-cell {
                color: #f3e8c4 !important;
                padding: 6px 8px !important;
                border-bottom: 1px solid #2a2f3e !important;
                font-size: 0.82rem !important;
            }
            .inv-payment-cell--amount { text-align: right !important; font-weight: 600 !important; }
            .sub-notes-block {
                margin-top: 18px !important;
                border-left: 3px solid #c9a44a !important;
                padding: 8px 14px !important;
                background: #faf6ed !important;
                border-radius: 0 6px 6px 0 !important;
            }
            .sub-notes-label {
                color: #b48a2c !important;
                font-size: 0.72rem !important;
                text-transform: uppercase !important;
                letter-spacing: 0.1em !important;
                font-weight: 700 !important;
                margin-bottom: 6px !important;
            }
            .sub-notes-area, .sub-notes-block > div:not(.sub-notes-label) {
                color: #1a1a1a !important;
                font-size: 0.85rem !important;
                line-height: 1.55 !important;
                white-space: pre-wrap !important;
                background: transparent !important;
                border: none !important;
                padding: 0 !important;
                min-height: 0 !important;
                width: 100% !important;
            }
            input, textarea, select { display: none !important; }
            .no-print, .sub-tax-toggle, .inv-add-payment, .inv-use-myinfo-btn, .inv-client-picker, .sub-doc-logo-overlay { display: none !important; }
            /* Reveal print-only fallbacks that replace inputs in the PDF (e.g. payment schedule labels) */
            .print-only { display: revert !important; }
        `;
        host.appendChild(pdfStyle);

        const clone = doc.cloneNode(true);

        // 1) Strip editor-only controls
        clone.querySelectorAll(".no-print").forEach((el) => el.remove());

        // 2) Force .print-only elements visible (html2canvas ignores @media print,
        //    and the global .print-only{display:none} rule must be overridden inline).
        clone.querySelectorAll(".print-only").forEach((el) => {
            el.style.setProperty("display", "inline-block", "important");
            el.style.visibility = "visible";
        });

        // 3) Ensure logo is present even if .print-only block was absent
        const banner = clone.querySelector(".sub-doc-banner");
        if (banner) banner.remove(); // we replace it with a luxury hero
        const titleRow = clone.querySelector(".sub-doc-title-row");
        if (titleRow) titleRow.remove();
        const titleDivider = clone.querySelector(".sub-doc-title-divider");
        if (titleDivider) titleDivider.remove();

        /* Build a luxury cover hero block matching the submission PDF look:
           dark navy background, gold accents, big project title, stat cards. */
        const fmtDateFr = (iso) => {
            if (!iso) return "—";
            try {
                return new Intl.DateTimeFormat("fr-CA", { dateStyle: "long" }).format(new Date(iso + "T12:00:00"));
            } catch (_e) { return iso; }
        };
        const hero = document.createElement("div");
        hero.className = "inv-pdf-hero";
        hero.style.cssText = `
            position: relative;
            border-radius: 18px;
            overflow: hidden;
            margin: 0 0 26px;
            min-height: 380px;
            color: #fff;
            background:
                radial-gradient(circle at 20% 10%, rgba(232,200,130,0.18), transparent 55%),
                radial-gradient(circle at 80% 90%, rgba(232,200,130,0.10), transparent 60%),
                linear-gradient(135deg, #0c111e 0%, #1a2030 45%, #2a3142 100%);
            box-shadow: 0 18px 40px -20px rgba(0,0,0,0.4);
        `;
        // Marble-like overlay using SVG noise
        const marbleOverlay = document.createElement("div");
        marbleOverlay.style.cssText = `
            position: absolute; inset: 0;
            background-image:
                radial-gradient(ellipse at 30% 40%, rgba(255,255,255,0.08), transparent 50%),
                radial-gradient(ellipse at 70% 70%, rgba(255,255,255,0.05), transparent 50%);
            mix-blend-mode: screen;
            pointer-events: none;
        `;
        hero.appendChild(marbleOverlay);
        // Gold top band with logo
        const topBand = document.createElement("div");
        topBand.style.cssText = `
            position: relative;
            height: 78px;
            background: linear-gradient(90deg, #f4e9c8 0%, #e8c882 45%, #c9a44a 100%);
            display: flex; align-items: center; justify-content: center;
            border-bottom: 1px solid rgba(255,255,255,0.15);
        `;
        if (effectiveLogo) {
            const logoImg = document.createElement("img");
            logoImg.src = effectiveLogo;
            logoImg.style.cssText = `max-height: 60px; max-width: 240px; object-fit: contain;`;
            topBand.appendChild(logoImg);
        }
        hero.appendChild(topBand);

        // Content
        const content = document.createElement("div");
        content.style.cssText = `position: relative; padding: 36px 44px 38px;`;
        const escape = (s) => String(s || "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
        content.innerHTML = `
            <div style="font-size:0.7rem; letter-spacing:0.22em; color:#e8c882; text-transform:uppercase; font-weight:700; margin-bottom:10px;">Facture détaillée</div>
            <h2 style="margin:0 0 12px; font-family:Georgia,'Times New Roman',serif; font-size:2rem; font-weight:500; line-height:1.18; color:#ffffff;">${escape(projectDescription || "Travaux de rénovation")}</h2>
            ${clientName ? `<p style="margin:0 0 22px; color:#d1d5db; font-size:0.95rem;">Préparée pour <strong style="color:#fff; font-weight:600;">${escape(clientName)}</strong></p>` : ""}
            <div style="display:flex; gap:14px; flex-wrap:wrap; margin-bottom:18px;">
                <div style="background:rgba(12,17,30,0.75); border:1px solid rgba(232,200,130,0.4); border-radius:12px; padding:14px 20px; min-width:200px;">
                    <div style="font-size:0.7rem; letter-spacing:0.15em; color:#e8c882; text-transform:uppercase; font-weight:700;">Total à payer</div>
                    <div style="font-family:Georgia,'Times New Roman',serif; font-style:italic; font-size:1.65rem; color:#ffffff; font-weight:500; margin-top:4px; line-height:1;">${escape(formatCAD(balance > 0 ? balance : grandTotal))}</div>
                    ${taxesIncluded ? `<div style="font-size:0.7rem; color:#9ca3af; margin-top:3px;">(taxes incluses)</div>` : ""}
                </div>
                <div style="background:rgba(255,255,255,0.05); border:1px solid rgba(255,255,255,0.1); border-radius:12px; padding:14px 20px; min-width:160px;">
                    <div style="font-size:0.7rem; letter-spacing:0.15em; color:#e8c882; text-transform:uppercase; font-weight:700;">Échéance</div>
                    <div style="font-family:Georgia,'Times New Roman',serif; font-size:1.05rem; color:#fff; margin-top:4px;">${escape(fmtDateFr(dueDate))}</div>
                </div>
                <div style="background:rgba(255,255,255,0.05); border:1px solid rgba(255,255,255,0.1); border-radius:12px; padding:14px 20px; min-width:140px;">
                    <div style="font-size:0.7rem; letter-spacing:0.15em; color:#e8c882; text-transform:uppercase; font-weight:700;">Facture n°</div>
                    <div style="font-family:Georgia,'Times New Roman',serif; font-size:1.05rem; color:#fff; margin-top:4px;">${escape(number || "—")}</div>
                </div>
            </div>
            ${contractorName ? `<p style="margin:6px 0 0; font-size:0.88rem; color:#cbd5e1;">Émise par <strong style="color:#fff; font-weight:600;">${escape(contractorName)}</strong>${contractorRbq ? ` · <span style="color:#e8c882;">RBQ ${escape(contractorRbq)}</span>` : ""}</p>` : ""}
        `;
        hero.appendChild(content);

        // Insert hero at the top of .sub-doc-inner (or .submission-document)
        const innerHost = clone.querySelector(".sub-doc-inner") || clone;
        innerHost.insertBefore(hero, innerHost.firstChild);

        // 4) Replace form controls with inline text (textareas may contain HTML)
        const stripHtmlEntities = (s) => String(s || "")
            .replace(/&nbsp;/gi, " ")
            .replace(/&amp;/gi, "&")
            .replace(/&lt;/gi, "<")
            .replace(/&gt;/gi, ">")
            .replace(/&quot;/gi, '"');
        clone.querySelectorAll("input, textarea, select").forEach((el) => {
            const tag = el.tagName.toLowerCase();
            const value = el.value != null ? el.value : el.textContent || "";
            const trimmed = String(value).trim();
            // If this is an empty contact-style input (RBQ, address, phone, email,
            // contact line, client info), drop it entirely so we don't leave
            // suspicious empty placeholders in the PDF.
            const dropIfEmpty = (
                el.classList.contains("sub-doc-input--rbq") ||
                el.classList.contains("sub-doc-input--contact") ||
                el.placeholder === "N° RBQ"
            );
            if (!trimmed && dropIfEmpty && tag !== "select") {
                el.remove();
                return;
            }
            if (tag === "textarea") {
                const div = document.createElement("div");
                div.className = el.className || "";
                div.style.cssText = "color:#1a1a1a;font:inherit;white-space:pre-wrap;line-height:1.55;min-height:1em;";
                const txt = String(value);
                if (/<[a-z][^>]*>/i.test(txt)) {
                    div.innerHTML = txt.replace(/<script[\s\S]*?<\/script>/gi, "");
                } else {
                    div.textContent = stripHtmlEntities(txt);
                }
                el.replaceWith(div);
            } else if (tag === "select") {
                const span = document.createElement("span");
                const opt = el.options[el.selectedIndex];
                span.textContent = opt ? opt.textContent : value;
                span.style.cssText = "display:inline-block;color:inherit;font:inherit;";
                el.replaceWith(span);
            } else {
                const span = document.createElement("span");
                span.textContent = stripHtmlEntities(value);
                span.style.cssText = "display:inline-block;color:inherit;font:inherit;";
                el.replaceWith(span);
            }
        });

        host.appendChild(clone);
        document.body.appendChild(host);

        try {
            const [{ default: html2canvas }, jspdfMod] = await Promise.all([
                import("html2canvas"),
                import("jspdf")
            ]);
            const JsPDF = jspdfMod.jsPDF || jspdfMod.default || jspdfMod;

            // Wait for logo image (if any) to load before snapshotting
            const logoImg = host.querySelector(".inv-pdf-hero img");
            if (logoImg && !logoImg.complete) {
                await new Promise((resolve) => {
                    logoImg.addEventListener("load", resolve, { once: true });
                    logoImg.addEventListener("error", resolve, { once: true });
                    setTimeout(resolve, 2000);
                });
            }
            await new Promise((r) => setTimeout(r, 80));

            const SCALE = 2;
            const baseRect = host.getBoundingClientRect();

            /* Measure safe break points BEFORE rasterising. */
            const strongBreakSel = ".inv-pdf-hero, .sub-doc-header, .sub-subtotal-row, .sub-totals-block, .inv-payments-section, .sub-notes-block";
            const weakBreakSel = "tr, .sub-table-head, .inv-payment-row, .sub-total-row, .sub-doc-banner";
            const measureBottoms = (sel) => {
                try {
                    const arr = Array.from(host.querySelectorAll(sel)).map((el) => {
                        const r = el.getBoundingClientRect();
                        return Math.max(0, Math.round((r.bottom - baseRect.top) * SCALE));
                    });
                    return [...new Set(arr)].sort((a, b) => a - b);
                } catch (_e) { return []; }
            };
            const strongBreaks = measureBottoms(strongBreakSel);
            const weakBreaks = measureBottoms(weakBreakSel);

            /* Section headers should NEVER appear alone at the bottom of a
               page. Treat the TOP of each .sub-section-header (minus a small
               buffer) as a preferred cut point so the header starts a new
               page together with its first row. */
            const sectionHeaderTops = (() => {
                try {
                    return Array.from(host.querySelectorAll(".sub-section-header"))
                        .map((el) => {
                            const r = el.getBoundingClientRect();
                            return Math.max(0, Math.round((r.top - baseRect.top) * SCALE) - 4);
                        })
                        .filter((y) => y > 0)
                        .sort((a, b) => a - b);
                } catch (_e) { return []; }
            })();
            // Merge into strong breaks so the slicer prefers them
            for (const y of sectionHeaderTops) strongBreaks.push(y);
            strongBreaks.sort((a, b) => a - b);

            const canvas = await html2canvas(host, {
                scale: SCALE,
                backgroundColor: "#ffffff",
                useCORS: true,
                allowTaint: false,
                imageTimeout: 3000,
                logging: false
            });

            const pdf = new JsPDF({ unit: "mm", format: "a4", orientation: "portrait", compress: true });
            const pageWmm = pdf.internal.pageSize.getWidth();
            const pageHmm = pdf.internal.pageSize.getHeight();
            const marginMm = 0;          // banner runs edge-to-edge; content is padded inside
            const printWmm = pageWmm - marginMm * 2;
            const printHmm = pageHmm - 14;  // leave room for footer
            const pxPerMm = canvas.width / printWmm;
            const pagePxH = Math.floor(printHmm * pxPerMm);

            let renderedPx = 0;
            const totalPx = canvas.height;
            let pageIndex = 0;
            while (renderedPx < totalPx) {
                const remainingPx = totalPx - renderedPx;
                const maxSlicePx = Math.min(pagePxH, remainingPx);
                let cutPx = renderedPx + maxSlicePx;

                if (renderedPx + maxSlicePx < totalPx) {
                    const upper = renderedPx + maxSlicePx;
                    let best = -1;
                    for (const bp of strongBreaks) {
                        if (bp > renderedPx + 20 && bp <= upper && bp > best) best = bp;
                        if (bp > upper) break;
                    }
                    if (best <= 0) {
                        for (const bp of weakBreaks) {
                            if (bp > renderedPx + 20 && bp <= upper && bp > best) best = bp;
                            if (bp > upper) break;
                        }
                    }
                    if (best > 0) cutPx = best;
                }

                const slicePx = cutPx - renderedPx;
                const sliceCanvas = document.createElement("canvas");
                sliceCanvas.width = canvas.width;
                sliceCanvas.height = slicePx;
                const ctx = sliceCanvas.getContext("2d");
                ctx.fillStyle = "#ffffff";
                ctx.fillRect(0, 0, sliceCanvas.width, sliceCanvas.height);
                ctx.drawImage(canvas, 0, renderedPx, canvas.width, slicePx, 0, 0, canvas.width, slicePx);
                const dataUrl = sliceCanvas.toDataURL("image/jpeg", 0.92);
                const sliceHmm = slicePx / pxPerMm;
                if (pageIndex > 0) pdf.addPage();
                pdf.addImage(dataUrl, "JPEG", marginMm, 0, printWmm, sliceHmm, undefined, "FAST");

                // Footer: thin gold line + page x of y + invoice number
                pdf.setDrawColor(201, 164, 74);
                pdf.setLineWidth(0.3);
                pdf.line(14, pageHmm - 10, pageWmm - 14, pageHmm - 10);
                pdf.setFontSize(8);
                pdf.setTextColor(140, 140, 140);
                pdf.text(`Facture ${number || ""}`, 14, pageHmm - 5);
                pdf.text(`Page ${pageIndex + 1}`, pageWmm - 14, pageHmm - 5, { align: "right" });

                renderedPx = cutPx;
                pageIndex += 1;
            }

            const safeNumber = String(number || "facture").replace(/[^A-Za-z0-9_-]+/g, "_");
            const fileName = `Facture-${safeNumber}.pdf`;

            /* OneDrive intercepts any browser write that lands in a
               OneDrive-synced folder (Desktop/Documents) and replaces the
               file with a 0-byte cloud placeholder, so both
               showSaveFilePicker → writable.write(blob) AND <a download>
               into the default download folder produce a corrupt file
               that Edge can't load ("Unsafe attempt to load URL
               file:///… 'file:' URLs are treated as unique security
               origins").
               REAL fix: open the blob: URL in a new tab. The blob lives
               in memory so OneDrive can't touch it; the user previews in
               Edge's PDF viewer and saves via Ctrl+S.
               See /memories/repo/onedrive-pdf-save-bug.md. */
            let blob;
            try {
                blob = pdf.output("blob");
                if (!blob || blob.size < 1024) {
                    throw new Error(`PDF blob looks empty (${blob ? blob.size : 0} bytes)`);
                }
            } catch (blobErr) {
                console.error("[Invoice PDF] failed to build blob, falling back to pdf.save()", blobErr);
                pdf.save(fileName);
                blob = null;
            }
            if (blob) {
                let opened = false;
                let blobUrl = null;
                try {
                    blobUrl = URL.createObjectURL(blob);
                    const win = window.open(blobUrl, "_blank", "noopener");
                    if (win) {
                        try { win.document.title = fileName; } catch (_e) {}
                        opened = true;
                        console.log(`[Invoice PDF] opened in new tab (${blob.size} bytes):`, fileName);
                    } else {
                        console.warn("[Invoice PDF] window.open returned null (popup blocked?), falling back to anchor download");
                    }
                } catch (openErr) {
                    console.warn("[Invoice PDF] window.open failed, falling back to anchor download", openErr);
                }
                if (!opened) {
                    try {
                        const url = blobUrl || URL.createObjectURL(blob);
                        const a = document.createElement("a");
                        a.href = url;
                        a.download = fileName;
                        a.rel = "noopener";
                        a.target = "_blank";
                        a.style.display = "none";
                        document.body.appendChild(a);
                        a.click();
                        document.body.removeChild(a);
                        blobUrl = url;
                        console.log(`[Invoice PDF] downloaded via anchor (${blob.size} bytes):`, fileName);
                    } catch (anchorErr) {
                        console.error("[Invoice PDF] anchor download failed, falling back to pdf.save()", anchorErr);
                        pdf.save(fileName);
                    }
                }
                if (blobUrl) {
                    setTimeout(() => { try { URL.revokeObjectURL(blobUrl); } catch (_e) {} }, 5 * 60 * 1000);
                }
            }
        } catch (err) {
            console.error("[Invoice] PDF export failed", err);
            alert(tx("Échec de l'export PDF. Réessayez."));
        } finally {
            document.body.removeChild(host);
            setPdfBusy(false);
        }
    }, [number, pdfBusy, tx, localLogoUrl, companyProfile, projectDescription, clientName, contractorName, contractorRbq, dueDate, grandTotal, balance, taxesIncluded]);

    // ── Render helpers ──────────────────────────────────────────────
    const renderSectionRows = (section, title) => (
        <>
            <tr className="sub-section-header">
                <td colSpan="6" className="sub-section-title">{tx(title)}</td>
            </tr>
            {lines[section].map((line) => (
                <LineRow key={line.id} line={line} section={section} onUpdate={handleUpdate} onRemove={handleRemoveLine} />
            ))}
            <tr className="sub-add-row no-print">
                <td colSpan="7">
                    <button className="sub-add-line" type="button" onClick={() => handleAddLine(section)}>+ {tx("Ajouter une ligne")}</button>
                </td>
            </tr>
            <tr className="sub-subtotal-row">
                <td colSpan="5" className="sub-subtotal-label">{tx(`Sous-total ${title}`)}</td>
                <td colSpan="2" className="sub-subtotal-value">{formatCAD(sectionTotal(lines[section]))}</td>
            </tr>
        </>
    );

    const statusCfg = STATUS_CONFIG[status] || STATUS_CONFIG.brouillon;

    if (!activeInvoice && visibleInvoices.length === 0) {
        return (
            <section className="submission-section">
                <div className="inv-empty-state">
                    <div className="inv-empty-icon">🧾</div>
                    <h2 className="inv-empty-title">{tx("Aucune facture")}</h2>
                    <p className="inv-empty-hint">{tx("Crée une nouvelle facture ou convertis ta soumission active.")}</p>
                    <div className="inv-empty-actions">
                        <button className="sub-toolbar-btn sub-toolbar-btn--primary" type="button" onClick={handleNewInvoice}>+ {tx("Nouvelle facture vierge")}</button>
                        {submissionDraft && (
                            <button className="sub-toolbar-btn" type="button" onClick={handleImportFromSubmission}>
                                📋 {tx("Convertir la soumission active")}
                            </button>
                        )}
                    </div>
                </div>
            </section>
        );
    }

    return (
        <section className="submission-section inv-section">
            {/* ── Toolbar ─────────────────────────────────────────── */}
            <div className="submission-toolbar inv-toolbar no-print">
                <div className="sub-toolbar-left">
                    <div className="inv-title-block">
                        <span className="lux-eyebrow">{tx("Facturation")}</span>
                        <span className="proj-page-title">{tx("Factures")}</span>
                        <span className="inv-title-sub">
                            {activeInvoice?.number ? <>№ <strong style={{ color: "#e8c882" }}>{activeInvoice.number}</strong> · </> : null}
                            {activeInvoice?.clientName || tx("Sans client")}
                        </span>
                    </div>
                </div>
                <div className="sub-toolbar-right inv-toolbar-actions">
                    <button className="sub-toolbar-btn sub-toolbar-btn--primary" type="button" onClick={handlePrint}>
                        🖨 {tx("Imprimer / PDF")}
                    </button>
                    <button className="sub-toolbar-btn" type="button" onClick={handleDownloadPdf} disabled={pdfBusy}>
                        {pdfBusy ? `⏳ ${tx("Génération…")}` : `📄 ${tx("Télécharger PDF")}`}
                    </button>
                    <button className="sub-toolbar-btn" type="button" onClick={handleNewInvoice}>
                        + {tx("Nouvelle facture")}
                    </button>
                    {submissionDraft && (
                        <button className="sub-toolbar-btn" type="button" onClick={handleImportFromSubmission}>
                            📋 {tx("Convertir soumission")}
                        </button>
                    )}
                    <button
                        className="sub-toolbar-btn sub-toolbar-btn--primary"
                        type="button"
                        onClick={flushSave}
                        disabled={!activeInvoiceId || loadedInvoiceId !== activeInvoiceId}
                        title={tx("Forcer l'enregistrement immédiat de cette facture")}
                    >
                        {savedFlashAt ? `✅ ${tx("Enregistré")}` : `💾 ${tx("Enregistrer")}`}
                    </button>
                    <button className="sub-toolbar-btn" type="button" onClick={() => setShowList((v) => !v)}>
                        {showList ? tx("Fermer liste") : `📁 ${tx("Mes factures")} (${visibleInvoices.length})`}
                    </button>
                    <span className="inv-status-badge" style={{ background: statusCfg.color + "22", color: statusCfg.color, border: `1px solid ${statusCfg.color}55` }}>
                        {statusCfg.label}
                    </span>
                    {balance > 0 && <span className="inv-balance-badge">{tx("Solde")} {formatCAD(balance)}</span>}
                    <AideButton language={language} onClick={() => setIsAideOpen(true)} />
                </div>
            </div>
            <WorkspaceAide workspaceId="factures" language={language} isOpen={isAideOpen} onClose={() => setIsAideOpen(false)} />

            {/* ── Invoice list drawer ──────────────────────────────── */}
            {showList && (() => {
                const uniqueClients = Array.from(new Set(visibleInvoices.map((i) => (i.clientName || "").trim()).filter(Boolean))).sort();
                const search = listSearch.trim().toLowerCase();
                const filtered = visibleInvoices.filter((inv) => {
                    if (listFilterClient && (inv.clientName || "") !== listFilterClient) return false;
                    if (listFilterStatus && inv.status !== listFilterStatus) return false;
                    if (search) {
                        const blob = `${inv.number || ""} ${inv.clientName || ""} ${inv.dateIssued || ""}`.toLowerCase();
                        if (!blob.includes(search)) return false;
                    }
                    return true;
                });
                const hasFilter = listFilterClient || listFilterStatus || search;
                return (
                <div className="inv-list-drawer no-print">
                    <div className="inv-list-header">
                        <strong>{tx("Toutes les factures")} <span className="inv-list-count">({filtered.length}/{visibleInvoices.length})</span></strong>
                        <button type="button" className="sub-line-remove" onClick={() => setShowList(false)}>×</button>
                    </div>
                    <div className="inv-list-filters">
                        <input
                            type="search"
                            className="inv-list-filter-input"
                            placeholder={tx("Recherche (n°, client, date)...")}
                            value={listSearch}
                            onChange={(e) => setListSearch(e.target.value)}
                        />
                        <select className="inv-list-filter-input" value={listFilterClient} onChange={(e) => setListFilterClient(e.target.value)}>
                            <option value="">{tx("Tous les clients")}</option>
                            {uniqueClients.map((c) => <option key={c} value={c}>{c}</option>)}
                        </select>
                        <select className="inv-list-filter-input" value={listFilterStatus} onChange={(e) => setListFilterStatus(e.target.value)}>
                            <option value="">{tx("Tous les statuts")}</option>
                            {Object.entries(STATUS_CONFIG).map(([key, cfg]) => <option key={key} value={key}>{cfg.label}</option>)}
                        </select>
                        {hasFilter && (
                            <button type="button" className="inv-list-filter-clear" onClick={() => { setListFilterClient(""); setListFilterStatus(""); setListSearch(""); }}>
                                ✕ {tx("Réinitialiser")}
                            </button>
                        )}
                    </div>
                    <div className="inv-list-items">
                        {filtered.length === 0 ? (
                            <div className="inv-list-empty">{hasFilter ? tx("Aucune facture ne correspond aux filtres.") : tx("Aucune facture.")}</div>
                        ) : filtered.map((inv) => {
                            const cfg = STATUS_CONFIG[inv.status] || STATUS_CONFIG.brouillon;
                            const isUntagged = !inv.projectId;
                            return (
                                <div key={inv.id} className={`inv-list-item${inv.id === activeInvoiceId ? " inv-list-item--active" : ""}`} onClick={() => { setActiveInvoiceId(inv.id); setShowList(false); }}>
                                    <div className="inv-list-item-num">{inv.number}</div>
                                    <div className="inv-list-item-client">{inv.clientName || tx("Sans client")}</div>
                                    <div className="inv-list-item-date">{inv.dateIssued}</div>
                                    <span className="inv-status-badge inv-status-badge--sm" style={{ background: cfg.color + "22", color: cfg.color }}>{cfg.label}</span>
                                    {isUntagged && (
                                        <button
                                            className="sub-toolbar-btn"
                                            type="button"
                                            style={{ padding: "2px 8px", fontSize: 11, background: "#f59e0b22", color: "#f59e0b", border: "1px solid #f59e0b55" }}
                                            title={tx("Cette facture n'est rattachée à aucun projet. Cliquer pour l'associer au projet courant.")}
                                            onClick={(e) => {
                                                e.stopPropagation();
                                                setInvoices((prev) => prev.map((entry) => entry.id === inv.id
                                                    ? { ...entry, projectId: currentProjectId, projectName: currentProjectName, updatedAt: new Date().toISOString() }
                                                    : entry));
                                            }}
                                        >
                                            🔗 {tx("Rattacher")}
                                        </button>
                                    )}
                                    <button className="inv-list-delete no-print" type="button" onClick={(e) => { e.stopPropagation(); handleDeleteInvoice(inv.id); }} title="Supprimer">🗑</button>
                                </div>
                            );
                        })}
                    </div>
                </div>
                );
            })()}

            {/* ── Document ─────────────────────────────────────────── */}
            {activeInvoice && (
                <div className="submission-document" ref={documentRef}>
                    <div className="sub-doc-inner">

                        {/* Banner */}
                        <div className="sub-doc-banner">
                            <div className="sub-doc-banner-deco" aria-hidden="true">
                                <div className="sub-doc-banner-stripe s1"></div>
                                <div className="sub-doc-banner-stripe s2"></div>
                                <div className="sub-doc-banner-stripe s3"></div>
                                <div className="sub-doc-banner-stripe s4"></div>
                            </div>
                            <div className="sub-doc-logo-zone no-print" onClick={handleLogoClick} style={{ cursor: "pointer" }}>
                                {localLogoUrl
                                    ? <img src={localLogoUrl} alt="Logo" className="sub-doc-logo-img" />
                                    : <div className="sub-doc-logo-placeholder"><span>+ Logo</span></div>
                                }
                                <div className="sub-doc-logo-overlay no-print">Changer</div>
                            </div>
                            {localLogoUrl && (
                                <div className="sub-doc-logo-zone print-only">
                                    <img src={localLogoUrl} alt="Logo" className="sub-doc-logo-img" />
                                </div>
                            )}
                        </div>

                        {/* Title row */}
                        <div className="sub-doc-title-row">
                            <input className="sub-doc-input sub-doc-input--company-hero" value={contractorName}
                                onChange={(e) => setContractorName(e.target.value)} placeholder={tx("Nom de l'entreprise")} />
                            <span className="sub-doc-type-script">{tx("Facture")}</span>
                        </div>
                        <div className="sub-doc-title-divider"></div>

                        {/* Header grid */}
                        <div className="sub-doc-header">
                            <div className="sub-doc-header-left">
                                <table className="sub-doc-info-table">
                                    <tbody>
                                        <tr>
                                            <td className="sub-info-label">{tx("Facture n°")}</td>
                                            <td><input className="sub-doc-input sub-doc-input--meta" value={number} onChange={(e) => setNumber(e.target.value)} /></td>
                                        </tr>
                                        <tr>
                                            <td className="sub-info-label">{tx("Date")}</td>
                                            <td><input className="sub-doc-input sub-doc-input--meta" type="date" value={dateIssued} onChange={(e) => setDateIssued(e.target.value)} /></td>
                                        </tr>
                                        <tr>
                                            <td className="sub-info-label">{tx("Échéance")}</td>
                                            <td><input className="sub-doc-input sub-doc-input--meta" type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} /></td>
                                        </tr>
                                        {activeInvoice.sourceQuoteNumber && (
                                            <tr>
                                                <td className="sub-info-label">{tx("Réf. soumission")}</td>
                                                <td><span className="sub-info-value">{activeInvoice.sourceQuoteNumber}</span></td>
                                            </tr>
                                        )}
                                        <tr><td colSpan="2" style={{ paddingTop: "12px" }}></td></tr>
                                        <tr>
                                            <td className="sub-info-label" style={{ verticalAlign: "top", paddingTop: "4px" }}>{tx("Facturer à")}</td>
                                            <td>
                                                <div className="sub-info-client">
                                                    {savedClients.length > 0 && (
                                                        <select
                                                            className="sub-doc-input inv-client-picker no-print"
                                                            value=""
                                                            onChange={(e) => {
                                                                const c = savedClients.find((x) => x.id === e.target.value);
                                                                if (!c) return;
                                                                setClientName(c.name || "");
                                                                setClientEmail(c.email || "");
                                                                setClientPhone(c.phone || "");
                                                                const addrParts = [c.address, c.city, c.postalCode].filter(Boolean).join(", ");
                                                                if (addrParts) setClientAddress(addrParts);
                                                            }}
                                                            title={tx("Charger un client enregistré")}
                                                        >
                                                            <option value="">— {tx("Charger un client")} —</option>
                                                            {savedClients.map((c) => (
                                                                <option key={c.id} value={c.id}>{c.name}</option>
                                                            ))}
                                                        </select>
                                                    )}
                                                    <input className="sub-doc-input" value={clientName} onChange={(e) => setClientName(e.target.value)} placeholder={tx("Nom du client")} />
                                                    <input className="sub-doc-input" value={clientAddress} onChange={(e) => setClientAddress(e.target.value)} placeholder={tx("Adresse")} />
                                                    <input className="sub-doc-input" value={clientPhone} onChange={(e) => setClientPhone(e.target.value)} placeholder={tx("Téléphone")} />
                                                    <input className="sub-doc-input" value={clientEmail} onChange={(e) => setClientEmail(e.target.value)} placeholder={tx("Courriel")} />
                                                </div>
                                            </td>
                                        </tr>
                                        <tr>
                                            <td className="sub-info-label">{tx("Objet")}</td>
                                            <td><input className="sub-doc-input" value={projectDescription} onChange={(e) => setProjectDescription(e.target.value)} placeholder={tx("Description du projet")} /></td>
                                        </tr>
                                        {projectAddress && (
                                            <tr>
                                                <td className="sub-info-label">{tx("Adresse travaux")}</td>
                                                <td><input className="sub-doc-input" value={projectAddress} onChange={(e) => setProjectAddress(e.target.value)} placeholder={tx("Adresse des travaux")} /></td>
                                            </tr>
                                        )}
                                    </tbody>
                                </table>
                            </div>
                            <div className="sub-doc-header-right">
                                <div className="sub-doc-contact-block">
                                    {(companyProfile?.name || companyProfile?.address || companyProfile?.email) && (
                                        <button
                                            type="button"
                                            className="inv-use-myinfo-btn no-print"
                                            onClick={() => {
                                                if (companyProfile?.name) setContractorName(companyProfile.name);
                                                if (companyProfile?.address) setContractorAddress(companyProfile.address);
                                                if (companyProfile?.phone) setContractorPhone(companyProfile.phone);
                                                if (companyProfile?.email) setContractorEmail(companyProfile.email);
                                                if (companyProfile?.rbq) setContractorRbq(companyProfile.rbq);
                                                if (companyProfile?.logoUrl) setLocalLogoUrl(companyProfile.logoUrl);
                                            }}
                                            title={tx("Recharger mes infos d'entreprise enregistrées")}
                                        >
                                            🏢 {tx("Utiliser mes infos")}
                                        </button>
                                    )}
                                    <input className="sub-doc-input sub-doc-input--contact" value={contractorAddress} onChange={(e) => setContractorAddress(e.target.value)} placeholder={tx("Adresse de l'entreprise")} />
                                    <input className="sub-doc-input sub-doc-input--contact" value={contractorEmail} onChange={(e) => setContractorEmail(e.target.value)} placeholder={tx("Courriel")} />
                                    <input className="sub-doc-input sub-doc-input--contact" value={contractorPhone} onChange={(e) => setContractorPhone(e.target.value)} placeholder={tx("Téléphone")} />
                                    {contractorRbq && <span className="sub-doc-rbq">RBQ {contractorRbq}</span>}
                                    <input className="sub-doc-input sub-doc-input--contact sub-doc-input--rbq" value={contractorRbq} onChange={(e) => setContractorRbq(e.target.value)} placeholder="N° RBQ" />
                                    <div className="no-print" style={{ marginTop: "10px" }}>
                                        <label className="sub-doc-input sub-doc-input--contact" style={{ fontSize: "0.78rem", color: "#6b7280", display: "flex", alignItems: "center", gap: "6px" }}>
                                            <select value={status} onChange={(e) => setStatus(e.target.value)} className="sub-doc-input" style={{ fontSize: "0.78rem" }}>
                                                {Object.entries(STATUS_CONFIG).map(([key, cfg]) => (
                                                    <option key={key} value={key}>{cfg.label}</option>
                                                ))}
                                            </select>
                                        </label>
                                    </div>
                                </div>
                            </div>
                        </div>

                        {/* Lines table */}
                        <div className="sub-table-wrapper">
                            <table className="sub-table">
                                <thead>
                                    <tr className="sub-table-head">
                                        <th className="sub-th sub-th--desc">{tx("Description")}</th>
                                        <th className="sub-th sub-th--qty">{tx("Qté")}</th>
                                        <th className="sub-th sub-th--unit">{tx("Unité")}</th>
                                        <th className="sub-th sub-th--price">{tx("Prix unit.")}</th>
                                        <th className="sub-th sub-th--discount">{tx("Rabais %")}</th>
                                        <th className="sub-th sub-th--total">{tx("Total")}</th>
                                        <th className="sub-th no-print"></th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {renderSectionRows("labor", "Main-d'œuvre")}
                                    {renderSectionRows("material", "Matériaux")}
                                    {renderSectionRows("misc", "Divers")}
                                </tbody>
                            </table>
                        </div>

                        {/* Totals */}
                        <div className="sub-totals-block">
                            <table className="sub-totals-table">
                                <tbody>
                                    {totalDiscount > 0 ? (
                                        <>
                                            <tr className="sub-total-row" style={{ color: "#9ca3af" }}>
                                                <td className="sub-total-label">{tx("Sous-total brut")}</td>
                                                <td className="sub-total-value" style={{ textDecoration: "line-through" }}>{formatCAD(grossSubtotal)}</td>
                                            </tr>
                                            <tr className="sub-total-row" style={{ color: "#16a34a" }}>
                                                <td className="sub-total-label">{tx("Escompte entrepreneur")}</td>
                                                <td className="sub-total-value">−{formatCAD(totalDiscount)}</td>
                                            </tr>
                                            <tr className="sub-total-row">
                                                <td className="sub-total-label">{tx("Sous-total après escompte")}</td>
                                                <td className="sub-total-value">{formatCAD(subtotal)}</td>
                                            </tr>
                                        </>
                                    ) : (
                                        <tr className="sub-total-row">
                                            <td className="sub-total-label">{tx("Sous-total")}</td>
                                            <td className="sub-total-value">{formatCAD(subtotal)}</td>
                                        </tr>
                                    )}
                                    {taxesIncluded && <>
                                        <tr className="sub-total-row">
                                            <td className="sub-total-label">TPS (5%)</td>
                                            <td className="sub-total-value">{formatCAD(tps)}</td>
                                        </tr>
                                        <tr className="sub-total-row">
                                            <td className="sub-total-label">TVQ (9,975%)</td>
                                            <td className="sub-total-value">{formatCAD(tvq)}</td>
                                        </tr>
                                    </>}
                                    <tr className="sub-total-row sub-total-row--grand">
                                        <td className="sub-total-label">{tx("Total")}</td>
                                        <td className="sub-total-value sub-total-value--grand">{formatCAD(grandTotal)}</td>
                                    </tr>
                                    {totalPaid > 0 && <>
                                        <tr className="sub-total-row">
                                            <td className="sub-total-label inv-paid-label">{tx("Payé")}</td>
                                            <td className="sub-total-value inv-paid-value">−{formatCAD(totalPaid)}</td>
                                        </tr>
                                        <tr className="sub-total-row inv-balance-row">
                                            <td className="sub-total-label">{tx("Solde dû")}</td>
                                            <td className={`sub-total-value${balance <= 0 ? " inv-balance-zero" : " inv-balance-owing"}`}>{formatCAD(Math.max(0, balance))}</td>
                                        </tr>
                                    </>}
                                </tbody>
                            </table>
                            <div className="sub-tax-toggle no-print">
                                <label>
                                    <input type="checkbox" checked={taxesIncluded} onChange={(e) => setTaxesIncluded(e.target.checked)} />
                                    {" "}{tx("Taxes applicables (TPS + TVQ)")}
                                </label>
                            </div>
                        </div>

                        {/* ─── Échéancier de paiement (snapshot soumission) ─── */}
                        {showPaymentSchedule && Array.isArray(paymentTerms) && paymentTerms.length > 0 && submissionGrandTotal > 0 && (() => {
                            const totalPct = paymentTerms.reduce((s, t) => s + (Number(t.pct) || 0), 0);
                            /* Compute each milestone amount + cumulative + status. Status logic:
                               - "paid"     : full milestone amount is covered by cumulative payments so far
                               - "partial"  : payments cover only part of this milestone
                               - "next"     : first milestone that isn't fully paid (the one to invoice next)
                               - "upcoming" : remaining future milestones */
                            let cumulative = 0;
                            let nextAssigned = false;
                            const rows = paymentTerms.map((t, i) => {
                                const pctN = Number(t.pct) || 0;
                                const amount = Math.round(submissionGrandTotal * pctN / 100);
                                const milestoneStart = cumulative;
                                const milestoneEnd = cumulative + amount;
                                let statusKey;
                                let paidPortion = 0;
                                if (totalPaid >= milestoneEnd) {
                                    statusKey = "paid";
                                    paidPortion = amount;
                                } else if (totalPaid > milestoneStart) {
                                    statusKey = "partial";
                                    paidPortion = totalPaid - milestoneStart;
                                } else if (!nextAssigned) {
                                    statusKey = "next";
                                    nextAssigned = true;
                                } else {
                                    statusKey = "upcoming";
                                }
                                cumulative = milestoneEnd;
                                return { i, label: t.label, pctN, amount, statusKey, paidPortion };
                            });
                            const nextRow = rows.find((r) => r.statusKey === "next" || r.statusKey === "partial");
                            const remaining = Math.max(0, submissionGrandTotal - totalPaid);
                            const statusBadge = (key) => {
                                const map = {
                                    paid:     { label: tx("Payé"),               bg: "#dcfce7", color: "#166534", border: "#86efac" },
                                    partial:  { label: tx("Partiel"),            bg: "#fef3c7", color: "#92400e", border: "#fcd34d" },
                                    next:     { label: tx("Prochain versement"), bg: "#dbeafe", color: "#1e40af", border: "#93c5fd" },
                                    upcoming: { label: tx("À venir"),            bg: "#f3f4f6", color: "#4b5563", border: "#d1d5db" }
                                };
                                const cfg = map[key];
                                return (
                                    <span style={{
                                        display: "inline-block",
                                        padding: "3px 10px",
                                        borderRadius: "999px",
                                        background: cfg.bg,
                                        color: cfg.color,
                                        border: `1px solid ${cfg.border}`,
                                        fontSize: "0.72rem",
                                        fontWeight: 600,
                                        letterSpacing: "0.02em",
                                        whiteSpace: "nowrap"
                                    }}>{cfg.label}</span>
                                );
                            };
                            return (
                                <div className="sub-payment-section inv-payment-schedule">
                                    <p className="sub-doc-notes-label">{tx("Échéancier de paiement (soumission)")}</p>

                                    {nextRow && (
                                        <div className="inv-next-payment-callout" style={{
                                            display: "flex",
                                            flexWrap: "wrap",
                                            gap: "16px",
                                            alignItems: "center",
                                            justifyContent: "space-between",
                                            padding: "14px 18px",
                                            margin: "0 0 16px",
                                            background: "linear-gradient(135deg, #1e3a8a 0%, #1e40af 100%)",
                                            borderRadius: "12px",
                                            color: "#fff",
                                            boxShadow: "0 10px 24px -10px rgba(30,58,138,0.5)"
                                        }}>
                                            <div>
                                                <div style={{ fontSize: "0.7rem", letterSpacing: "0.15em", textTransform: "uppercase", color: "#bfdbfe", fontWeight: 700 }}>
                                                    {tx("Prochain versement à prévoir")}
                                                </div>
                                                <div style={{ fontFamily: "Georgia, 'Times New Roman', serif", fontSize: "1.25rem", marginTop: "4px", fontWeight: 500 }}>
                                                    {(nextRow.label && String(nextRow.label).trim()) ? nextRow.label : `${tx("Étape")} ${nextRow.i + 1}`}
                                                </div>
                                            </div>
                                            <div style={{ textAlign: "right" }}>
                                                <div style={{ fontSize: "0.7rem", letterSpacing: "0.12em", textTransform: "uppercase", color: "#bfdbfe", fontWeight: 700 }}>
                                                    {tx("Montant attendu")}
                                                </div>
                                                <div style={{ fontFamily: "Georgia, 'Times New Roman', serif", fontStyle: "italic", fontSize: "1.5rem", marginTop: "2px", color: "#fef3c7" }}>
                                                    {formatCAD(nextRow.statusKey === "partial" ? (nextRow.amount - nextRow.paidPortion) : nextRow.amount)}
                                                </div>
                                                <div style={{ fontSize: "0.7rem", color: "#bfdbfe", marginTop: "2px" }}>
                                                    {nextRow.pctN}% {tx("du contrat")}
                                                </div>
                                            </div>
                                        </div>
                                    )}

                                    <table className="sub-payment-table">
                                        <thead>
                                            <tr>
                                                <th>{tx("Étape")}</th>
                                                <th className="sub-payment-th--num">%</th>
                                                <th className="sub-payment-th--num">{tx("Montant (taxes incl.)")}</th>
                                                <th style={{ textAlign: "center" }}>{tx("Statut")}</th>
                                                <th className="sub-payment-th--action no-print" aria-label="actions"></th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {rows.map((r) => (
                                                <tr key={r.i} style={r.statusKey === "next" ? { background: "rgba(59,130,246,0.06)" } : undefined}>
                                                    <td>
                                                        <input
                                                            className="sub-payment-input sub-payment-input--label no-print"
                                                            type="text"
                                                            value={r.label || ""}
                                                            placeholder={`${tx("Étape")} ${r.i + 1}`}
                                                            onChange={(e) => {
                                                                const next = [...paymentTerms];
                                                                next[r.i] = { ...next[r.i], label: e.target.value };
                                                                setPaymentTerms(next);
                                                            }}
                                                        />
                                                        <span className="sub-payment-print-label print-only">{(r.label && String(r.label).trim()) ? r.label : `${tx("Étape")} ${r.i + 1}`}</span>
                                                    </td>
                                                    <td className="sub-payment-cell--num">
                                                        <input
                                                            className="sub-payment-input sub-payment-input--pct no-print"
                                                            type="number"
                                                            min="0"
                                                            max="100"
                                                            step="0.5"
                                                            value={paymentTerms[r.i]?.pct ?? ""}
                                                            onChange={(e) => {
                                                                const next = [...paymentTerms];
                                                                next[r.i] = { ...next[r.i], pct: e.target.value === "" ? "" : Number(e.target.value) };
                                                                setPaymentTerms(next);
                                                            }}
                                                        />
                                                        <span className="sub-payment-print-pct print-only">{r.pctN}%</span>
                                                    </td>
                                                    <td className="sub-payment-cell--num">
                                                        {formatCAD(r.amount)}
                                                        {r.statusKey === "partial" && (
                                                            <div style={{ fontSize: "0.7rem", color: "#92400e", fontWeight: 600, marginTop: "2px" }}>
                                                                {tx("Payé")} : {formatCAD(r.paidPortion)} · {tx("Reste")} : {formatCAD(r.amount - r.paidPortion)}
                                                            </div>
                                                        )}
                                                    </td>
                                                    <td style={{ textAlign: "center" }}>{statusBadge(r.statusKey)}</td>
                                                    <td className="sub-payment-cell--action no-print">
                                                        <button
                                                            type="button"
                                                            className="sub-payment-row-remove"
                                                            onClick={() => setPaymentTerms(paymentTerms.filter((_, j) => j !== r.i))}
                                                            title={tx("Supprimer cette étape")}
                                                            aria-label="Remove"
                                                        >×</button>
                                                    </td>
                                                </tr>
                                            ))}
                                            <tr className="sub-payment-total-row">
                                                <td><strong>{tx("Total contrat")}</strong></td>
                                                <td className="sub-payment-cell--num"><strong>{totalPct}%</strong></td>
                                                <td className="sub-payment-cell--num"><strong>{formatCAD(submissionGrandTotal)}</strong></td>
                                                <td style={{ textAlign: "center", color: "#6b7280", fontSize: "0.78rem" }}>
                                                    {totalPaid > 0
                                                        ? `${tx("Reçu")} ${formatCAD(totalPaid)} · ${tx("Reste")} ${formatCAD(remaining)}`
                                                        : tx("Aucun versement reçu")}
                                                </td>
                                                <td className="sub-payment-cell--action no-print"></td>
                                            </tr>
                                        </tbody>
                                    </table>

                                    {/* Edit toolbar (no-print) */}
                                    <div className="sub-payment-actions no-print" style={{ marginTop: "10px", display: "flex", flexWrap: "wrap", gap: "8px", alignItems: "center" }}>
                                        <button
                                            type="button"
                                            className="sub-payment-add-btn"
                                            onClick={() => setPaymentTerms([...paymentTerms, { label: "", pct: "" }])}
                                        >+ {tx("Ajouter une étape")}</button>
                                        {totalPct > 0 && Math.abs(totalPct - 100) > 0.01 && (
                                            <button
                                                type="button"
                                                className="sub-payment-add-btn sub-payment-normalize-btn"
                                                onClick={() => {
                                                    const next = paymentTerms.map((t) => ({
                                                        ...t,
                                                        pct: Math.round((Number(t.pct) || 0) * 100 / totalPct * 100) / 100
                                                    }));
                                                    setPaymentTerms(next);
                                                }}
                                                title={tx("Recalculer tous les pourcentages pour totaliser exactement 100%")}
                                            >⚖ {tx("Recalculer à 100%")}</button>
                                        )}
                                        {submissionDraft && Array.isArray(submissionDraft.paymentTerms) && submissionDraft.paymentTerms.length > 0 && (
                                            <button
                                                type="button"
                                                className="sub-payment-add-btn"
                                                onClick={() => {
                                                    if (!window.confirm(tx("Remplacer l'échéancier actuel par celui de la soumission active ?"))) return;
                                                    handleSyncScheduleFromSubmission();
                                                }}
                                                title={tx("Réimporter l'échéancier depuis la soumission active")}
                                            >🔄 {tx("Resynchroniser depuis la soumission")}</button>
                                        )}
                                        <label style={{ marginLeft: "auto", display: "inline-flex", alignItems: "center", gap: "6px", fontSize: "0.78rem", color: "#475569" }}>
                                            <span>{tx("Total contrat")} :</span>
                                            <input
                                                type="number"
                                                min="0"
                                                step="0.01"
                                                value={submissionGrandTotal || ""}
                                                onChange={(e) => setSubmissionGrandTotal(Number(e.target.value) || 0)}
                                                style={{ width: "120px", padding: "4px 8px", border: "1px solid #d1d5db", borderRadius: "6px", fontSize: "0.82rem" }}
                                                title={tx("Montant total du contrat utilisé pour calculer les $ de chaque étape")}
                                            />
                                            <span>$</span>
                                        </label>
                                        {Math.abs(totalPct - 100) > 0.01 && totalPct > 0 && (
                                            <span style={{ flex: "1 1 100%", color: "#b45309", fontSize: "0.78rem" }}>
                                                ⚠ {tx("Le total des étapes est de")} {totalPct}% — {tx("ajustez à 100%.")}
                                            </span>
                                        )}
                                    </div>

                                    {/* Modalités / notes textuelles (from submission notes) */}
                                    {notes && /versement|paiement|signature|livraison|chantier|d[ée]p[ôo]t/i.test(notes) && (
                                        <div style={{ marginTop: "10px", fontSize: "0.78rem", color: "#475569", fontStyle: "italic", lineHeight: 1.5 }}>
                                            {tx("Modalités convenues à la soumission")} : <span style={{ color: "#1f2937" }}>{notes.split("\n").find((l) => /versement|paiement|signature|livraison|chantier|d[ée]p[ôo]t/i.test(l)) || notes.split("\n")[0]}</span>
                                        </div>
                                    )}

                                    <div className="no-print" style={{ marginTop: "10px", fontSize: "0.75rem", color: "#6b7280" }}>
                                        {tx("Cet échéancier provient de la soumission")}
                                        {activeInvoice?.sourceQuoteNumber ? ` ${activeInvoice.sourceQuoteNumber}` : ""}
                                        {". "}{tx("Enregistrez chaque versement reçu ci-dessous pour mettre à jour automatiquement les statuts.")}
                                    </div>
                                </div>
                            );
                        })()}

                        {/* Empty-state affordance: when paymentTerms is empty, offer either
                           a manual "add" or a one-click import from the active submission. */}
                        {(!Array.isArray(paymentTerms) || paymentTerms.length === 0) && (
                            <div className="no-print" style={{
                                margin: "0 0 16px",
                                padding: "12px 16px",
                                background: "#fef9e7",
                                border: "1px dashed #e8c882",
                                borderRadius: "10px",
                                display: "flex",
                                flexWrap: "wrap",
                                alignItems: "center",
                                justifyContent: "space-between",
                                gap: "10px",
                                fontSize: "0.82rem",
                                color: "#78350f"
                            }}>
                                <span>
                                    {submissionDraft && Array.isArray(submissionDraft.paymentTerms) && submissionDraft.paymentTerms.length > 0
                                        ? tx("Cette facture n'a pas encore d'échéancier. Vous pouvez le synchroniser depuis la soumission active.")
                                        : tx("Aucun échéancier sur cette facture. Ajoutez une première étape pour commencer.")}
                                </span>
                                <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                                    {submissionDraft && Array.isArray(submissionDraft.paymentTerms) && submissionDraft.paymentTerms.length > 0 && (
                                        <button
                                            type="button"
                                            className="sub-toolbar-btn sub-toolbar-btn--primary"
                                            onClick={handleSyncScheduleFromSubmission}
                                        >
                                            📋 {tx("Importer l'échéancier")}
                                        </button>
                                    )}
                                    <button
                                        type="button"
                                        className="sub-toolbar-btn"
                                        onClick={() => {
                                            // Seed with a sensible default if the user wants to build it from scratch.
                                            const seedTotal = submissionGrandTotal > 0 ? submissionGrandTotal : grandTotal;
                                            setSubmissionGrandTotal(seedTotal);
                                            setPaymentTerms([
                                                { label: tx("À la signature"), pct: 30 },
                                                { label: tx("En cours de travaux"), pct: 40 },
                                                { label: tx("À la livraison"), pct: 30 }
                                            ]);
                                            setShowPaymentSchedule(true);
                                        }}
                                    >
                                        + {tx("Créer un échéancier 30/40/30")}
                                    </button>
                                </div>
                            </div>
                        )}

                        {/* Payments section */}
                        <div className="inv-payments-section">
                            <h3 className="inv-payments-title">{tx("Versements reçus")}</h3>
                            {(activeInvoice.payments || []).length > 0 ? (
                                <table className="inv-payments-table">
                                    <thead>
                                        <tr>
                                            <th className="inv-payment-th">{tx("Date")}</th>
                                            <th className="inv-payment-th">{tx("Méthode")}</th>
                                            <th className="inv-payment-th">{tx("Note")}</th>
                                            <th className="inv-payment-th inv-payment-th--amount">{tx("Montant")}</th>
                                            <th className="inv-payment-th no-print"></th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {(activeInvoice.payments || []).map((p) => (
                                            <PaymentRow key={p.id} payment={p} onRemove={handleRemovePayment} />
                                        ))}
                                    </tbody>
                                </table>
                            ) : (
                                <p className="inv-no-payments">{tx("Aucun versement enregistré.")}</p>
                            )}

                            {/* Add payment form */}
                            <div className="inv-add-payment no-print">
                                <strong className="inv-add-payment-title">{tx("Enregistrer un versement")}</strong>
                                <div className="inv-add-payment-row">
                                    <input type="date" className="inv-payment-input" value={newPaymentDate} onChange={(e) => setNewPaymentDate(e.target.value)} />
                                    <input type="number" className="inv-payment-input inv-payment-input--amount" min="0" step="0.01" placeholder={tx("Montant $")} value={newPaymentAmount} onChange={(e) => setNewPaymentAmount(e.target.value)} />
                                    <select className="inv-payment-input" value={newPaymentMethod} onChange={(e) => setNewPaymentMethod(e.target.value)}>
                                        <option>Virement</option>
                                        <option>Chèque</option>
                                        <option>Comptant</option>
                                        <option>Carte crédit</option>
                                        <option>Interac</option>
                                        <option>Autre</option>
                                    </select>
                                    <input type="text" className="inv-payment-input" placeholder={tx("Note (optionnel)")} value={newPaymentNote} onChange={(e) => setNewPaymentNote(e.target.value)} />
                                    <button className="sub-toolbar-btn sub-toolbar-btn--primary" type="button" onClick={handleAddPayment}>{tx("Ajouter")}</button>
                                </div>
                            </div>
                        </div>

                        {/* Notes */}
                        {notes && (
                            <div className="sub-notes-block">
                                <div className="sub-notes-label">{tx("Notes")}</div>
                                <textarea className="sub-notes-area" value={notes} onChange={(e) => setNotes(e.target.value)} rows={3} />
                            </div>
                        )}
                        {!notes && (
                            <div className="sub-notes-block no-print">
                                <div className="sub-notes-label">{tx("Notes")}</div>
                                <textarea className="sub-notes-area" value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} placeholder={tx("Conditions de paiement, modalités, remarques...")} />
                            </div>
                        )}
                    </div>
                </div>
            )}
        </section>
    );
});

export default InvoiceSection;
