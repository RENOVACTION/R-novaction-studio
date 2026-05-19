/* Catalogue de prix de détail QC — pont avec la base seedée
 * `Frontend/src/data/material-retail-prices-qc-2026.json`.
 *
 * Logique de match :
 *  1. Match exact sur `label_fr`.
 *  2. Match insensible (lowercase + retrait des espaces/accents/ponctuation).
 *
 * Utilisé par bomPricing.js#getBomItemPriceRange comme première source,
 * AVANT de tomber dans le BOM_PRICE_BOOK historique. Comme le user choisit
 * une variante dans BomCustomizerModal, le nom final qui arrive ici est
 * souvent un libellé de bomVariants.js — donc on doit pouvoir le matcher.
 */

import RETAIL from "../data/material-retail-prices-qc-2026.json";

function normalizeKey(s) {
    if (!s || typeof s !== "string") return "";
    return s
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()
        .replace(/[″"'`]/g, "")
        .replace(/[^a-z0-9]+/g, " ")
        .trim();
}

const EXACT_INDEX = new Map();
const NORMALIZED_INDEX = new Map();

for (const item of RETAIL.items || []) {
    if (!item || !item.label_fr) continue;
    EXACT_INDEX.set(item.label_fr, item);
    const key = normalizeKey(item.label_fr);
    if (key && !NORMALIZED_INDEX.has(key)) {
        NORMALIZED_INDEX.set(key, item);
    }
}

export function getRetailPriceForVariant(name) {
    if (!name) return null;
    if (EXACT_INDEX.has(name)) {
        const it = EXACT_INDEX.get(name);
        return it.price && Number.isFinite(it.price.low) ? { low: it.price.low, high: it.price.high } : null;
    }
    const key = normalizeKey(name);
    if (NORMALIZED_INDEX.has(key)) {
        const it = NORMALIZED_INDEX.get(key);
        return it.price && Number.isFinite(it.price.low) ? { low: it.price.low, high: it.price.high } : null;
    }
    return null;
}

export function getRetailItemEntry(name) {
    if (!name) return null;
    if (EXACT_INDEX.has(name)) return EXACT_INDEX.get(name);
    const key = normalizeKey(name);
    return NORMALIZED_INDEX.get(key) || null;
}

export function getRetailCatalogMetadata() {
    return RETAIL.metadata || null;
}

export function getRetailCatalogSize() {
    return (RETAIL.items || []).length;
}
