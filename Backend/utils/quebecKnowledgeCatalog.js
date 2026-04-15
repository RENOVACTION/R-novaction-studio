const fs = require("fs/promises");
const path = require("path");

const DEFAULT_QUEBEC_RENOVATION_PLAYBOOK_PATH = path.join(__dirname, "..", "data", "quebec-renovation-playbooks.json");
const DEFAULT_QUEBEC_CODE_RULE_PATH = path.join(__dirname, "..", "data", "quebec-code-rules.json");

const SOURCE_CLASS_VALUES = [
    "official-code",
    "official-guidance",
    "quebec-renovation-guide",
    "industry-guide"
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
const GUIDANCE_TYPE_VALUES = [
    "planning",
    "sequence",
    "verification",
    "materials",
    "ventilation",
    "moisture",
    "layout"
];
const PHASE_VALUES = [
    "planning",
    "demolition",
    "rough-in",
    "envelope",
    "finish",
    "closeout"
];
const CODE_CATEGORY_VALUES = [
    "municipality",
    "licensed-trade",
    "code",
    "ventilation",
    "moisture",
    "permit"
];
const SEVERITY_VALUES = [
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

function normalizeNonNegativeInteger(value, fallbackValue = 0) {
    const numericValue = Number(value);

    if (!Number.isFinite(numericValue) || numericValue < 0) {
        return fallbackValue;
    }

    return Math.round(numericValue);
}

function normalizeEnumString(value, allowedValues = [], fallbackValue = "") {
    const normalizedValue = sanitizeString(value);

    if (allowedValues.includes(normalizedValue)) {
        return normalizedValue;
    }

    return fallbackValue;
}

function buildBaseKnowledgeEntry(entry = {}, index, errors, entryLabel) {
    const normalizedEntry = {
        id: sanitizeString(entry.id),
        roomKinds: normalizeStringList(entry.roomKinds),
        relevantElements: normalizeStringList(entry.relevantElements),
        propertyTypes: normalizeStringList(entry.propertyTypes),
        transitionKinds: normalizeStringList(entry.transitionKinds),
        pricingScenarioKeys: normalizeStringList(entry.pricingScenarioKeys),
        title: sanitizeString(entry.title),
        summary: sanitizeString(entry.summary),
        actionLabel: sanitizeString(entry.actionLabel),
        dossierHighlight: sanitizeString(entry.dossierHighlight),
        dossierPending: sanitizeString(entry.dossierPending),
        sourceKey: sanitizeString(entry.sourceKey),
        sourceLabel: sanitizeString(entry.sourceLabel),
        sourceUrl: sanitizeString(entry.sourceUrl),
        sourceClass: normalizeEnumString(entry.sourceClass, SOURCE_CLASS_VALUES),
        jurisdiction: sanitizeString(entry.jurisdiction || "Quebec") || "Quebec",
        rightsStatus: normalizeEnumString(entry.rightsStatus, RIGHTS_STATUS_VALUES),
        reviewStatus: normalizeEnumString(entry.reviewStatus, REVIEW_STATUS_VALUES),
        confidenceLabel: normalizeEnumString(entry.confidenceLabel, CONFIDENCE_LABEL_VALUES, "medium"),
        priority: normalizeNonNegativeInteger(entry.priority),
        notes: sanitizeString(entry.notes)
    };

    if (!normalizedEntry.id) {
        errors.push(`${entryLabel} #${index + 1} is missing id.`);
    }

    if (!normalizedEntry.title) {
        errors.push(`${entryLabel} ${normalizedEntry.id || `#${index + 1}`} is missing title.`);
    }

    if (!normalizedEntry.summary) {
        errors.push(`${entryLabel} ${normalizedEntry.id || `#${index + 1}`} is missing summary.`);
    }

    if (!normalizedEntry.sourceKey || !normalizedEntry.sourceLabel || !normalizedEntry.sourceUrl) {
        errors.push(`${entryLabel} ${normalizedEntry.id || `#${index + 1}`} must include sourceKey, sourceLabel, and sourceUrl.`);
    }

    if (!normalizedEntry.sourceClass) {
        errors.push(`${entryLabel} ${normalizedEntry.id || `#${index + 1}`} has an invalid sourceClass.`);
    }

    if (!normalizedEntry.rightsStatus) {
        errors.push(`${entryLabel} ${normalizedEntry.id || `#${index + 1}`} has an invalid rightsStatus.`);
    }

    if (!normalizedEntry.reviewStatus) {
        errors.push(`${entryLabel} ${normalizedEntry.id || `#${index + 1}`} has an invalid reviewStatus.`);
    }

    return normalizedEntry;
}

function normalizeQuebecRenovationPlaybookEntry(entry = {}, index, errors = []) {
    const normalizedEntry = buildBaseKnowledgeEntry(entry, index, errors, "Quebec renovation playbook entry");

    normalizedEntry.guidanceType = normalizeEnumString(entry.guidanceType, GUIDANCE_TYPE_VALUES);
    normalizedEntry.phase = normalizeEnumString(entry.phase, PHASE_VALUES);

    if (normalizedEntry.roomKinds.length === 0) {
        errors.push(`Quebec renovation playbook entry ${normalizedEntry.id || `#${index + 1}`} must list at least one roomKind.`);
    }

    if (!normalizedEntry.guidanceType) {
        errors.push(`Quebec renovation playbook entry ${normalizedEntry.id || `#${index + 1}`} has an invalid guidanceType.`);
    }

    if (!normalizedEntry.phase) {
        errors.push(`Quebec renovation playbook entry ${normalizedEntry.id || `#${index + 1}`} has an invalid phase.`);
    }

    return normalizedEntry;
}

function normalizeQuebecCodeRuleEntry(entry = {}, index, errors = []) {
    const normalizedEntry = buildBaseKnowledgeEntry(entry, index, errors, "Quebec code rule entry");

    normalizedEntry.category = normalizeEnumString(entry.category, CODE_CATEGORY_VALUES);
    normalizedEntry.severity = normalizeEnumString(entry.severity, SEVERITY_VALUES, "medium");

    if (normalizedEntry.roomKinds.length === 0) {
        errors.push(`Quebec code rule entry ${normalizedEntry.id || `#${index + 1}`} must list at least one roomKind.`);
    }

    if (!normalizedEntry.category) {
        errors.push(`Quebec code rule entry ${normalizedEntry.id || `#${index + 1}`} has an invalid category.`);
    }

    return normalizedEntry;
}

function normalizeCatalogMetadata(rawCatalog = {}) {
    return {
        catalogVersion: normalizeNonNegativeInteger(rawCatalog.catalogVersion, 1) || 1,
        region: sanitizeString(rawCatalog.region || "Quebec") || "Quebec"
    };
}

function normalizeQuebecRenovationPlaybookCatalog(rawCatalog = {}, errors = []) {
    const metadata = normalizeCatalogMetadata(rawCatalog);

    if (!rawCatalog || typeof rawCatalog !== "object" || Array.isArray(rawCatalog)) {
        errors.push("Quebec renovation playbook catalog must be an object.");
        return {
            ...metadata,
            entries: []
        };
    }

    if (!Array.isArray(rawCatalog.entries)) {
        errors.push("Quebec renovation playbook catalog must include an entries array.");
    }

    const entries = (Array.isArray(rawCatalog.entries) ? rawCatalog.entries : [])
        .map((entry, index) => normalizeQuebecRenovationPlaybookEntry(entry, index, errors))
        .filter(Boolean);

    return {
        ...metadata,
        entries
    };
}

function normalizeQuebecCodeRuleCatalog(rawCatalog = {}, errors = []) {
    const metadata = normalizeCatalogMetadata(rawCatalog);

    if (!rawCatalog || typeof rawCatalog !== "object" || Array.isArray(rawCatalog)) {
        errors.push("Quebec code rule catalog must be an object.");
        return {
            ...metadata,
            entries: []
        };
    }

    if (!Array.isArray(rawCatalog.entries)) {
        errors.push("Quebec code rule catalog must include an entries array.");
    }

    const entries = (Array.isArray(rawCatalog.entries) ? rawCatalog.entries : [])
        .map((entry, index) => normalizeQuebecCodeRuleEntry(entry, index, errors))
        .filter(Boolean);

    return {
        ...metadata,
        entries
    };
}

function validateQuebecRenovationPlaybookCatalog(rawCatalog = {}) {
    const errors = [];
    const normalizedCatalog = normalizeQuebecRenovationPlaybookCatalog(rawCatalog, errors);

    return {
        isValid: errors.length === 0,
        errors,
        normalizedCatalog
    };
}

function validateQuebecCodeRuleCatalog(rawCatalog = {}) {
    const errors = [];
    const normalizedCatalog = normalizeQuebecCodeRuleCatalog(rawCatalog, errors);

    return {
        isValid: errors.length === 0,
        errors,
        normalizedCatalog
    };
}

function getApprovedQuebecRenovationPlaybookEntries(entries = []) {
    return (Array.isArray(entries) ? entries : []).filter((entry) => entry.reviewStatus === "approved");
}

function getApprovedQuebecCodeRuleEntries(entries = []) {
    return (Array.isArray(entries) ? entries : []).filter((entry) => entry.reviewStatus === "approved");
}

async function writeQuebecRenovationPlaybookCatalog(filePath = DEFAULT_QUEBEC_RENOVATION_PLAYBOOK_PATH, catalog = {}) {
    await fs.writeFile(filePath, `${JSON.stringify(catalog, null, 2)}\n`, "utf8");
}

async function writeQuebecCodeRuleCatalog(filePath = DEFAULT_QUEBEC_CODE_RULE_PATH, catalog = {}) {
    await fs.writeFile(filePath, `${JSON.stringify(catalog, null, 2)}\n`, "utf8");
}

module.exports = {
    DEFAULT_QUEBEC_RENOVATION_PLAYBOOK_PATH,
    DEFAULT_QUEBEC_CODE_RULE_PATH,
    getApprovedQuebecRenovationPlaybookEntries,
    getApprovedQuebecCodeRuleEntries,
    normalizeQuebecRenovationPlaybookCatalog,
    normalizeQuebecCodeRuleCatalog,
    validateQuebecRenovationPlaybookCatalog,
    validateQuebecCodeRuleCatalog,
    writeQuebecRenovationPlaybookCatalog,
    writeQuebecCodeRuleCatalog
};