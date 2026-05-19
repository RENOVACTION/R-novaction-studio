/* ───────────────────────────────────────────────────────────────────
 *  invoiceStorage.js
 *
 *  Helpers de persistance localStorage extraits de InvoiceSection.jsx
 *  — Phase 2.1b. Encapsule la lecture/écriture des factures
 *  (`reno-invoices`) et la fusion des clients (`reno-clients` +
 *  `desiagn-client-directory`).
 *
 *  L'écriture `saveInvoices` émet un `CustomEvent("reno-invoices-updated")`
 *  same-tab car le navigateur ne déclenche `storage` que dans les autres
 *  onglets (dashboard/projets ne se rafraîchiraient pas sans ça).
 *
 *  Ces helpers seront le pivot pour le futur passage vers Supabase :
 *  remplacer ces deux fonctions changera la source de vérité sans
 *  toucher au composant.
 * ──────────────────────────────────────────────────────────────────── */

export const INVOICES_STORAGE_KEY = "reno-invoices";
export const INVOICES_UPDATED_EVENT = "reno-invoices-updated";

export function loadInvoices() {
    try {
        const raw = localStorage.getItem(INVOICES_STORAGE_KEY);
        if (!raw) return [];
        return JSON.parse(raw) || [];
    } catch {
        return [];
    }
}

export function saveInvoices(invoices) {
    try {
        localStorage.setItem(INVOICES_STORAGE_KEY, JSON.stringify(invoices));
        try {
            window.dispatchEvent(new CustomEvent(INVOICES_UPDATED_EVENT));
        } catch { /* ignore */ }
    } catch {
        /* ignore */
    }
}

/* Fusionne les clients du CRM (`reno-clients`) et de l'annuaire des
 * soumissions (`desiagn-client-directory`) en évitant les doublons
 * par nom (clé : nom en minuscules trim). Le CRM est prioritaire ;
 * l'annuaire ne fait que combler les champs manquants. */
export function loadSavedClients() {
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
