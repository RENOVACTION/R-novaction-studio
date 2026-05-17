function clampNumber(value, min, max) {
    return Math.min(max, Math.max(min, value));
}

function normalizeRoomKind(roomKind = "kitchen") {
    const raw = String(roomKind || "").trim().toLowerCase();
    const map = {
        bathroom: "bathroom",
        "powder-room": "bathroom",
        laundry: "laundry",
        bedroom: "bedroom",
        "living-room": "living-room",
        mudroom: "mudroom",
        kitchenette: "kitchenette"
    };
    return map[raw] || "kitchen";
}

function normalizeFixtureKind(kind = "") {
    return String(kind || "")
        .replace(/-manual-\d+$/i, "")
        .replace(/-\d+$/i, "")
        .trim();
}

const PLANNER_PLACEMENT_GRID_STEP_FEET = 0.125;
const PLANNER_PLACEMENT_WALL_SNAP_TOLERANCE_FEET = 1.2;
const PLANNER_PLACEMENT_WALL_OFFSET_FEET = 0.12;
const PLANNER_PLACEMENT_EDGE_SNAP_TOLERANCE_FEET = 0.62;
const PLANNER_PLACEMENT_EDGE_ALIGN_TOLERANCE_FEET = 0.48;
const PLANNER_PLACEMENT_CENTER_ALIGN_TOLERANCE_FEET = 0.32;
const PLANNER_PLACEMENT_TIGHT_CLEARANCE_FEET = 0.42;
const PLANNER_PLACEMENT_COMFORT_CLEARANCE_FEET = 1.1;
const PLANNER_PLACEMENT_COLLISION_TOLERANCE_FEET = 0.04;
const PLANNER_COMPATIBLE_OVERLAP_PAIRS = new Set([
    "cabinet|dishwasher"
]);

function buildWorldPolygon(sceneLayout = null) {
    if (!sceneLayout?.worldPoints?.length) {
        return [];
    }

    return sceneLayout.worldPoints.map((point) => ({
        x: Number(point.x) || 0,
        y: Number(point.z) || 0
    }));
}

function buildPolygonCentroid(points = []) {
    if (!Array.isArray(points) || points.length < 3) {
        return { x: 0, y: 0 };
    }

    let signedArea = 0;
    let centroidX = 0;
    let centroidY = 0;

    for (let index = 0; index < points.length; index += 1) {
        const point = points[index];
        const nextPoint = points[(index + 1) % points.length];
        const cross = (point.x * nextPoint.y) - (nextPoint.x * point.y);

        signedArea += cross;
        centroidX += (point.x + nextPoint.x) * cross;
        centroidY += (point.y + nextPoint.y) * cross;
    }

    if (Math.abs(signedArea) < 0.000001) {
        const totals = points.reduce((accumulator, point) => ({
            x: accumulator.x + point.x,
            y: accumulator.y + point.y
        }), { x: 0, y: 0 });

        return {
            x: totals.x / points.length,
            y: totals.y / points.length
        };
    }

    return {
        x: centroidX / (3 * signedArea),
        y: centroidY / (3 * signedArea)
    };
}

function computePolygonArea(points = []) {
    if (!Array.isArray(points) || points.length < 3) {
        return 0;
    }

    const twiceArea = points.reduce((total, point, index) => {
        const nextPoint = points[(index + 1) % points.length];
        return total + ((point.x * nextPoint.y) - (nextPoint.x * point.y));
    }, 0);

    return Math.abs(twiceArea) / 2;
}

function pointOnSegment(point, segmentStart, segmentEnd, tolerance = 0.04) {
    const crossProduct = Math.abs(((point.y - segmentStart.y) * (segmentEnd.x - segmentStart.x)) - ((point.x - segmentStart.x) * (segmentEnd.y - segmentStart.y)));

    if (crossProduct > tolerance) {
        return false;
    }

    const dotProduct = ((point.x - segmentStart.x) * (segmentEnd.x - segmentStart.x)) + ((point.y - segmentStart.y) * (segmentEnd.y - segmentStart.y));

    if (dotProduct < -tolerance) {
        return false;
    }

    const squaredLength = ((segmentEnd.x - segmentStart.x) ** 2) + ((segmentEnd.y - segmentStart.y) ** 2);
    return dotProduct <= squaredLength + tolerance;
}

function pointInPolygon(point, polygon = []) {
    if (!point || !Array.isArray(polygon) || polygon.length < 3) {
        return false;
    }

    for (let index = 0; index < polygon.length; index += 1) {
        const currentPoint = polygon[index];
        const nextPoint = polygon[(index + 1) % polygon.length];

        if (pointOnSegment(point, currentPoint, nextPoint)) {
            return true;
        }
    }

    let inside = false;

    for (let index = 0, previousIndex = polygon.length - 1; index < polygon.length; previousIndex = index, index += 1) {
        const currentPoint = polygon[index];
        const previousPoint = polygon[previousIndex];
        const intersects = ((currentPoint.y > point.y) !== (previousPoint.y > point.y))
            && (point.x < (((previousPoint.x - currentPoint.x) * (point.y - currentPoint.y)) / ((previousPoint.y - currentPoint.y) || 0.000001)) + currentPoint.x);

        if (intersects) {
            inside = !inside;
        }
    }

    return inside;
}

function getFixtureCorners(fixture) {
    const halfWidth = (Number(fixture?.width) || 0) / 2;
    const halfDepth = (Number(fixture?.depth) || 0) / 2;
    const yaw = Number(fixture?.yaw) || 0;
    const cosine = Math.cos(yaw);
    const sine = Math.sin(yaw);
    const centerX = Number(fixture?.center?.x) || 0;
    const centerY = Number(fixture?.center?.z) || 0;

    return [
        { x: -halfWidth, y: -halfDepth },
        { x: halfWidth, y: -halfDepth },
        { x: halfWidth, y: halfDepth },
        { x: -halfWidth, y: halfDepth }
    ].map((corner) => ({
        x: centerX + ((corner.x * cosine) - (corner.y * sine)),
        y: centerY + ((corner.x * sine) + (corner.y * cosine))
    }));
}

function isFixtureInsidePolygon(fixture, polygon = []) {
    if (!Array.isArray(polygon) || polygon.length < 3) {
        return true;
    }

    return getFixtureCorners(fixture).every((corner) => pointInPolygon(corner, polygon));
}

function getFixtureCollisionRadius(fixture) {
    return Math.hypot((Number(fixture?.width) || 0) / 2, (Number(fixture?.depth) || 0) / 2);
}

function fixturesOverlap(fixtureA, fixtureB, clearanceFeet = 0.28) {
    if (!fixtureA || !fixtureB) {
        return false;
    }

    const bottomA = Number(fixtureA.baseY) || 0;
    const topA = bottomA + (Number(fixtureA.height) || 0);
    const bottomB = Number(fixtureB.baseY) || 0;
    const topB = bottomB + (Number(fixtureB.height) || 0);
    const verticalOverlap = Math.min(topA, topB) - Math.max(bottomA, bottomB);

    if (verticalOverlap <= 0.12) {
        return false;
    }

    const radiusA = getFixtureCollisionRadius(fixtureA);
    const radiusB = getFixtureCollisionRadius(fixtureB);
    const deltaX = (Number(fixtureA.center?.x) || 0) - (Number(fixtureB.center?.x) || 0);
    const deltaY = (Number(fixtureA.center?.z) || 0) - (Number(fixtureB.center?.z) || 0);
    const distance = Math.hypot(deltaX, deltaY);

    return distance < (radiusA + radiusB + clearanceFeet);
}

function roundPlacementValue(value, precision = 2) {
    return Number((Number(value) || 0).toFixed(precision));
}

function roundToStep(value, step = PLANNER_PLACEMENT_GRID_STEP_FEET) {
    if (!Number.isFinite(Number(value)) || !Number.isFinite(Number(step)) || step <= 0) {
        return Number(value) || 0;
    }

    return roundPlacementValue(Math.round(Number(value) / step) * step, 3);
}

function buildFixtureAxisVectors(fixture) {
    const yaw = Number(fixture?.yaw) || 0;

    return {
        widthAxis: {
            x: Math.cos(yaw),
            z: Math.sin(yaw)
        },
        depthAxis: {
            x: -Math.sin(yaw),
            z: Math.cos(yaw)
        }
    };
}

function getFixtureExtentAlongVector(fixture, vector) {
    if (!fixture || !vector) {
        return 0;
    }

    const { widthAxis, depthAxis } = buildFixtureAxisVectors(fixture);
    const halfWidth = (Number(fixture.width) || 0) / 2;
    const halfDepth = (Number(fixture.depth) || 0) / 2;
    const widthProjection = Math.abs((widthAxis.x * vector.x) + (widthAxis.z * vector.z));
    const depthProjection = Math.abs((depthAxis.x * vector.x) + (depthAxis.z * vector.z));

    return (widthProjection * halfWidth) + (depthProjection * halfDepth);
}

function getFixtureProjectionAxes(fixture) {
    const corners = getFixtureCorners(fixture);

    if (corners.length < 4) {
        return [];
    }

    return [
        {
            x: corners[1].x - corners[0].x,
            y: corners[1].y - corners[0].y
        },
        {
            x: corners[2].x - corners[1].x,
            y: corners[2].y - corners[1].y
        }
    ].map((axis) => {
        const length = Math.hypot(axis.x, axis.y) || 1;

        return {
            x: axis.x / length,
            y: axis.y / length
        };
    });
}

function projectPolygonOnAxis(points = [], axis) {
    const values = points.map((point) => (point.x * axis.x) + (point.y * axis.y));

    return {
        min: Math.min(...values),
        max: Math.max(...values)
    };
}

function getPolygonIntervalDistance(intervalA, intervalB) {
    if (intervalA.max < intervalB.min) {
        return intervalB.min - intervalA.max;
    }

    if (intervalB.max < intervalA.min) {
        return intervalA.min - intervalB.max;
    }

    return -Math.min(intervalA.max - intervalB.min, intervalB.max - intervalA.min);
}

function computeFixturePlanarClearance(fixtureA, fixtureB) {
    const cornersA = getFixtureCorners(fixtureA);
    const cornersB = getFixtureCorners(fixtureB);
    const axes = [...getFixtureProjectionAxes(fixtureA), ...getFixtureProjectionAxes(fixtureB)];

    if (!cornersA.length || !cornersB.length || !axes.length) {
        return 0;
    }

    let maximumSeparation = 0;
    let minimumOverlap = Number.POSITIVE_INFINITY;

    axes.forEach((axis) => {
        const intervalA = projectPolygonOnAxis(cornersA, axis);
        const intervalB = projectPolygonOnAxis(cornersB, axis);
        const intervalDistance = getPolygonIntervalDistance(intervalA, intervalB);

        if (intervalDistance > 0) {
            maximumSeparation = Math.max(maximumSeparation, intervalDistance);
        } else {
            minimumOverlap = Math.min(minimumOverlap, Math.abs(intervalDistance));
        }
    });

    return maximumSeparation > 0 ? maximumSeparation : -minimumOverlap;
}

function computeVerticalOverlap(fixtureA, fixtureB) {
    const bottomA = Number(fixtureA?.baseY) || 0;
    const topA = bottomA + (Number(fixtureA?.height) || 0);
    const bottomB = Number(fixtureB?.baseY) || 0;
    const topB = bottomB + (Number(fixtureB?.height) || 0);

    return Math.min(topA, topB) - Math.max(bottomA, bottomB);
}

function areFixturesCompositionCompatible(fixtureA, fixtureB) {
    const kindA = normalizeFixtureKind(fixtureA?.kind);
    const kindB = normalizeFixtureKind(fixtureB?.kind);
    const pairKey = [kindA, kindB].sort().join("|");

    return PLANNER_COMPATIBLE_OVERLAP_PAIRS.has(pairKey);
}

function isFixtureParallelToFixture(fixtureA, fixtureB, tolerance = 0.24) {
    if (!fixtureA || !fixtureB) {
        return false;
    }

    const yawDelta = (Number(fixtureA.yaw) || 0) - (Number(fixtureB.yaw) || 0);
    return Math.abs(Math.sin(yawDelta)) <= tolerance;
}

function projectPointOnAxis2D(point, axis) {
    return ((Number(point?.x) || 0) * (Number(axis?.x) || 0)) + ((Number(point?.z) || 0) * (Number(axis?.z) || 0));
}

function buildPointFromAxes(primaryAxis, secondaryAxis, primaryValue, secondaryValue) {
    return {
        x: roundPlacementValue(((Number(primaryAxis?.x) || 0) * primaryValue) + ((Number(secondaryAxis?.x) || 0) * secondaryValue), 3),
        z: roundPlacementValue(((Number(primaryAxis?.z) || 0) * primaryValue) + ((Number(secondaryAxis?.z) || 0) * secondaryValue), 3)
    };
}

function fixtureConflictsWithOccupied(candidateFixture, occupiedFixtures = []) {
    return (Array.isArray(occupiedFixtures) ? occupiedFixtures : []).some((occupiedFixture) => {
        if (!occupiedFixture || occupiedFixture.id === candidateFixture?.id) {
            return false;
        }

        if (computeVerticalOverlap(candidateFixture, occupiedFixture) <= 0.12) {
            return false;
        }

        if (areFixturesCompositionCompatible(candidateFixture, occupiedFixture)) {
            return false;
        }

        return computeFixturePlanarClearance(candidateFixture, occupiedFixture) < -PLANNER_PLACEMENT_COLLISION_TOLERANCE_FEET;
    });
}

function buildFixtureEdgeSnapMeta(fixture, occupiedFixture, language = "fr") {
    if (!fixture || !occupiedFixture || occupiedFixture.id === fixture.id) {
        return null;
    }

    if (computeVerticalOverlap(fixture, occupiedFixture) <= 0.12) {
        return null;
    }

    if (areFixturesCompositionCompatible(fixture, occupiedFixture) || !isFixtureParallelToFixture(fixture, occupiedFixture)) {
        return null;
    }

    const { widthAxis, depthAxis } = buildFixtureAxisVectors(fixture);
    const axisEntries = [
        {
            axisId: "width",
            axis: widthAxis,
            orthAxis: depthAxis
        },
        {
            axisId: "depth",
            axis: depthAxis,
            orthAxis: widthAxis
        }
    ];

    return axisEntries.reduce((bestMeta, axisEntry) => {
        const fixtureAxisCenter = projectPointOnAxis2D(fixture.center, axisEntry.axis);
        const occupiedAxisCenter = projectPointOnAxis2D(occupiedFixture.center, axisEntry.axis);
        const fixtureOrthCenter = projectPointOnAxis2D(fixture.center, axisEntry.orthAxis);
        const occupiedOrthCenter = projectPointOnAxis2D(occupiedFixture.center, axisEntry.orthAxis);
        const fixtureAxisExtent = getFixtureExtentAlongVector(fixture, axisEntry.axis);
        const occupiedAxisExtent = getFixtureExtentAlongVector(occupiedFixture, axisEntry.axis);
        const fixtureOrthExtent = getFixtureExtentAlongVector(fixture, axisEntry.orthAxis);
        const occupiedOrthExtent = getFixtureExtentAlongVector(occupiedFixture, axisEntry.orthAxis);
        const axisSeparation = Math.abs(fixtureAxisCenter - occupiedAxisCenter);
        const targetSeparation = fixtureAxisExtent + occupiedAxisExtent;
        const edgeGapFeet = Math.abs(axisSeparation - targetSeparation);
        const centerLaneGapFeet = Math.abs(fixtureOrthCenter - occupiedOrthCenter);
        const faceLaneGapFeet = Math.abs(Math.abs(fixtureOrthCenter - occupiedOrthCenter) - Math.abs(fixtureOrthExtent - occupiedOrthExtent));
        const laneGapFeet = Math.min(centerLaneGapFeet, faceLaneGapFeet);

        if (laneGapFeet > PLANNER_PLACEMENT_EDGE_ALIGN_TOLERANCE_FEET) {
            return bestMeta;
        }

        const direction = fixtureAxisCenter >= occupiedAxisCenter ? 1 : -1;
        const targetAxisCenter = occupiedAxisCenter + (direction * targetSeparation);
        const targetOrthCenter = centerLaneGapFeet <= PLANNER_PLACEMENT_CENTER_ALIGN_TOLERANCE_FEET
            ? occupiedOrthCenter
            : fixtureOrthCenter;
        const targetCenter = buildPointFromAxes(axisEntry.axis, axisEntry.orthAxis, targetAxisCenter, targetOrthCenter);
        const candidateFixture = {
            ...fixture,
            center: targetCenter
        };
        const snapDistanceFeet = Math.hypot(targetCenter.x - (Number(fixture.center?.x) || 0), targetCenter.z - (Number(fixture.center?.z) || 0));
        const planarClearanceFeet = computeFixturePlanarClearance(candidateFixture, occupiedFixture);
        const nextMeta = {
            fixtureId: occupiedFixture.id,
            fixtureKind: occupiedFixture.kind,
            fixtureLabel: buildFixtureLabel(occupiedFixture.kind, language),
            axisId: axisEntry.axisId,
            laneGapFeet: roundPlacementValue(laneGapFeet),
            edgeGapFeet: roundPlacementValue(edgeGapFeet),
            snapDistanceFeet: roundPlacementValue(snapDistanceFeet),
            planarClearanceFeet: roundPlacementValue(planarClearanceFeet),
            center: {
                x: roundPlacementValue(Number(occupiedFixture.center?.x) || 0),
                z: roundPlacementValue(Number(occupiedFixture.center?.z) || 0)
            },
            fixture: candidateFixture
        };

        if (!bestMeta) {
            return nextMeta;
        }

        if (nextMeta.edgeGapFeet < bestMeta.edgeGapFeet) {
            return nextMeta;
        }

        if (nextMeta.edgeGapFeet === bestMeta.edgeGapFeet && nextMeta.snapDistanceFeet < bestMeta.snapDistanceFeet) {
            return nextMeta;
        }

        return bestMeta;
    }, null);
}

function findNearestEdgeSnapPlacement(fixture, occupiedFixtures = [], polygon = [], language = "fr") {
    return (Array.isArray(occupiedFixtures) ? occupiedFixtures : []).reduce((bestMatch, occupiedFixture) => {
        const edgeMeta = buildFixtureEdgeSnapMeta(fixture, occupiedFixture, language);

        if (!edgeMeta || edgeMeta.edgeGapFeet > PLANNER_PLACEMENT_EDGE_SNAP_TOLERANCE_FEET) {
            return bestMatch;
        }

        if (edgeMeta.planarClearanceFeet < -PLANNER_PLACEMENT_COLLISION_TOLERANCE_FEET) {
            return bestMatch;
        }

        if (!isFixtureInsidePolygon(edgeMeta.fixture, polygon)) {
            return bestMatch;
        }

        if (fixtureConflictsWithOccupied(edgeMeta.fixture, occupiedFixtures)) {
            return bestMatch;
        }

        if (!bestMatch) {
            return edgeMeta;
        }

        if (edgeMeta.snapDistanceFeet < bestMatch.snapDistanceFeet) {
            return edgeMeta;
        }

        if (edgeMeta.snapDistanceFeet === bestMatch.snapDistanceFeet && edgeMeta.edgeGapFeet < bestMatch.edgeGapFeet) {
            return edgeMeta;
        }

        return bestMatch;
    }, null);
}

function findNearestEdgeAlignment(fixture, occupiedFixtures = [], language = "fr") {
    return (Array.isArray(occupiedFixtures) ? occupiedFixtures : []).reduce((bestMatch, occupiedFixture) => {
        const edgeMeta = buildFixtureEdgeSnapMeta(fixture, occupiedFixture, language);

        if (!edgeMeta || edgeMeta.edgeGapFeet > PLANNER_PLACEMENT_CENTER_ALIGN_TOLERANCE_FEET) {
            return bestMatch;
        }

        if (edgeMeta.planarClearanceFeet < -PLANNER_PLACEMENT_COLLISION_TOLERANCE_FEET) {
            return bestMatch;
        }

        if (!bestMatch) {
            return edgeMeta;
        }

        if (edgeMeta.edgeGapFeet < bestMatch.edgeGapFeet) {
            return edgeMeta;
        }

        if (edgeMeta.edgeGapFeet === bestMatch.edgeGapFeet && edgeMeta.snapDistanceFeet < bestMatch.snapDistanceFeet) {
            return edgeMeta;
        }

        return bestMatch;
    }, null);
}

function projectPointOnWall(point, wall) {
    if (!point || !wall?.start || !wall?.end) {
        return null;
    }

    const deltaX = wall.end.x - wall.start.x;
    const deltaZ = wall.end.z - wall.start.z;
    const lengthSquared = (deltaX * deltaX) + (deltaZ * deltaZ);

    if (lengthSquared <= 0.000001) {
        return null;
    }

    const rawRatio = (((point.x - wall.start.x) * deltaX) + ((point.z - wall.start.z) * deltaZ)) / lengthSquared;
    const clampedRatio = clampNumber(rawRatio, 0, 1);
    const projectedPoint = {
        x: wall.start.x + (deltaX * clampedRatio),
        z: wall.start.z + (deltaZ * clampedRatio)
    };
    const deltaToProjection = {
        x: (Number(point.x) || 0) - projectedPoint.x,
        z: (Number(point.z) || 0) - projectedPoint.z
    };

    return {
        rawRatio,
        ratio: clampedRatio,
        projectedPoint,
        radialDistanceFeet: Math.hypot(deltaToProjection.x, deltaToProjection.z),
        signedDistanceFeet: (deltaToProjection.x * (wall.inwardNormal?.x || 0)) + (deltaToProjection.z * (wall.inwardNormal?.z || 0))
    };
}

function isFixtureParallelToWall(fixture, wall) {
    if (!fixture || !wall) {
        return false;
    }

    const yawDelta = (Number(fixture.yaw) || 0) - (Number(wall.angle) || 0);
    return Math.abs(Math.sin(yawDelta)) <= 0.3;
}

function findNearestWallPlacement(fixture, sceneLayout = null) {
    const walls = Array.isArray(sceneLayout?.walls) ? sceneLayout.walls : [];

    return walls.reduce((closestMatch, wall) => {
        const projection = projectPointOnWall(fixture?.center, wall);

        if (!projection) {
            return closestMatch;
        }

        const extentFeet = getFixtureExtentAlongVector(fixture, wall.inwardNormal);
        const clearanceFeet = projection.signedDistanceFeet - extentFeet;
        const score = Math.abs(clearanceFeet) + (Math.abs(projection.ratio - 0.5) * 0.08);

        if (!closestMatch || score < closestMatch.score) {
            return {
                wall,
                score,
                extentFeet,
                clearanceFeet,
                projectedPoint: projection.projectedPoint,
                ratio: projection.ratio,
                rawRatio: projection.rawRatio,
                radialDistanceFeet: projection.radialDistanceFeet,
                signedDistanceFeet: projection.signedDistanceFeet
            };
        }

        return closestMatch;
    }, null);
}

function findNearestFixtureClearance(fixture, occupiedFixtures = [], language = "fr") {
    const relevantFixtures = Array.isArray(occupiedFixtures) ? occupiedFixtures : [];

    return relevantFixtures.reduce((closestMatch, occupiedFixture) => {
        if (!occupiedFixture || occupiedFixture.id === fixture?.id) {
            return closestMatch;
        }

        if (computeVerticalOverlap(fixture, occupiedFixture) <= 0.12) {
            return closestMatch;
        }

        if (areFixturesCompositionCompatible(fixture, occupiedFixture)) {
            return closestMatch;
        }

        const deltaX = (Number(fixture?.center?.x) || 0) - (Number(occupiedFixture?.center?.x) || 0);
        const deltaZ = (Number(fixture?.center?.z) || 0) - (Number(occupiedFixture?.center?.z) || 0);
        const centerDistanceFeet = Math.hypot(deltaX, deltaZ);
        const clearanceFeet = computeFixturePlanarClearance(fixture, occupiedFixture);

        if (!closestMatch || clearanceFeet < closestMatch.clearanceFeet) {
            return {
                fixtureId: occupiedFixture.id,
                fixtureKind: occupiedFixture.kind,
                fixtureLabel: buildFixtureLabel(occupiedFixture.kind, language),
                center: {
                    x: Number(occupiedFixture?.center?.x) || 0,
                    z: Number(occupiedFixture?.center?.z) || 0
                },
                centerDistanceFeet,
                clearanceFeet
            };
        }

        return closestMatch;
    }, null);
}

function nudgeFixtureInsideShell(fixture, polygon = [], preferredVectors = [], centroid = null, previousFixture = null) {
    if (!fixture) {
        return fixture;
    }

    if (isFixtureInsidePolygon(fixture, polygon)) {
        return fixture;
    }

    const centroidVector = centroid
        ? {
            x: centroid.x - (Number(fixture.center?.x) || 0),
            z: centroid.y - (Number(fixture.center?.z) || 0)
        }
        : null;
    const searchVectors = [
        ...preferredVectors,
        centroidVector
    ].filter((vector) => Number.isFinite(vector?.x) && Number.isFinite(vector?.z));
    const offsets = buildSearchOffsets(searchVectors);

    for (const offset of offsets) {
        const candidate = {
            ...fixture,
            center: {
                x: (Number(fixture.center?.x) || 0) + offset.x,
                z: (Number(fixture.center?.z) || 0) + offset.z
            }
        };

        if (isFixtureInsidePolygon(candidate, polygon)) {
            return candidate;
        }
    }

    if (previousFixture && isFixtureInsidePolygon(previousFixture, polygon)) {
        return previousFixture;
    }

    return fixture;
}

function buildPlacementFeedback({ snapFlags, nearestWall, nearestFixture, edgeGuide, status, language }) {
    if (status === "collision" && nearestFixture) {
        return language === "en"
            ? `Too close to ${nearestFixture.fixtureLabel}. Pull it back until the red guide disappears.`
            : `Trop proche de ${nearestFixture.fixtureLabel}. Reculer le bloc jusqu'a disparition du guide rouge.`;
    }

    if (status === "tight") {
        return language === "en"
            ? `Clearance is tight. Keep roughly ${PLANNER_PLACEMENT_TIGHT_CLEARANCE_FEET.toFixed(1)} ft free when possible.`
            : `Le degagement est serre. Essaie de garder environ ${PLANNER_PLACEMENT_TIGHT_CLEARANCE_FEET.toFixed(1)} pi libres quand possible.`;
    }

    if (snapFlags?.wall && snapFlags?.edge && nearestWall && edgeGuide) {
        return language === "en"
            ? "Wall and object snap are active. Drag along the run to keep the blocks chained cleanly."
            : "L'aimantation murale et objet est active. Glisse le long de la ligne pour chaîner les blocs proprement.";
    }

    if (snapFlags?.edge && edgeGuide) {
        return language === "en"
            ? `Object edge snap is active on ${edgeGuide.fixtureLabel}. Use it to keep the run aligned.`
            : `L'aimantation objet est active sur ${edgeGuide.fixtureLabel}. Utilise-la pour garder la ligne alignée.`;
    }

    if (snapFlags?.wall && nearestWall) {
        return language === "en"
            ? "Wall snap is active. Drag along the wall to keep a clean service line."
            : "L'aimantation murale est active. Glisse le long du mur pour garder une ligne propre.";
    }

    if (snapFlags?.grid) {
        return language === "en"
            ? "Grid snap keeps the block on a 3 inch rhythm for cleaner spacing."
            : "La trame garde le bloc sur un rythme de 3 pouces pour un placement plus net.";
    }

    return language === "en"
        ? "Placement is free. Use the guide line to judge the remaining clearance."
        : "Le placement est libre. Utilise le trait guide pour juger le degagement restant.";
}

function buildSnapTypeFromFlags(snapFlags = {}) {
    if (snapFlags.wall && snapFlags.edge) {
        return "wall-edge";
    }

    if (snapFlags.edge) {
        return "edge";
    }

    if (snapFlags.wall) {
        return "wall";
    }

    if (snapFlags.grid) {
        return "grid";
    }

    if (snapFlags.shell) {
        return "shell";
    }

    return "free";
}

function buildSnapLabel(snapType, language = "fr") {
    if (snapType === "wall-edge") {
        return language === "en" ? "Wall + object" : "Mur + objet";
    }

    if (snapType === "edge") {
        return language === "en" ? "Object edge" : "Aimant objet";
    }

    if (snapType === "wall") {
        return language === "en" ? "Wall snap" : "Aimant mur";
    }

    if (snapType === "grid") {
        return language === "en" ? "3 in grid" : "Trame 3 po";
    }

    if (snapType === "shell") {
        return language === "en" ? "Shell guard" : "Garde enveloppe";
    }

    return language === "en" ? "Free" : "Libre";
}

export function resolvePlannerFixturePlacement({ fixture = null, sceneLayout = null, occupiedFixtures = [], language = "fr", snapMode = "move", previousFixture = null } = {}) {
    if (!fixture) {
        return {
            fixture,
            diagnostics: null
        };
    }

    const polygon = buildWorldPolygon(sceneLayout);
    const centroid = buildPolygonCentroid(polygon);
    const occupied = Array.isArray(occupiedFixtures) ? occupiedFixtures : [];
    let nextFixture = {
        ...fixture,
        center: {
            x: roundPlacementValue(fixture.center?.x),
            z: roundPlacementValue(fixture.center?.z)
        }
    };
    const snapFlags = {
        grid: false,
        wall: false,
        edge: false,
        shell: false
    };
    const initialNearestWall = findNearestWallPlacement(nextFixture, sceneLayout);

    if (snapMode === "drag") {
        /* Live drag: only snap the perpendicular axis toward the nearest wall
           so the fixture magnetically sticks, but the parallel axis still
           tracks the cursor freely.  No rotation change. */
        if (
            initialNearestWall
            && initialNearestWall.rawRatio >= 0.01
            && initialNearestWall.rawRatio <= 0.99
            && Math.abs(initialNearestWall.clearanceFeet - PLANNER_PLACEMENT_WALL_OFFSET_FEET) <= PLANNER_PLACEMENT_WALL_SNAP_TOLERANCE_FEET
        ) {
            const wallExtent = getFixtureExtentAlongVector(nextFixture, initialNearestWall.wall.inwardNormal);
            const desiredPerpendicularDist = wallExtent + PLANNER_PLACEMENT_WALL_OFFSET_FEET;
            /* Move only along the wall inward normal (perpendicular axis). */
            const currentPerpDist = (nextFixture.center.x - initialNearestWall.projectedPoint.x) * initialNearestWall.wall.inwardNormal.x
                + (nextFixture.center.z - initialNearestWall.projectedPoint.z) * initialNearestWall.wall.inwardNormal.z;
            const perpCorrection = desiredPerpendicularDist - currentPerpDist;
            const wallSnappedFixture = {
                ...nextFixture,
                center: {
                    x: roundPlacementValue(nextFixture.center.x + initialNearestWall.wall.inwardNormal.x * perpCorrection),
                    z: roundPlacementValue(nextFixture.center.z + initialNearestWall.wall.inwardNormal.z * perpCorrection)
                }
            };

            if (isFixtureInsidePolygon(wallSnappedFixture, polygon)) {
                nextFixture = wallSnappedFixture;
                snapFlags.wall = true;
            }
        }

        /* Live drag: magnetically attach to a neighbor fixture's edge so
           cabinets and modules click together face-to-face during drag. */
        const dragEdgeSnapMatch = findNearestEdgeSnapPlacement(nextFixture, occupied, polygon, language);
        if (dragEdgeSnapMatch?.fixture) {
            nextFixture = dragEdgeSnapMatch.fixture;
            snapFlags.edge = true;
        }

        if (!isFixtureInsidePolygon(nextFixture, polygon)) {
            nextFixture = nudgeFixtureInsideShell(nextFixture, polygon, [initialNearestWall?.wall?.inwardNormal], centroid, previousFixture);
            snapFlags.shell = true;
        }

        return {
            fixture: nextFixture,
            diagnostics: null
        };
    }

    if (snapMode === "move") {
        const snappedToGrid = {
            ...nextFixture,
            center: {
                x: roundToStep(nextFixture.center.x),
                z: roundToStep(nextFixture.center.z)
            }
        };
        const gridChanged = Math.abs(snappedToGrid.center.x - nextFixture.center.x) > 0.0001 || Math.abs(snappedToGrid.center.z - nextFixture.center.z) > 0.0001;

        if (gridChanged) {
            nextFixture = snappedToGrid;
            snapFlags.grid = true;
        }

        /* --- Wall snap (position only, no auto-rotation) --- */
        if (
            initialNearestWall
            && initialNearestWall.rawRatio >= 0.01
            && initialNearestWall.rawRatio <= 0.99
            && Math.abs(initialNearestWall.clearanceFeet - PLANNER_PLACEMENT_WALL_OFFSET_FEET) <= PLANNER_PLACEMENT_WALL_SNAP_TOLERANCE_FEET
        ) {
            /* Recompute extent with current orientation (unchanged) */
            const wallExtent = getFixtureExtentAlongVector(nextFixture, initialNearestWall.wall.inwardNormal);
            const targetCenter = {
                x: initialNearestWall.projectedPoint.x + (initialNearestWall.wall.inwardNormal.x * (wallExtent + PLANNER_PLACEMENT_WALL_OFFSET_FEET)),
                z: initialNearestWall.projectedPoint.z + (initialNearestWall.wall.inwardNormal.z * (wallExtent + PLANNER_PLACEMENT_WALL_OFFSET_FEET))
            };
            const wallSnappedFixture = {
                ...nextFixture,
                center: {
                    x: roundPlacementValue(targetCenter.x),
                    z: roundPlacementValue(targetCenter.z)
                }
            };

            if (isFixtureInsidePolygon(wallSnappedFixture, polygon)) {
                nextFixture = wallSnappedFixture;
                snapFlags.wall = true;
            }
        }

        const edgeSnapMatch = findNearestEdgeSnapPlacement(nextFixture, occupied, polygon, language);

        if (edgeSnapMatch?.fixture) {
            nextFixture = edgeSnapMatch.fixture;
            snapFlags.edge = true;
        }
    }

    if (!isFixtureInsidePolygon(nextFixture, polygon)) {
        nextFixture = nudgeFixtureInsideShell(nextFixture, polygon, [initialNearestWall?.wall?.inwardNormal], centroid, previousFixture);
        snapFlags.shell = true;
    }

    const nearestWall = findNearestWallPlacement(nextFixture, sceneLayout);
    const nearestFixture = findNearestFixtureClearance(nextFixture, occupied, language);
    const edgeAlignment = findNearestEdgeAlignment(nextFixture, occupied, language);
    if (
        !snapFlags.wall
        && nearestWall
        && isFixtureParallelToWall(nextFixture, nearestWall.wall)
        && nearestWall.rawRatio >= 0.01
        && nearestWall.rawRatio <= 0.99
        && Math.abs(nearestWall.clearanceFeet) <= PLANNER_PLACEMENT_WALL_SNAP_TOLERANCE_FEET
    ) {
        snapFlags.wall = true;
    }

    if (
        !snapFlags.edge
        && edgeAlignment
        && edgeAlignment.edgeGapFeet <= PLANNER_PLACEMENT_CENTER_ALIGN_TOLERANCE_FEET
    ) {
        snapFlags.edge = true;
    }

    const snapType = buildSnapTypeFromFlags(snapFlags);
    const wallClearanceFeet = nearestWall ? roundPlacementValue(nearestWall.clearanceFeet) : null;
    const fixtureClearanceFeet = nearestFixture ? roundPlacementValue(nearestFixture.clearanceFeet) : null;
    const ignoreWallClearanceForComfort = Boolean(
        nearestWall
        && isFixtureParallelToWall(nextFixture, nearestWall.wall)
        && nearestWall.rawRatio >= 0.01
        && nearestWall.rawRatio <= 0.99
        && wallClearanceFeet !== null
        && wallClearanceFeet >= 0
    );
    const ignoreFixtureClearanceForComfort = Boolean(
        edgeAlignment
        && fixtureClearanceFeet !== null
        && fixtureClearanceFeet >= 0
    );
    const minimumClearanceFeet = [ignoreWallClearanceForComfort ? null : wallClearanceFeet, ignoreFixtureClearanceForComfort ? null : fixtureClearanceFeet]
        .filter((value) => Number.isFinite(value))
        .reduce((minimum, value) => Math.min(minimum, value), Number.POSITIVE_INFINITY);
    const hasCollision = (fixtureClearanceFeet !== null && fixtureClearanceFeet < 0) || (wallClearanceFeet !== null && wallClearanceFeet < 0);
    const status = hasCollision
        ? "collision"
        : Number.isFinite(minimumClearanceFeet) && minimumClearanceFeet < PLANNER_PLACEMENT_TIGHT_CLEARANCE_FEET
            ? "tight"
            : "clear";

    return {
        fixture: nextFixture,
        diagnostics: {
            snapType,
            snapLabel: buildSnapLabel(snapType, language),
            status,
            isInsideShell: polygon.length < 3 ? true : isFixtureInsidePolygon(nextFixture, polygon),
            wallClearanceFeet,
            fixtureClearanceFeet,
            minimumClearanceFeet: Number.isFinite(minimumClearanceFeet) ? roundPlacementValue(minimumClearanceFeet) : null,
            comfortClearanceFeet: PLANNER_PLACEMENT_COMFORT_CLEARANCE_FEET,
            tightClearanceFeet: PLANNER_PLACEMENT_TIGHT_CLEARANCE_FEET,
            feedback: buildPlacementFeedback({
                snapFlags,
                nearestWall,
                nearestFixture,
                edgeGuide: edgeAlignment,
                status,
                language
            }),
            fixtureCenter: {
                x: roundPlacementValue(nextFixture.center?.x),
                z: roundPlacementValue(nextFixture.center?.z)
            },
            fixtureFootprint: {
                width: roundPlacementValue(nextFixture.width),
                depth: roundPlacementValue(nextFixture.depth),
                yaw: roundPlacementValue(nextFixture.yaw, 4)
            },
            wallGuide: nearestWall ? {
                wallIndex: nearestWall.wall.index,
                projectedPoint: {
                    x: roundPlacementValue(nearestWall.projectedPoint.x),
                    z: roundPlacementValue(nearestWall.projectedPoint.z)
                },
                clearanceFeet: wallClearanceFeet,
                start: {
                    x: roundPlacementValue(nearestWall.wall.start.x),
                    z: roundPlacementValue(nearestWall.wall.start.z)
                },
                end: {
                    x: roundPlacementValue(nearestWall.wall.end.x),
                    z: roundPlacementValue(nearestWall.wall.end.z)
                }
            } : null,
            fixtureGuide: nearestFixture ? {
                fixtureId: nearestFixture.fixtureId,
                fixtureKind: nearestFixture.fixtureKind,
                fixtureLabel: nearestFixture.fixtureLabel,
                center: {
                    x: roundPlacementValue(nearestFixture.center.x),
                    z: roundPlacementValue(nearestFixture.center.z)
                },
                clearanceFeet: fixtureClearanceFeet
            } : null,
            edgeGuide: edgeAlignment ? {
                fixtureId: edgeAlignment.fixtureId,
                fixtureKind: edgeAlignment.fixtureKind,
                fixtureLabel: edgeAlignment.fixtureLabel,
                axisId: edgeAlignment.axisId,
                center: {
                    x: roundPlacementValue(edgeAlignment.center.x),
                    z: roundPlacementValue(edgeAlignment.center.z)
                },
                edgeGapFeet: roundPlacementValue(edgeAlignment.edgeGapFeet),
                laneGapFeet: roundPlacementValue(edgeAlignment.laneGapFeet),
                clearanceFeet: fixtureClearanceFeet
            } : null
        }
    };
}

function buildDoorCoverageByWall(sceneLayout = null) {
    const walls = Array.isArray(sceneLayout?.walls) ? sceneLayout.walls : [];
    const wallOpenings = Array.isArray(sceneLayout?.wallOpenings) ? sceneLayout.wallOpenings : [];

    return walls.reduce((accumulator, wall) => {
        accumulator[wall.index] = wallOpenings
            .filter((opening) => opening.kind === "door" && opening.wallIndex === wall.index)
            .reduce((total, opening) => total + (opening.length / Math.max(wall.length || 1, 1)), 0);
        return accumulator;
    }, {});
}

function buildSceneAnchors(sceneLayout = null) {
    const walls = Array.isArray(sceneLayout?.walls) ? sceneLayout.walls : [];
    const polygon = buildWorldPolygon(sceneLayout);
    const centroid = buildPolygonCentroid(polygon);
    const areaSqFt = Math.round(computePolygonArea(polygon));

    if (!walls.length) {
        return {
            polygon,
            centroid,
            areaSqFt,
            entryWall: null,
            primaryWall: null,
            secondaryWall: null,
            tertiaryWall: null
        };
    }

    const doorCoverageByWall = buildDoorCoverageByWall(sceneLayout);
    const entryWall = walls
        .map((wall) => ({
            ...wall,
            doorCoverage: doorCoverageByWall[wall.index] || 0
        }))
        .sort((wallA, wallB) => wallB.doorCoverage - wallA.doorCoverage)[0] || null;
    const scoredWalls = [...walls]
        .map((wall) => ({
            ...wall,
            plannerScore: (wall.length * 10) - ((doorCoverageByWall[wall.index] || 0) * 28)
        }))
        .sort((wallA, wallB) => wallB.plannerScore - wallA.plannerScore);
    const primaryWall = scoredWalls.find((wall) => wall.index !== entryWall?.index) || scoredWalls[0] || null;
    const secondaryWall = scoredWalls.find((wall) => wall.index !== primaryWall?.index && wall.index !== entryWall?.index) || scoredWalls.find((wall) => wall.index !== primaryWall?.index) || primaryWall;
    const tertiaryWall = scoredWalls.find((wall) => wall.index !== primaryWall?.index && wall.index !== secondaryWall?.index && wall.index !== entryWall?.index) || secondaryWall || primaryWall;

    return {
        polygon,
        centroid,
        areaSqFt,
        entryWall,
        primaryWall,
        secondaryWall,
        tertiaryWall
    };
}

function buildFixtureLabel(kind, language = "fr") {
    const labels = {
        cabinet: { fr: "Armoire", en: "Cabinet" },
        cabinetUpper: { fr: "Armoire haute", en: "Upper cabinet" },
        countertop: { fr: "Comptoir", en: "Countertop" },
        sink: { fr: "Evier", en: "Sink" },
        faucet: { fr: "Robinet", en: "Faucet" },
        island: { fr: "Ilot", en: "Island" },
        table: { fr: "Table", en: "Table" },
        vanity: { fr: "Meuble lavabo", en: "Vanity" },
        mirror: { fr: "Miroir", en: "Mirror" },
        shower: { fr: "Douche", en: "Shower" },
        bath: { fr: "Bain", en: "Bathtub" },
        toilet: { fr: "Toilette", en: "Toilet" },
        fridge: { fr: "Frigo", en: "Fridge" },
        dishwasher: { fr: "Lave-vaisselle", en: "Dishwasher" },
        washer: { fr: "Laveuse", en: "Washer" },
        dryer: { fr: "Secheuse", en: "Dryer" },
        bench: { fr: "Banquette", en: "Bench" },
        shelf: { fr: "Etagere", en: "Shelf" },
        plant: { fr: "Plante", en: "Plant" }
    };
    const normalizedKind = normalizeFixtureKind(kind);
    const entry = labels[normalizedKind];

    if (!entry) {
        return normalizedKind || (language === "en" ? "Object" : "Objet");
    }

    return language === "en" ? entry.en : entry.fr;
}

function buildWallFixture(wall, spec = {}) {
    if (!wall?.length) {
        return null;
    }

    const inset = clampNumber(Number(spec.inset) || 0.75, 0.05, Math.max(0.05, wall.length * 0.24));
    const availableWidth = Math.max(0.8, wall.length - (inset * 2));
    const width = clampNumber(Number(spec.width) || 1, 0.6, availableWidth);
    const depth = clampNumber(Number(spec.depth) || 1, 0.2, 6.8);
    let startRatio = inset / wall.length;

    if (spec.align === "end") {
        startRatio = 1 - ((inset + width) / wall.length);
    } else if (spec.align === "center") {
        startRatio = (1 - (width / wall.length)) / 2;
    }

    startRatio = clampNumber(startRatio, inset / wall.length, 1 - ((inset + width) / wall.length));
    const endRatio = startRatio + (width / wall.length);
    const startPoint = {
        x: wall.start.x + ((wall.end.x - wall.start.x) * startRatio),
        z: wall.start.z + ((wall.end.z - wall.start.z) * startRatio)
    };
    const endPoint = {
        x: wall.start.x + ((wall.end.x - wall.start.x) * endRatio),
        z: wall.start.z + ((wall.end.z - wall.start.z) * endRatio)
    };
    const offsetFromWall = Number(spec.offsetFromWall) || 0;

    return {
        kind: spec.kind,
        width,
        depth,
        height: clampNumber(Number(spec.height) || 1, 0.2, 9),
        center: {
            x: ((startPoint.x + endPoint.x) / 2) + (wall.inwardNormal.x * ((depth / 2) + offsetFromWall)),
            z: ((startPoint.z + endPoint.z) / 2) + (wall.inwardNormal.z * ((depth / 2) + offsetFromWall))
        },
        baseY: Math.max(0, Number(spec.baseY) || 0),
        yaw: wall.angle || 0,
        materialVariant: spec.materialVariant || "default",
        preferredVectors: [wall.inwardNormal, wall.tangent, { x: -wall.tangent.x, z: -wall.tangent.z }],
        promptLabel: spec.promptLabel || ""
    };
}

function buildFreeFixture(spec = {}) {
    return {
        kind: spec.kind,
        width: clampNumber(Number(spec.width) || 1, 0.4, 8),
        depth: clampNumber(Number(spec.depth) || 1, 0.4, 8),
        height: clampNumber(Number(spec.height) || 1, 0.2, 9),
        center: {
            x: Number(spec.center?.x) || 0,
            z: Number(spec.center?.z) || 0
        },
        baseY: Math.max(0, Number(spec.baseY) || 0),
        yaw: Number(spec.yaw) || 0,
        materialVariant: spec.materialVariant || "default",
        preferredVectors: Array.isArray(spec.preferredVectors) ? spec.preferredVectors : [],
        promptLabel: spec.promptLabel || ""
    };
}

function buildSearchOffsets(preferredVectors = []) {
    const cardinalVectors = [
        { x: 1, z: 0 },
        { x: -1, z: 0 },
        { x: 0, z: 1 },
        { x: 0, z: -1 },
        { x: 0.72, z: 0.72 },
        { x: -0.72, z: 0.72 },
        { x: 0.72, z: -0.72 },
        { x: -0.72, z: -0.72 }
    ];
    const normalizedPreferred = preferredVectors
        .filter((vector) => Number.isFinite(vector?.x) && Number.isFinite(vector?.z))
        .map((vector) => {
            const length = Math.hypot(vector.x, vector.z) || 1;
            return {
                x: vector.x / length,
                z: vector.z / length
            };
        });
    const vectors = [...normalizedPreferred, ...cardinalVectors];
    const distances = [0, 0.45, 0.9, 1.35, 1.8, 2.4, 3.2, 4.2, 5.6, 6.4];
    const offsets = [];

    distances.forEach((distance) => {
        vectors.forEach((vector) => {
            offsets.push({
                x: vector.x * distance,
                z: vector.z * distance
            });
        });
    });

    return offsets;
}

function finalizeFixturePlacement(fixture, occupiedFixtures = [], polygon = []) {
    const offsets = buildSearchOffsets(fixture.preferredVectors);

    for (const offset of offsets) {
        const candidate = {
            ...fixture,
            center: {
                x: fixture.center.x + offset.x,
                z: fixture.center.z + offset.z
            }
        };

        if (!isFixtureInsidePolygon(candidate, polygon)) {
            continue;
        }

        if (occupiedFixtures.some((occupiedFixture) => fixturesOverlap(candidate, occupiedFixture))) {
            continue;
        }

        return candidate;
    }

    return fixture;
}

function buildExistingFixtureIds(fixtures = []) {
    return new Set(fixtures.map((fixture) => String(fixture?.id || "")).filter(Boolean));
}

function appendPackFixtures(rawFixtures, { packId, language, startingFixtureNumber = 1, existingFixtures = [], polygon = [] }) {
    const occupiedFixtures = [...existingFixtures];
    const existingIds = buildExistingFixtureIds(existingFixtures);
    const finalizedFixtures = [];
    let nextFixtureNumber = startingFixtureNumber;
    const labelCounts = {};

    rawFixtures.forEach((rawFixture) => {
        if (!rawFixture) {
            return;
        }

        const fixtureLabel = buildFixtureLabel(rawFixture.kind, language);
        labelCounts[fixtureLabel] = (labelCounts[fixtureLabel] || 0) + 1;
        const promptLabel = labelCounts[fixtureLabel] > 1 ? `${fixtureLabel} ${labelCounts[fixtureLabel]}` : fixtureLabel;
        let fixtureId = `${normalizeFixtureKind(rawFixture.kind)}-manual-${nextFixtureNumber}`;

        while (existingIds.has(fixtureId)) {
            nextFixtureNumber += 1;
            fixtureId = `${normalizeFixtureKind(rawFixture.kind)}-manual-${nextFixtureNumber}`;
        }

        const placedFixture = finalizeFixturePlacement({
            ...rawFixture,
            id: fixtureId,
            packId,
            isUserAdded: true,
            promptLabel
        }, occupiedFixtures, polygon);

        existingIds.add(fixtureId);
        finalizedFixtures.push(placedFixture);
        occupiedFixtures.push(placedFixture);
        nextFixtureNumber += 1;
    });

    return {
        fixtures: finalizedFixtures,
        nextFixtureNumber
    };
}

function buildKitchenCorePack(anchors) {
    const primaryWall = anchors.primaryWall;
    const secondaryWall = anchors.secondaryWall || anchors.primaryWall;

    if (!primaryWall) {
        return [];
    }

    const runWidth = clampNumber(primaryWall.length - 1.6, 4.4, Math.min(primaryWall.length - 0.3, 10.4));
    const packFixtures = [
        buildWallFixture(primaryWall, { kind: "cabinet", width: runWidth, depth: 2, height: 2.9, inset: 0.78, align: "center" }),
        buildWallFixture(primaryWall, { kind: "countertop", width: runWidth, depth: 2.06, height: 0.16, baseY: 2.9, inset: 0.78, align: "center", materialVariant: "bright" }),
        buildWallFixture(primaryWall, { kind: "sink", width: 2.1, depth: 1.4, height: 0.22, baseY: 2.94, inset: Math.max(1.3, primaryWall.length * 0.22), align: "center", materialVariant: "glass" }),
        buildWallFixture(primaryWall, { kind: "faucet", width: 0.32, depth: 0.22, height: 0.82, baseY: 3.02, inset: Math.max(1.3, primaryWall.length * 0.22), align: "center", materialVariant: "metal" })
    ];

    if (secondaryWall) {
        packFixtures.push(buildWallFixture(secondaryWall, { kind: "fridge", width: clampNumber(secondaryWall.length * 0.26, 2.7, 3.2), depth: 2.8, height: 6.8, inset: 0.35, align: "start", materialVariant: "metal" }));
    }

    if (primaryWall.length >= 6) {
        packFixtures.push(buildWallFixture(primaryWall, { kind: "dishwasher", width: 2.05, depth: 2.2, height: 2.85, inset: 0.55, align: "end", materialVariant: "metal" }));
    }

    return packFixtures.filter(Boolean);
}

function buildKitchenSocialPack(anchors) {
    const centerPoint = {
        x: anchors.centroid.x,
        z: anchors.centroid.y
    };
    const primaryWall = anchors.primaryWall;
    const islandYaw = primaryWall ? (primaryWall.angle || 0) : 0;
    const islandDepth = anchors.areaSqFt >= 110 ? 3.1 : 2.7;
    const islandWidth = anchors.areaSqFt >= 110 ? 6 : 4.8;
    const fixtures = [];

    if (anchors.areaSqFt >= 70) {
        fixtures.push(buildFreeFixture({
            kind: "island",
            width: islandWidth,
            depth: islandDepth,
            height: 2.94,
            center: centerPoint,
            yaw: islandYaw,
            materialVariant: "default",
            preferredVectors: primaryWall ? [primaryWall.inwardNormal, primaryWall.tangent] : []
        }));
        fixtures.push(buildFreeFixture({
            kind: "countertop",
            width: islandWidth + 0.3,
            depth: islandDepth + 0.12,
            height: 0.16,
            baseY: 2.94,
            center: centerPoint,
            yaw: islandYaw,
            materialVariant: "bright",
            preferredVectors: primaryWall ? [primaryWall.inwardNormal, primaryWall.tangent] : []
        }));
    }

    if (anchors.areaSqFt >= 92) {
        fixtures.push(buildFreeFixture({
            kind: "table",
            width: 4.8,
            depth: 2.5,
            height: 2.46,
            center: {
                x: centerPoint.x + 1.2,
                z: centerPoint.z - 1.1
            },
            yaw: islandYaw + (Math.PI / 2),
            materialVariant: "bright",
            preferredVectors: primaryWall ? [primaryWall.tangent, primaryWall.inwardNormal] : []
        }));
        fixtures.push(buildFreeFixture({
            kind: "bench",
            width: 4.1,
            depth: 1.55,
            height: 1.7,
            center: {
                x: centerPoint.x + 1.2,
                z: centerPoint.z + 1.6
            },
            yaw: islandYaw + (Math.PI / 2),
            preferredVectors: primaryWall ? [primaryWall.tangent, primaryWall.inwardNormal] : []
        }));
    }

    fixtures.push(buildFreeFixture({
        kind: "plant",
        width: 1.2,
        depth: 1.2,
        height: 3.6,
        center: {
            x: centerPoint.x - 1.6,
            z: centerPoint.z + 1.8
        },
        preferredVectors: primaryWall ? [primaryWall.inwardNormal, { x: -primaryWall.inwardNormal.x, z: -primaryWall.inwardNormal.z }] : []
    }));

    return fixtures.filter(Boolean);
}

function buildStoragePack(anchors) {
    const storageWall = anchors.tertiaryWall || anchors.secondaryWall || anchors.primaryWall;

    if (!storageWall) {
        return [];
    }

    return [
        buildWallFixture(storageWall, { kind: "shelf", width: clampNumber(storageWall.length - 1.2, 2.6, 5.6), depth: 1.1, height: 6.2, inset: 0.6, align: "center" }),
        buildWallFixture(storageWall, { kind: "cabinet", width: clampNumber(storageWall.length * 0.36, 2.2, 3.8), depth: 1.7, height: 2.8, inset: 0.55, align: "end" }),
        buildFreeFixture({
            kind: "plant",
            width: 1.1,
            depth: 1.1,
            height: 3.4,
            center: {
                x: anchors.centroid.x - 1.5,
                z: anchors.centroid.y - 1.5
            },
            preferredVectors: storageWall ? [storageWall.inwardNormal, storageWall.tangent] : []
        })
    ].filter(Boolean);
}

function buildBathroomCorePack(anchors) {
    const primaryWall = anchors.primaryWall;
    const secondaryWall = anchors.secondaryWall || anchors.primaryWall;

    if (!primaryWall) {
        return [];
    }

    return [
        buildWallFixture(primaryWall, { kind: "vanity", width: clampNumber(primaryWall.length - 1.6, 2.8, 5.4), depth: 1.9, height: 2.8, inset: 0.8, align: "center" }),
        buildWallFixture(primaryWall, { kind: "countertop", width: clampNumber(primaryWall.length - 1.6, 2.8, 5.4), depth: 1.96, height: 0.16, baseY: 2.8, inset: 0.8, align: "center", materialVariant: "bright" }),
        buildWallFixture(primaryWall, { kind: "mirror", width: clampNumber(primaryWall.length - 2.1, 2.1, 4.8), depth: 0.08, height: 2.35, baseY: 3.25, inset: 1.05, align: "center", materialVariant: "glass" }),
        secondaryWall ? buildWallFixture(secondaryWall, { kind: "toilet", width: 1.45, depth: 2.1, height: 2.25, inset: 0.7, align: "end", materialVariant: "bright" }) : null
    ].filter(Boolean);
}

function buildBathroomWetZonePack(anchors) {
    const wetWall = anchors.secondaryWall || anchors.tertiaryWall || anchors.primaryWall;

    if (!wetWall) {
        return [];
    }

    const fixtures = [
        buildWallFixture(wetWall, {
            kind: "shower",
            width: clampNumber(wetWall.length * 0.34, 2.8, 4),
            depth: 3,
            height: 7,
            inset: 0.45,
            align: anchors.areaSqFt >= 48 ? "end" : "center",
            materialVariant: "glass"
        })
    ];

    if (anchors.areaSqFt >= 52) {
        fixtures.push(buildWallFixture(wetWall, {
            kind: "bath",
            width: clampNumber(wetWall.length * 0.48, 4.2, 5.8),
            depth: 2.55,
            height: 2.15,
            inset: 0.55,
            align: "start",
            materialVariant: "bright"
        }));
    }

    return fixtures.filter(Boolean);
}

function buildLaundryPack(anchors) {
    const utilityWall = anchors.tertiaryWall || anchors.secondaryWall || anchors.primaryWall;

    if (!utilityWall) {
        return [];
    }

    return [
        buildWallFixture(utilityWall, { kind: "washer", width: 2.3, depth: 2.4, height: 3.2, inset: 0.45, align: "start", materialVariant: "metal" }),
        buildWallFixture(utilityWall, { kind: "dryer", width: 2.3, depth: 2.4, height: 3.2, inset: 0.45, align: "end", materialVariant: "metal" }),
        buildWallFixture(utilityWall, { kind: "shelf", width: clampNumber(utilityWall.length - 1.1, 2.4, 4.5), depth: 1.1, height: 2, baseY: 4.3, inset: 0.55, align: "center" })
    ].filter(Boolean);
}

function buildBedroomEssentialsPack(anchors) {
    const primaryWall = anchors.primaryWall;
    const secondaryWall = anchors.secondaryWall || anchors.primaryWall;

    if (!primaryWall) {
        return [];
    }

    return [
        buildWallFixture(primaryWall, { kind: "bed", width: 5.2, depth: 6.8, height: 3.4, inset: 0.6, align: "center" }),
        secondaryWall ? buildWallFixture(secondaryWall, { kind: "nightstand", width: 1.6, depth: 1.4, height: 2, inset: 0.3, align: "start" }) : null,
        secondaryWall ? buildWallFixture(secondaryWall, { kind: "nightstand", width: 1.6, depth: 1.4, height: 2, inset: 0.3, align: "end" }) : null,
        secondaryWall ? buildWallFixture(secondaryWall, { kind: "dresser", width: clampNumber(secondaryWall.length * 0.35, 2.8, 4.2), depth: 1.6, height: 2.8, inset: 0.5, align: "center" }) : null
    ].filter(Boolean);
}

function buildLivingRoomEssentialsPack(anchors) {
    const primaryWall = anchors.primaryWall;

    if (!primaryWall) {
        return [];
    }

    const fixtures = [
        buildWallFixture(primaryWall, { kind: "sofa", width: clampNumber(primaryWall.length * 0.55, 5.5, 8), depth: 3.2, height: 2.6, inset: 0.45, align: "center" }),
        {
            kind: "coffeeTable",
            width: 3.4,
            depth: 2,
            height: 1.4,
            center: { x: anchors.centroid.x, z: anchors.centroid.y },
            preferredVectors: primaryWall ? [primaryWall.inwardNormal] : []
        },
        buildWallFixture(primaryWall, { kind: "tvStand", width: clampNumber(primaryWall.length * 0.4, 3.6, 5.5), depth: 1.6, height: 1.8, inset: 0.35, align: "end" }),
        buildWallFixture(primaryWall, { kind: "tv", width: 4.2, depth: 0.12, height: 2.4, baseY: 3.2, inset: 0.35, align: "end" })
    ];

    if (anchors.areaSqFt >= 90) {
        fixtures.push({
            kind: "rug",
            width: 5,
            depth: 3.6,
            height: 0.04,
            center: { x: anchors.centroid.x, z: anchors.centroid.y },
            preferredVectors: primaryWall ? [primaryWall.tangent] : []
        });
    }

    return fixtures.filter(Boolean);
}

function buildMudroomEssentialsPack(anchors) {
    const primaryWall = anchors.primaryWall;

    if (!primaryWall) {
        return [];
    }

    return [
        buildWallFixture(primaryWall, { kind: "bench", width: clampNumber(primaryWall.length * 0.45, 3, 5), depth: 1.8, height: 1.7, inset: 0.4, align: "center" }),
        buildWallFixture(primaryWall, { kind: "shelf", width: clampNumber(primaryWall.length * 0.45, 2.4, 4.5), depth: 1.1, height: 2, baseY: 4.3, inset: 0.4, align: "center" }),
        buildWallFixture(primaryWall, { kind: "plant", width: 1.2, depth: 1.2, height: 3.8, inset: 0.3, align: "end" })
    ].filter(Boolean);
}

function buildKitchenetteEssentialsPack(anchors) {
    const primaryWall = anchors.primaryWall;

    if (!primaryWall) {
        return [];
    }

    const runWidth = clampNumber(primaryWall.length - 1.2, 3.6, Math.min(primaryWall.length - 0.3, 7));

    return [
        buildWallFixture(primaryWall, { kind: "cabinet", width: runWidth, depth: 2, height: 2.9, inset: 0.78, align: "center" }),
        buildWallFixture(primaryWall, { kind: "countertop", width: runWidth, depth: 2.06, height: 0.16, baseY: 2.9, inset: 0.78, align: "center", materialVariant: "bright" }),
        buildWallFixture(primaryWall, { kind: "sink", width: 1.8, depth: 1.2, height: 0.22, baseY: 2.94, inset: 0.9, align: "center", materialVariant: "glass" }),
        buildWallFixture(primaryWall, { kind: "faucet", width: 0.32, depth: 0.22, height: 0.82, baseY: 3.02, inset: 0.9, align: "center", materialVariant: "metal" })
    ].filter(Boolean);
}

const PACK_DEFINITIONS = {
    "kitchen-core": {
        roomKind: "kitchen",
        minAreaSqFt: 40,
        recommendedAreaSqFt: 48,
        materialTargets: ["Armoires", "Comptoirs", "Evier", "Robinetterie", "Refrigerateur", "Lave-vaisselle"],
        labelFr: "Noyau cuisine",
        labelEn: "Kitchen core",
        noteFr: "Genere une ligne fonctionnelle complete sur les meilleurs murs de la piece.",
        noteEn: "Builds a full functional run on the strongest walls in the room.",
        buildFixtures: buildKitchenCorePack
    },
    "kitchen-social": {
        roomKind: "kitchen",
        minAreaSqFt: 68,
        recommendedAreaSqFt: 82,
        materialTargets: ["Ilot", "Table", "Banquette", "Plancher", "Eclairage"],
        labelFr: "Ilot et repas",
        labelEn: "Island and dining",
        noteFr: "Ajoute une zone sociale lisible pour les rendus et la circulation.",
        noteEn: "Adds a clear social zone for renders and circulation.",
        buildFixtures: buildKitchenSocialPack
    },
    "storage-wall": {
        roomKind: "shared",
        minAreaSqFt: 36,
        recommendedAreaSqFt: 54,
        materialTargets: ["Armoires", "Eclairage"],
        labelFr: "Rangement mural",
        labelEn: "Wall storage",
        noteFr: "Pose du rangement dense sans bloquer le coeur de circulation.",
        noteEn: "Adds dense storage without blocking the main circulation zone.",
        buildFixtures: buildStoragePack
    },
    "bath-core": {
        roomKind: "bathroom",
        minAreaSqFt: 26,
        recommendedAreaSqFt: 32,
        materialTargets: ["Meuble lavabo", "Comptoir lavabo", "Lavabo", "Robinetterie", "Miroir", "Toilettes"],
        labelFr: "Noyau salle de bain",
        labelEn: "Bathroom core",
        noteFr: "Calage rapide d'une vanite, miroir et toilette sur les bons murs.",
        noteEn: "Quickly anchors a vanity, mirror, and toilet to the right walls.",
        buildFixtures: buildBathroomCorePack
    },
    "bath-wet-zone": {
        roomKind: "bathroom",
        minAreaSqFt: 36,
        recommendedAreaSqFt: 44,
        materialTargets: ["Douche", "Bain", "Tuiles murales", "Plancher"],
        labelFr: "Zone humide",
        labelEn: "Wet zone",
        noteFr: "Installe douche et bain selon la capacite reelle de l'enveloppe.",
        noteEn: "Installs shower and bath according to the shell's real capacity.",
        buildFixtures: buildBathroomWetZonePack
    },
    "laundry-wall": {
        roomKind: "laundry",
        minAreaSqFt: 42,
        recommendedAreaSqFt: 56,
        materialTargets: ["Laveuse", "Secheuse", "Eclairage"],
        labelFr: "Coin buanderie",
        labelEn: "Laundry wall",
        noteFr: "Ajoute une ligne laveuse-secheuse quand la piece le permet.",
        noteEn: "Adds a washer-dryer wall when the room can support it.",
        buildFixtures: buildLaundryPack
    },
    "bedroom-essentials": {
        roomKind: "bedroom",
        minAreaSqFt: 80,
        recommendedAreaSqFt: 110,
        materialTargets: ["Lit", "Chevets", "Commode", "Eclairage"],
        labelFr: "Chambre essentielle",
        labelEn: "Bedroom essentials",
        noteFr: "Lit, chevets et commode places sur les meilleurs murs.",
        noteEn: "Bed, nightstands and dresser placed on the best walls.",
        buildFixtures: buildBedroomEssentialsPack
    },
    "living-room-essentials": {
        roomKind: "living-room",
        minAreaSqFt: 100,
        recommendedAreaSqFt: 140,
        materialTargets: ["Canape", "Table basse", "Meuble TV", "Television", "Tapis"],
        labelFr: "Salon essentiel",
        labelEn: "Living room essentials",
        noteFr: "Canape, table basse, meuble TV et tapis pour un rendu complet.",
        noteEn: "Sofa, coffee table, TV stand and rug for a complete render.",
        buildFixtures: buildLivingRoomEssentialsPack
    },
    "mudroom-essentials": {
        roomKind: "mudroom",
        minAreaSqFt: 30,
        recommendedAreaSqFt: 48,
        materialTargets: ["Banquette", "Etagere", "Eclairage"],
        labelFr: "Vestibule essentiel",
        labelEn: "Mudroom essentials",
        noteFr: "Banquette, rangement mural et plante pour un entree accueillante.",
        noteEn: "Bench, wall shelf and plant for a welcoming entry.",
        buildFixtures: buildMudroomEssentialsPack
    },
    "kitchenette-essentials": {
        roomKind: "kitchenette",
        minAreaSqFt: 28,
        recommendedAreaSqFt: 40,
        materialTargets: ["Armoires", "Comptoirs", "Evier", "Robinetterie"],
        labelFr: "Cuisinette essentielle",
        labelEn: "Kitchenette essentials",
        noteFr: "Armoires, comptoir et evier sur un mur compact.",
        noteEn: "Cabinets, countertop and sink on a compact wall run.",
        buildFixtures: buildKitchenetteEssentialsPack
    }
};

function getPackDefinition(packId) {
    return PACK_DEFINITIONS[packId] || null;
}

function buildPackLabel(packDefinition, language = "fr") {
    return language === "en" ? packDefinition.labelEn : packDefinition.labelFr;
}

function buildPackNote(packDefinition, language = "fr") {
    return language === "en" ? packDefinition.noteEn : packDefinition.noteFr;
}

function buildMaterialTargetMeta(categoryName, language = "fr") {
    const labels = {
        Armoires: { fr: "Armoires", en: "Cabinetry" },
        Comptoirs: { fr: "Comptoirs", en: "Countertops" },
        Evier: { fr: "Evier", en: "Sink" },
        Robinetterie: { fr: "Robinetterie", en: "Faucets" },
        Refrigerateur: { fr: "Refrigerateur", en: "Fridge" },
        "Lave-vaisselle": { fr: "Lave-vaisselle", en: "Dishwasher" },
        Ilot: { fr: "Ilot", en: "Island" },
        Table: { fr: "Table", en: "Dining" },
        Banquette: { fr: "Banquette", en: "Bench" },
        Plancher: { fr: "Plancher", en: "Floor" },
        Eclairage: { fr: "Eclairage", en: "Lighting" },
        "Meuble lavabo": { fr: "Meuble lavabo", en: "Vanity" },
        "Comptoir lavabo": { fr: "Comptoir lavabo", en: "Vanity top" },
        Lavabo: { fr: "Lavabo", en: "Lavatory" },
        Miroir: { fr: "Miroir", en: "Mirror" },
        Toilettes: { fr: "Toilettes", en: "Toilet" },
        Douche: { fr: "Douche", en: "Shower" },
        Bain: { fr: "Bain", en: "Bath" },
        "Tuiles murales": { fr: "Tuiles murales", en: "Wall tile" },
        Laveuse: { fr: "Laveuse", en: "Washer" },
        Secheuse: { fr: "Secheuse", en: "Dryer" },
        Lit: { fr: "Lit", en: "Bed" },
        Chevets: { fr: "Chevets", en: "Nightstands" },
        Commode: { fr: "Commode", en: "Dresser" },
        Canape: { fr: "Canapé", en: "Sofa" },
        "Table basse": { fr: "Table basse", en: "Coffee table" },
        "Meuble TV": { fr: "Meuble TV", en: "TV stand" },
        Television: { fr: "Télévision", en: "Television" },
        Tapis: { fr: "Tapis", en: "Rug" },
        Etagere: { fr: "Étagère", en: "Shelf" }
    };
    const entry = labels[categoryName] || { fr: categoryName, en: categoryName };

    return {
        categoryName,
        label: language === "en" ? entry.en : entry.fr
    };
}

const FIXTURE_TO_MATERIAL_TARGETS = {
    cabinet: ["Armoires"],
    cabinetUpper: ["Armoires"],
    countertop: ["Comptoirs", "Comptoir lavabo"],
    sink: ["Evier", "Lavabo"],
    faucet: ["Robinetterie"],
    island: ["Ilot", "Comptoirs"],
    table: ["Table", "Eclairage"],
    bench: ["Banquette"],
    vanity: ["Meuble lavabo", "Comptoir lavabo"],
    mirror: ["Miroir"],
    shower: ["Douche", "Tuiles murales"],
    bath: ["Bain", "Tuiles murales"],
    toilet: ["Toilettes"],
    fridge: ["Refrigerateur"],
    dishwasher: ["Lave-vaisselle"],
    washer: ["Laveuse"],
    dryer: ["Secheuse"],
    shelf: ["Armoires"],
    plant: ["Eclairage"]
};

export function buildPlannerMaterialTargets(fixtures = [], roomKind = "kitchen", language = "fr") {
    const normalizedRoomKind = normalizeRoomKind(roomKind);
    const materialTargets = new Map();

    fixtures.forEach((fixture) => {
        const materialKeys = FIXTURE_TO_MATERIAL_TARGETS[normalizeFixtureKind(fixture?.kind)] || [];

        materialKeys.forEach((categoryName) => {
            const normalizedCategory = normalizedRoomKind === "bathroom"
                ? categoryName
                : categoryName === "Comptoir lavabo"
                    ? "Comptoirs"
                    : categoryName === "Lavabo"
                        ? "Evier"
                        : categoryName;

            if (!materialTargets.has(normalizedCategory)) {
                materialTargets.set(normalizedCategory, buildMaterialTargetMeta(normalizedCategory, language));
            }
        });
    });

    if (normalizedRoomKind === "kitchen") {
        ["Plancher", "Eclairage"].forEach((categoryName) => {
            if (!materialTargets.has(categoryName)) {
                materialTargets.set(categoryName, buildMaterialTargetMeta(categoryName, language));
            }
        });
    } else {
        ["Plancher", "Eclairage", "Tuiles murales"].forEach((categoryName) => {
            if (!materialTargets.has(categoryName)) {
                materialTargets.set(categoryName, buildMaterialTargetMeta(categoryName, language));
            }
        });
    }

    return Array.from(materialTargets.values());
}

function buildRecommendationSummary({ roomKind, areaSqFt, fixtureCount, hasPhotoGuidance, language }) {
    if (roomKind === "bathroom") {
        if (areaSqFt >= 52) {
            return language === "en"
                ? `This shell can support a vanity wall, a wet zone, and enough clearance to stage the room with ${fixtureCount} object blocks.`
                : `Cette enveloppe peut accueillir un mur de vanite, une zone humide et assez de degagement pour mettre en scene ${fixtureCount} blocs d'objet.`;
        }

        return language === "en"
            ? `This bathroom shell is compact but usable. Focus on a clear vanity wall, a disciplined wet zone, and measured object placement.`
            : `Cette enveloppe de salle de bain reste compacte mais exploitable. Priorise un mur de vanite clair, une zone humide disciplinee et un placement mesure des objets.`;
    }

    if (areaSqFt >= 96) {
        return language === "en"
            ? `This kitchen shell can carry both a service run and a social zone. Use packs to model the room before tightening materials and estimate.`
            : `Cette enveloppe cuisine peut porter a la fois une ligne de service et une zone sociale. Utilise les packs pour modeler la piece avant de resserrer materiaux et chiffrage.`;
    }

    return hasPhotoGuidance
        ? (language === "en"
            ? `The measured shell and the photo guide are enough to stage a credible kitchen core. Add only the furniture that helps estimate and finishes.`
            : `L'enveloppe mesuree et le guide photo suffisent pour poser un noyau cuisine credible. N'ajoute que le mobilier utile au chiffrage et aux finitions.`)
        : (language === "en"
            ? `Start with a disciplined core layout, then add only the blocks that improve render clarity, material targeting, and circulation.`
            : `Commence par une implantation rigoureuse du noyau, puis ajoute seulement les blocs qui ameliorent le rendu, le ciblage materiaux et la circulation.`);
}

function buildNextStepList({ planInsights, roomKind, fixtureCount, language }) {
    const nextSteps = [];

    if (planInsights?.warnings?.some((warning) => warning.id === "missing-openings")) {
        nextSteps.push(language === "en" ? "Add at least one opening so circulation and camera reads are believable." : "Ajoute au moins une ouverture pour rendre les circulations et les vues plus credibles.");
    }

    if (planInsights?.warnings?.some((warning) => warning.id === "missing-surfaces")) {
        nextSteps.push(language === "en" ? "Tag the main wall, backsplash, or wet zone so the planner talks cleanly to finishes and budget." : "Tague le mur principal, le dosseret ou la zone humide pour que le planner parle proprement aux finitions et au budget.");
    }

    if (planInsights?.warnings?.some((warning) => warning.id === "missing-cameras")) {
        nextSteps.push(language === "en" ? "Save one camera angle so the generated renders stay tied to the plan." : "Enregistre au moins un angle camera pour garder les rendus relies au plan.");
    }

    if (fixtureCount === 0) {
        nextSteps.push(roomKind === "bathroom"
            ? (language === "en" ? "Apply a bathroom pack to reveal the usable wall hierarchy before doing finish work." : "Applique un pack salle de bain pour reveler la hierarchie utile des murs avant le travail de finition.")
            : (language === "en" ? "Apply a kitchen pack to create a readable service spine before refining materials." : "Applique un pack cuisine pour creer une colonne de service lisible avant d'affiner les materiaux."));
    }

    return nextSteps.slice(0, 3);
}

export function buildPlannerLayoutRecommendations({ sceneLayout = null, planInsights = null, roomKind = "kitchen", language = "fr", hasPhotoGuidance = false, fixtures = [] } = {}) {
    const normalizedRoomKind = normalizeRoomKind(roomKind);
    const anchors = buildSceneAnchors(sceneLayout);
    const normalizedFixtures = Array.isArray(fixtures) ? fixtures : [];
    const materialTargets = buildPlannerMaterialTargets(normalizedFixtures, normalizedRoomKind, language);
    const quickActions = Object.entries(PACK_DEFINITIONS)
        .filter(([, definition]) => definition.roomKind === normalizedRoomKind || definition.roomKind === "shared")
        .filter(([, definition]) => anchors.areaSqFt >= definition.minAreaSqFt)
        .map(([id, definition]) => ({
            id,
            label: buildPackLabel(definition, language),
            note: buildPackNote(definition, language),
            fixtureCount: definition.buildFixtures(anchors).length,
            recommended: anchors.areaSqFt >= definition.recommendedAreaSqFt,
            materialTargets: definition.materialTargets.map((categoryName) => buildMaterialTargetMeta(categoryName, language))
        }))
        .sort((actionA, actionB) => Number(actionB.recommended) - Number(actionA.recommended));

    return {
        roomKind: normalizedRoomKind,
        areaSqFt: anchors.areaSqFt,
        summary: buildRecommendationSummary({
            roomKind: normalizedRoomKind,
            areaSqFt: anchors.areaSqFt,
            fixtureCount: normalizedFixtures.length,
            hasPhotoGuidance,
            language
        }),
        quickActions,
        materialTargets,
        fixtureCount: normalizedFixtures.length,
        nextSteps: buildNextStepList({
            planInsights,
            roomKind: normalizedRoomKind,
            fixtureCount: normalizedFixtures.length,
            language
        })
    };
}

export function buildPlannerFixturePack({ packId, sceneLayout = null, roomKind = "kitchen", language = "fr", startingFixtureNumber = 1, existingFixtures = [] } = {}) {
    const definition = getPackDefinition(packId);
    const normalizedRoomKind = normalizeRoomKind(roomKind);

    if (!definition || (definition.roomKind !== normalizedRoomKind && definition.roomKind !== "shared")) {
        return {
            fixtures: [],
            nextFixtureNumber: startingFixtureNumber,
            feedback: ""
        };
    }

    const anchors = buildSceneAnchors(sceneLayout);

    if (!anchors.primaryWall || anchors.areaSqFt < definition.minAreaSqFt) {
        return {
            fixtures: [],
            nextFixtureNumber: startingFixtureNumber,
            feedback: language === "en"
                ? "Build a usable room shell first, then this layout pack can be placed cleanly."
                : "Commence par une enveloppe de piece exploitable, puis ce pack pourra se placer proprement."
        };
    }

    const rawFixtures = definition.buildFixtures(anchors);
    const appendedPack = appendPackFixtures(rawFixtures, {
        packId,
        language,
        startingFixtureNumber,
        existingFixtures,
        polygon: anchors.polygon
    });

    return {
        ...appendedPack,
        feedback: language === "en"
            ? `${definition.labelEn} applied. Review the new blocks in Placement mode and keep only what helps materials, renders, and estimate.`
            : `${definition.labelFr} applique. Verifie les nouveaux blocs en mode Placement et garde seulement ce qui aide les materiaux, les rendus et le chiffrage.`
    };
}

export function optimizePlannerAdditionalFixtures({ fixtures = [], sceneLayout = null, occupiedFixtures = [] } = {}) {
    const anchors = buildSceneAnchors(sceneLayout);

    if (!anchors.polygon.length || !Array.isArray(fixtures) || fixtures.length === 0) {
        return Array.isArray(fixtures) ? fixtures : [];
    }

    const stabilizedFixtures = [];
    const occupied = [...(Array.isArray(occupiedFixtures) ? occupiedFixtures : [])];

    fixtures.forEach((fixture) => {
        const nextFixture = finalizeFixturePlacement({
            ...fixture,
            preferredVectors: Array.isArray(fixture.preferredVectors) && fixture.preferredVectors.length > 0
                ? fixture.preferredVectors
                : [anchors.primaryWall?.inwardNormal, anchors.primaryWall?.tangent].filter(Boolean)
        }, [...occupied, ...stabilizedFixtures], anchors.polygon);

        stabilizedFixtures.push(nextFixture);
    });

    return stabilizedFixtures;
}