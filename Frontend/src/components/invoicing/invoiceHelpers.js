/* ───────────────────────────────────────────────────────────────────
 *  invoiceHelpers.js
 *
 *  Helpers purs (taux, formatage, math de ligne, dates, identifiants)
 *  extraits de InvoiceSection.jsx — Phase 2.1a du grand refactor.
 *  Aucun side-effect, aucune dépendance React. Réutilisables ailleurs
 *  (futur état de compte client, export CSV, dashboard, etc.).
 * ──────────────────────────────────────────────────────────────────── */

// ─── Constants ──────────────────────────────────────────────────────
export const TPS_RATE = 0.05;
export const TVQ_RATE = 0.09975;

export const STATUS_CONFIG = {
    brouillon:  { label: "Brouillon",   color: "#6b7280" },
    envoyée:    { label: "Envoyée",     color: "#2563eb" },
    partielle:  { label: "Partielle",   color: "#d97706" },
    payée:      { label: "Payée",       color: "#16a34a" },
    souffrance: { label: "En souffrance", color: "#dc2626" }
};

// ─── Identifiers & dates ────────────────────────────────────────────
export function generateInvoiceNumber() {
    const now = new Date();
    const yy = String(now.getFullYear()).slice(2);
    const mm = String(now.getMonth() + 1).padStart(2, "0");
    const dd = String(now.getDate()).padStart(2, "0");
    const rnd = String(Math.floor(Math.random() * 9000) + 1000);
    return `FAC-${yy}${mm}${dd}-${rnd}`;
}

export function getTodayString() {
    return new Date().toISOString().slice(0, 10);
}

export function getDueDateString() {
    const d = new Date();
    d.setDate(d.getDate() + 30);
    return d.toISOString().slice(0, 10);
}

// ─── Formatting ─────────────────────────────────────────────────────
export function formatCAD(value) {
    return new Intl.NumberFormat("fr-CA", {
        style: "currency",
        currency: "CAD",
        maximumFractionDigits: 2
    }).format(Number(value) || 0);
}

// ─── Line / section math ────────────────────────────────────────────
export function lineDiscountPercent(line) {
    const v = Number(line?.discountPercent);
    if (!Number.isFinite(v) || v <= 0) return 0;
    return Math.min(100, Math.max(0, v));
}

export function lineGrossTotal(line) {
    return Math.round((Number(line?.qty) || 0) * (Number(line?.unitPrice) || 0));
}

export function lineDiscountAmount(line) {
    return Math.round(lineGrossTotal(line) * lineDiscountPercent(line) / 100);
}

export function lineTotal(line) {
    return lineGrossTotal(line) - lineDiscountAmount(line);
}

export function sectionTotal(lines) {
    return lines.reduce((sum, l) => sum + lineTotal(l), 0);
}

export function sectionDiscount(lines) {
    return lines.reduce((sum, l) => sum + lineDiscountAmount(l), 0);
}
