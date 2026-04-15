const fs = require("fs/promises");
const path = require("path");

const DEFAULT_PUBLISHED_BENCHMARK_CATALOG_PATH = path.join(__dirname, "..", "data", "estimate-published-benchmarks.json");
const SOURCE_CLASS_VALUES = [
    "published-benchmark",
    "contractor-published-observation",
    "public-quote-board",
    "homeowner-actual",
    "uploaded-estimate-document"
];
const RIGHTS_STATUS_VALUES = [
    "facts-only-extracted",
    "review-only",
    "rights-unclear"
];
const REVIEW_STATUS_VALUES = [
    "approved",
    "pending-review",
    "rejected"
];
const CONFIDENCE_LABEL_VALUES = [
    "low",
    "medium",
    "high"
];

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

    if (allowedValues.includes(normalizedValue)) {
        return normalizedValue;
    }

    return fallbackValue;
}

function normalizeRange(range = null) {
    if (!range || typeof range !== "object") {
        return null;
    }

    let low = normalizePositiveNumber(range.low);
    let high = normalizePositiveNumber(range.high);

    if (low === null && high === null) {
        return null;
    }

    if (low === null) {
        low = high;
    }

    if (high === null) {
        high = low;
    }

    if (high < low) {
        [low, high] = [high, low];
    }

    return { low, high };
}

function normalizeMeasurementBasis(measurementBasis = null) {
    if (!measurementBasis || typeof measurementBasis !== "object" || Array.isArray(measurementBasis)) {
        return null;
    }

    const normalizedEntries = Object.entries(measurementBasis).reduce((accumulator, [key, value]) => {
        const normalizedKey = sanitizeString(key);

        if (!normalizedKey) {
            return accumulator;
        }

        if (Array.isArray(value)) {
            const normalizedList = normalizeStringList(value);

            if (normalizedList.length > 0) {
                accumulator[normalizedKey] = normalizedList;
            }

            return accumulator;
        }

        if (value && typeof value === "object") {
            const normalizedValueRange = normalizeRange(value);

            if (normalizedValueRange) {
                accumulator[normalizedKey] = normalizedValueRange;
                return accumulator;
            }

            accumulator[normalizedKey] = value;
            return accumulator;
        }

        if (typeof value === "number") {
            const normalizedNumericValue = normalizePositiveNumber(value);

            if (normalizedNumericValue !== null) {
                accumulator[normalizedKey] = normalizedNumericValue;
            }

            return accumulator;
        }

        const normalizedStringValue = sanitizeString(value);

        if (normalizedStringValue) {
            accumulator[normalizedKey] = normalizedStringValue;
        }

        return accumulator;
    }, {});

    return Object.keys(normalizedEntries).length > 0 ? normalizedEntries : null;
}

function buildPublishedBenchmarkEntry(rawEntry = {}, index = 0) {
    const roomKinds = normalizeStringList(rawEntry.roomKinds || [rawEntry.roomKind]);

    return {
        id: sanitizeString(rawEntry.id) || `published-benchmark-${index + 1}`,
        sourceKey: sanitizeString(rawEntry.sourceKey || "published-source") || "published-source",
        sourceLabel: sanitizeString(rawEntry.sourceLabel || rawEntry.sourceKey || "Published source") || "Published source",
        sourceUrl: sanitizeString(rawEntry.sourceUrl),
        sourceClass: normalizeEnumString(rawEntry.sourceClass, SOURCE_CLASS_VALUES, "published-benchmark"),
        rightsStatus: normalizeEnumString(rawEntry.rightsStatus, RIGHTS_STATUS_VALUES, "facts-only-extracted"),
        reviewStatus: normalizeEnumString(rawEntry.reviewStatus, REVIEW_STATUS_VALUES, "approved"),
        confidenceLabel: normalizeEnumString(rawEntry.confidenceLabel, CONFIDENCE_LABEL_VALUES, "medium"),
        methodology: sanitizeString(rawEntry.methodology),
        sampleBasis: sanitizeString(rawEntry.sampleBasis),
        evidenceKind: sanitizeString(rawEntry.evidenceKind || "published-cost-guide") || "published-cost-guide",
        benchmarkType: sanitizeString(rawEntry.benchmarkType || "project-range") || "project-range",
        roomKinds,
        roomFamily: sanitizeString(rawEntry.roomFamily || roomKinds[0] || "any") || "any",
        scopeFamily: sanitizeString(rawEntry.scopeFamily || "general") || "general",
        scenarioLabel: sanitizeString(rawEntry.scenarioLabel || rawEntry.label || rawEntry.id) || `Published benchmark ${index + 1}`,
        relevantElements: normalizeStringList(rawEntry.relevantElements),
        measurementBasis: normalizeMeasurementBasis(rawEntry.measurementBasis),
        observedRange: normalizeRange(rawEntry.observedRange),
        observedUnitRate: normalizeRange(rawEntry.observedUnitRate),
        averageCost: normalizePositiveNumber(rawEntry.averageCost),
        currency: sanitizeString(rawEntry.currency || "USD") || "USD",
        region: sanitizeString(rawEntry.region || "US national") || "US national",
        notes: normalizeStringList(rawEntry.notes).slice(0, 6)
    };
}

function getApprovedPublishedBenchmarkEntries(entries = []) {
    return (Array.isArray(entries) ? entries : []).filter((entry) => sanitizeString(entry?.reviewStatus || "approved") === "approved");
}

function normalizePublishedBenchmarkCatalog(rawCatalog = {}) {
    const rawEntries = Array.isArray(rawCatalog?.entries)
        ? rawCatalog.entries
        : (Array.isArray(rawCatalog?.benchmarks) ? rawCatalog.benchmarks : []);

    return {
        catalogVersion: Number(rawCatalog?.catalogVersion) || 1,
        datasetLabel: sanitizeString(rawCatalog?.datasetLabel || "Published estimate benchmark staging catalog") || "Published estimate benchmark staging catalog",
        currency: sanitizeString(rawCatalog?.currency || "USD") || "USD",
        region: sanitizeString(rawCatalog?.region || "US national") || "US national",
        entries: rawEntries
            .filter((entry) => entry && typeof entry === "object")
            .map((entry, index) => buildPublishedBenchmarkEntry(entry, index))
    };
}

function validatePublishedBenchmarkCatalog(rawCatalog = {}) {
    const rawEntries = Array.isArray(rawCatalog?.entries)
        ? rawCatalog.entries
        : (Array.isArray(rawCatalog?.benchmarks) ? rawCatalog.benchmarks : []);
    const normalizedCatalog = normalizePublishedBenchmarkCatalog(rawCatalog);
    const errors = [];
    const seenIds = new Set();

    if (normalizedCatalog.entries.length === 0) {
        errors.push("The published benchmark catalog must contain at least one entry.");
    }

    normalizedCatalog.entries.forEach((entry, index) => {
        const label = `Entry ${index + 1} (${entry.id})`;
        const rawEntry = rawEntries[index] || {};
        const rawSourceClass = sanitizeString(rawEntry.sourceClass);
        const rawRightsStatus = sanitizeString(rawEntry.rightsStatus);
        const rawReviewStatus = sanitizeString(rawEntry.reviewStatus);
        const rawConfidenceLabel = sanitizeString(rawEntry.confidenceLabel);

        if (seenIds.has(entry.id)) {
            errors.push(`${label} has a duplicate id.`);
        }

        seenIds.add(entry.id);

        if (!entry.sourceUrl) {
            errors.push(`${label} is missing a sourceUrl.`);
        }

        if (rawSourceClass && !SOURCE_CLASS_VALUES.includes(rawSourceClass)) {
            errors.push(`${label} has an invalid sourceClass.`);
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

        if (!entry.observedRange && !entry.observedUnitRate) {
            errors.push(`${label} must provide either an observedRange or an observedUnitRate.`);
        }

        if (entry.averageCost !== null && entry.observedRange && (entry.averageCost < entry.observedRange.low || entry.averageCost > entry.observedRange.high)) {
            errors.push(`${label} has an averageCost outside its observedRange.`);
        }

        if (entry.reviewStatus === "approved" && entry.rightsStatus !== "facts-only-extracted") {
            errors.push(`${label} cannot be approved unless rightsStatus is facts-only-extracted.`);
        }
    });

    return {
        isValid: errors.length === 0,
        errors,
        normalizedCatalog
    };
}

async function writePublishedBenchmarkCatalog(filePath = DEFAULT_PUBLISHED_BENCHMARK_CATALOG_PATH, rawCatalog = {}) {
    const resolvedPath = path.resolve(filePath);
    const { isValid, errors, normalizedCatalog } = validatePublishedBenchmarkCatalog(rawCatalog);

    if (!isValid) {
        const error = new Error(`Invalid published benchmark catalog: ${errors.join(" ")}`);
        error.details = { errors };
        throw error;
    }

    await fs.mkdir(path.dirname(resolvedPath), { recursive: true });
    await fs.writeFile(resolvedPath, `${JSON.stringify(normalizedCatalog, null, 2)}\n`, "utf8");

    return normalizedCatalog;
}

module.exports = {
    CONFIDENCE_LABEL_VALUES,
    DEFAULT_PUBLISHED_BENCHMARK_CATALOG_PATH,
    REVIEW_STATUS_VALUES,
    RIGHTS_STATUS_VALUES,
    SOURCE_CLASS_VALUES,
    getApprovedPublishedBenchmarkEntries,
    normalizePublishedBenchmarkCatalog,
    validatePublishedBenchmarkCatalog,
    writePublishedBenchmarkCatalog
};