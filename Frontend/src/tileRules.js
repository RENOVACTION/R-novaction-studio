function normalizeForMatching(value) {
    return String(value || "")
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase();
}

export function getTilePatternFamily(styleValue = "") {
    const normalizedValue = normalizeForMatching(styleValue);

    if (normalizedValue.includes("chevron") || normalizedValue.includes("point de hongrie") || normalizedValue.includes("herringbone") || normalizedValue.includes("bâtons rompus") || normalizedValue.includes("batons rompus")) {
        return "chevron";
    }

    if (normalizedValue.includes("angle") || normalizedValue.includes("diagonale")) {
        return "diagonal";
    }

    if (normalizedValue.includes("1/3") || normalizedValue.includes("décalée") || normalizedValue.includes("decalee") || normalizedValue.includes("escalier")) {
        return "offset";
    }

    if (normalizedValue.includes("hexagonale") || normalizedValue.includes("parquet") || normalizedValue.includes("complexe")) {
        return "complex";
    }

    return "straight";
}

export function getTilePatternRate(patternFamily = "straight", createCostRange) {
    const patternRateMap = {
        straight: createCostRange(8, 14),
        offset: createCostRange(9, 16),
        diagonal: createCostRange(10, 18),
        chevron: createCostRange(14, 25),
        complex: createCostRange(16, 30)
    };

    return patternRateMap[patternFamily] || patternRateMap.straight;
}

export function getTileMaterialFamily(formatValue = "") {
    const normalizedValue = normalizeForMatching(formatValue);

    if (normalizedValue.includes("marbre") || normalizedValue.includes("ardoise") || normalizedValue.includes("travertin") || normalizedValue.includes("pierre")) {
        return "natural-stone";
    }

    if (normalizedValue.includes("mosaïque") || normalizedValue.includes("mosaique") || normalizedValue.includes("hexagone") || normalizedValue.includes("1x1") || normalizedValue === "mosaïque") {
        return "mosaic";
    }

    if (normalizedValue.includes("24x48") || normalizedValue.includes("30x60") || normalizedValue.includes("36x72")) {
        return "large-format";
    }

    if (normalizedValue.includes("24x24") || normalizedValue.includes("12x24") || normalizedValue.includes("porcelaine")) {
        return "porcelain";
    }

    return "standard";
}

export function getTileMaterialInstallRate(materialFamily = "standard", createCostRange) {
    const materialRateMap = {
        standard: createCostRange(8, 14),
        porcelain: createCostRange(9, 16),
        mosaic: createCostRange(10, 18),
        "natural-stone": createCostRange(12, 22),
        "large-format": createCostRange(14, 25)
    };

    return materialRateMap[materialFamily] || materialRateMap.standard;
}

export function getTilePlacementInstallRate(placementType, materialFamily = "standard", createCostRange) {
    if (placementType === "backsplash") {
        return createCostRange(20, 35);
    }

    if (placementType === "shower-wall") {
        if (materialFamily === "mosaic") {
            return createCostRange(12, 22);
        }

        if (materialFamily === "natural-stone") {
            return createCostRange(14, 25);
        }

        return createCostRange(10, 18);
    }

    if (placementType === "floor") {
        if (materialFamily === "large-format") {
            return createCostRange(14, 25);
        }

        if (materialFamily === "porcelain") {
            return createCostRange(10, 20);
        }

        return createCostRange(8, 18);
    }

    return getTileMaterialInstallRate(materialFamily, createCostRange);
}

export function mergeTileInstallRates(createCostRange, ...ranges) {
    return ranges.reduce((selectedRange, candidateRange) => {
        if (!candidateRange) {
            return selectedRange;
        }

        if (!selectedRange) {
            return candidateRange;
        }

        return createCostRange(
            Math.max(selectedRange.low || 0, candidateRange.low || 0),
            Math.max(selectedRange.high || 0, candidateRange.high || 0)
        );
    }, null) || createCostRange(0, 0);
}

export function buildBathroomTileMeasurementDraftFromProject(tileProject, normalizeTileMeasurementRoomState) {
    return normalizeTileMeasurementRoomState({
        useManual: false,
        wallAreaSqFt: tileProject?.wallAreaSqFt ? String(Number(tileProject.wallAreaSqFt.toFixed(1))) : "",
        showerWallAreaSqFt: tileProject?.showerWallAreaSqFt ? String(Number(tileProject.showerWallAreaSqFt.toFixed(1))) : "",
        floorAreaSqFt: tileProject?.floorAreaSqFt ? String(Number(tileProject.floorAreaSqFt.toFixed(1))) : "",
        nicheCount: typeof tileProject?.nicheCount === "number" ? String(tileProject.nicheCount) : "",
        complexCutCount: typeof tileProject?.complexCutCount === "number" ? String(tileProject.complexCutCount) : "",
        thresholdCount: typeof tileProject?.thresholdCount === "number" ? String(tileProject.thresholdCount) : "",
        antiFractureEnabled: Boolean(tileProject?.antiFractureEnabled),
        floorLevelingEnabled: Boolean(tileProject?.floorLevelingEnabled),
        heatedFloorEnabled: Boolean(tileProject?.heatedFloorEnabled),
        heatedFloorAreaSqFt: tileProject?.heatedFloorAreaSqFt ? String(Number(tileProject.heatedFloorAreaSqFt.toFixed(1))) : ""
    }, "bathroom");
}

export function getKitchenBacksplashMaterialFamily(selectionValue = "") {
    const normalizedValue = normalizeForMatching(selectionValue);

    if (normalizedValue.includes("pierre") || normalizedValue.includes("marbre")) {
        return "natural-stone";
    }

    if (normalizedValue.includes("hexagone") || normalizedValue.includes("mosa") || normalizedValue.includes("verre")) {
        return "mosaic";
    }

    if (normalizedValue.includes("grand format") || normalizedValue.includes("quartz")) {
        return "large-format";
    }

    return "standard";
}

export function buildKitchenTileMeasurementDraftFromProject(tileProject, normalizeTileMeasurementRoomState) {
    return normalizeTileMeasurementRoomState({
        useManual: false,
        backsplashAreaSqFt: tileProject?.backsplashAreaSqFt ? String(Number(tileProject.backsplashAreaSqFt.toFixed(1))) : "",
        complexCutCount: typeof tileProject?.complexCutCount === "number" ? String(tileProject.complexCutCount) : "",
        thresholdCount: typeof tileProject?.thresholdCount === "number" ? String(tileProject.thresholdCount) : ""
    }, "kitchen");
}

export function estimateKitchenBacksplashProject({ plan, roomSelections, countertopProject = null, manualMeasurements = null, helpers }) {
    const {
        createCostRange,
        getPlanMetrics,
        normalizeTileMeasurementRoomState,
        hasManualTileMeasurements,
        parsePositiveFeetField,
        parseNonNegativeIntegerField,
        sumCostRanges,
        scaleCostRange
    } = helpers;
    const metrics = getPlanMetrics(plan);
    const effectiveArea = metrics.areaSqFt > 0 ? metrics.areaSqFt : 140;
    const normalizedManualState = normalizeTileMeasurementRoomState(manualMeasurements || {}, "kitchen");
    const hasManualMeasurements = hasManualTileMeasurements(normalizedManualState, "kitchen");
    const floorAreaSqFt = parsePositiveFeetField(normalizedManualState.floorAreaSqFt);
    const wallTilePricePerSqFt = parsePositiveFeetField(normalizedManualState.wallTilePricePerSqFt);
    const floorTilePricePerSqFt = parsePositiveFeetField(normalizedManualState.floorTilePricePerSqFt);
    const hasManualArea = normalizedManualState.useManual && parsePositiveFeetField(normalizedManualState.backsplashAreaSqFt) > 0;
    const hasManualFloorArea = normalizedManualState.useManual && floorAreaSqFt > 0;
    const hasManualWallPricing = normalizedManualState.useManual && wallTilePricePerSqFt > 0;
    const hasManualFloorPricing = normalizedManualState.useManual && floorTilePricePerSqFt > 0;
    const hasManualCutCount = normalizedManualState.useManual && String(normalizedManualState.complexCutCount || "").trim() !== "";
    const hasManualThresholdCount = normalizedManualState.useManual && String(normalizedManualState.thresholdCount || "").trim() !== "";
    const materialFamily = getKitchenBacksplashMaterialFamily(roomSelections.Dosserets || "");
    const installRate = mergeTileInstallRates(
        createCostRange,
        getTileMaterialInstallRate(materialFamily, createCostRange),
        getTilePlacementInstallRate("backsplash", materialFamily, createCostRange)
    );
    const inferredCountertopPerimeterFeet = countertopProject?.perimeterLinearFeet
        || Math.max((metrics.widthFeet || 0) + ((metrics.depthFeet || 0) * 0.58), 8);
    const heuristicHeightFeet = materialFamily === "large-format" ? 1.65 : 1.5;
    const backsplashAreaSqFt = hasManualArea
        ? parsePositiveFeetField(normalizedManualState.backsplashAreaSqFt)
        : Math.max(Math.round(inferredCountertopPerimeterFeet * heuristicHeightFeet), 18, Math.round(effectiveArea * 0.16));
    const complexCutCount = hasManualCutCount
        ? parseNonNegativeIntegerField(normalizedManualState.complexCutCount)
        : Math.max(Math.round(backsplashAreaSqFt / 10), 3);
    const thresholdCount = hasManualThresholdCount
        ? parseNonNegativeIntegerField(normalizedManualState.thresholdCount)
        : Math.max(Math.round(inferredCountertopPerimeterFeet / 9), 1);
    const installationRange = sumCostRanges([
        scaleCostRange(installRate, backsplashAreaSqFt),
        scaleCostRange(createCostRange(10, 40), complexCutCount),
        scaleCostRange(createCostRange(20, 60), thresholdCount),
        materialFamily === "natural-stone" ? scaleCostRange(createCostRange(1, 2), backsplashAreaSqFt) : createCostRange(0, 0)
    ]);
    const detailParts = [
        `${Math.round(backsplashAreaSqFt)} pi² dosseret`,
        hasManualFloorArea ? `${Math.round(floorAreaSqFt)} pi² plancher` : "",
        `${complexCutCount} coupe${complexCutCount > 1 ? "s" : ""} complexe${complexCutCount > 1 ? "s" : ""}`,
        `${thresholdCount} finition${thresholdCount > 1 ? "s" : ""}/transition${thresholdCount > 1 ? "s" : ""}`,
        hasManualMeasurements ? "saisie manuelle partielle" : "surface estimée depuis le plan"
    ];

    return {
        backsplashAreaSqFt,
        floorAreaSqFt,
        complexCutCount,
        thresholdCount,
        materialFamily,
        wallTilePricePerSqFt,
        floorTilePricePerSqFt,
        installationRange,
        wallMaterialRange: hasManualWallPricing
            ? scaleCostRange(createCostRange(wallTilePricePerSqFt, wallTilePricePerSqFt), backsplashAreaSqFt)
            : null,
        floorMaterialRange: hasManualFloorPricing && hasManualFloorArea
            ? scaleCostRange(createCostRange(floorTilePricePerSqFt, floorTilePricePerSqFt), floorAreaSqFt)
            : null,
        floorInstallationRange: hasManualFloorArea
            ? scaleCostRange(createCostRange(20, 40), floorAreaSqFt)
            : createCostRange(0, 0),
        usedManualMeasurements: hasManualMeasurements,
        detailLine: detailParts.join(" • ")
    };
}

export function estimateBathroomTileProject({ plan, roomSelections, manualMeasurements = null, resolvedRoomMetrics = null, helpers }) {
    const {
        createCostRange,
        getPlanMetrics,
        normalizeTileMeasurementRoomState,
        hasManualTileMeasurements,
        parsePositiveFeetField,
        parseNonNegativeIntegerField,
        sumCostRanges,
        scaleCostRange,
        getBathroomNicheCount
    } = helpers;
    const metrics = getPlanMetrics(plan);
    const effectiveArea = metrics.areaSqFt > 0 ? metrics.areaSqFt : 75;
    const normalizedManualState = normalizeTileMeasurementRoomState(manualMeasurements || {}, "bathroom");
    const hasManualMeasurements = hasManualTileMeasurements(normalizedManualState, "bathroom");

    /* ── Real surface calculation from resolved room metrics ── */
    const hasResolvedWallSurface = resolvedRoomMetrics && resolvedRoomMetrics.wallSurfaceSqFt > 0;
    const roomHeightFeet = (resolvedRoomMetrics && resolvedRoomMetrics.heightFeet > 0) ? resolvedRoomMetrics.heightFeet : 8;
    const doors = Array.isArray(plan?.doors) ? plan.doors : [];
    const windows = Array.isArray(plan?.windows) ? plan.windows : [];
    /* ── Deduct real drawn opening areas from wall surface ── */
    const doorHeightFeet = Math.min(roomHeightFeet - 0.2, 7);
    const windowHeightFeet = Math.min(roomHeightFeet - 0.6, 3.2);
    const doorDeductionSqFt = doors.reduce((sum, d) => sum + (Number(d.lengthFeet) || 3) * doorHeightFeet, 0);
    const windowDeductionSqFt = windows.reduce((sum, w) => sum + (Number(w.lengthFeet) || 3) * windowHeightFeet, 0);
    const grossWallSurfaceSqFt = hasResolvedWallSurface ? resolvedRoomMetrics.wallSurfaceSqFt : 0;
    const netWallSurfaceSqFt = hasResolvedWallSurface
        ? Math.max(grossWallSurfaceSqFt - doorDeductionSqFt - windowDeductionSqFt, 40)
        : 0;
    const resolvedFloorSqFt = (resolvedRoomMetrics && resolvedRoomMetrics.areaSqFt > 0)
        ? resolvedRoomMetrics.areaSqFt
        : 0;

    const wallAreaHeuristic = hasResolvedWallSurface
        ? netWallSurfaceSqFt
        : Math.max(Math.round(effectiveArea * 1.8), 60);
    const floorAreaHeuristic = resolvedFloorSqFt > 0
        ? resolvedFloorSqFt
        : Math.max(Math.round(effectiveArea * 1.05), 30);
    const showerWallAreaHeuristic = Math.min(Math.max(Math.round(wallAreaHeuristic * 0.55), 45), wallAreaHeuristic);
    const hasManualWallArea = normalizedManualState.useManual && parsePositiveFeetField(normalizedManualState.wallAreaSqFt) > 0;
    const hasManualFloorArea = normalizedManualState.useManual && parsePositiveFeetField(normalizedManualState.floorAreaSqFt) > 0;
    const hasManualShowerWallArea = normalizedManualState.useManual && parsePositiveFeetField(normalizedManualState.showerWallAreaSqFt) > 0;
    const hasManualNicheCount = normalizedManualState.useManual && String(normalizedManualState.nicheCount || "").trim() !== "";
    const hasManualCutCount = normalizedManualState.useManual && String(normalizedManualState.complexCutCount || "").trim() !== "";
    const hasManualThresholdCount = normalizedManualState.useManual && String(normalizedManualState.thresholdCount || "").trim() !== "";
    const wallAreaSqFt = hasManualWallArea
        ? parsePositiveFeetField(normalizedManualState.wallAreaSqFt)
        : wallAreaHeuristic;
    const floorAreaSqFt = hasManualFloorArea
        ? parsePositiveFeetField(normalizedManualState.floorAreaSqFt)
        : floorAreaHeuristic;
    const showerWallAreaSqFt = Math.min(
        wallAreaSqFt,
        hasManualShowerWallArea
            ? parsePositiveFeetField(normalizedManualState.showerWallAreaSqFt)
            : showerWallAreaHeuristic
    );
    const remainingWallAreaSqFt = Math.max(wallAreaSqFt - showerWallAreaSqFt, 0);
    const wallMaterialFamily = getTileMaterialFamily(roomSelections["Tuiles murales - format"] || "");
    const floorMaterialFamily = getTileMaterialFamily(roomSelections["Tuiles de sol - format"] || "");
    const wallPatternFamily = getTilePatternFamily(roomSelections["Tuiles murales - style"] || "");
    const floorPatternFamily = getTilePatternFamily(roomSelections["Tuiles de sol - style"] || "");
    const nicheCount = hasManualNicheCount
        ? parseNonNegativeIntegerField(normalizedManualState.nicheCount)
        : getBathroomNicheCount(roomSelections.Niches || "");
    const complexCutCount = hasManualCutCount
        ? parseNonNegativeIntegerField(normalizedManualState.complexCutCount)
        : Math.max(Math.round((wallAreaSqFt + floorAreaSqFt) / 35), 2);
    const thresholdCount = hasManualThresholdCount
        ? parseNonNegativeIntegerField(normalizedManualState.thresholdCount)
        : 1;
    const antiFractureEnabled = Boolean(normalizedManualState.antiFractureEnabled);
    const floorLevelingEnabled = Boolean(normalizedManualState.floorLevelingEnabled);
    const heatedFloorEnabled = Boolean(normalizedManualState.heatedFloorEnabled);
    const heatedFloorAreaSqFt = heatedFloorEnabled
        ? Math.min(floorAreaSqFt, parsePositiveFeetField(normalizedManualState.heatedFloorAreaSqFt) || floorAreaSqFt)
        : 0;
    const wallTilePricePerSqFt = parsePositiveFeetField(normalizedManualState.wallTilePricePerSqFt);
    const floorTilePricePerSqFt = parsePositiveFeetField(normalizedManualState.floorTilePricePerSqFt);
    const hasManualWallPricing = normalizedManualState.useManual && wallTilePricePerSqFt > 0;
    const hasManualFloorPricing = normalizedManualState.useManual && floorTilePricePerSqFt > 0;
    const naturalStoneAreaSqFt = (wallMaterialFamily === "natural-stone" ? wallAreaSqFt : 0) + (floorMaterialFamily === "natural-stone" ? floorAreaSqFt : 0);
    const wallInstallRate = mergeTileInstallRates(
        createCostRange,
        getTileMaterialInstallRate(wallMaterialFamily, createCostRange),
        getTilePatternRate(wallPatternFamily, createCostRange)
    );
    const showerWallInstallRate = mergeTileInstallRates(
        createCostRange,
        wallInstallRate,
        getTilePlacementInstallRate("shower-wall", wallMaterialFamily, createCostRange)
    );
    const floorInstallRate = mergeTileInstallRates(
        createCostRange,
        getTileMaterialInstallRate(floorMaterialFamily, createCostRange),
        getTilePatternRate(floorPatternFamily, createCostRange),
        getTilePlacementInstallRate("floor", floorMaterialFamily, createCostRange)
    );
    const installationRange = sumCostRanges([
        scaleCostRange(showerWallInstallRate, showerWallAreaSqFt),
        scaleCostRange(wallInstallRate, remainingWallAreaSqFt),
        scaleCostRange(floorInstallRate, floorAreaSqFt)
    ]);
    const waterproofingRange = scaleCostRange(createCostRange(3, 8), showerWallAreaSqFt);
    const antiFractureRange = antiFractureEnabled ? scaleCostRange(createCostRange(2, 4), floorAreaSqFt) : createCostRange(0, 0);
    const floorLevelingRange = floorLevelingEnabled ? scaleCostRange(createCostRange(2, 6), floorAreaSqFt) : createCostRange(0, 0);
    const heatedFloorRange = heatedFloorEnabled ? scaleCostRange(createCostRange(3, 6), heatedFloorAreaSqFt) : createCostRange(0, 0);
    const nicheRange = scaleCostRange(createCostRange(100, 250), nicheCount);
    const complexCutRange = scaleCostRange(createCostRange(10, 40), complexCutCount);
    const thresholdRange = scaleCostRange(createCostRange(20, 60), thresholdCount);
    const sealerRange = naturalStoneAreaSqFt > 0 ? scaleCostRange(createCostRange(1, 2), naturalStoneAreaSqFt) : createCostRange(0, 0);
    const detailParts = [
        `${Math.round(wallAreaSqFt)} pi² murs`,
        `${Math.round(showerWallAreaSqFt)} pi² murs douche`,
        `${Math.round(floorAreaSqFt)} pi² plancher`,
        `${nicheCount} niche${nicheCount > 1 ? "s" : ""}`,
        `${complexCutCount} coupe${complexCutCount > 1 ? "s" : ""} complexe${complexCutCount > 1 ? "s" : ""}`,
        `${thresholdCount} seuil${thresholdCount > 1 ? "s" : ""}/transition${thresholdCount > 1 ? "s" : ""}`,
        hasManualMeasurements ? "mesures manuelles" : "surfaces estimées depuis le plan"
    ];

    return {
        wallAreaSqFt,
        showerWallAreaSqFt,
        floorAreaSqFt,
        wallTilePricePerSqFt,
        floorTilePricePerSqFt,
        wallMaterialFamily,
        floorMaterialFamily,
        wallPatternFamily,
        floorPatternFamily,
        nicheCount,
        complexCutCount,
        thresholdCount,
        antiFractureEnabled,
        floorLevelingEnabled,
        heatedFloorEnabled,
        heatedFloorAreaSqFt,
        installationRange,
        wallMaterialRange: hasManualWallPricing
            ? scaleCostRange(createCostRange(wallTilePricePerSqFt, wallTilePricePerSqFt), wallAreaSqFt)
            : null,
        floorMaterialRange: hasManualFloorPricing
            ? scaleCostRange(createCostRange(floorTilePricePerSqFt, floorTilePricePerSqFt), floorAreaSqFt)
            : null,
        waterproofingRange,
        antiFractureRange,
        floorLevelingRange,
        heatedFloorRange,
        nicheRange,
        complexCutRange,
        thresholdRange,
        sealerRange,
        usedManualMeasurements: hasManualMeasurements,
        detailLine: detailParts.join(" • ")
    };
}