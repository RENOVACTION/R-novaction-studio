const RELATION_LABELS = {
    "facing-entry": { fr: "mur face a l'entree", en: "wall facing the entry" },
    "left-of-entry": { fr: "mur de gauche", en: "left wall" },
    "right-of-entry": { fr: "mur de droite", en: "right wall" },
    "entry-wall": { fr: "mur d'entree", en: "entry wall" },
    "back-wall": { fr: "mur du fond", en: "back wall" },
    center: { fr: "zone centrale", en: "central zone" },
    unknown: { fr: "mur a confirmer", en: "wall to confirm" }
};

function normalizeForMatching(value) {
    return String(value || "")
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase();
}

function clampNumber(value, min, max, fallback = min) {
    const numericValue = Number(value);

    if (!Number.isFinite(numericValue)) {
        return fallback;
    }

    return Math.min(max, Math.max(min, numericValue));
}

function roundToTenths(value) {
    return Math.round(Number(value || 0) * 10) / 10;
}

function formatMeasurementField(value) {
    const roundedValue = Math.round(Number(value || 0) * 100) / 100;

    if (!Number.isFinite(roundedValue) || roundedValue <= 0) {
        return "";
    }

    return roundedValue.toFixed(2).replace(/\.00$/, "").replace(/(\.\d)0$/, "$1");
}

function getSegmentLengthFeet(segment, pixelsPerFoot = 10) {
    if (typeof segment?.lengthFeet === "number" && Number.isFinite(segment.lengthFeet)) {
        return segment.lengthFeet;
    }

    const distancePixels = Math.hypot((segment?.x2 || 0) - (segment?.x1 || 0), (segment?.y2 || 0) - (segment?.y1 || 0));
    return distancePixels / pixelsPerFoot;
}

function getPlanPointKey(point) {
    return `${Math.round(point.x)}:${Math.round(point.y)}`;
}

function buildOrderedWallLoop(walls = []) {
    if (!Array.isArray(walls) || walls.length < 3) {
        return null;
    }

    const adjacency = new Map();

    walls.forEach((wall, index) => {
        const start = { x: wall.x1, y: wall.y1 };
        const end = { x: wall.x2, y: wall.y2 };

        [
            { point: start, otherPoint: end },
            { point: end, otherPoint: start }
        ].forEach((entry) => {
            const key = getPlanPointKey(entry.point);
            const entries = adjacency.get(key) || [];
            entries.push({ index, wall, point: entry.point, otherPoint: entry.otherPoint });
            adjacency.set(key, entries);
        });
    });

    if ([...adjacency.values()].some((entries) => entries.length !== 2)) {
        return null;
    }

    const startWall = walls.reduce((bestWall, wall) => {
        const bestX = Math.min(bestWall.x1, bestWall.x2);
        const bestY = Math.min(bestWall.y1, bestWall.y2);
        const currentX = Math.min(wall.x1, wall.x2);
        const currentY = Math.min(wall.y1, wall.y2);

        return currentY < bestY || (currentY === bestY && currentX < bestX) ? wall : bestWall;
    }, walls[0]);
    const startPoint = startWall.y1 < startWall.y2 || (startWall.y1 === startWall.y2 && startWall.x1 <= startWall.x2)
        ? { x: startWall.x1, y: startWall.y1 }
        : { x: startWall.x2, y: startWall.y2 };
    const startWallIndex = walls.indexOf(startWall);
    const firstEndPoint = getPlanPointKey(startPoint) === getPlanPointKey({ x: startWall.x1, y: startWall.y1 })
        ? { x: startWall.x2, y: startWall.y2 }
        : { x: startWall.x1, y: startWall.y1 };
    const usedIndices = new Set([startWallIndex]);
    const orderedWalls = [{ wall: startWall, start: startPoint, end: firstEndPoint }];
    let currentPoint = firstEndPoint;

    while (usedIndices.size < walls.length) {
        const candidates = (adjacency.get(getPlanPointKey(currentPoint)) || []).filter((entry) => !usedIndices.has(entry.index));

        if (candidates.length !== 1) {
            return null;
        }

        const nextWallEntry = candidates[0];
        const wallStart = { x: nextWallEntry.wall.x1, y: nextWallEntry.wall.y1 };
        const wallEnd = { x: nextWallEntry.wall.x2, y: nextWallEntry.wall.y2 };
        const orientedStart = getPlanPointKey(wallStart) === getPlanPointKey(currentPoint) ? wallStart : wallEnd;
        const orientedEnd = getPlanPointKey(wallStart) === getPlanPointKey(currentPoint) ? wallEnd : wallStart;

        orderedWalls.push({ wall: nextWallEntry.wall, start: orientedStart, end: orientedEnd });
        usedIndices.add(nextWallEntry.index);
        currentPoint = orientedEnd;
    }

    return getPlanPointKey(currentPoint) === getPlanPointKey(startPoint) ? orderedWalls : null;
}

function normalizeVector(vector) {
    const magnitude = Math.hypot(Number(vector?.x || 0), Number(vector?.y || 0));

    if (!magnitude) {
        return null;
    }

    return {
        x: Number(vector.x || 0) / magnitude,
        y: Number(vector.y || 0) / magnitude
    };
}

function dotProduct(vectorA, vectorB) {
    return (Number(vectorA?.x || 0) * Number(vectorB?.x || 0)) + (Number(vectorA?.y || 0) * Number(vectorB?.y || 0));
}

function distanceToSegment(point, segment) {
    const deltaX = (segment?.x2 || 0) - (segment?.x1 || 0);
    const deltaY = (segment?.y2 || 0) - (segment?.y1 || 0);
    const segmentLengthSquared = (deltaX * deltaX) + (deltaY * deltaY);

    if (!segmentLengthSquared) {
        return Math.hypot((point?.x || 0) - (segment?.x1 || 0), (point?.y || 0) - (segment?.y1 || 0));
    }

    const projection = Math.max(
        0,
        Math.min(
            1,
            ((((point?.x || 0) - (segment?.x1 || 0)) * deltaX) + (((point?.y || 0) - (segment?.y1 || 0)) * deltaY)) / segmentLengthSquared
        )
    );
    const projectedX = (segment?.x1 || 0) + (projection * deltaX);
    const projectedY = (segment?.y1 || 0) + (projection * deltaY);

    return Math.hypot((point?.x || 0) - projectedX, (point?.y || 0) - projectedY);
}

function getProjectionRatioOnSegment(point, segment) {
    const deltaX = (segment?.x2 || 0) - (segment?.x1 || 0);
    const deltaY = (segment?.y2 || 0) - (segment?.y1 || 0);
    const segmentLengthSquared = (deltaX * deltaX) + (deltaY * deltaY);

    if (!segmentLengthSquared) {
        return 0.5;
    }

    return ((((point?.x || 0) - (segment?.x1 || 0)) * deltaX) + (((point?.y || 0) - (segment?.y1 || 0)) * deltaY)) / segmentLengthSquared;
}

function buildOrderedPlanWalls(plan = null) {
    const walls = Array.isArray(plan?.walls) ? plan.walls : [];
    const pixelsPerFoot = Number(plan?.scale?.pixelsPerFoot) || 10;
    const orderedLoop = buildOrderedWallLoop(walls);
    const orderedSegments = Array.isArray(orderedLoop) && orderedLoop.length === walls.length
        ? orderedLoop
        : walls.map((wall) => ({ wall, start: { x: wall.x1, y: wall.y1 }, end: { x: wall.x2, y: wall.y2 } }));

    if (orderedSegments.length === 0) {
        return [];
    }

    return orderedSegments.map((segment, index) => {
        const midpoint = {
            x: (segment.start.x + segment.end.x) / 2,
            y: (segment.start.y + segment.end.y) / 2
        };
        const tangent = normalizeVector({
            x: segment.end.x - segment.start.x,
            y: segment.end.y - segment.start.y
        }) || { x: 1, y: 0 };

        return {
            index,
            wall: segment.wall,
            start: segment.start,
            end: segment.end,
            midpoint,
            tangent,
            lengthFeet: roundToTenths(getSegmentLengthFeet(segment.wall, pixelsPerFoot))
        };
    });
}

function buildOpeningCoverage(openings = [], orderedWalls = []) {
    const coverageByWall = orderedWalls.map(() => ({ coverage: 0, count: 0 }));

    openings.forEach((opening) => {
        let bestWallIndex = -1;
        let bestDistance = Number.POSITIVE_INFINITY;

        orderedWalls.forEach((wall, index) => {
            const startDistance = distanceToSegment({ x: opening.x1, y: opening.y1 }, wall.wall);
            const endDistance = distanceToSegment({ x: opening.x2, y: opening.y2 }, wall.wall);
            const totalDistance = startDistance + endDistance;

            if (startDistance > 4 || endDistance > 4 || totalDistance >= bestDistance) {
                return;
            }

            bestWallIndex = index;
            bestDistance = totalDistance;
        });

        if (bestWallIndex < 0) {
            return;
        }

        const matchedWall = orderedWalls[bestWallIndex];
        const startRatio = clampNumber(getProjectionRatioOnSegment({ x: opening.x1, y: opening.y1 }, matchedWall.wall), 0, 1, 0);
        const endRatio = clampNumber(getProjectionRatioOnSegment({ x: opening.x2, y: opening.y2 }, matchedWall.wall), 0, 1, 1);

        coverageByWall[bestWallIndex].coverage += Math.abs(endRatio - startRatio);
        coverageByWall[bestWallIndex].count += 1;
    });

    return coverageByWall.map((entry) => ({
        coverage: clampNumber(entry.coverage, 0, 1, 0),
        count: entry.count
    }));
}

function buildRelationWallDescriptor(relation, wallEntry, doorCoverage = { coverage: 0, count: 0 }, windowCoverage = { coverage: 0, count: 0 }) {
    const lengthFeet = roundToTenths(wallEntry?.lengthFeet || 0);
    const doorCoverageRatio = clampNumber(doorCoverage?.coverage, 0, 1, 0);
    const windowCoverageRatio = clampNumber(windowCoverage?.coverage, 0, 1, 0);

    return {
        index: Number(wallEntry?.index || 0),
        relation,
        relationLabels: [relation],
        lengthFeet,
        doorCoverage: doorCoverageRatio,
        doorCount: Number(doorCoverage?.count || 0),
        windowCoverage: windowCoverageRatio,
        windowCount: Number(windowCoverage?.count || 0),
        doorDeductionFeet: roundToTenths(lengthFeet * doorCoverageRatio),
        windowDeductionFeet: roundToTenths(lengthFeet * windowCoverageRatio)
    };
}

function mergeWallDescriptors(wallDescriptors = []) {
    const wallDescriptorMap = new Map();

    wallDescriptors.forEach((descriptor) => {
        const currentDescriptor = wallDescriptorMap.get(descriptor.index);

        if (!currentDescriptor) {
            wallDescriptorMap.set(descriptor.index, {
                ...descriptor,
                relationLabels: [...new Set(descriptor.relationLabels || [])]
            });
            return;
        }

        wallDescriptorMap.set(descriptor.index, {
            ...currentDescriptor,
            relationLabels: Array.from(new Set([...(currentDescriptor.relationLabels || []), ...(descriptor.relationLabels || [])]))
        });
    });

    return [...wallDescriptorMap.values()];
}

function describeRelationLabels(relations = [], language = "fr") {
    const labels = Array.from(new Set(relations.filter(Boolean)))
        .map((relation) => RELATION_LABELS[relation]?.[language] || "")
        .filter(Boolean);

    if (labels.length === 0) {
        return language === "en" ? "wall to confirm" : "mur a confirmer";
    }

    if (labels.length === 1) {
        return labels[0];
    }

    return labels.join(language === "en" ? " + " : " + ");
}

function summarizeWallDescriptors(wallDescriptors = []) {
    const mergedDescriptors = mergeWallDescriptors(wallDescriptors);

    if (mergedDescriptors.length === 0) {
        return null;
    }

    const grossSpanFeet = roundToTenths(mergedDescriptors.reduce((total, descriptor) => total + (descriptor.lengthFeet || 0), 0));
    const lowerUsableSpanFeet = roundToTenths(mergedDescriptors.reduce((total, descriptor) => total + Math.max((descriptor.lengthFeet || 0) - (descriptor.doorDeductionFeet || 0), 0), 0));
    const upperUsableSpanFeet = roundToTenths(mergedDescriptors.reduce((total, descriptor) => total + Math.max((descriptor.lengthFeet || 0) - (descriptor.doorDeductionFeet || 0) - (descriptor.windowDeductionFeet || 0), 0), 0));
    const countertopUsableSpanFeet = lowerUsableSpanFeet;
    const backsplashUsableSpanFeet = roundToTenths(mergedDescriptors.reduce((total, descriptor) => total + Math.max((descriptor.lengthFeet || 0) - (descriptor.doorDeductionFeet || 0) - ((descriptor.windowDeductionFeet || 0) * 0.92), 0), 0));
    const relationLabels = mergedDescriptors.flatMap((descriptor) => descriptor.relationLabels || []).filter(Boolean);

    return {
        walls: mergedDescriptors,
        grossSpanFeet,
        lowerUsableSpanFeet,
        upperUsableSpanFeet,
        countertopUsableSpanFeet,
        backsplashUsableSpanFeet,
        relationLabels: Array.from(new Set(relationLabels)),
        wallLabelSummaryFr: describeRelationLabels(relationLabels, "fr"),
        wallLabelSummaryEn: describeRelationLabels(relationLabels, "en")
    };
}

function pickEntryWallIndex(orderedWalls = [], doorCoverage = [], windowCoverage = []) {
    const rankedWalls = orderedWalls
        .map((wallEntry, index) => ({
            index,
            doorCoverage: Number(doorCoverage[index]?.coverage || 0),
            doorCount: Number(doorCoverage[index]?.count || 0),
            windowCoverage: Number(windowCoverage[index]?.coverage || 0),
            lengthFeet: Number(wallEntry?.lengthFeet || 0)
        }))
        .sort((left, right) => right.doorCoverage - left.doorCoverage || right.doorCount - left.doorCount || left.windowCoverage - right.windowCoverage || right.lengthFeet - left.lengthFeet);

    if (!rankedWalls[0] || rankedWalls[0].doorCoverage <= 0 || rankedWalls[0].doorCount <= 0) {
        return -1;
    }

    return rankedWalls[0].index;
}

function buildRelationWallMap({ orderedWalls = [], doorCoverage = [], windowCoverage = [] } = {}) {
    const entryWallIndex = pickEntryWallIndex(orderedWalls, doorCoverage, windowCoverage);

    if (entryWallIndex < 0 || !orderedWalls[entryWallIndex]) {
        return {
            entryWallIndex: -1,
            hasDoorAnchoredEntry: false,
            relationWallMap: {}
        };
    }

    const entryWall = orderedWalls[entryWallIndex];
    const footprintPoints = orderedWalls.map((wall) => wall.start);
    const centroid = footprintPoints.length > 0
        ? {
            x: footprintPoints.reduce((total, point) => total + point.x, 0) / footprintPoints.length,
            y: footprintPoints.reduce((total, point) => total + point.y, 0) / footprintPoints.length
        }
        : entryWall.midpoint;
    const forwardVector = normalizeVector({
        x: centroid.x - entryWall.midpoint.x,
        y: centroid.y - entryWall.midpoint.y
    }) || { x: 0, y: 1 };
    const leftVector = {
        x: forwardVector.y,
        y: -forwardVector.x
    };
    const entryTangent = entryWall.tangent || { x: 1, y: 0 };
    const rankedCandidates = orderedWalls
        .filter((wall) => wall.index !== entryWallIndex)
        .map((wall) => {
            const relativeVector = {
                x: wall.midpoint.x - entryWall.midpoint.x,
                y: wall.midpoint.y - entryWall.midpoint.y
            };

            return {
                index: wall.index,
                forwardScore: dotProduct(relativeVector, forwardVector),
                leftScore: dotProduct(relativeVector, leftVector),
                parallelScore: Math.abs(dotProduct(wall.tangent || { x: 1, y: 0 }, entryTangent)),
                lengthFeet: wall.lengthFeet,
                doorCoverage: Number(doorCoverage[wall.index]?.coverage || 0),
                windowCoverage: Number(windowCoverage[wall.index]?.coverage || 0)
            };
        });
    const facingCandidate = [...rankedCandidates]
        .sort((left, right) => {
            const leftScore = (left.parallelScore >= 0.82 ? 100 : 0) + (left.forwardScore * 3) - (left.doorCoverage * 4) + (left.lengthFeet * 0.2);
            const rightScore = (right.parallelScore >= 0.82 ? 100 : 0) + (right.forwardScore * 3) - (right.doorCoverage * 4) + (right.lengthFeet * 0.2);
            return rightScore - leftScore;
        })[0] || null;
    const excludedSideWallIndices = new Set([entryWallIndex, facingCandidate?.index].filter((value) => value >= 0));
    const leftCandidate = [...rankedCandidates]
        .filter((candidate) => !excludedSideWallIndices.has(candidate.index))
        .sort((left, right) => ((right.leftScore * 2) + (Math.max(right.forwardScore, 0) * 0.5)) - ((left.leftScore * 2) + (Math.max(left.forwardScore, 0) * 0.5)))[0] || null;
    const rightCandidate = [...rankedCandidates]
        .filter((candidate) => !excludedSideWallIndices.has(candidate.index) && candidate.index !== leftCandidate?.index)
        .sort((left, right) => (((-right.leftScore) * 2) + (Math.max(right.forwardScore, 0) * 0.5)) - (((-left.leftScore) * 2) + (Math.max(left.forwardScore, 0) * 0.5)))[0] || null;
    const relationToWallIndex = {
        "entry-wall": entryWallIndex,
        "facing-entry": facingCandidate?.index ?? -1,
        "back-wall": facingCandidate?.index ?? -1,
        "left-of-entry": leftCandidate?.index ?? -1,
        "right-of-entry": rightCandidate?.index ?? -1
    };
    const relationWallMap = Object.fromEntries(Object.entries(relationToWallIndex)
        .filter(([, index]) => index >= 0 && orderedWalls[index])
        .map(([relation, index]) => ([
            relation,
            [buildRelationWallDescriptor(relation, orderedWalls[index], doorCoverage[index], windowCoverage[index])]
        ])));

    return {
        entryWallIndex,
        hasDoorAnchoredEntry: true,
        relationWallMap
    };
}

function pickElementPlacementRelation(changeRecord = null) {
    const afterRelation = String(changeRecord?.afterPlacement?.wallRelation || "").trim();

    if (afterRelation && afterRelation !== "unknown" && afterRelation !== "center") {
        return afterRelation;
    }

    const beforeRelation = String(changeRecord?.beforePlacement?.wallRelation || "").trim();

    if (beforeRelation && beforeRelation !== "unknown" && beforeRelation !== "center") {
        return beforeRelation;
    }

    return "";
}

export function buildSubmissionPlanWallAlignment({ plan = null, submissionAnalysis = null } = {}) {
    const orderedWalls = buildOrderedPlanWalls(plan);

    if (orderedWalls.length === 0) {
        return null;
    }

    const doorCoverage = buildOpeningCoverage(Array.isArray(plan?.doors) ? plan.doors : [], orderedWalls);
    const windowCoverage = buildOpeningCoverage(Array.isArray(plan?.windows) ? plan.windows : [], orderedWalls);
    const { entryWallIndex, hasDoorAnchoredEntry, relationWallMap } = buildRelationWallMap({
        orderedWalls,
        doorCoverage,
        windowCoverage
    });
    const hypotheses = submissionAnalysis?.measurementGroundingHypotheses && typeof submissionAnalysis.measurementGroundingHypotheses === "object"
        ? submissionAnalysis.measurementGroundingHypotheses
        : null;
    const changeRecords = Array.isArray(submissionAnalysis?.changeRecords) ? submissionAnalysis.changeRecords.filter(Boolean) : [];
    const elementWallMap = {};

    changeRecords.forEach((record) => {
        const relation = pickElementPlacementRelation(record);

        if (!relation || !relationWallMap[relation]) {
            return;
        }

        const elementName = String(record?.element || "").trim();

        if (!elementName) {
            return;
        }

        elementWallMap[elementName] = summarizeWallDescriptors(relationWallMap[relation]);
    });

    const dominantWallRelations = Array.isArray(hypotheses?.dominantWallRelations)
        ? hypotheses.dominantWallRelations.filter((relation) => relationWallMap[relation]?.length)
        : [];
    const dominantWallMatch = dominantWallRelations.length > 0
        ? summarizeWallDescriptors(dominantWallRelations.flatMap((relation) => relationWallMap[relation] || []))
        : null;

    return {
        orderedWalls,
        hasDoorAnchoredEntry,
        entryWallIndex,
        relationWallMap,
        elementWallMap,
        dominantWallMatch,
        layoutPattern: String(hypotheses?.layoutPattern || "").trim() || "unknown",
        recommendedMeasurementSource: String(hypotheses?.recommendedMeasurementSource || "").trim() || "plan"
    };
}

export function combineSubmissionWallMatch(planWallAlignment = null, elementNames = []) {
    const normalizedAlignment = planWallAlignment && typeof planWallAlignment === "object" ? planWallAlignment : null;

    if (!normalizedAlignment) {
        return null;
    }

    const descriptors = (Array.isArray(elementNames) ? elementNames : [])
        .map((elementName) => normalizedAlignment.elementWallMap?.[elementName]?.walls || [])
        .flat();

    if (descriptors.length > 0) {
        return summarizeWallDescriptors(descriptors);
    }

    return normalizedAlignment.dominantWallMatch || null;
}

function getDefaultCoverageRatio(layoutPattern = "unknown") {
    if (layoutPattern === "single-wall") {
        return 0.78;
    }

    if (layoutPattern === "two-wall") {
        return 0.72;
    }

    if (layoutPattern === "wall-plus-island") {
        return 0.64;
    }

    if (layoutPattern === "distributed") {
        return 0.58;
    }

    if (layoutPattern === "centered-feature") {
        return 0.46;
    }

    return 0.7;
}

function buildGroundingPrefix(match = null, coverageRatio = 0, language = "fr") {
    if (!match) {
        return "";
    }

    const wallSummary = language === "en" ? match.wallLabelSummaryEn : match.wallLabelSummaryFr;
    const usableSpan = language === "en"
        ? (match.countertopUsableSpanFeet || match.lowerUsableSpanFeet || match.grossSpanFeet)
        : (match.countertopUsableSpanFeet || match.lowerUsableSpanFeet || match.grossSpanFeet);
    const formattedSpan = formatMeasurementField(usableSpan);
    const ratioLabel = coverageRatio > 0 ? `${Math.round(coverageRatio * 100)}%` : "";

    if (!formattedSpan) {
        return "";
    }

    return language === "en"
        ? `plan/photo ${wallSummary} usable ${formattedSpan} ft${ratioLabel ? ` • probable coverage ${ratioLabel}` : ""}`
        : `plan/photo ${wallSummary} utile ${formattedSpan} pi${ratioLabel ? ` • occupation probable ${ratioLabel}` : ""}`;
}

export function groundKitchenCountertopProject(countertopProject = null, planWallAlignment = null) {
    if (!countertopProject || typeof countertopProject !== "object") {
        return null;
    }

    if (!planWallAlignment?.hasDoorAnchoredEntry) {
        return {
            ...countertopProject,
            sourceKind: "plan"
        };
    }

    const match = combineSubmissionWallMatch(planWallAlignment, ["Comptoirs", "Armoires", "Dosseret"]);
    const usableSpanFeet = Number(match?.countertopUsableSpanFeet || match?.lowerUsableSpanFeet || 0) || 0;

    if (usableSpanFeet <= 0) {
        return {
            ...countertopProject,
            sourceKind: "plan"
        };
    }

    const baseSpanFeet = Number(countertopProject.perimeterLinearFeet || 0) || 0;
    const defaultCoverageRatio = getDefaultCoverageRatio(planWallAlignment.layoutPattern);
    const coverageRatio = clampNumber(
        baseSpanFeet > 0 ? (baseSpanFeet / usableSpanFeet) : defaultCoverageRatio,
        Math.max(defaultCoverageRatio - 0.16, 0.42),
        0.96,
        defaultCoverageRatio
    );
    const groundedSpanFeet = roundToTenths(usableSpanFeet * coverageRatio);
    const groundingPrefix = buildGroundingPrefix(match, coverageRatio, "fr");

    return {
        ...countertopProject,
        perimeterLinearFeet: groundedSpanFeet > 0 ? groundedSpanFeet : countertopProject.perimeterLinearFeet,
        sourceKind: "plan-photo",
        detailLine: [groundingPrefix, countertopProject.detailLine].filter(Boolean).join(" • "),
        measurementGrounding: {
            usableSpanFeet: roundToTenths(usableSpanFeet),
            coverageRatio,
            wallLabelSummaryFr: match?.wallLabelSummaryFr || "",
            wallLabelSummaryEn: match?.wallLabelSummaryEn || ""
        }
    };
}

export function groundKitchenTileProject(tileProject = null, planWallAlignment = null) {
    if (!tileProject || typeof tileProject !== "object") {
        return null;
    }

    if (!planWallAlignment?.hasDoorAnchoredEntry) {
        return {
            ...tileProject,
            sourceKind: "plan"
        };
    }

    const match = combineSubmissionWallMatch(planWallAlignment, ["Dosseret", "Comptoirs", "Armoires"]);
    const usableSpanFeet = Number(match?.backsplashUsableSpanFeet || match?.countertopUsableSpanFeet || 0) || 0;

    if (usableSpanFeet <= 0) {
        return {
            ...tileProject,
            sourceKind: "plan"
        };
    }

    const heightFeet = tileProject.materialFamily === "large-format" ? 1.65 : 1.5;
    const baseAreaSqFt = Number(tileProject.backsplashAreaSqFt || 0) || 0;
    const baseSpanFeet = heightFeet > 0 ? (baseAreaSqFt / heightFeet) : 0;
    const defaultCoverageRatio = getDefaultCoverageRatio(planWallAlignment.layoutPattern);
    const coverageRatio = clampNumber(
        baseSpanFeet > 0 ? (baseSpanFeet / usableSpanFeet) : defaultCoverageRatio,
        Math.max(defaultCoverageRatio - 0.18, 0.4),
        0.96,
        defaultCoverageRatio
    );
    const groundedAreaSqFt = roundToTenths(Math.max(usableSpanFeet * coverageRatio * heightFeet, 12));
    const groundingPrefix = buildGroundingPrefix(match, coverageRatio, "fr");

    return {
        ...tileProject,
        backsplashAreaSqFt: groundedAreaSqFt,
        sourceKind: "plan-photo",
        detailLine: [groundingPrefix, tileProject.detailLine].filter(Boolean).join(" • "),
        measurementGrounding: {
            usableSpanFeet: roundToTenths(usableSpanFeet),
            coverageRatio,
            wallLabelSummaryFr: match?.wallLabelSummaryFr || "",
            wallLabelSummaryEn: match?.wallLabelSummaryEn || ""
        }
    };
}

export function buildKitchenCabinetMeasurementSuggestion(cabinetEstimate = null, planWallAlignment = null) {
    if (!cabinetEstimate || typeof cabinetEstimate !== "object") {
        return null;
    }

    const baseLowerLinearFeet = Number(cabinetEstimate.wallMountedLowerLinearFeet || cabinetEstimate.lowerLinearFeet || 0) || 0;
    const baseUpperLinearFeet = Number(cabinetEstimate.upperLinearFeet || 0) || 0;
    const baseIslandLinearFeet = Number(cabinetEstimate.islandLinearFeet || 0) || 0;

    if (!planWallAlignment?.hasDoorAnchoredEntry) {
        return {
            lowerLinearFeet: roundToTenths(baseLowerLinearFeet),
            upperLinearFeet: roundToTenths(baseUpperLinearFeet),
            islandEnabled: baseIslandLinearFeet > 0,
            islandLinearFeet: roundToTenths(baseIslandLinearFeet),
            detailLine: [
                baseLowerLinearFeet > 0 ? `${formatMeasurementField(baseLowerLinearFeet)} pi lin. bas` : "",
                baseUpperLinearFeet > 0 ? `${formatMeasurementField(baseUpperLinearFeet)} pi lin. hauts` : "",
                baseIslandLinearFeet > 0 ? `${formatMeasurementField(baseIslandLinearFeet)} pi lin. ilot` : ""
            ].filter(Boolean).join(" • "),
            sourceKind: "plan"
        };
    }

    const match = combineSubmissionWallMatch(planWallAlignment, ["Armoires", "Comptoirs", "Dosseret"]);
    const availableLowerFeet = Number(match?.lowerUsableSpanFeet || match?.countertopUsableSpanFeet || 0) || 0;
    const availableUpperFeet = Number(match?.upperUsableSpanFeet || 0) || 0;
    const defaultLowerRatio = planWallAlignment.layoutPattern === "single-wall" ? 0.82 : planWallAlignment.layoutPattern === "two-wall" ? 0.74 : 0.68;
    const defaultUpperRatio = planWallAlignment.layoutPattern === "single-wall" ? 0.7 : planWallAlignment.layoutPattern === "two-wall" ? 0.58 : 0.52;
    const lowerCoverageRatio = availableLowerFeet > 0
        ? clampNumber(baseLowerLinearFeet > 0 ? (baseLowerLinearFeet / availableLowerFeet) : defaultLowerRatio, Math.max(defaultLowerRatio - 0.18, 0.4), 0.96, defaultLowerRatio)
        : 0;
    const upperCoverageRatio = availableUpperFeet > 0
        ? clampNumber(baseUpperLinearFeet > 0 ? (baseUpperLinearFeet / availableUpperFeet) : defaultUpperRatio, Math.max(defaultUpperRatio - 0.2, 0.28), 0.92, defaultUpperRatio)
        : 0;
    const lowerLinearFeet = availableLowerFeet > 0 ? roundToTenths(availableLowerFeet * lowerCoverageRatio) : roundToTenths(baseLowerLinearFeet);
    const upperLinearFeet = availableUpperFeet > 0 ? roundToTenths(availableUpperFeet * upperCoverageRatio) : roundToTenths(baseUpperLinearFeet);
    const islandLinearFeet = roundToTenths(baseIslandLinearFeet);
    const groundingPrefix = buildGroundingPrefix(match, lowerCoverageRatio || upperCoverageRatio, "fr");

    return {
        lowerLinearFeet,
        upperLinearFeet,
        islandEnabled: islandLinearFeet > 0,
        islandLinearFeet,
        detailLine: [
            groundingPrefix,
            lowerLinearFeet > 0 ? `${formatMeasurementField(lowerLinearFeet)} pi lin. bas` : "",
            upperLinearFeet > 0 ? `${formatMeasurementField(upperLinearFeet)} pi lin. hauts` : "",
            islandLinearFeet > 0 ? `${formatMeasurementField(islandLinearFeet)} pi lin. ilot` : ""
        ].filter(Boolean).join(" • "),
        sourceKind: "plan-photo",
        measurementGrounding: {
            lowerCoverageRatio,
            upperCoverageRatio,
            wallLabelSummaryFr: match?.wallLabelSummaryFr || "",
            wallLabelSummaryEn: match?.wallLabelSummaryEn || ""
        }
    };
}

export function buildCountertopMeasurementDraftFromProject(countertopProject = null, roomKind = "kitchen") {
    if (!countertopProject || typeof countertopProject !== "object") {
        return null;
    }

    const baseDraft = {
        useManual: true,
        cutoutCount: countertopProject.cutoutCount ? String(countertopProject.cutoutCount) : "",
        faucetHoleCount: countertopProject.faucetHoleCount ? String(countertopProject.faucetHoleCount) : "",
        seamCount: countertopProject.seamCount ? String(countertopProject.seamCount) : "",
        materialType: String(countertopProject.materialSelection || "").trim(),
        materialPricePerSqFt: countertopProject.manualMaterialPricePerSqFt ? formatMeasurementField(countertopProject.manualMaterialPricePerSqFt) : "",
        surfaceAreaSqFt: countertopProject.totalInstalledAreaSqFt ? formatMeasurementField(countertopProject.totalInstalledAreaSqFt) : ""
    };

    if (roomKind === "bathroom") {
        return {
            ...baseDraft,
            widthFeet: countertopProject.totalInstalledAreaSqFt ? formatMeasurementField(Math.sqrt(countertopProject.totalInstalledAreaSqFt)) : "",
            lengthFeet: countertopProject.totalInstalledAreaSqFt ? formatMeasurementField(Math.sqrt(countertopProject.totalInstalledAreaSqFt)) : ""
        };
    }

    return {
        ...baseDraft,
        widthFeet: formatMeasurementField(countertopProject.perimeterDepthFeet || 0),
        lengthFeet: formatMeasurementField(countertopProject.perimeterLinearFeet || 0),
        perimeterDepthFeet: formatMeasurementField(countertopProject.perimeterDepthFeet || 0),
        islandEnabled: Number(countertopProject.islandLengthFeet || 0) > 0,
        islandLengthFeet: formatMeasurementField(countertopProject.islandLengthFeet || 0),
        islandDepthFeet: formatMeasurementField(countertopProject.islandDepthFeet || 0)
    };
}

export function buildCabinetMeasurementDraftFromSuggestion(cabinetSuggestion = null) {
    if (!cabinetSuggestion || typeof cabinetSuggestion !== "object") {
        return null;
    }

    return {
        useManual: true,
        lowerLinearFeet: formatMeasurementField(cabinetSuggestion.lowerLinearFeet || 0),
        upperLinearFeet: formatMeasurementField(cabinetSuggestion.upperLinearFeet || 0),
        islandEnabled: Boolean(cabinetSuggestion.islandEnabled),
        islandLinearFeet: formatMeasurementField(cabinetSuggestion.islandLinearFeet || 0),
        additionalSetsEntry: ""
    };
}