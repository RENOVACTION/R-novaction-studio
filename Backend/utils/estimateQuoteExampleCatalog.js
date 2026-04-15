const fs = require("fs/promises");
const path = require("path");

const DEFAULT_ESTIMATE_QUOTE_EXAMPLE_CATALOG_PATH = path.join(__dirname, "..", "data", "estimate-quote-examples.json");
const SOURCE_KIND_VALUES = ["user-provided-example", "internal-template", "training-example"];
const RIGHTS_STATUS_VALUES = ["internal-use", "review-only", "rights-unclear"];
const REVIEW_STATUS_VALUES = ["approved", "pending-review", "rejected"];
const CONFIDENCE_LABEL_VALUES = ["low", "medium", "high"];

function sanitizeString(value = "") {
    return typeof value === "string" ? value.trim() : "";
}

function normalizeStringList(values = []) {
    return Array.from(new Set((Array.isArray(values) ? values : [])
        .map((value) => sanitizeString(value))
        .filter(Boolean)));
}

function normalizePositiveNumber(value) {
    const numericValue = Number(value);

    if (!Number.isFinite(numericValue) || numericValue < 0) {
        return null;
    }

    return Number(numericValue.toFixed(2));
}

function normalizeEnumString(value, allowedValues = [], fallbackValue = "") {
    const normalizedValue = sanitizeString(value);
    return allowedValues.includes(normalizedValue) ? normalizedValue : fallbackValue;
}

function normalizeDimensions(dimensions = null) {
    if (!dimensions || typeof dimensions !== "object" || Array.isArray(dimensions)) {
        return null;
    }

    const widthFt = normalizePositiveNumber(dimensions.widthFt);
    const lengthFt = normalizePositiveNumber(dimensions.lengthFt);
    const floorAreaSqFt = normalizePositiveNumber(dimensions.floorAreaSqFt);

    if (widthFt === null && lengthFt === null && floorAreaSqFt === null) {
        return null;
    }

    return {
        widthFt,
        lengthFt,
        floorAreaSqFt
    };
}

function buildLineItem(rawLineItem = {}, index = 0) {
    return {
        label: sanitizeString(rawLineItem.label) || `Poste ${index + 1}`,
        amount: normalizePositiveNumber(rawLineItem.amount),
        category: sanitizeString(rawLineItem.category || "general") || "general"
    };
}

function buildQuoteExampleEntry(rawEntry = {}, index = 0) {
    const roomKinds = normalizeStringList(rawEntry.roomKinds || [rawEntry.roomKind]);

    return {
        id: sanitizeString(rawEntry.id) || `estimate-quote-example-${index + 1}`,
        sourceKind: normalizeEnumString(rawEntry.sourceKind, SOURCE_KIND_VALUES, "user-provided-example"),
        sourceLabel: sanitizeString(rawEntry.sourceLabel || "Illustrative quote example") || "Illustrative quote example",
        rightsStatus: normalizeEnumString(rawEntry.rightsStatus, RIGHTS_STATUS_VALUES, "internal-use"),
        reviewStatus: normalizeEnumString(rawEntry.reviewStatus, REVIEW_STATUS_VALUES, "pending-review"),
        confidenceLabel: normalizeEnumString(rawEntry.confidenceLabel, CONFIDENCE_LABEL_VALUES, "medium"),
        roomKinds,
        roomFamily: sanitizeString(rawEntry.roomFamily || roomKinds[0] || "any") || "any",
        scopeFamily: sanitizeString(rawEntry.scopeFamily || "general") || "general",
        qualityLabel: sanitizeString(rawEntry.qualityLabel || "standard") || "standard",
        summary: sanitizeString(rawEntry.summary),
        changedElements: normalizeStringList(rawEntry.changedElements),
        dimensions: normalizeDimensions(rawEntry.dimensions),
        lineItems: (Array.isArray(rawEntry.lineItems) ? rawEntry.lineItems : [])
            .filter((lineItem) => lineItem && typeof lineItem === "object")
            .map((lineItem, lineIndex) => buildLineItem(lineItem, lineIndex)),
        notes: normalizeStringList(rawEntry.notes).slice(0, 8)
    };
}

function normalizeEstimateQuoteExampleCatalog(rawCatalog = {}) {
    const rawEntries = Array.isArray(rawCatalog?.entries)
        ? rawCatalog.entries
        : (Array.isArray(rawCatalog?.examples) ? rawCatalog.examples : []);

    return {
        catalogVersion: Number(rawCatalog?.catalogVersion) || 1,
        datasetLabel: sanitizeString(rawCatalog?.datasetLabel || "Illustrative renovation quote example catalog") || "Illustrative renovation quote example catalog",
        region: sanitizeString(rawCatalog?.region || "Quebec") || "Quebec",
        entries: rawEntries
            .filter((entry) => entry && typeof entry === "object")
            .map((entry, index) => buildQuoteExampleEntry(entry, index))
    };
}

function getApprovedEstimateQuoteExamples(entries = []) {
    return (Array.isArray(entries) ? entries : []).filter((entry) => sanitizeString(entry?.reviewStatus) === "approved");
}

function validateEstimateQuoteExampleCatalog(rawCatalog = {}) {
    const rawEntries = Array.isArray(rawCatalog?.entries)
        ? rawCatalog.entries
        : (Array.isArray(rawCatalog?.examples) ? rawCatalog.examples : []);
    const normalizedCatalog = normalizeEstimateQuoteExampleCatalog(rawCatalog);
    const errors = [];
    const seenIds = new Set();

    normalizedCatalog.entries.forEach((entry, index) => {
        const label = `Entry ${index + 1} (${entry.id})`;
        const rawEntry = rawEntries[index] || {};
        const rawSourceKind = sanitizeString(rawEntry.sourceKind);
        const rawRightsStatus = sanitizeString(rawEntry.rightsStatus);
        const rawReviewStatus = sanitizeString(rawEntry.reviewStatus);
        const rawConfidenceLabel = sanitizeString(rawEntry.confidenceLabel);

        if (seenIds.has(entry.id)) {
            errors.push(`${label} has a duplicate id.`);
        }

        seenIds.add(entry.id);

        if (rawSourceKind && !SOURCE_KIND_VALUES.includes(rawSourceKind)) {
            errors.push(`${label} has an invalid sourceKind.`);
        }

        if (rawRightsStatus && !RIGHTS_STATUS_VALUES.includes(rawRightsStatus)) {
            errors.push(`${label} has an invalid rightsStatus.`);
        }

        if (rawReviewStatus && !REVIEW_STATUS_VALUES.includes(rawReviewStatus)) {
            errors.push(`${label} has an invalid reviewStatus.`);
        }

        if (rawConfidenceLabel && !CONFIDENCE_LABEL_VALUES.includes(rawConfidenceLabel)) {
            errors.push(`${label} has an invalid confidenceLabel.`);
        }

        if (entry.roomKinds.length === 0) {
            errors.push(`${label} must define at least one room kind.`);
        }

        if (!entry.summary) {
            errors.push(`${label} must define a summary.`);
        }

        if (!entry.dimensions || entry.dimensions.floorAreaSqFt === null) {
            errors.push(`${label} must define dimensions.floorAreaSqFt.`);
        }

        if (entry.lineItems.length === 0) {
            errors.push(`${label} must define at least one line item.`);
        }

        if (entry.lineItems.some((lineItem) => lineItem.amount === null)) {
            errors.push(`${label} contains a line item without a valid amount.`);
        }
    });

    return {
        isValid: errors.length === 0,
        errors,
        normalizedCatalog
    };
}

async function writeEstimateQuoteExampleCatalog(filePath = DEFAULT_ESTIMATE_QUOTE_EXAMPLE_CATALOG_PATH, rawCatalog = {}) {
    const resolvedPath = path.resolve(filePath);
    const { isValid, errors, normalizedCatalog } = validateEstimateQuoteExampleCatalog(rawCatalog);

    if (!isValid) {
        const error = new Error(`Invalid estimate quote example catalog: ${errors.join(" ")}`);
        error.details = { errors };
        throw error;
    }

    await fs.mkdir(path.dirname(resolvedPath), { recursive: true });
    await fs.writeFile(resolvedPath, `${JSON.stringify(normalizedCatalog, null, 2)}\n`, "utf8");
    return normalizedCatalog;
}

module.exports = {
    CONFIDENCE_LABEL_VALUES,
    DEFAULT_ESTIMATE_QUOTE_EXAMPLE_CATALOG_PATH,
    REVIEW_STATUS_VALUES,
    RIGHTS_STATUS_VALUES,
    SOURCE_KIND_VALUES,
    getApprovedEstimateQuoteExamples,
    normalizeEstimateQuoteExampleCatalog,
    validateEstimateQuoteExampleCatalog,
    writeEstimateQuoteExampleCatalog
};
