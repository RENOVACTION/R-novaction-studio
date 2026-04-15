const fs = require("fs/promises");
const path = require("path");

const DEFAULT_QUEBEC_MARKET_CONTEXT_CATALOG_PATH = path.join(__dirname, "..", "data", "quebec-market-context.json");
const REVIEW_STATUS_VALUES = ["approved", "pending-review", "rejected"];
const CONFIDENCE_LABEL_VALUES = ["low", "medium", "high"];
const ENTRY_KIND_VALUES = ["macro", "regional-profile", "room-profile"];
const PRESSURE_LEVEL_VALUES = ["stable", "moderate", "elevated", "volatile"];
const MARKET_TEMPO_VALUES = ["stable", "firm", "seasonally-tight", "selective"];

function sanitizeString(value = "") {
    return typeof value === "string" ? value.trim() : "";
}

function normalizeStringList(values = []) {
    return Array.from(new Set((Array.isArray(values) ? values : [])
        .map((value) => sanitizeString(value))
        .filter(Boolean)));
}

function normalizeEnumString(value, allowedValues = [], fallbackValue = "") {
    const normalizedValue = sanitizeString(value);
    return allowedValues.includes(normalizedValue) ? normalizedValue : fallbackValue;
}

function buildQuebecMarketContextEntry(rawEntry = {}, index = 0) {
    return {
        id: sanitizeString(rawEntry.id) || `quebec-market-context-${index + 1}`,
        entryKind: normalizeEnumString(rawEntry.entryKind, ENTRY_KIND_VALUES, "room-profile"),
        reviewStatus: normalizeEnumString(rawEntry.reviewStatus, REVIEW_STATUS_VALUES, "pending-review"),
        confidenceLabel: normalizeEnumString(rawEntry.confidenceLabel, CONFIDENCE_LABEL_VALUES, "medium"),
        label: sanitizeString(rawEntry.label) || `Quebec market context ${index + 1}`,
        summary: sanitizeString(rawEntry.summary),
        regions: normalizeStringList(rawEntry.regions || [rawEntry.region]),
        roomKinds: normalizeStringList(rawEntry.roomKinds || [rawEntry.roomKind]),
        propertyTypes: normalizeStringList(rawEntry.propertyTypes),
        constructionPeriods: normalizeStringList(rawEntry.constructionPeriods),
        transitionKinds: normalizeStringList(rawEntry.transitionKinds),
        pricingScenarioKeys: normalizeStringList(rawEntry.pricingScenarioKeys),
        marketTempo: normalizeEnumString(rawEntry.marketTempo, MARKET_TEMPO_VALUES, "stable"),
        laborPressure: normalizeEnumString(rawEntry.laborPressure, PRESSURE_LEVEL_VALUES, "moderate"),
        materialPressure: normalizeEnumString(rawEntry.materialPressure, PRESSURE_LEVEL_VALUES, "moderate"),
        coordinationPressure: normalizeEnumString(rawEntry.coordinationPressure, PRESSURE_LEVEL_VALUES, "moderate"),
        timingSignals: normalizeStringList(rawEntry.timingSignals).slice(0, 6),
        dominantCostDrivers: normalizeStringList(rawEntry.dominantCostDrivers).slice(0, 6),
        riskSignals: normalizeStringList(rawEntry.riskSignals).slice(0, 6),
        opportunitySignals: normalizeStringList(rawEntry.opportunitySignals).slice(0, 6),
        programSignals: normalizeStringList(rawEntry.programSignals).slice(0, 4),
        roiSignal: sanitizeString(rawEntry.roiSignal),
        budgetSignals: normalizeStringList(rawEntry.budgetSignals).slice(0, 6),
        costCompositionSignals: normalizeStringList(rawEntry.costCompositionSignals).slice(0, 6),
        unitPriceSignals: normalizeStringList(rawEntry.unitPriceSignals).slice(0, 6),
        taxPermitSignals: normalizeStringList(rawEntry.taxPermitSignals).slice(0, 4),
        methodologySignals: normalizeStringList(rawEntry.methodologySignals).slice(0, 4),
        sourceNotes: normalizeStringList(rawEntry.sourceNotes).slice(0, 6),
        effectiveDate: sanitizeString(rawEntry.effectiveDate),
        validThrough: sanitizeString(rawEntry.validThrough)
    };
}

function normalizeQuebecMarketContextCatalog(rawCatalog = {}) {
    const rawEntries = Array.isArray(rawCatalog?.entries)
        ? rawCatalog.entries
        : (Array.isArray(rawCatalog?.marketContexts) ? rawCatalog.marketContexts : []);

    return {
        catalogVersion: Number(rawCatalog?.catalogVersion) || 1,
        datasetLabel: sanitizeString(rawCatalog?.datasetLabel || "Quebec renovation market context catalog") || "Quebec renovation market context catalog",
        region: sanitizeString(rawCatalog?.region || "Quebec") || "Quebec",
        entries: rawEntries
            .filter((entry) => entry && typeof entry === "object")
            .map((entry, index) => buildQuebecMarketContextEntry(entry, index))
    };
}

function getApprovedQuebecMarketContextEntries(entries = []) {
    return (Array.isArray(entries) ? entries : []).filter((entry) => sanitizeString(entry?.reviewStatus) === "approved");
}

function validateQuebecMarketContextCatalog(rawCatalog = {}) {
    const rawEntries = Array.isArray(rawCatalog?.entries)
        ? rawCatalog.entries
        : (Array.isArray(rawCatalog?.marketContexts) ? rawCatalog.marketContexts : []);
    const normalizedCatalog = normalizeQuebecMarketContextCatalog(rawCatalog);
    const errors = [];
    const seenIds = new Set();

    normalizedCatalog.entries.forEach((entry, index) => {
        const label = `Entry ${index + 1} (${entry.id})`;
        const rawEntry = rawEntries[index] || {};
        const rawReviewStatus = sanitizeString(rawEntry.reviewStatus);
        const rawConfidenceLabel = sanitizeString(rawEntry.confidenceLabel);
        const rawEntryKind = sanitizeString(rawEntry.entryKind);
        const rawMarketTempo = sanitizeString(rawEntry.marketTempo);
        const rawLaborPressure = sanitizeString(rawEntry.laborPressure);
        const rawMaterialPressure = sanitizeString(rawEntry.materialPressure);
        const rawCoordinationPressure = sanitizeString(rawEntry.coordinationPressure);

        if (seenIds.has(entry.id)) {
            errors.push(`${label} has a duplicate id.`);
        }

        seenIds.add(entry.id);

        if (rawReviewStatus && !REVIEW_STATUS_VALUES.includes(rawReviewStatus)) {
            errors.push(`${label} has an invalid reviewStatus.`);
        }

        if (rawConfidenceLabel && !CONFIDENCE_LABEL_VALUES.includes(rawConfidenceLabel)) {
            errors.push(`${label} has an invalid confidenceLabel.`);
        }

        if (rawEntryKind && !ENTRY_KIND_VALUES.includes(rawEntryKind)) {
            errors.push(`${label} has an invalid entryKind.`);
        }

        if (rawMarketTempo && !MARKET_TEMPO_VALUES.includes(rawMarketTempo)) {
            errors.push(`${label} has an invalid marketTempo.`);
        }

        if (rawLaborPressure && !PRESSURE_LEVEL_VALUES.includes(rawLaborPressure)) {
            errors.push(`${label} has an invalid laborPressure.`);
        }

        if (rawMaterialPressure && !PRESSURE_LEVEL_VALUES.includes(rawMaterialPressure)) {
            errors.push(`${label} has an invalid materialPressure.`);
        }

        if (rawCoordinationPressure && !PRESSURE_LEVEL_VALUES.includes(rawCoordinationPressure)) {
            errors.push(`${label} has an invalid coordinationPressure.`);
        }

        if (!entry.label) {
            errors.push(`${label} must define a label.`);
        }

        if (!entry.summary) {
            errors.push(`${label} must define a summary.`);
        }

        if (entry.entryKind === "regional-profile" && entry.regions.length === 0) {
            errors.push(`${label} must define at least one region.`);
        }

        if (entry.entryKind === "room-profile" && entry.roomKinds.length === 0) {
            errors.push(`${label} must define at least one room kind.`);
        }
    });

    return {
        isValid: errors.length === 0,
        errors,
        normalizedCatalog
    };
}

async function writeQuebecMarketContextCatalog(filePath = DEFAULT_QUEBEC_MARKET_CONTEXT_CATALOG_PATH, rawCatalog = {}) {
    const resolvedPath = path.resolve(filePath);
    const { isValid, errors, normalizedCatalog } = validateQuebecMarketContextCatalog(rawCatalog);

    if (!isValid) {
        const error = new Error(`Invalid Quebec market context catalog: ${errors.join(" ")}`);
        error.details = { errors };
        throw error;
    }

    await fs.mkdir(path.dirname(resolvedPath), { recursive: true });
    await fs.writeFile(resolvedPath, `${JSON.stringify(normalizedCatalog, null, 2)}\n`, "utf8");
    return normalizedCatalog;
}

module.exports = {
    CONFIDENCE_LABEL_VALUES,
    DEFAULT_QUEBEC_MARKET_CONTEXT_CATALOG_PATH,
    ENTRY_KIND_VALUES,
    MARKET_TEMPO_VALUES,
    PRESSURE_LEVEL_VALUES,
    REVIEW_STATUS_VALUES,
    getApprovedQuebecMarketContextEntries,
    normalizeQuebecMarketContextCatalog,
    validateQuebecMarketContextCatalog,
    writeQuebecMarketContextCatalog
};