import { resolvePropertyContextCityKey } from "./quebecMerchantDirectory.js";

function createCostRange(low = 0, high = 0) {
    const normalizedLow = Math.max(0, Number(low) || 0);
    const normalizedHigh = Math.max(normalizedLow, Number(high) || normalizedLow);

    return {
        low: Math.round(normalizedLow),
        high: Math.round(normalizedHigh)
    };
}

function uniqueStrings(values = []) {
    return Array.from(new Set((Array.isArray(values) ? values : []).map((value) => String(value || "").trim()).filter(Boolean)));
}

function normalizeText(value = "") {
    return String(value || "")
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()
        .trim();
}

function normalizeGeoToken(value = "") {
    return normalizeText(value).replace(/[^a-z0-9]+/g, " ").trim();
}

const REGION_ALIASES = {
    "grand montreal": "Grand Montreal",
    montreal: "Grand Montreal",
    "capitale nationale": "Capitale-Nationale",
    "quebec city": "Capitale-Nationale",
    estrie: "Estrie",
    outaouais: "Outaouais",
    mauricie: "Mauricie-Centre-du-Quebec",
    "centre du quebec": "Mauricie-Centre-du-Quebec",
    "mauricie centre du quebec": "Mauricie-Centre-du-Quebec",
    "bas saint laurent": "Bas-Saint-Laurent",
    "saguenay lac saint jean": "Saguenay-Lac-Saint-Jean",
    quebec: "Quebec Regional",
    "quebec regional": "Quebec Regional"
};

const REGION_BY_CITY_KEY = {
    montreal: "Grand Montreal",
    laval: "Grand Montreal",
    longueuil: "Grand Montreal",
    brossard: "Grand Montreal",
    "saint-jerome": "Grand Montreal",
    joliette: "Grand Montreal",
    repentigny: "Grand Montreal",
    mascouche: "Grand Montreal",
    terrebonne: "Grand Montreal",
    quebec: "Capitale-Nationale",
    levis: "Capitale-Nationale",
    sherbrooke: "Estrie",
    granby: "Estrie",
    gatineau: "Outaouais",
    "trois-rivieres": "Mauricie-Centre-du-Quebec",
    drummondville: "Mauricie-Centre-du-Quebec",
    victoriaville: "Mauricie-Centre-du-Quebec",
    rimouski: "Bas-Saint-Laurent",
    saguenay: "Saguenay-Lac-Saint-Jean"
};

function resolveRegionalContextRegion(estimateIntelligenceCatalogs = null, propertyContext = {}) {
    const defaultRegion = String(estimateIntelligenceCatalogs?.region || "Grand Montreal");
    const cityKey = resolvePropertyContextCityKey(propertyContext);
    const regionFromCity = REGION_BY_CITY_KEY[cityKey] || "";
    const regionFromRegion = REGION_ALIASES[normalizeGeoToken(propertyContext?.region || "")] || "";

    return regionFromCity || regionFromRegion || String(propertyContext?.region || defaultRegion || "Grand Montreal");
}

function normalizeStringList(values = []) {
    return uniqueStrings(values).map((value) => normalizeText(value));
}

function matchesRequiredElements(ruleElements = [], changedElements = []) {
    const normalizedChangedElements = new Set(normalizeStringList(changedElements));
    return normalizeStringList(ruleElements).every((elementName) => normalizedChangedElements.has(elementName));
}

function violatesExcludedElements(ruleElements = [], changedElements = []) {
    if (!Array.isArray(ruleElements) || ruleElements.length === 0) {
        return false;
    }

    const normalizedChangedElements = new Set(normalizeStringList(changedElements));
    return normalizeStringList(ruleElements).some((elementName) => normalizedChangedElements.has(elementName));
}

function matchesPreferredContext(ruleElements = [], changedElements = []) {
    if (!Array.isArray(ruleElements) || ruleElements.length === 0) {
        return true;
    }

    const normalizedChangedElements = new Set(normalizeStringList(changedElements));
    return normalizeStringList(ruleElements).some((elementName) => normalizedChangedElements.has(elementName));
}

function summarizeActuals(actuals = []) {
    const totals = (Array.isArray(actuals) ? actuals : [])
        .map((entry) => Number(entry?.finalInvoiceAmount) || 0)
        .filter((value) => value > 0);

    if (totals.length === 0) {
        return null;
    }

    return {
        count: totals.length,
        low: Math.min(...totals),
        high: Math.max(...totals),
        average: Math.round(totals.reduce((sum, value) => sum + value, 0) / totals.length)
    };
}

function getCatalogEntries(estimateIntelligenceCatalogs = null, key) {
    if (!estimateIntelligenceCatalogs || typeof estimateIntelligenceCatalogs !== "object") {
        return [];
    }

    return Array.isArray(estimateIntelligenceCatalogs[key]) ? estimateIntelligenceCatalogs[key] : [];
}

function scaleCostRange(range, factor = 1) {
    return createCostRange((range?.low || 0) * factor, (range?.high || 0) * factor);
}

function sumCostRanges(ranges = []) {
    return (Array.isArray(ranges) ? ranges : []).reduce((totals, range) => createCostRange(
        totals.low + (range?.low || 0),
        totals.high + (range?.high || 0)
    ), createCostRange(0, 0));
}

function getProbabilityAllowanceFactors(probability = "medium") {
    switch (normalizeText(probability)) {
    case "high":
        return { low: 0.32, high: 0.68 };
    case "low":
        return { low: 0.12, high: 0.28 };
    default:
        return { low: 0.2, high: 0.46 };
    }
}

function getSeverityAllowanceRange(severity = "medium", category = "logistics") {
    const normalizedSeverity = normalizeText(severity);
    const normalizedCategory = normalizeText(category);

    if (normalizedCategory === "inspection" || normalizedCategory === "code") {
        if (normalizedSeverity === "high") {
            return createCostRange(90, 280);
        }

        if (normalizedSeverity === "low") {
            return createCostRange(20, 80);
        }

        return createCostRange(45, 160);
    }

    if (normalizedSeverity === "high") {
        return createCostRange(110, 320);
    }

    if (normalizedSeverity === "low") {
        return createCostRange(20, 70);
    }

    return createCostRange(55, 180);
}

function resolveRegionalAdjustmentProfile({ estimateIntelligenceCatalogs = null, propertyContext = {} }) {
    const profiles = getCatalogEntries(estimateIntelligenceCatalogs, "regionalProfiles");

    if (profiles.length === 0) {
        return null;
    }

    const normalizedRegion = normalizeGeoToken(resolveRegionalContextRegion(estimateIntelligenceCatalogs, propertyContext));
    const normalizedPropertyType = normalizeText(propertyContext?.propertyType || "default") || "default";
    const normalizedOccupancyState = normalizeText(propertyContext?.occupancyState || "default") || "default";

    return profiles.find((entry) => normalizeGeoToken(entry.region) === normalizedRegion && normalizeText(entry.propertyType) === normalizedPropertyType && normalizeText(entry.occupancyState) === normalizedOccupancyState)
        || profiles.find((entry) => normalizeGeoToken(entry.region) === normalizedRegion && normalizeText(entry.propertyType) === normalizedPropertyType && normalizeText(entry.occupancyState) === "default")
        || profiles.find((entry) => normalizeGeoToken(entry.region) === normalizedRegion && normalizeText(entry.propertyType) === "default" && normalizeText(entry.occupancyState) === "default")
        || profiles.find((entry) => normalizeGeoToken(entry.region) === normalizeGeoToken("Quebec Regional") && normalizeText(entry.propertyType) === normalizedPropertyType && normalizeText(entry.occupancyState) === normalizedOccupancyState)
        || profiles.find((entry) => normalizeGeoToken(entry.region) === normalizeGeoToken("Quebec Regional") && normalizeText(entry.propertyType) === normalizedPropertyType && normalizeText(entry.occupancyState) === "default")
        || profiles.find((entry) => normalizeGeoToken(entry.region) === normalizeGeoToken("Quebec Regional") && normalizeText(entry.propertyType) === "default" && normalizeText(entry.occupancyState) === "default")
        || null;
}

function findMatchingContractorActuals({ estimateIntelligenceCatalogs = null, benchmark = null, propertyContext = {} }) {
    if (!benchmark?.id) {
        return [];
    }

    const actuals = getCatalogEntries(estimateIntelligenceCatalogs, "contractorActuals")
        .filter((entry) => String(entry.scopeKey || "") === String(benchmark.id || ""));

    if (actuals.length === 0) {
        return [];
    }

    const normalizedRegion = normalizeText(propertyContext?.region || estimateIntelligenceCatalogs?.region || "Grand Montreal");
    const normalizedPropertyType = normalizeText(propertyContext?.propertyType || "");
    const normalizedOccupancyState = normalizeText(propertyContext?.occupancyState || "");
    const exactMatches = actuals.filter((entry) => (
        (!normalizedRegion || normalizeText(entry.region) === normalizedRegion)
        && (!normalizedPropertyType || normalizeText(entry.propertyType) === normalizedPropertyType)
        && (!normalizedOccupancyState || normalizeText(entry.occupancyState) === normalizedOccupancyState)
    ));

    return exactMatches.length > 0 ? exactMatches : actuals;
}

function findRelevantSupplierBenchmarks({ estimateIntelligenceCatalogs = null, roomKind, scopedElements = [] }) {
    const normalizedRoomKind = normalizeText(roomKind);
    const normalizedScopedElements = new Set(normalizeStringList(scopedElements));

    return getCatalogEntries(estimateIntelligenceCatalogs, "supplierBenchmarks")
        .filter((entry) => normalizeText(entry.roomKind) === normalizedRoomKind)
        .filter((entry) => normalizedScopedElements.has(normalizeText(entry.elementName)));
}

function buildSupplierMaterialRange({ supplierBenchmarks = [], benchmark = null, quantityContext = null }) {
    if (!Array.isArray(supplierBenchmarks) || supplierBenchmarks.length === 0) {
        return null;
    }

    const installedUnits = Number(quantityContext?.installedUnits) || 0;
    const ranges = supplierBenchmarks.map((entry) => {
        if (entry?.observedRangePerSqFt && benchmark?.unitType === "sqft-installed" && installedUnits > 0) {
            return createCostRange(
                (entry.observedRangePerSqFt.low || 0) * installedUnits,
                (entry.observedRangePerSqFt.high || 0) * installedUnits
            );
        }

        if (entry?.observedRange) {
            return createCostRange(entry.observedRange.low, entry.observedRange.high);
        }

        return null;
    }).filter(Boolean);

    if (ranges.length === 0) {
        return null;
    }

    return sumCostRanges(ranges);
}

function getSupplierBlendWeight(benchmarkEstimate = null) {
    const requiredElementCount = Array.isArray(benchmarkEstimate?.requiredElements)
        ? benchmarkEstimate.requiredElements.length
        : 0;

    if (benchmarkEstimate?.unitType === "fixed" && requiredElementCount >= 5) {
        return 0.12;
    }

    if (benchmarkEstimate?.unitType === "fixed" && requiredElementCount >= 3) {
        return 0.2;
    }

    return 0.35;
}

function findTriggeredHiddenWork({ estimateIntelligenceCatalogs = null, roomKind, scopedElements = [] }) {
    const normalizedRoomKind = normalizeText(roomKind);

    return getCatalogEntries(estimateIntelligenceCatalogs, "hiddenWorkTriggers")
        .filter((entry) => normalizeText(entry.roomKind) === normalizedRoomKind)
        .filter((entry) => matchesRequiredElements(entry.requiredElements || [], scopedElements));
}

function buildHiddenWorkAllowanceRange(hiddenWorkTriggers = []) {
    const ranges = (Array.isArray(hiddenWorkTriggers) ? hiddenWorkTriggers : []).map((entry) => {
        const factors = getProbabilityAllowanceFactors(entry?.probability);
        return createCostRange(
            (entry?.impactRange?.low || 0) * factors.low,
            (entry?.impactRange?.high || 0) * factors.high
        );
    });

    return sumCostRanges(ranges);
}

function findPermitAndLogisticsRules({ estimateIntelligenceCatalogs = null, roomKind, scopedElements = [], propertyContext = {} }) {
    const normalizedRoomKind = normalizeText(roomKind);
    const normalizedPropertyType = normalizeText(propertyContext?.propertyType || "default") || "default";
    const normalizedOccupancyState = normalizeText(propertyContext?.occupancyState || "default") || "default";

    return getCatalogEntries(estimateIntelligenceCatalogs, "permitLogisticsRules").filter((entry) => {
        const entryRoomKind = normalizeText(entry.roomKind || "any");
        const roomKindMatches = entryRoomKind === "any" || entryRoomKind === normalizedRoomKind;
        const propertyMatches = !entry.propertyType || normalizeText(entry.propertyType) === normalizedPropertyType;
        const occupancyMatches = !entry.occupancyState || normalizeText(entry.occupancyState) === normalizedOccupancyState;
        const elementsMatch = matchesRequiredElements(entry.requiredElements || [], scopedElements);

        return roomKindMatches && propertyMatches && occupancyMatches && elementsMatch;
    });
}

function buildLogisticsAllowanceRange({ permitAndLogisticsRules = [], regionalAdjustmentProfile = null }) {
    const ruleRanges = (Array.isArray(permitAndLogisticsRules) ? permitAndLogisticsRules : [])
        .map((entry) => getSeverityAllowanceRange(entry?.severity, entry?.category));
    const regionalRange = regionalAdjustmentProfile?.logisticsRisk === "elevated"
        ? createCostRange(70, 220)
        : regionalAdjustmentProfile?.logisticsRisk === "reduced"
            ? createCostRange(0, 0)
            : createCostRange(20, 70);

    return sumCostRanges([...ruleRanges, regionalRange]);
}

export function buildTargetedBenchmarkQuantityContext({ roomKind, scopedElements = [], estimateSource = null }) {
    return buildTargetedBenchmarkQuantityContextFromSources({
        roomKind,
        scopedElements,
        estimateSource,
        submissionAnalysis: null
    });
}

function getSubmissionAnalysisChangeRecord(submissionAnalysis = null, scopedElements = []) {
    const effectiveRecords = Array.isArray(submissionAnalysis?.changeRecords) ? submissionAnalysis.changeRecords : [];
    const normalizedScopedElements = new Set(normalizeStringList(scopedElements));

    return effectiveRecords
        .filter((record) => normalizedScopedElements.has(normalizeText(record?.element)))
        .sort((left, right) => {
            const leftHigh = Number(left?.quantitySignal?.high) || 0;
            const rightHigh = Number(right?.quantitySignal?.high) || 0;
            return rightHigh - leftHigh;
        })[0] || null;
}

function buildTargetedBenchmarkQuantityContextFromSources({ roomKind, scopedElements = [], estimateSource = null, submissionAnalysis = null }) {
    const countertopProject = estimateSource?.countertopProject || null;
    const tileProject = estimateSource?.tileProject || null;
    const changeRecord = getSubmissionAnalysisChangeRecord(submissionAnalysis, scopedElements);
    const signalUnits = Number(changeRecord?.quantitySignal?.high) || Number(changeRecord?.quantitySignal?.low) || 0;
    const signalUnitLabel = String(changeRecord?.quantitySignal?.unitLabel || "").trim();

    if (roomKind === "kitchen" && matchesRequiredElements(["Comptoirs"], scopedElements) && scopedElements.length === 1) {
        return {
            installedUnits: Number(countertopProject?.totalInstalledAreaSqFt) || Number(countertopProject?.billedAreaSqFt) || signalUnits || 0,
            unitLabel: signalUnitLabel || "pi² comptoirs"
        };
    }

    if (roomKind === "kitchen" && matchesRequiredElements(["Dosseret"], scopedElements) && scopedElements.length === 1) {
        return {
            installedUnits: Number(tileProject?.backsplashAreaSqFt) || signalUnits || 0,
            unitLabel: signalUnitLabel || "pi² dosseret"
        };
    }

    if (roomKind === "kitchen" && matchesRequiredElements(["Armoires"], scopedElements) && scopedElements.length === 1) {
        return {
            installedUnits: signalUnits || 0,
            unitLabel: signalUnitLabel || "lf armoires"
        };
    }

    if (roomKind === "bathroom" && matchesRequiredElements(["Douche"], scopedElements) && scopedElements.length === 1) {
        return {
            installedUnits: signalUnits || 0,
            unitLabel: signalUnitLabel || "pi² douche"
        };
    }

    if (roomKind === "bathroom" && matchesRequiredElements(["Tuiles murales"], scopedElements) && scopedElements.length === 1) {
        return {
            installedUnits: signalUnits || 0,
            unitLabel: signalUnitLabel || "pi² murs"
        };
    }

    if (roomKind === "bathroom" && matchesRequiredElements(["Plancher"], scopedElements) && scopedElements.length === 1) {
        return {
            installedUnits: signalUnits || 0,
            unitLabel: signalUnitLabel || "pi² plancher"
        };
    }

    return {
        installedUnits: signalUnits || 0,
        unitLabel: signalUnitLabel
    };
}

function resolveRoomAreaSqFt(roomMetrics) {
    if (!roomMetrics || typeof roomMetrics !== "object") {
        return 0;
    }

    const explicit = Number(roomMetrics.areaSqFt) || 0;

    if (explicit > 0) {
        return explicit;
    }

    const w = Number(roomMetrics.widthFeet) || 0;
    const d = Number(roomMetrics.depthFeet) || Number(roomMetrics.lengthFeet) || 0;

    return w > 0 && d > 0 ? Math.round(w * d) : 0;
}

function resolveCeilingHeightMultiplier(benchmark, roomMetrics) {
    const multipliers = benchmark?.ceilingHeightMultipliers;

    if (!multipliers || typeof multipliers !== "object" || !roomMetrics) {
        return 1;
    }

    const heightFeet = Number(roomMetrics.heightFeet) || 0;

    if (heightFeet <= 0) {
        return 1;
    }

    if (heightFeet <= 9) {
        return Number(multipliers["8"]) || 1;
    }

    if (heightFeet <= 11) {
        return Number(multipliers["10"]) || 1;
    }

    return Number(multipliers["12"]) || 1;
}

export function matchTargetedScopeBenchmark({ roomKind, scopedElements = [], estimateIntelligenceCatalogs = null }) {
    const normalizedRoomKind = normalizeText(roomKind);

    return getCatalogEntries(estimateIntelligenceCatalogs, "microScopes")
        .filter((entry) => normalizeText(entry.roomKind) === normalizedRoomKind)
        .filter((entry) => matchesRequiredElements(entry.requiredElements || [], scopedElements))
        .filter((entry) => !violatesExcludedElements(entry.excludedElements || [], scopedElements))
        .filter((entry) => matchesPreferredContext(entry.preferredContext || [], scopedElements))
        .sort((left, right) => {
            const specificityDelta = (right.requiredElements?.length || 0) - (left.requiredElements?.length || 0);

            if (specificityDelta !== 0) {
                return specificityDelta;
            }

            return String(left.label || "").localeCompare(String(right.label || ""), "en-CA");
        })[0] || null;
}

export function buildTargetedScopeBenchmarkEstimate({
    roomKind,
    scopedElements = [],
    estimateSource = null,
    estimateIntelligenceCatalogs = null,
    propertyContext = null,
    submissionAnalysis = null,
    roomMetrics = null
}) {
    const benchmark = matchTargetedScopeBenchmark({ roomKind, scopedElements, estimateIntelligenceCatalogs });

    if (!benchmark) {
        return null;
    }

    const quantityContext = buildTargetedBenchmarkQuantityContextFromSources({ roomKind, scopedElements, estimateSource, submissionAnalysis });
    const regionalAdjustmentProfile = resolveRegionalAdjustmentProfile({ estimateIntelligenceCatalogs, propertyContext });
    const regionalLaborMultiplier = Number(regionalAdjustmentProfile?.laborMultiplier) || 1;
    const contractorActuals = findMatchingContractorActuals({ estimateIntelligenceCatalogs, benchmark, propertyContext });
    const contractorActualSummary = summarizeActuals(contractorActuals);
    const supplierBenchmarks = findRelevantSupplierBenchmarks({ estimateIntelligenceCatalogs, roomKind, scopedElements });
    const hiddenWorkTriggers = findTriggeredHiddenWork({ estimateIntelligenceCatalogs, roomKind, scopedElements });
    const permitAndLogisticsRules = findPermitAndLogisticsRules({ estimateIntelligenceCatalogs, roomKind, scopedElements, propertyContext });
    const ceilingHeightMultiplier = resolveCeilingHeightMultiplier(benchmark, roomMetrics);
    const areaSqFt = resolveRoomAreaSqFt(roomMetrics);
    let baseLaborRange;
    let baseMaterialRange;

    if (benchmark.unitType === "sqft-room" && areaSqFt > 0) {
        baseLaborRange = createCostRange(
            (benchmark.laborRange?.low || 0) * areaSqFt,
            (benchmark.laborRange?.high || 0) * areaSqFt
        );
        baseMaterialRange = createCostRange(
            (benchmark.materialRange?.low || 0) * areaSqFt,
            (benchmark.materialRange?.high || 0) * areaSqFt
        );
    } else if (benchmark.unitType === "fixed" || benchmark.unitType === "sqft-room") {
        baseLaborRange = createCostRange(benchmark.laborRange?.low, benchmark.laborRange?.high);
        baseMaterialRange = createCostRange(benchmark.materialRange?.low, benchmark.materialRange?.high);
    } else {
        baseLaborRange = createCostRange(
            Math.max((benchmark.laborRange?.low || 0) * quantityContext.installedUnits, benchmark.minimumTotalRange?.low || 0),
            Math.max((benchmark.laborRange?.high || 0) * quantityContext.installedUnits, Math.round((benchmark.minimumTotalRange?.high || 0) * 0.48))
        );
        baseMaterialRange = createCostRange(
            Math.max((benchmark.materialRange?.low || 0) * quantityContext.installedUnits, Math.round((benchmark.minimumTotalRange?.low || 0) * 0.52)),
            Math.max((benchmark.materialRange?.high || 0) * quantityContext.installedUnits, benchmark.minimumTotalRange?.high || 0)
        );
    }

    if (ceilingHeightMultiplier > 1) {
        baseLaborRange = scaleCostRange(baseLaborRange, ceilingHeightMultiplier);
        baseMaterialRange = scaleCostRange(baseMaterialRange, ceilingHeightMultiplier);
    }
    const supplierMaterialRange = buildSupplierMaterialRange({ supplierBenchmarks, benchmark, quantityContext });
    const laborRange = scaleCostRange(baseLaborRange, regionalLaborMultiplier);
    const materialRange = supplierMaterialRange
        ? blendRangeWithBenchmark(baseMaterialRange, supplierMaterialRange, getSupplierBlendWeight(benchmark))
        : baseMaterialRange;
    const hiddenWorkAllowanceRange = buildHiddenWorkAllowanceRange(hiddenWorkTriggers);
    const logisticsAllowanceRange = buildLogisticsAllowanceRange({ permitAndLogisticsRules, regionalAdjustmentProfile });
    const appliancesRange = benchmark.appliancesRange
        ? createCostRange(
            benchmark.appliancesRange.low || 0,
            benchmark.appliancesRange.high || 0
        )
        : null;

    return {
        ...benchmark,
        quantityContext,
        contractorActuals,
        contractorActualSummary,
        supplierBenchmarks,
        regionalAdjustmentProfile,
        hiddenWorkTriggers,
        permitAndLogisticsRules,
        laborRange,
        materialRange,
        appliancesRange,
        hiddenWorkAllowanceRange,
        logisticsAllowanceRange,
        ceilingHeightMultiplier,
        roomAreaSqFt: areaSqFt,
        totalRange: createCostRange(
            laborRange.low + materialRange.low + (appliancesRange?.low || 0),
            laborRange.high + materialRange.high + (appliancesRange?.high || 0)
        )
    };
}

export function computeTargetedBenchmarkBlendWeight({ confidenceScore = 0, hasVisualComparison = false, hasMeasurementEvidence = false, benchmarkEstimate = null }) {
    if (!benchmarkEstimate) {
        return 0;
    }

    const hasInstalledQuantityEvidence = (benchmarkEstimate.quantityContext?.installedUnits || 0) > 0;
    let weight = benchmarkEstimate.unitType === "fixed" || hasInstalledQuantityEvidence ? 0.38 : 0.2;

    if (confidenceScore >= 0.84) {
        weight += 0.2;
    } else if (confidenceScore >= 0.76) {
        weight += 0.14;
    }

    if (hasVisualComparison) {
        weight += 0.08;
    }

    if (hasMeasurementEvidence && hasInstalledQuantityEvidence) {
        weight += 0.12;
    }

    if (benchmarkEstimate.contractorActualSummary?.count >= 2) {
        weight += 0.1;
    }

    if (benchmarkEstimate.regionalAdjustmentProfile?.id) {
        weight += 0.04;
    }

    if ((benchmarkEstimate.supplierBenchmarks?.length || 0) > 0) {
        weight += 0.04;
    }

    const requiredElementCount = Array.isArray(benchmarkEstimate?.requiredElements)
        ? benchmarkEstimate.requiredElements.length
        : 0;
    const isBroadFixedScope = benchmarkEstimate.unitType === "fixed" && requiredElementCount >= 5;

    if (isBroadFixedScope) {
        weight -= 0.12;
    }

    return Math.min(Math.max(weight, 0.12), isBroadFixedScope ? 0.68 : 0.84);
}

function getTransitionAdjustmentProfile(transitionContext = null) {
    const transitionKind = normalizeText(transitionContext?.kind || "partial") || "partial";

    if (transitionKind === "conversion") {
        return {
            label: "Reconfiguration de conversion",
            summaryLine: "Majoration chantier appliquee pour couvrir la reconfiguration technique et la coordination d'une conversion de piece.",
            lowFactor: 0.03,
            highFactor: 0.08,
            blendBoost: 0.04
        };
    }

    if (transitionKind === "complete") {
        return {
            label: "Remise a niveau de renovation complete",
            summaryLine: "Majoration chantier appliquee pour couvrir la remise a niveau des supports et la coordination d'une renovation complete.",
            lowFactor: 0.04,
            highFactor: 0.1,
            blendBoost: 0.02
        };
    }

    return {
        label: "",
        summaryLine: "",
        lowFactor: 0,
        highFactor: 0,
        blendBoost: 0
    };
}

export function computeTransitionBenchmarkBlendBoost({ transitionContext = null }) {
    return getTransitionAdjustmentProfile(transitionContext).blendBoost;
}

export function buildTransitionPricingAdjustment({ transitionContext = null, subtotalRange = null, submissionWorkflow = false }) {
    if (!submissionWorkflow || !subtotalRange) {
        return null;
    }

    const profile = getTransitionAdjustmentProfile(transitionContext);

    if (profile.highFactor <= 0) {
        return null;
    }

    return {
        kind: normalizeText(transitionContext?.kind || "partial") || "partial",
        label: profile.label,
        summaryLine: profile.summaryLine,
        low: Math.round((subtotalRange.low || 0) * profile.lowFactor),
        high: Math.round((subtotalRange.high || 0) * profile.highFactor)
    };
}

export function blendRangeWithBenchmark(currentRange, benchmarkRange, weight) {
    if (!currentRange || !benchmarkRange || weight <= 0) {
        return currentRange;
    }

    const benchmarkWeight = Math.min(Math.max(Number(weight) || 0, 0), 1);
    const currentWeight = 1 - benchmarkWeight;

    return createCostRange(
        ((currentRange.low || 0) * currentWeight) + ((benchmarkRange.low || 0) * benchmarkWeight),
        ((currentRange.high || 0) * currentWeight) + ((benchmarkRange.high || 0) * benchmarkWeight)
    );
}

export function scaleItemsToTargetTotals(items = [], targetTotals = null) {
    if (!Array.isArray(items) || items.length === 0 || !targetTotals) {
        return items;
    }

    const preservedItems = items.filter((item) => item?.preserveBenchmarkRange);
    const scalableItems = items.filter((item) => !item?.preserveBenchmarkRange);

    if (scalableItems.length === 0) {
        return items;
    }

    const preservedTotals = preservedItems.reduce((totals, item) => ({
        low: totals.low + (item?.low || 0),
        high: totals.high + (item?.high || 0)
    }), createCostRange(0, 0));
    const scalableTargetTotals = createCostRange(
        Math.max((targetTotals.low || 0) - preservedTotals.low, 0),
        Math.max((targetTotals.high || 0) - preservedTotals.high, 0)
    );

    const currentTotals = scalableItems.reduce((totals, item) => ({
        low: totals.low + (item?.low || 0),
        high: totals.high + (item?.high || 0)
    }), createCostRange(0, 0));

    if (currentTotals.low <= 0 || currentTotals.high <= 0) {
        return items;
    }

    const lowFactor = scalableTargetTotals.low / currentTotals.low;
    const highFactor = scalableTargetTotals.high / currentTotals.high;

    return items.map((item) => item?.preserveBenchmarkRange
        ? item
        : ({
        ...item,
        low: Math.round((item?.low || 0) * lowFactor),
        high: Math.round((item?.high || 0) * highFactor),
        note: item?.note
            ? `${item.note} • Calibré par benchmark micro-portée`
            : "Calibré par benchmark micro-portée"
    }));
}
