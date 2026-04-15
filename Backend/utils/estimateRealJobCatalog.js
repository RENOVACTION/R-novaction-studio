const fs = require("fs/promises");
const path = require("path");

const DEFAULT_REAL_JOB_CATALOG_PATH = path.join(__dirname, "..", "data", "estimate-real-job-records.json");
const RECORD_TYPE_VALUES = [
    "contractor-quote",
    "closed-job-actual"
];
const SOURCE_KIND_VALUES = [
    "manual-entry",
    "email-attachment",
    "pdf-estimate",
    "spreadsheet-import",
    "crm-export",
    "public-document"
];
const RIGHTS_STATUS_VALUES = [
    "internal-use",
    "customer-consented",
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

function buildNormalizedNotes(existingNotes = [], nextNotes = null, reviewNote = "") {
    if (Array.isArray(nextNotes)) {
        return normalizeStringList(nextNotes).slice(0, 8);
    }

    if (typeof reviewNote === "string" && reviewNote.trim()) {
        return normalizeStringList([...(Array.isArray(existingNotes) ? existingNotes : []), reviewNote.trim()]).slice(0, 8);
    }

    return normalizeStringList(existingNotes).slice(0, 8);
}

function normalizeEnumString(value, allowedValues = [], fallbackValue = "") {
    const normalizedValue = sanitizeString(value);

    if (allowedValues.includes(normalizedValue)) {
        return normalizedValue;
    }

    return fallbackValue;
}

function normalizeRange(range = null) {
    if (!range || typeof range !== "object" || Array.isArray(range)) {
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
            const normalizedRange = normalizeRange(value);

            if (normalizedRange) {
                accumulator[normalizedKey] = normalizedRange;
            }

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

function buildRealJobEntry(rawEntry = {}, index = 0) {
    const roomKinds = normalizeStringList(rawEntry.roomKinds || [rawEntry.roomKind]);
    const estimateRange = normalizeRange(rawEntry.estimateRange || rawEntry.quotedRange);
    const propertyContext = rawEntry.propertyContext && typeof rawEntry.propertyContext === "object" && !Array.isArray(rawEntry.propertyContext)
        ? rawEntry.propertyContext
        : {};

    return {
        id: sanitizeString(rawEntry.id) || `real-job-record-${index + 1}`,
        recordType: normalizeEnumString(rawEntry.recordType, RECORD_TYPE_VALUES, "contractor-quote"),
        sourceKind: normalizeEnumString(rawEntry.sourceKind, SOURCE_KIND_VALUES, "manual-entry"),
        sourceLabel: sanitizeString(rawEntry.sourceLabel || rawEntry.sourceKind || "Imported record") || "Imported record",
        sourceDocumentName: sanitizeString(rawEntry.sourceDocumentName),
        sourceUrl: sanitizeString(rawEntry.sourceUrl),
        rightsStatus: normalizeEnumString(rawEntry.rightsStatus, RIGHTS_STATUS_VALUES, "internal-use"),
        reviewStatus: normalizeEnumString(rawEntry.reviewStatus, REVIEW_STATUS_VALUES, "pending-review"),
        confidenceLabel: normalizeEnumString(rawEntry.confidenceLabel, CONFIDENCE_LABEL_VALUES, "medium"),
        roomKinds,
        roomFamily: sanitizeString(rawEntry.roomFamily || roomKinds[0] || "any") || "any",
        scopeFamily: sanitizeString(rawEntry.scopeFamily || "general") || "general",
        changedElements: normalizeStringList(rawEntry.changedElements),
        transitionKind: sanitizeString(rawEntry.transitionKind || "") || "",
        measurementBasis: normalizeMeasurementBasis(rawEntry.measurementBasis),
        estimateRange,
        contractedAmount: normalizePositiveNumber(rawEntry.contractedAmount),
        finalInvoiceAmount: normalizePositiveNumber(rawEntry.finalInvoiceAmount),
        changeOrderAmount: normalizePositiveNumber(rawEntry.changeOrderAmount),
        durationDays: normalizePositiveNumber(rawEntry.durationDays),
        varianceReasonCodes: normalizeStringList(rawEntry.varianceReasonCodes),
        region: sanitizeString(rawEntry.region || propertyContext.region || "Quebec") || "Quebec",
        city: sanitizeString(rawEntry.city || propertyContext.city),
        propertyType: sanitizeString(rawEntry.propertyType || propertyContext.propertyType || "default") || "default",
        occupancyState: sanitizeString(rawEntry.occupancyState || propertyContext.occupancyState || "default") || "default",
        notes: normalizeStringList(rawEntry.notes).slice(0, 8)
    };
}

function getApprovedRealJobEntries(entries = []) {
    return (Array.isArray(entries) ? entries : []).filter((entry) => sanitizeString(entry?.reviewStatus || "") === "approved");
}

function normalizeRealJobCatalog(rawCatalog = {}) {
    const rawEntries = Array.isArray(rawCatalog?.entries)
        ? rawCatalog.entries
        : (Array.isArray(rawCatalog?.records) ? rawCatalog.records : []);

    return {
        catalogVersion: Number(rawCatalog?.catalogVersion) || 1,
        datasetLabel: sanitizeString(rawCatalog?.datasetLabel || "Real contractor quote and closed-job staging catalog") || "Real contractor quote and closed-job staging catalog",
        region: sanitizeString(rawCatalog?.region || "Quebec") || "Quebec",
        entries: rawEntries
            .filter((entry) => entry && typeof entry === "object")
            .map((entry, index) => buildRealJobEntry(entry, index))
    };
}

function validateRealJobCatalog(rawCatalog = {}) {
    const rawEntries = Array.isArray(rawCatalog?.entries)
        ? rawCatalog.entries
        : (Array.isArray(rawCatalog?.records) ? rawCatalog.records : []);
    const normalizedCatalog = normalizeRealJobCatalog(rawCatalog);
    const errors = [];
    const seenIds = new Set();

    normalizedCatalog.entries.forEach((entry, index) => {
        const label = `Entry ${index + 1} (${entry.id})`;
        const rawEntry = rawEntries[index] || {};
        const rawRecordType = sanitizeString(rawEntry.recordType);
        const rawSourceKind = sanitizeString(rawEntry.sourceKind);
        const rawRightsStatus = sanitizeString(rawEntry.rightsStatus);
        const rawReviewStatus = sanitizeString(rawEntry.reviewStatus);
        const rawConfidenceLabel = sanitizeString(rawEntry.confidenceLabel);

        if (seenIds.has(entry.id)) {
            errors.push(`${label} has a duplicate id.`);
        }

        seenIds.add(entry.id);

        if (rawRecordType && !RECORD_TYPE_VALUES.includes(rawRecordType)) {
            errors.push(`${label} has an invalid recordType.`);
        }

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

        if (entry.recordType === "contractor-quote" && !entry.estimateRange && entry.contractedAmount === null) {
            errors.push(`${label} must provide an estimateRange or contractedAmount for a contractor quote.`);
        }

        if (entry.recordType === "closed-job-actual" && entry.contractedAmount === null && entry.finalInvoiceAmount === null) {
            errors.push(`${label} must provide a contractedAmount or finalInvoiceAmount for a closed-job actual.`);
        }

        if (entry.reviewStatus === "approved" && !["internal-use", "customer-consented"].includes(entry.rightsStatus)) {
            errors.push(`${label} cannot be approved unless rightsStatus is internal-use or customer-consented.`);
        }
    });

    return {
        isValid: errors.length === 0,
        errors,
        normalizedCatalog
    };
}

async function readRealJobCatalog(filePath = DEFAULT_REAL_JOB_CATALOG_PATH) {
    const resolvedPath = path.resolve(filePath);
    const rawPayload = JSON.parse(await fs.readFile(resolvedPath, "utf8"));
    const { isValid, errors, normalizedCatalog } = validateRealJobCatalog(rawPayload);

    if (!isValid) {
        const error = new Error(`Invalid real job catalog: ${errors.join(" ")}`);
        error.details = { errors };
        throw error;
    }

    return normalizedCatalog;
}

async function reviewRealJobCatalogEntry(filePath = DEFAULT_REAL_JOB_CATALOG_PATH, reviewUpdate = {}) {
    const resolvedPath = path.resolve(filePath);
    const catalog = await readRealJobCatalog(resolvedPath);
    const targetId = sanitizeString(reviewUpdate.id);

    if (!targetId) {
        const error = new Error("A real job record id is required for review.");
        error.code = "REAL_JOB_REVIEW_ID_REQUIRED";
        throw error;
    }

    let didUpdate = false;

    const nextCatalog = {
        ...catalog,
        entries: (catalog.entries || []).map((entry) => {
            if (entry.id !== targetId) {
                return entry;
            }

            didUpdate = true;

            return {
                ...entry,
                reviewStatus: normalizeEnumString(reviewUpdate.reviewStatus, REVIEW_STATUS_VALUES, entry.reviewStatus),
                rightsStatus: normalizeEnumString(reviewUpdate.rightsStatus, RIGHTS_STATUS_VALUES, entry.rightsStatus),
                confidenceLabel: normalizeEnumString(reviewUpdate.confidenceLabel, CONFIDENCE_LABEL_VALUES, entry.confidenceLabel),
                notes: buildNormalizedNotes(entry.notes, reviewUpdate.notes, reviewUpdate.reviewNote)
            };
        })
    };

    if (!didUpdate) {
        const error = new Error(`Real job record '${targetId}' was not found.`);
        error.code = "REAL_JOB_ENTRY_NOT_FOUND";
        throw error;
    }

    return writeRealJobCatalog(resolvedPath, nextCatalog);
}

async function writeRealJobCatalog(filePath = DEFAULT_REAL_JOB_CATALOG_PATH, rawCatalog = {}) {
    const resolvedPath = path.resolve(filePath);
    const { isValid, errors, normalizedCatalog } = validateRealJobCatalog(rawCatalog);

    if (!isValid) {
        const error = new Error(`Invalid real job catalog: ${errors.join(" ")}`);
        error.details = { errors };
        throw error;
    }

    await fs.mkdir(path.dirname(resolvedPath), { recursive: true });
    await fs.writeFile(resolvedPath, `${JSON.stringify(normalizedCatalog, null, 2)}\n`, "utf8");

    return normalizedCatalog;
}

module.exports = {
    CONFIDENCE_LABEL_VALUES,
    DEFAULT_REAL_JOB_CATALOG_PATH,
    RECORD_TYPE_VALUES,
    REVIEW_STATUS_VALUES,
    RIGHTS_STATUS_VALUES,
    SOURCE_KIND_VALUES,
    getApprovedRealJobEntries,
    normalizeRealJobCatalog,
    readRealJobCatalog,
    reviewRealJobCatalogEntry,
    validateRealJobCatalog,
    writeRealJobCatalog
};