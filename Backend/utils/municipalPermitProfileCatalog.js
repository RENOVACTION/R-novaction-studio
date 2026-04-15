const fs = require("fs/promises");
const path = require("path");

const DEFAULT_MUNICIPAL_PERMIT_PROFILE_CATALOG_PATH = path.join(__dirname, "..", "data", "municipal-permit-profiles.json");
const CATEGORY_VALUES = ["permit-trigger", "permit-fee", "street-occupancy", "special-review"];
const SEVERITY_VALUES = ["low", "medium", "high"];
const REVIEW_STATUS_VALUES = ["approved", "pending-review", "rejected"];
const CONFIDENCE_LABEL_VALUES = ["low", "medium", "high"];
const RIGHTS_STATUS_VALUES = ["facts-only-extracted", "internal-use", "review-only", "rights-unclear"];
const FEE_MODEL_KIND_VALUES = ["declared-work-cost", "flat-fee", "borough-dependent", "none"];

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

function normalizeFeeModel(rawFeeModel = null) {
    if (!rawFeeModel || typeof rawFeeModel !== "object" || Array.isArray(rawFeeModel)) {
        return null;
    }

    const kind = normalizeEnumString(rawFeeModel.kind, FEE_MODEL_KIND_VALUES, "declared-work-cost");
    const calculationNote = sanitizeString(rawFeeModel.calculationNote);
    const minimumResidential = normalizePositiveNumber(rawFeeModel.minimumResidential);
    const minimumOther = normalizePositiveNumber(rawFeeModel.minimumOther);
    const renewalRate = normalizePositiveNumber(rawFeeModel.renewalRate);
    const includedCostInputs = normalizeStringList(rawFeeModel.includedCostInputs);
    const notes = normalizeStringList(rawFeeModel.notes).slice(0, 6);

    if (!kind && !calculationNote && minimumResidential === null && minimumOther === null && renewalRate === null && includedCostInputs.length === 0 && notes.length === 0) {
        return null;
    }

    return {
        kind,
        calculationNote,
        minimumResidential,
        minimumOther,
        renewalRate,
        includedCostInputs,
        notes
    };
}

function buildMunicipalPermitProfileEntry(rawEntry = {}, index = 0) {
    return {
        id: sanitizeString(rawEntry.id) || `municipal-permit-profile-${index + 1}`,
        cities: normalizeStringList(rawEntry.cities || [rawEntry.city]),
        regions: normalizeStringList(rawEntry.regions || [rawEntry.region]),
        boroughs: normalizeStringList(rawEntry.boroughs || [rawEntry.borough]),
        roomKinds: normalizeStringList(rawEntry.roomKinds || [rawEntry.roomKind]),
        relevantElements: normalizeStringList(rawEntry.relevantElements),
        propertyTypes: normalizeStringList(rawEntry.propertyTypes),
        protectedSectorStates: normalizeStringList(rawEntry.protectedSectorStates || [rawEntry.protectedSectorState]),
        transitionKinds: normalizeStringList(rawEntry.transitionKinds),
        pricingScenarioKeys: normalizeStringList(rawEntry.pricingScenarioKeys),
        category: normalizeEnumString(rawEntry.category, CATEGORY_VALUES, "permit-trigger"),
        severity: normalizeEnumString(rawEntry.severity, SEVERITY_VALUES, "medium"),
        priority: Math.round(normalizePositiveNumber(rawEntry.priority) ?? ((index + 1) * 10)),
        boroughSensitive: Boolean(rawEntry.boroughSensitive),
        requiresKnownBorough: Boolean(rawEntry.requiresKnownBorough),
        title: sanitizeString(rawEntry.title),
        summary: sanitizeString(rawEntry.summary),
        actionLabel: sanitizeString(rawEntry.actionLabel),
        dossierPending: sanitizeString(rawEntry.dossierPending),
        supportingDocuments: normalizeStringList(rawEntry.supportingDocuments),
        specialReviewContexts: normalizeStringList(rawEntry.specialReviewContexts),
        feeModel: normalizeFeeModel(rawEntry.feeModel),
        sourceKey: sanitizeString(rawEntry.sourceKey),
        sourceLabel: sanitizeString(rawEntry.sourceLabel),
        sourceUrl: sanitizeString(rawEntry.sourceUrl),
        sourceClass: sanitizeString(rawEntry.sourceClass || "official-guidance") || "official-guidance",
        jurisdiction: sanitizeString(rawEntry.jurisdiction || "Montreal") || "Montreal",
        rightsStatus: normalizeEnumString(rawEntry.rightsStatus, RIGHTS_STATUS_VALUES, "facts-only-extracted"),
        reviewStatus: normalizeEnumString(rawEntry.reviewStatus, REVIEW_STATUS_VALUES, "pending-review"),
        confidenceLabel: normalizeEnumString(rawEntry.confidenceLabel, CONFIDENCE_LABEL_VALUES, "medium"),
        notes: normalizeStringList(rawEntry.notes).slice(0, 8)
    };
}

function normalizeMunicipalPermitProfileCatalog(rawCatalog = {}) {
    const rawEntries = Array.isArray(rawCatalog?.entries)
        ? rawCatalog.entries
        : (Array.isArray(rawCatalog?.profiles) ? rawCatalog.profiles : []);

    return {
        catalogVersion: Number(rawCatalog?.catalogVersion) || 1,
        datasetLabel: sanitizeString(rawCatalog?.datasetLabel || "Municipal permit profile staging catalog") || "Municipal permit profile staging catalog",
        region: sanitizeString(rawCatalog?.region || "Quebec") || "Quebec",
        entries: rawEntries
            .filter((entry) => entry && typeof entry === "object")
            .map((entry, index) => buildMunicipalPermitProfileEntry(entry, index))
    };
}

function getApprovedMunicipalPermitProfiles(entries = []) {
    return (Array.isArray(entries) ? entries : []).filter((entry) => sanitizeString(entry?.reviewStatus || "") === "approved");
}

function validateMunicipalPermitProfileCatalog(rawCatalog = {}) {
    const rawEntries = Array.isArray(rawCatalog?.entries)
        ? rawCatalog.entries
        : (Array.isArray(rawCatalog?.profiles) ? rawCatalog.profiles : []);
    const normalizedCatalog = normalizeMunicipalPermitProfileCatalog(rawCatalog);
    const errors = [];
    const seenIds = new Set();

    normalizedCatalog.entries.forEach((entry, index) => {
        const label = `Entry ${index + 1} (${entry.id})`;
        const rawEntry = rawEntries[index] || {};
        const rawCategory = sanitizeString(rawEntry.category);
        const rawSeverity = sanitizeString(rawEntry.severity);
        const rawReviewStatus = sanitizeString(rawEntry.reviewStatus);
        const rawConfidenceLabel = sanitizeString(rawEntry.confidenceLabel);
        const rawRightsStatus = sanitizeString(rawEntry.rightsStatus);

        if (seenIds.has(entry.id)) {
            errors.push(`${label} has a duplicate id.`);
        }

        seenIds.add(entry.id);

        if (rawCategory && !CATEGORY_VALUES.includes(rawCategory)) {
            errors.push(`${label} has an invalid category.`);
        }

        if (rawSeverity && !SEVERITY_VALUES.includes(rawSeverity)) {
            errors.push(`${label} has an invalid severity.`);
        }

        if (rawReviewStatus && !REVIEW_STATUS_VALUES.includes(rawReviewStatus)) {
            errors.push(`${label} has an invalid reviewStatus.`);
        }

        if (rawConfidenceLabel && !CONFIDENCE_LABEL_VALUES.includes(rawConfidenceLabel)) {
            errors.push(`${label} has an invalid confidenceLabel.`);
        }

        if (rawRightsStatus && !RIGHTS_STATUS_VALUES.includes(rawRightsStatus)) {
            errors.push(`${label} has an invalid rightsStatus.`);
        }

        if (entry.cities.length === 0 && entry.regions.length === 0) {
            errors.push(`${label} must define at least one city or region.`);
        }

        if (entry.requiresKnownBorough && !entry.boroughSensitive) {
            errors.push(`${label} cannot require a known borough unless boroughSensitive is true.`);
        }

        if (entry.roomKinds.length === 0) {
            errors.push(`${label} must define at least one room kind.`);
        }

        if (!entry.title) {
            errors.push(`${label} must define a title.`);
        }

        if (!entry.summary) {
            errors.push(`${label} must define a summary.`);
        }

        if (!entry.sourceUrl) {
            errors.push(`${label} must define a sourceUrl.`);
        }

        if (entry.category === "permit-fee" && !entry.feeModel) {
            errors.push(`${label} must define a feeModel for permit-fee guidance.`);
        }

        if (entry.reviewStatus === "approved" && !["facts-only-extracted", "internal-use"].includes(entry.rightsStatus)) {
            errors.push(`${label} cannot be approved unless rightsStatus is facts-only-extracted or internal-use.`);
        }
    });

    return {
        isValid: errors.length === 0,
        errors,
        normalizedCatalog
    };
}

async function writeMunicipalPermitProfileCatalog(filePath = DEFAULT_MUNICIPAL_PERMIT_PROFILE_CATALOG_PATH, rawCatalog = {}) {
    const resolvedPath = path.resolve(filePath);
    const { isValid, errors, normalizedCatalog } = validateMunicipalPermitProfileCatalog(rawCatalog);

    if (!isValid) {
        const error = new Error(`Invalid municipal permit profile catalog: ${errors.join(" ")}`);
        error.details = { errors };
        throw error;
    }

    await fs.mkdir(path.dirname(resolvedPath), { recursive: true });
    await fs.writeFile(resolvedPath, `${JSON.stringify(normalizedCatalog, null, 2)}\n`, "utf8");
    return normalizedCatalog;
}

module.exports = {
    CATEGORY_VALUES,
    CONFIDENCE_LABEL_VALUES,
    DEFAULT_MUNICIPAL_PERMIT_PROFILE_CATALOG_PATH,
    REVIEW_STATUS_VALUES,
    RIGHTS_STATUS_VALUES,
    getApprovedMunicipalPermitProfiles,
    normalizeMunicipalPermitProfileCatalog,
    validateMunicipalPermitProfileCatalog,
    writeMunicipalPermitProfileCatalog
};