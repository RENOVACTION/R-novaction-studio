const fs = require("fs/promises");
const path = require("path");

const DEFAULT_ESTIMATE_SUBMISSION_PLAYBOOK_CATALOG_PATH = path.join(__dirname, "..", "data", "estimate-submission-playbooks.json");
const REVIEW_STATUS_VALUES = ["approved", "pending-review", "rejected"];
const CONFIDENCE_LABEL_VALUES = ["low", "medium", "high"];
const SUBMISSION_KIND_VALUES = ["budgetary-estimate", "client-quote", "time-and-materials-watch"];
const SOURCE_KIND_VALUES = ["internal-playbook", "licensed-guidance", "user-provided-example"];
const RIGHTS_STATUS_VALUES = ["internal-use", "licensed", "customer-consented", "public-facts-only"];

function sanitizeString(value = "") {
    return typeof value === "string" ? value.trim() : "";
}

function normalizeStringList(values = []) {
    return Array.from(new Set((Array.isArray(values) ? values : [])
        .map((value) => sanitizeString(value))
        .filter(Boolean)));
}

function normalizePositiveInteger(value) {
    const numericValue = Number(value);

    if (!Number.isFinite(numericValue) || numericValue < 0) {
        return null;
    }

    return Math.round(numericValue);
}

function normalizeEnumString(value, allowedValues = [], fallbackValue = "") {
    const normalizedValue = sanitizeString(value);
    return allowedValues.includes(normalizedValue) ? normalizedValue : fallbackValue;
}

function buildPaymentModel(rawModel = {}, index = 0) {
    return {
        id: sanitizeString(rawModel.id) || `payment-model-${index + 1}`,
        label: sanitizeString(rawModel.label) || `Payment model ${index + 1}`,
        summaryLine: sanitizeString(rawModel.summaryLine),
        stages: normalizeStringList(rawModel.stages).slice(0, 6)
    };
}

function buildContractModel(rawModel = {}, index = 0) {
    return {
        id: sanitizeString(rawModel.id) || `contract-model-${index + 1}`,
        label: sanitizeString(rawModel.label) || `Contract model ${index + 1}`,
        fitSummary: sanitizeString(rawModel.fitSummary),
        watchouts: normalizeStringList(rawModel.watchouts).slice(0, 6)
    };
}

function buildSubmissionPlaybookEntry(rawEntry = {}, index = 0) {
    return {
        id: sanitizeString(rawEntry.id) || `estimate-submission-playbook-${index + 1}`,
        roomKinds: normalizeStringList(rawEntry.roomKinds || [rawEntry.roomKind]),
        pricingScenarioKeys: normalizeStringList(rawEntry.pricingScenarioKeys),
        transitionKinds: normalizeStringList(rawEntry.transitionKinds),
        submissionKind: normalizeEnumString(rawEntry.submissionKind, SUBMISSION_KIND_VALUES, "budgetary-estimate"),
        sourceKind: normalizeEnumString(rawEntry.sourceKind, SOURCE_KIND_VALUES, "internal-playbook"),
        rightsStatus: normalizeEnumString(rawEntry.rightsStatus, RIGHTS_STATUS_VALUES, "internal-use"),
        reviewStatus: normalizeEnumString(rawEntry.reviewStatus, REVIEW_STATUS_VALUES, "pending-review"),
        confidenceLabel: normalizeEnumString(rawEntry.confidenceLabel, CONFIDENCE_LABEL_VALUES, "medium"),
        artifactLabel: sanitizeString(rawEntry.artifactLabel) || `Submission playbook ${index + 1}`,
        summary: sanitizeString(rawEntry.summary),
        contractModelId: sanitizeString(rawEntry.contractModelId),
        paymentModelId: sanitizeString(rawEntry.paymentModelId),
        proposalSections: normalizeStringList(rawEntry.proposalSections).slice(0, 10),
        assumptions: normalizeStringList(rawEntry.assumptions).slice(0, 10),
        exclusions: normalizeStringList(rawEntry.exclusions).slice(0, 10),
        changeOrderMethodSummary: sanitizeString(rawEntry.changeOrderMethodSummary),
        changeOrderTriggers: normalizeStringList(rawEntry.changeOrderTriggers).slice(0, 10),
        clientTerms: normalizeStringList(rawEntry.clientTerms).slice(0, 8),
        quoteExpiryDays: normalizePositiveInteger(rawEntry.quoteExpiryDays),
        notes: normalizeStringList(rawEntry.notes).slice(0, 8)
    };
}

function normalizeEstimateSubmissionPlaybookCatalog(rawCatalog = {}) {
    const rawEntries = Array.isArray(rawCatalog?.entries)
        ? rawCatalog.entries
        : (Array.isArray(rawCatalog?.playbooks) ? rawCatalog.playbooks : []);

    return {
        catalogVersion: Number(rawCatalog?.catalogVersion) || 1,
        datasetLabel: sanitizeString(rawCatalog?.datasetLabel || "Residential renovation estimate submission playbook catalog") || "Residential renovation estimate submission playbook catalog",
        region: sanitizeString(rawCatalog?.region || "Quebec") || "Quebec",
        paymentModels: (Array.isArray(rawCatalog?.paymentModels) ? rawCatalog.paymentModels : [])
            .filter((entry) => entry && typeof entry === "object")
            .map((entry, index) => buildPaymentModel(entry, index)),
        contractModels: (Array.isArray(rawCatalog?.contractModels) ? rawCatalog.contractModels : [])
            .filter((entry) => entry && typeof entry === "object")
            .map((entry, index) => buildContractModel(entry, index)),
        entries: rawEntries
            .filter((entry) => entry && typeof entry === "object")
            .map((entry, index) => buildSubmissionPlaybookEntry(entry, index))
    };
}

function getApprovedEstimateSubmissionPlaybooks(entries = []) {
    return (Array.isArray(entries) ? entries : []).filter((entry) => sanitizeString(entry?.reviewStatus) === "approved");
}

function validateEstimateSubmissionPlaybookCatalog(rawCatalog = {}) {
    const rawEntries = Array.isArray(rawCatalog?.entries)
        ? rawCatalog.entries
        : (Array.isArray(rawCatalog?.playbooks) ? rawCatalog.playbooks : []);
    const normalizedCatalog = normalizeEstimateSubmissionPlaybookCatalog(rawCatalog);
    const errors = [];
    const seenIds = new Set();
    const paymentModelIds = new Set(normalizedCatalog.paymentModels.map((entry) => entry.id));
    const contractModelIds = new Set(normalizedCatalog.contractModels.map((entry) => entry.id));

    if (normalizedCatalog.paymentModels.length === 0) {
        errors.push("The estimate submission playbook catalog must define paymentModels.");
    }

    if (normalizedCatalog.contractModels.length === 0) {
        errors.push("The estimate submission playbook catalog must define contractModels.");
    }

    normalizedCatalog.entries.forEach((entry, index) => {
        const label = `Entry ${index + 1} (${entry.id})`;
        const rawEntry = rawEntries[index] || {};
        const rawSubmissionKind = sanitizeString(rawEntry.submissionKind);
        const rawSourceKind = sanitizeString(rawEntry.sourceKind);
        const rawRightsStatus = sanitizeString(rawEntry.rightsStatus);
        const rawReviewStatus = sanitizeString(rawEntry.reviewStatus);
        const rawConfidenceLabel = sanitizeString(rawEntry.confidenceLabel);

        if (seenIds.has(entry.id)) {
            errors.push(`${label} has a duplicate id.`);
        }

        seenIds.add(entry.id);

        if (rawSubmissionKind && !SUBMISSION_KIND_VALUES.includes(rawSubmissionKind)) {
            errors.push(`${label} has an invalid submissionKind.`);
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

        if (!entry.contractModelId || !contractModelIds.has(entry.contractModelId)) {
            errors.push(`${label} must reference a valid contractModelId.`);
        }

        if (!entry.paymentModelId || !paymentModelIds.has(entry.paymentModelId)) {
            errors.push(`${label} must reference a valid paymentModelId.`);
        }

        if (entry.proposalSections.length === 0) {
            errors.push(`${label} must define proposalSections.`);
        }

        if (entry.assumptions.length === 0) {
            errors.push(`${label} must define at least one assumption.`);
        }

        if (entry.exclusions.length === 0) {
            errors.push(`${label} must define at least one exclusion.`);
        }

        if (!entry.changeOrderMethodSummary) {
            errors.push(`${label} must define a changeOrderMethodSummary.`);
        }

        if (entry.changeOrderTriggers.length === 0) {
            errors.push(`${label} must define at least one changeOrderTrigger.`);
        }
    });

    return {
        isValid: errors.length === 0,
        errors,
        normalizedCatalog
    };
}

async function writeEstimateSubmissionPlaybookCatalog(filePath = DEFAULT_ESTIMATE_SUBMISSION_PLAYBOOK_CATALOG_PATH, rawCatalog = {}) {
    const resolvedPath = path.resolve(filePath);
    const { isValid, errors, normalizedCatalog } = validateEstimateSubmissionPlaybookCatalog(rawCatalog);

    if (!isValid) {
        const error = new Error(`Invalid estimate submission playbook catalog: ${errors.join(" ")}`);
        error.details = { errors };
        throw error;
    }

    await fs.mkdir(path.dirname(resolvedPath), { recursive: true });
    await fs.writeFile(resolvedPath, `${JSON.stringify(normalizedCatalog, null, 2)}\n`, "utf8");
    return normalizedCatalog;
}

module.exports = {
    CONFIDENCE_LABEL_VALUES,
    DEFAULT_ESTIMATE_SUBMISSION_PLAYBOOK_CATALOG_PATH,
    REVIEW_STATUS_VALUES,
    SUBMISSION_KIND_VALUES,
    getApprovedEstimateSubmissionPlaybooks,
    normalizeEstimateSubmissionPlaybookCatalog,
    validateEstimateSubmissionPlaybookCatalog,
    writeEstimateSubmissionPlaybookCatalog
};