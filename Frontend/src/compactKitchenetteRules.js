function createCostRange(low = 0, high = 0) {
    const normalizedLow = Math.max(0, Math.round(Number(low) || 0));
    const normalizedHigh = Math.max(normalizedLow, Math.round(Number(high) || normalizedLow));

    return {
        low: normalizedLow,
        high: normalizedHigh
    };
}

function clampNumber(value, min, max) {
    return Math.min(Math.max(Number.isFinite(value) ? value : min, min), max);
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

function buildLineItem(label, source, range, note = "") {
    const normalizedRange = createCostRange(range?.low || 0, range?.high || 0);

    return {
        label,
        source,
        note,
        low: normalizedRange.low,
        high: normalizedRange.high
    };
}

export function buildCompactKitchenetteEstimateProfile({
    roomKind,
    sourceLabel = "Repère cuisinette compacte",
    metrics = null,
    cabinetEstimate = null,
    countertopProject = null,
    tileProject = null
}) {
    if (roomKind !== "kitchen") {
        return null;
    }

    const lowerLinearFeet = Number(cabinetEstimate?.wallMountedLowerLinearFeet || cabinetEstimate?.lowerLinearFeet || 0);
    const upperLinearFeet = Number(cabinetEstimate?.upperLinearFeet || 0);
    const islandLinearFeet = Number(cabinetEstimate?.islandLinearFeet || 0);
    const countertopAreaSqFt = Number(countertopProject?.totalInstalledAreaSqFt || 0);
    const backsplashAreaSqFt = Number(tileProject?.backsplashAreaSqFt || 0);
    const floorAreaSqFt = Number(tileProject?.floorAreaSqFt || 0);
    const roomAreaSqFt = Number(metrics?.areaSqFt || 0);
    const resolvedBacksplashAreaSqFt = backsplashAreaSqFt > 0
        ? backsplashAreaSqFt
        : Math.min(Math.max(roomAreaSqFt * 0.32, 12), 24);
    const resolvedFloorAreaSqFt = floorAreaSqFt > 0 ? floorAreaSqFt : roomAreaSqFt;

    const isCompactKitchenette = lowerLinearFeet >= 3.5
        && lowerLinearFeet <= 7.2
        && upperLinearFeet <= 5.2
        && islandLinearFeet <= 0.75
        && countertopAreaSqFt > 0
        && countertopAreaSqFt <= 22
        && resolvedBacksplashAreaSqFt > 0
        && resolvedBacksplashAreaSqFt <= 28
        && resolvedFloorAreaSqFt > 0
        && resolvedFloorAreaSqFt <= 80
        && roomAreaSqFt > 0
        && roomAreaSqFt <= 90;

    if (!isCompactKitchenette) {
        return null;
    }

    const cabinetScale = clampNumber(lowerLinearFeet / 5, 0.84, 1.18);
    const countertopScale = clampNumber(countertopAreaSqFt / 10.6, 0.84, 1.2);
    const backsplashScale = clampNumber(resolvedBacksplashAreaSqFt / 16, 0.84, 1.28);
    const floorScale = clampNumber(resolvedFloorAreaSqFt / 44, 0.82, 1.2);
    const roomScale = clampNumber(roomAreaSqFt / 55, 0.84, 1.18);
    const overallScale = clampNumber(
        (cabinetScale * 0.28) + (countertopScale * 0.18) + (backsplashScale * 0.14) + (floorScale * 0.18) + (roomScale * 0.22),
        0.84,
        1.2
    );

    const materialItems = [
        buildLineItem("Armoires basses", sourceLabel, scaleCostRange(createCostRange(1450, 1950), cabinetScale), `${lowerLinearFeet.toFixed(1)} pi lin. bas • caissons, façades et panneaux de finition pour cuisinette compacte`),
        buildLineItem("Armoires hautes", sourceLabel, scaleCostRange(createCostRange(520, 780), clampNumber((upperLinearFeet || 2.5) / 2.5, 0.78, 1.22)), upperLinearFeet > 0 ? `${upperLinearFeet.toFixed(1)} pi lin. hauts` : "Modules muraux limités"),
        buildLineItem("Quincaillerie d'installation", sourceLabel, scaleCostRange(createCostRange(120, 220), overallScale), "Rails, ancrages, visserie, fillers et petits ajustements de pose"),
        buildLineItem("Poignées", sourceLabel, scaleCostRange(createCostRange(70, 140), cabinetScale), "Quincaillerie décorative compacte"),
        buildLineItem("Comptoirs", sourceLabel, scaleCostRange(createCostRange(260, 340), countertopScale), `${countertopAreaSqFt.toFixed(1)} pi² comptoirs installés • repère stratifié compact`),
        buildLineItem("Dosseret", sourceLabel, scaleCostRange(createCostRange(35, 55), backsplashScale), `${resolvedBacksplashAreaSqFt.toFixed(1)} pi² tuiles murales`),
        buildLineItem("Plancher", sourceLabel, scaleCostRange(createCostRange(190, 220), floorScale), `${resolvedFloorAreaSqFt.toFixed(1)} pi² plancher céramique`),
        buildLineItem("Évier", sourceLabel, scaleCostRange(createCostRange(120, 165), countertopScale), "Évier inox d'entrée de gamme avec accessoires de base"),
        buildLineItem("Robinetterie", sourceLabel, scaleCostRange(createCostRange(105, 135), countertopScale), "Robinet et petit ensemble de raccords visibles"),
        buildLineItem("Éclairage", sourceLabel, scaleCostRange(createCostRange(85, 130), roomScale), "Encastrés DEL ou luminaires équivalents"),
        buildLineItem("Gypse et panneaux de soutien", sourceLabel, scaleCostRange(createCostRange(140, 200), roomScale), "Panneaux gypse, support léger et reconstruction locale"),
        buildLineItem("Plâtre et composés à joints", sourceLabel, scaleCostRange(createCostRange(40, 70), roomScale), "Composé, ruban et finition de joints"),
        buildLineItem("Apprêt et peinture", sourceLabel, scaleCostRange(createCostRange(110, 145), roomScale), "Primer et peinture de fermeture"),
        buildLineItem("Électricité - matériaux", sourceLabel, scaleCostRange(createCostRange(150, 210), roomScale), "GFCI, boîtes, filage, accessoires et disjoncteur léger"),
        buildLineItem("Adhésifs et consommables céramique", sourceLabel, scaleCostRange(createCostRange(120, 165), clampNumber((backsplashScale * 0.42) + (floorScale * 0.58), 0.82, 1.22)), "Colle, coulis, silicone, cales et consommables divers")
    ];

    const laborItems = [
        buildLineItem("Démolition et protection", sourceLabel, scaleCostRange(createCostRange(1100, 1600), overallScale), "Dépose locale, protections et préparation ciblée pour cuisinette compacte"),
        buildLineItem("Installation armoires", sourceLabel, scaleCostRange(createCostRange(1300, 1750), cabinetScale), "Pose principale de la cuisinette, alignement et ajustements"),
        buildLineItem("Installation comptoirs", sourceLabel, scaleCostRange(createCostRange(260, 360), countertopScale), "Pose du comptoir compact, ajustements et scellement"),
        buildLineItem("Installation dosseret", sourceLabel, scaleCostRange(createCostRange(220, 320), backsplashScale), "Pose du dosseret avec coupes et joints"),
        buildLineItem("Installation plancher", sourceLabel, scaleCostRange(createCostRange(200, 290), floorScale), "Pose du plancher dans une zone compacte"),
        buildLineItem("Plomberie", sourceLabel, scaleCostRange(createCostRange(900, 1300), overallScale), "Raccordements évier, robinetterie, drains et ajustements du poste humide"),
        buildLineItem("Électricité", sourceLabel, scaleCostRange(createCostRange(1050, 1450), roomScale), "Circuits, prises, éclairage et petit ajustement de ventilation inclus"),
        buildLineItem("Finition chantier", sourceLabel, scaleCostRange(createCostRange(900, 1200), roomScale), "Reconstruction légère, fermeture, retouches et finitions de chantier")
    ];

    return {
        profileLabel: "Cuisinette compacte calibrée sur dossier réel",
        summaryLines: [
            `${lowerLinearFeet.toFixed(1)} pi lin. bas`,
            `${countertopAreaSqFt.toFixed(1)} pi² comptoirs`,
            `${resolvedBacksplashAreaSqFt.toFixed(1)} pi² dosseret`,
            `${resolvedFloorAreaSqFt.toFixed(1)} pi² plancher`
        ],
        materialItems,
        laborItems,
        materialTotals: sumCostRanges(materialItems),
        laborTotals: sumCostRanges(laborItems)
    };
}