const fs = require("fs/promises");
const path = require("path");

const DEFAULT_ESTIMATE_ROOM_BLUEPRINT_CATALOG_PATH = path.join(__dirname, "..", "data", "estimate-room-blueprints.json");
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

    return Number(numericValue.toFixed(4));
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

function normalizeEnumString(value, allowedValues = [], fallbackValue = "") {
    const normalizedValue = sanitizeString(value);
    return allowedValues.includes(normalizedValue) ? normalizedValue : fallbackValue;
}

function buildCatalogBlock(rawBlock = {}, index = 0) {
    return {
        id: sanitizeString(rawBlock.id) || `pricing-block-${index + 1}`,
        label: sanitizeString(rawBlock.label) || `Pricing block ${index + 1}`,
        description: sanitizeString(rawBlock.description)
    };
}

function buildFormula(rawFormula = {}, index = 0) {
    return {
        id: sanitizeString(rawFormula.id) || `pricing-formula-${index + 1}`,
        expression: sanitizeString(rawFormula.expression),
        description: sanitizeString(rawFormula.description)
    };
}

function buildQualityTier(rawTier = {}, index = 0) {
    return {
        id: sanitizeString(rawTier.id) || `quality-tier-${index + 1}`,
        label: sanitizeString(rawTier.label) || `Quality tier ${index + 1}`,
        materialMultiplierRange: normalizeRange(rawTier.materialMultiplierRange),
        notes: normalizeStringList(rawTier.notes).slice(0, 8)
    };
}

function buildPhase(rawPhase = {}, index = 0) {
    return {
        id: sanitizeString(rawPhase.id) || `phase-${index + 1}`,
        label: sanitizeString(rawPhase.label) || `Phase ${index + 1}`,
        typicalTasks: normalizeStringList(rawPhase.typicalTasks),
        tradeHints: normalizeStringList(rawPhase.tradeHints),
        measurementBasis: normalizeStringList(rawPhase.measurementBasis)
    };
}

function buildTrade(rawTrade = {}, index = 0) {
    return {
        id: sanitizeString(rawTrade.id) || `trade-${index + 1}`,
        label: sanitizeString(rawTrade.label) || `Trade ${index + 1}`,
        role: sanitizeString(rawTrade.role)
    };
}

function buildMaterialDriver(rawDriver = {}, index = 0) {
    return {
        elementGroup: sanitizeString(rawDriver.elementGroup) || `element-group-${index + 1}`,
        measurementUnit: sanitizeString(rawDriver.measurementUnit)
    };
}

function buildScenarioVariant(rawScenario = {}, index = 0) {
    return {
        id: sanitizeString(rawScenario.id) || `scenario-${index + 1}`,
        label: sanitizeString(rawScenario.label) || `Scenario ${index + 1}`,
        triggerSummary: sanitizeString(rawScenario.triggerSummary),
        transitionKinds: normalizeStringList(rawScenario.transitionKinds),
        requiredElements: normalizeStringList(rawScenario.requiredElements),
        constructionPeriods: normalizeStringList(rawScenario.constructionPeriods),
        propertyTypes: normalizeStringList(rawScenario.propertyTypes),
        watchouts: normalizeStringList(rawScenario.watchouts).slice(0, 8),
        additionalSteps: normalizeStringList(rawScenario.additionalSteps).slice(0, 8)
    };
}

function buildExecutionProfile(rawProfile = null) {
    if (!rawProfile || typeof rawProfile !== "object" || Array.isArray(rawProfile)) {
        return null;
    }

    const disruptionLevel = sanitizeString(rawProfile.disruptionLevel);
    const disruptionSummary = sanitizeString(rawProfile.disruptionSummary);
    const occupancyAdvice = sanitizeString(rawProfile.occupancyAdvice);
    const proRequiredTasks = normalizeStringList(rawProfile.proRequiredTasks).slice(0, 8);
    const diyFriendlyTasks = normalizeStringList(rawProfile.diyFriendlyTasks).slice(0, 8);

    if (!disruptionLevel && !disruptionSummary && !occupancyAdvice && proRequiredTasks.length === 0 && diyFriendlyTasks.length === 0) {
        return null;
    }

    return {
        disruptionLevel,
        disruptionSummary,
        occupancyAdvice,
        proRequiredTasks,
        diyFriendlyTasks
    };
}

function buildRoomBlueprintEntry(rawEntry = {}, index = 0) {
    return {
        id: sanitizeString(rawEntry.id) || `estimate-room-blueprint-${index + 1}`,
        roomKinds: normalizeStringList(rawEntry.roomKinds || [rawEntry.roomKind]),
        scopeFamilies: normalizeStringList(rawEntry.scopeFamilies || [rawEntry.scopeFamily]),
        transitionKinds: normalizeStringList(rawEntry.transitionKinds),
        reviewStatus: normalizeEnumString(rawEntry.reviewStatus, REVIEW_STATUS_VALUES, "pending-review"),
        confidenceLabel: normalizeEnumString(rawEntry.confidenceLabel, CONFIDENCE_LABEL_VALUES, "medium"),
        summary: sanitizeString(rawEntry.summary),
        typicalPhases: (Array.isArray(rawEntry.typicalPhases) ? rawEntry.typicalPhases : [])
            .filter((phase) => phase && typeof phase === "object")
            .map((phase, phaseIndex) => buildPhase(phase, phaseIndex)),
        hiddenWorkFamilies: normalizeStringList(rawEntry.hiddenWorkFamilies),
        typicalTrades: (Array.isArray(rawEntry.typicalTrades) ? rawEntry.typicalTrades : [])
            .filter((trade) => trade && typeof trade === "object")
            .map((trade, tradeIndex) => buildTrade(trade, tradeIndex)),
        materialCostDrivers: (Array.isArray(rawEntry.materialCostDrivers) ? rawEntry.materialCostDrivers : [])
            .filter((driver) => driver && typeof driver === "object")
            .map((driver, driverIndex) => buildMaterialDriver(driver, driverIndex)),
        planningChecklist: normalizeStringList(rawEntry.planningChecklist || rawEntry.preConstructionChecklist).slice(0, 16),
        alternateScenarios: (Array.isArray(rawEntry.alternateScenarios) ? rawEntry.alternateScenarios : [])
            .filter((scenario) => scenario && typeof scenario === "object")
            .map((scenario, scenarioIndex) => buildScenarioVariant(scenario, scenarioIndex)),
        executionProfile: buildExecutionProfile(rawEntry.executionProfile),
        closeoutChecklist: normalizeStringList(rawEntry.closeoutChecklist || rawEntry.deliveryChecklist).slice(0, 12),
        recommendedContingencyRate: normalizeRange(rawEntry.recommendedContingencyRate),
        notes: normalizeStringList(rawEntry.notes).slice(0, 10)
    };
}

function normalizeEstimateRoomBlueprintCatalog(rawCatalog = {}) {
    const rawEntries = Array.isArray(rawCatalog?.entries)
        ? rawCatalog.entries
        : (Array.isArray(rawCatalog?.roomBlueprints) ? rawCatalog.roomBlueprints : []);
    const pricingModel = rawCatalog?.pricingModel && typeof rawCatalog.pricingModel === "object" && !Array.isArray(rawCatalog.pricingModel)
        ? rawCatalog.pricingModel
        : {};

    return {
        catalogVersion: Number(rawCatalog?.catalogVersion) || 1,
        datasetLabel: sanitizeString(rawCatalog?.datasetLabel || "Room-by-room renovation estimation blueprint catalog") || "Room-by-room renovation estimation blueprint catalog",
        region: sanitizeString(rawCatalog?.region || "Quebec") || "Quebec",
        pricingModel: {
            pricingBlocks: (Array.isArray(pricingModel.pricingBlocks) ? pricingModel.pricingBlocks : [])
                .filter((block) => block && typeof block === "object")
                .map((block, blockIndex) => buildCatalogBlock(block, blockIndex)),
            formulas: (Array.isArray(pricingModel.formulas) ? pricingModel.formulas : [])
                .filter((formula) => formula && typeof formula === "object")
                .map((formula, formulaIndex) => buildFormula(formula, formulaIndex)),
            benchmarkRanges: {
                laborShareOfTotal: normalizeRange(pricingModel?.benchmarkRanges?.laborShareOfTotal),
                overheadRate: normalizeRange(pricingModel?.benchmarkRanges?.overheadRate),
                contingencyRate: normalizeRange(pricingModel?.benchmarkRanges?.contingencyRate),
                profitRate: normalizeRange(pricingModel?.benchmarkRanges?.profitRate)
            },
            qualityTiers: (Array.isArray(pricingModel.qualityTiers) ? pricingModel.qualityTiers : [])
                .filter((tier) => tier && typeof tier === "object")
                .map((tier, tierIndex) => buildQualityTier(tier, tierIndex)),
            proposalSections: normalizeStringList(pricingModel.proposalSections)
        },
        entries: rawEntries
            .filter((entry) => entry && typeof entry === "object")
            .map((entry, index) => buildRoomBlueprintEntry(entry, index))
    };
}

function getApprovedEstimateRoomBlueprintEntries(entries = []) {
    return (Array.isArray(entries) ? entries : []).filter((entry) => sanitizeString(entry?.reviewStatus || "") === "approved");
}

function validateEstimateRoomBlueprintCatalog(rawCatalog = {}) {
    const rawEntries = Array.isArray(rawCatalog?.entries)
        ? rawCatalog.entries
        : (Array.isArray(rawCatalog?.roomBlueprints) ? rawCatalog.roomBlueprints : []);
    const normalizedCatalog = normalizeEstimateRoomBlueprintCatalog(rawCatalog);
    const errors = [];
    const seenIds = new Set();

    if (normalizedCatalog.pricingModel.pricingBlocks.length === 0) {
        errors.push("The room blueprint catalog must define pricingModel.pricingBlocks.");
    }

    if (normalizedCatalog.pricingModel.formulas.length === 0) {
        errors.push("The room blueprint catalog must define at least one pricing formula.");
    }

    normalizedCatalog.entries.forEach((entry, index) => {
        const label = `Entry ${index + 1} (${entry.id})`;
        const rawEntry = rawEntries[index] || {};
        const rawReviewStatus = sanitizeString(rawEntry.reviewStatus);
        const rawConfidenceLabel = sanitizeString(rawEntry.confidenceLabel);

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

        if (entry.roomKinds.length === 0) {
            errors.push(`${label} must define at least one room kind.`);
        }

        if (entry.scopeFamilies.length === 0) {
            errors.push(`${label} must define at least one scope family.`);
        }

        if (entry.typicalPhases.length === 0) {
            errors.push(`${label} must define at least one typical phase.`);
        }

        if (entry.typicalTrades.length === 0) {
            errors.push(`${label} must define at least one typical trade.`);
        }

        if (!entry.recommendedContingencyRate) {
            errors.push(`${label} must define a recommendedContingencyRate.`);
        }
    });

    return {
        isValid: errors.length === 0,
        errors,
        normalizedCatalog
    };
}

async function writeEstimateRoomBlueprintCatalog(filePath = DEFAULT_ESTIMATE_ROOM_BLUEPRINT_CATALOG_PATH, rawCatalog = {}) {
    const resolvedPath = path.resolve(filePath);
    const { isValid, errors, normalizedCatalog } = validateEstimateRoomBlueprintCatalog(rawCatalog);

    if (!isValid) {
        const error = new Error(`Invalid estimate room blueprint catalog: ${errors.join(" ")}`);
        error.details = { errors };
        throw error;
    }

    await fs.mkdir(path.dirname(resolvedPath), { recursive: true });
    await fs.writeFile(resolvedPath, `${JSON.stringify(normalizedCatalog, null, 2)}\n`, "utf8");
    return normalizedCatalog;
}

module.exports = {
    CONFIDENCE_LABEL_VALUES,
    DEFAULT_ESTIMATE_ROOM_BLUEPRINT_CATALOG_PATH,
    REVIEW_STATUS_VALUES,
    getApprovedEstimateRoomBlueprintEntries,
    normalizeEstimateRoomBlueprintCatalog,
    validateEstimateRoomBlueprintCatalog,
    writeEstimateRoomBlueprintCatalog
};