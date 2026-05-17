/**
 * provinceDataLoader.js
 *
 * Loads and normalizes all Canadian province renovation data:
 *   - Labor rate books  (provinces/XX/labor-rate-books.json)
 *   - Material price baskets (provinces/XX/material-price-baskets.json)
 *   - Market context / renovation cost ranges (provinces/XX/market-context.json)
 *
 * Each province folder lives under Backend/data/provinces/{provinceCode}/.
 * QC data is handled separately at the root level; this loader covers ON, BC, AB,
 * MB, SK, NB, NS, NL, and PE.
 */

const path = require("path");
const { normalizeLaborRateBookCatalog } = require("./laborRateBookCatalog");
const { getApprovedMaterialPriceBaskets, normalizeMaterialPriceBasketCatalog } = require("./materialPriceBasketCatalog");

const PROVINCES_DIR = path.join(__dirname, "..", "data", "provinces");

// All non-QC provinces we manage
const PROVINCE_CODES = ["ON", "BC", "AB", "MB", "SK", "NB", "NS", "NL", "PE"];

// ─── helpers ──────────────────────────────────────────────────────────────────

function tryRequire(filePath) {
    try {
        // eslint-disable-next-line import/no-dynamic-require
        return require(filePath);
    } catch {
        return null;
    }
}

function normalizeText(value = "") {
    return String(value || "")
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()
        .trim();
}

// ─── province labor books ─────────────────────────────────────────────────────

/**
 * Returns an array of all approved labor rate book objects from every province.
 * Uses the same normalizeLaborRateBookCatalog utility as the main service.
 */
function loadProvinceLaborRateBooks() {
    const allBooks = [];

    for (const code of PROVINCE_CODES) {
        const rawCatalog = tryRequire(path.join(PROVINCES_DIR, code, "labor-rate-books.json"));
        if (!rawCatalog) continue;

        const catalog = normalizeLaborRateBookCatalog(rawCatalog);
        const books = Array.isArray(catalog.books) ? catalog.books : [];

        for (const book of books) {
            if (normalizeText(book?.reviewStatus || "approved") === "approved") {
                allBooks.push({ ...book, provinceCode: code });
            }
        }
    }

    return allBooks;
}

// ─── province material baskets ────────────────────────────────────────────────

/**
 * Loads all approved material basket ITEM entries from every province.
 * These are flat item-level entries (like the base QC baskets), one per item per basket.
 */
function loadProvinceMaterialPriceBaskets() {
    const allEntries = [];

    for (const code of PROVINCE_CODES) {
        const rawCatalog = tryRequire(path.join(PROVINCES_DIR, code, "material-price-baskets.json"));
        if (!rawCatalog) continue;

        // Build flat entries from the baskets array
        const baskets = Array.isArray(rawCatalog.baskets) ? rawCatalog.baskets : [];

        for (const basket of baskets) {
            const region = String(basket.region || "").trim();
            if (!region) continue;

            const items = Array.isArray(basket.items) ? basket.items : [];

            for (const item of items) {
                // Shape matches the existing material basket entry format
                allEntries.push({
                    id: String(item.id || "").trim(),
                    label: String(item.label || "").trim(),
                    region,
                    provinceCode: code,
                    roomKinds: Array.isArray(item.roomKinds) ? item.roomKinds : [],
                    unit: String(item.unit || "each").trim(),
                    observedPriceRange: {
                        low: Number(item.lowPrice) || 0,
                        high: Number(item.highPrice) || 0
                    },
                    midPrice: Number(item.midPrice) || 0,
                    appliesToElements: Array.isArray(item.appliesToElements) ? item.appliesToElements : [],
                    qualityTier: String(item.qualityTier || "standard").trim(),
                    notes: Array.isArray(item.notes) ? item.notes : (item.notes ? [item.notes] : []),
                    reviewStatus: "approved",
                    rightsStatus: "internal-use",
                    isDerivedRegionalBasket: false
                });
            }
        }
    }

    return allEntries;
}

// ─── province market context (renovation cost ranges) ────────────────────────

/**
 * Returns renovation cost ranges keyed by region label.
 * Format:  { [regionLabel]: { roomKinds: { kitchen: { tiers: {...} }, ... } } }
 */
function loadProvinceRenovationCostRanges() {
    const rangesByRegion = {};

    for (const code of PROVINCE_CODES) {
        const rawContext = tryRequire(path.join(PROVINCES_DIR, code, "market-context.json"));
        if (!rawContext?.renovationCostRanges) continue;

        const { renovationCostRanges } = rawContext;
        const roomKinds = renovationCostRanges?.roomKinds;

        if (!roomKinds || typeof roomKinds !== "object") continue;

        // Collect unique regions mentioned in the entries
        const entries = Array.isArray(rawContext.entries) ? rawContext.entries : [];
        const regions = new Set();

        for (const entry of entries) {
            (entry.regions || []).forEach((r) => regions.add(r));
            (entry.cities || []).forEach((c) => regions.add(c));
        }

        // Index the ranges under every region name mentioned in the market-context entries
        for (const region of regions) {
            if (!region) continue;
            rangesByRegion[region] = { roomKinds, dataLabel: renovationCostRanges.dataLabel, notes: renovationCostRanges.notes };
        }
    }

    return rangesByRegion;
}

// ─── province labor books indexed by region ───────────────────────────────────

let _cachedLaborBooks = null;
let _cachedMaterialBaskets = null;
let _cachedCostRanges = null;

function getProvinceLaborRateBooks() {
    if (!_cachedLaborBooks) _cachedLaborBooks = loadProvinceLaborRateBooks();
    return _cachedLaborBooks;
}

function getProvinceMaterialPriceBaskets() {
    if (!_cachedMaterialBaskets) _cachedMaterialBaskets = loadProvinceMaterialPriceBaskets();
    return _cachedMaterialBaskets;
}

function getProvinceRenovationCostRanges() {
    if (!_cachedCostRanges) _cachedCostRanges = loadProvinceRenovationCostRanges();
    return _cachedCostRanges;
}

/**
 * Given a resolved region label, find the renovation cost ranges for that region.
 * Falls back to a fuzzy search by first word.
 */
function findRenovationCostRangesForRegion(resolvedRegion = "") {
    const ranges = getProvinceRenovationCostRanges();
    const normalizedTarget = normalizeText(resolvedRegion);

    // Exact match first
    for (const [key, value] of Object.entries(ranges)) {
        if (normalizeText(key) === normalizedTarget) return value;
    }

    // Partial match (target contains key or key contains target)
    for (const [key, value] of Object.entries(ranges)) {
        const normalizedKey = normalizeText(key);
        if (normalizedTarget.includes(normalizedKey) || normalizedKey.includes(normalizedTarget)) return value;
    }

    return null;
}

module.exports = {
    getProvinceLaborRateBooks,
    getProvinceMaterialPriceBaskets,
    getProvinceRenovationCostRanges,
    findRenovationCostRangesForRegion
};
