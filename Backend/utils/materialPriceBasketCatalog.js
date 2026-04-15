const fs = require("fs/promises");
const path = require("path");

const DEFAULT_MATERIAL_PRICE_BASKET_CATALOG_PATH = path.join(__dirname, "..", "data", "material-price-baskets.json");
const REVIEW_STATUS_VALUES = ["approved", "pending-review", "rejected"];
const RIGHTS_STATUS_VALUES = ["internal-use", "licensed", "customer-consented", "public-facts-only"];
const QUALITY_TIER_VALUES = ["economy", "standard", "premium", "luxury"];

function sanitizeString(value = "") {
    return typeof value === "string" ? value.trim() : "";
}

function normalizeStringList(values = []) {
    return Array.from(new Set((Array.isArray(values) ? values : [])
        .map((value) => sanitizeString(value))
        .filter(Boolean)));
}

function normalizeNumber(value, fallbackValue = 0) {
    const numericValue = Number(value);
    return Number.isFinite(numericValue) ? numericValue : fallbackValue;
}

function normalizeRange(rawRange = {}, fallbackLow = 0, fallbackHigh = 0) {
    const low = normalizeNumber(rawRange.low, fallbackLow);
    const high = normalizeNumber(rawRange.high, Math.max(low, fallbackHigh));

    return {
        low,
        high: high >= low ? high : low
    };
}

function buildMaterialPriceBasketEntry(rawEntry = {}, index = 0, defaultRegion = "Quebec") {
    return {
        id: sanitizeString(rawEntry.id) || `material-price-basket-${index + 1}`,
        label: sanitizeString(rawEntry.label) || `Material basket ${index + 1}`,
        region: sanitizeString(rawEntry.region || defaultRegion) || defaultRegion,
        roomKinds: normalizeStringList(rawEntry.roomKinds || [rawEntry.roomKind]),
        appliesToElements: normalizeStringList(rawEntry.appliesToElements),
        familyId: sanitizeString(rawEntry.familyId) || `family-${index + 1}`,
        qualityTier: QUALITY_TIER_VALUES.includes(sanitizeString(rawEntry.qualityTier)) ? sanitizeString(rawEntry.qualityTier) : "standard",
        unitBasis: sanitizeString(rawEntry.unitBasis) || "package",
        effectiveDate: sanitizeString(rawEntry.effectiveDate),
        validThrough: sanitizeString(rawEntry.validThrough),
        sourceLabel: sanitizeString(rawEntry.sourceLabel),
        sourceKind: sanitizeString(rawEntry.sourceKind) || "benchmark-blend",
        rightsStatus: RIGHTS_STATUS_VALUES.includes(sanitizeString(rawEntry.rightsStatus)) ? sanitizeString(rawEntry.rightsStatus) : "public-facts-only",
        reviewStatus: REVIEW_STATUS_VALUES.includes(sanitizeString(rawEntry.reviewStatus)) ? sanitizeString(rawEntry.reviewStatus) : "approved",
        confidenceLabel: sanitizeString(rawEntry.confidenceLabel) || "medium",
        observedPriceRange: normalizeRange(rawEntry.observedPriceRange),
        leadTimeDays: normalizeRange(rawEntry.leadTimeDays),
        supplierGroups: normalizeStringList(rawEntry.supplierGroups),
        includedMaterials: normalizeStringList(rawEntry.includedMaterials).slice(0, 12),
        notes: normalizeStringList(rawEntry.notes).slice(0, 8)
    };
}

function normalizeMaterialPriceBasketCatalog(rawCatalog = {}) {
    const rawEntries = Array.isArray(rawCatalog?.entries)
        ? rawCatalog.entries
        : (Array.isArray(rawCatalog?.baskets) ? rawCatalog.baskets : []);
    const defaultRegion = sanitizeString(rawCatalog?.region || "Quebec") || "Quebec";

    return {
        catalogVersion: Number(rawCatalog?.catalogVersion) || 1,
        datasetLabel: sanitizeString(rawCatalog?.datasetLabel || "Reviewed material price baskets") || "Reviewed material price baskets",
        region: defaultRegion,
        entries: rawEntries
            .filter((entry) => entry && typeof entry === "object")
            .map((entry, index) => buildMaterialPriceBasketEntry(entry, index, defaultRegion))
    };
}

function getApprovedMaterialPriceBaskets(entries = []) {
    return (Array.isArray(entries) ? entries : []).filter((entry) => sanitizeString(entry?.reviewStatus) === "approved");
}

function validateMaterialPriceBasketCatalog(rawCatalog = {}) {
    const normalizedCatalog = normalizeMaterialPriceBasketCatalog(rawCatalog);
    const errors = [];
    const seenIds = new Set();

    if (normalizedCatalog.entries.length === 0) {
        errors.push("The material price basket catalog must include at least one entry.");
    }

    normalizedCatalog.entries.forEach((entry, index) => {
        const label = `Entry ${index + 1} (${entry.id})`;

        if (seenIds.has(entry.id)) {
            errors.push(`${label} has a duplicate id.`);
        }

        seenIds.add(entry.id);

        if (!entry.effectiveDate) {
            errors.push(`${label} must define an effectiveDate.`);
        }

        if (entry.roomKinds.length === 0) {
            errors.push(`${label} must define at least one room kind.`);
        }

        if (entry.appliesToElements.length === 0) {
            errors.push(`${label} must define appliesToElements.`);
        }

        if (entry.observedPriceRange.high <= 0) {
            errors.push(`${label} must define an observedPriceRange.`);
        }

        if (entry.includedMaterials.length === 0) {
            errors.push(`${label} must define includedMaterials.`);
        }
    });

    return {
        isValid: errors.length === 0,
        errors,
        normalizedCatalog
    };
}

async function writeMaterialPriceBasketCatalog(filePath = DEFAULT_MATERIAL_PRICE_BASKET_CATALOG_PATH, rawCatalog = {}) {
    const resolvedPath = path.resolve(filePath);
    const { isValid, errors, normalizedCatalog } = validateMaterialPriceBasketCatalog(rawCatalog);

    if (!isValid) {
        const error = new Error(`Invalid material price basket catalog: ${errors.join(" ")}`);
        error.details = { errors };
        throw error;
    }

    await fs.mkdir(path.dirname(resolvedPath), { recursive: true });
    await fs.writeFile(resolvedPath, `${JSON.stringify(normalizedCatalog, null, 2)}\n`, "utf8");
    return normalizedCatalog;
}

module.exports = {
    DEFAULT_MATERIAL_PRICE_BASKET_CATALOG_PATH,
    getApprovedMaterialPriceBaskets,
    normalizeMaterialPriceBasketCatalog,
    validateMaterialPriceBasketCatalog,
    writeMaterialPriceBasketCatalog
};