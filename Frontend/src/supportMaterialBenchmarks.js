function createCostRange(low = 0, high = 0) {
    const normalizedLow = Math.max(0, Number(low) || 0);
    const normalizedHigh = Math.max(normalizedLow, Number(high) || normalizedLow);

    return {
        low: Math.round(normalizedLow),
        high: Math.round(normalizedHigh)
    };
}

function normalizeText(value = "") {
    return String(value || "")
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()
        .trim();
}

function uniqueStrings(values = []) {
    return Array.from(new Set((Array.isArray(values) ? values : []).map((value) => String(value || "").trim()).filter(Boolean)));
}

function getCatalogEntries(estimateIntelligenceCatalogs = null) {
    if (!estimateIntelligenceCatalogs || typeof estimateIntelligenceCatalogs !== "object") {
        return [];
    }

    return Array.isArray(estimateIntelligenceCatalogs.commonMaterialBenchmarks)
        ? estimateIntelligenceCatalogs.commonMaterialBenchmarks
        : [];
}

function intersects(leftValues = [], rightValues = []) {
    const leftSet = new Set(uniqueStrings(leftValues).map((value) => normalizeText(value)));
    return uniqueStrings(rightValues).some((value) => leftSet.has(normalizeText(value)));
}

function getBenchmarkSpecificityScore(benchmark = null, scopedElements = []) {
    const benchmarkElements = Array.isArray(benchmark?.appliesToElements) ? benchmark.appliesToElements : [];
    const normalizedScopedElements = uniqueStrings(scopedElements);
    const matchCount = benchmarkElements.filter((elementName) => normalizedScopedElements.some((entry) => normalizeText(entry) === normalizeText(elementName))).length;
    return (matchCount * 100) - Math.max(benchmarkElements.length - matchCount, 0);
}

export function selectCommonMaterialBenchmark({ estimateIntelligenceCatalogs = null, materialLabel = "", roomKind = "", scopedElements = [] }) {
    const normalizedMaterialLabel = normalizeText(materialLabel);
    const normalizedRoomKind = normalizeText(roomKind);

    if (!normalizedMaterialLabel || !normalizedRoomKind) {
        return null;
    }

    return getCatalogEntries(estimateIntelligenceCatalogs)
        .filter((entry) => normalizeText(entry.materialLabel) === normalizedMaterialLabel)
        .filter((entry) => {
            const roomKinds = Array.isArray(entry.appliesToRoomKinds) ? entry.appliesToRoomKinds : [];
            return roomKinds.length === 0 || roomKinds.some((value) => normalizeText(value) === normalizedRoomKind);
        })
        .filter((entry) => {
            const elements = Array.isArray(entry.appliesToElements) ? entry.appliesToElements : [];
            return elements.length === 0 || intersects(elements, scopedElements);
        })
        .sort((left, right) => getBenchmarkSpecificityScore(right, scopedElements) - getBenchmarkSpecificityScore(left, scopedElements))[0] || null;
}

export function buildCommonMaterialBenchmarkEstimate({
    estimateIntelligenceCatalogs = null,
    materialLabel = "",
    roomKind = "",
    scopedElements = [],
    quantity = 0,
    fixtureCount = 0
}) {
    const benchmark = selectCommonMaterialBenchmark({
        estimateIntelligenceCatalogs,
        materialLabel,
        roomKind,
        scopedElements
    });

    if (!benchmark) {
        return null;
    }

    const unitType = normalizeText(benchmark.unitType || "allowance") || "allowance";
    const wasteFactor = Math.max(1, Number(benchmark.wasteFactor) || 1);
    const quantityValue = Math.max(0, Number(quantity) || 0);
    const fixtureValue = Math.max(0, Number(fixtureCount) || 0);
    const minimumLow = Number(benchmark.minimumRange?.low) || 0;
    const minimumHigh = Number(benchmark.minimumRange?.high) || minimumLow;
    const unitLow = Number(benchmark.observedUnitCostRange?.low) || minimumLow;
    const unitHigh = Number(benchmark.observedUnitCostRange?.high) || Math.max(minimumHigh, unitLow);
    let range = createCostRange(minimumLow || unitLow, minimumHigh || unitHigh);
    let quantitySummary = "";
    let normalizedUnits = 0;

    if (unitType === "sheet-4x8") {
        const coverageSqFtPerUnit = Math.max(1, Number(benchmark.coverageSqFtPerUnit) || 32);
        normalizedUnits = Math.max(1, Math.ceil((quantityValue * wasteFactor) / coverageSqFtPerUnit));
        range = createCostRange(normalizedUnits * unitLow, normalizedUnits * unitHigh);
        quantitySummary = `${normalizedUnits} feuille(s) 4x8`;
    } else if (unitType === "sqft") {
        const adjustedQuantity = quantityValue > 0 ? quantityValue * wasteFactor : 0;
        normalizedUnits = Number(adjustedQuantity.toFixed(1));
        range = createCostRange(
            Math.max(Math.round(adjustedQuantity * unitLow), minimumLow),
            Math.max(Math.round(adjustedQuantity * unitHigh), minimumHigh)
        );
        quantitySummary = adjustedQuantity > 0 ? `${normalizedUnits} pi²` : "forfait minimum";
    } else if (unitType === "fixture") {
        normalizedUnits = Math.max(1, fixtureValue || quantityValue || 1);
        range = createCostRange(
            Math.max(Math.round(normalizedUnits * unitLow), minimumLow),
            Math.max(Math.round(normalizedUnits * unitHigh), minimumHigh)
        );
        quantitySummary = `${normalizedUnits} point(s)`;
    } else {
        normalizedUnits = 1;
        range = createCostRange(
            Math.max(minimumLow, unitLow),
            Math.max(minimumHigh, unitHigh)
        );
        quantitySummary = "forfait";
    }

    return {
        benchmark,
        range,
        unitType,
        normalizedUnits,
        quantitySummary,
        sourceLabel: `Repères internes matière • ${benchmark.label}`
    };
}