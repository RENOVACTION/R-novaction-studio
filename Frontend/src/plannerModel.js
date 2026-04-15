import { normalizePlannerVisualMode } from "./plannerVisualMode.js";

const DEFAULT_PIXELS_PER_FOOT = 20;
const DEFAULT_GRID_SIZE = 10;
const DEFAULT_ROOM_MARGIN_PIXELS = 80;
const DEFAULT_ROOM_HEIGHT_FEET = 8;

function normalizePlanner3DSnapshot(snapshot) {
    const normalizedSnapshot = typeof snapshot === "string" ? snapshot.trim() : "";

    return normalizedSnapshot.startsWith("data:image/") ? normalizedSnapshot : "";
}

function normalizePlacementFixtureCenter(center = {}) {
    return {
        x: Number.isFinite(Number(center.x)) ? Number(center.x) : 0,
        z: Number.isFinite(Number(center.z)) ? Number(center.z) : 0
    };
}

function normalizeAdditionalPlacementFixture(fixture = {}, index = 0) {
    const kind = String(fixture.kind || "customObject").trim() || "customObject";
    const width = Number(fixture.width);
    const depth = Number(fixture.depth);
    const height = Number(fixture.height);
    const baseY = Number(fixture.baseY);
    const yaw = Number(fixture.yaw);

    return {
        id: String(fixture.id || `${kind}-manual-${index + 1}`),
        kind,
        width: Number.isFinite(width) ? Math.max(0.25, width) : 2,
        depth: Number.isFinite(depth) ? Math.max(0.25, depth) : 2,
        height: Number.isFinite(height) ? Math.max(0.2, height) : 2,
        center: normalizePlacementFixtureCenter(fixture.center),
        baseY: Number.isFinite(baseY) ? Math.max(0, baseY) : 0,
        yaw: Number.isFinite(yaw) ? yaw : 0,
        materialVariant: String(fixture.materialVariant || "default").trim() || "default",
        promptLabel: String(fixture.promptLabel || "").trim(),
        sourcePrompt: String(fixture.sourcePrompt || "").trim(),
        isUserAdded: Boolean(fixture.isUserAdded)
    };
}

function normalizeAdditionalPlacementFixtures(fixtures = []) {
    if (!Array.isArray(fixtures)) {
        return [];
    }

    return fixtures
        .filter((fixture) => fixture && typeof fixture === "object")
        .map((fixture, index) => normalizeAdditionalPlacementFixture(fixture, index));
}

function normalizeManualPlacementOverrides(overrides = {}) {
    if (!overrides || typeof overrides !== "object" || Array.isArray(overrides)) {
        return {};
    }

    return Object.entries(overrides).reduce((accumulator, [fixtureId, override]) => {
        if (!override || typeof override !== "object" || Array.isArray(override)) {
            return accumulator;
        }

        const normalizedOverride = {
            ...(Number.isFinite(Number(override.x)) ? { x: Number(override.x) } : {}),
            ...(Number.isFinite(Number(override.z)) ? { z: Number(override.z) } : {}),
            ...(Number.isFinite(Number(override.width)) ? { width: Math.max(0.25, Number(override.width)) } : {}),
            ...(Number.isFinite(Number(override.depth)) ? { depth: Math.max(0.25, Number(override.depth)) } : {}),
            ...(Number.isFinite(Number(override.height)) ? { height: Math.max(0.2, Number(override.height)) } : {}),
            ...(Number.isFinite(Number(override.yaw)) ? { yaw: Number(override.yaw) } : {})
        };

        if (Object.keys(normalizedOverride).length > 0) {
            accumulator[String(fixtureId)] = normalizedOverride;
        }

        return accumulator;
    }, {});
}

export const PLANNER_SURFACE_ROLE_OPTIONS = [
    { id: "primary-wall", label: "Mur principal", appliesTo: ["wall"] },
    { id: "feature-wall", label: "Mur accent", appliesTo: ["wall"] },
    { id: "backsplash", label: "Dosseret", appliesTo: ["wall"] },
    { id: "wet-zone", label: "Zone humide", appliesTo: ["wall"] },
    { id: "circulation", label: "Passage", appliesTo: ["door"] },
    { id: "focal-opening", label: "Ouverture cadrée", appliesTo: ["door", "window"] }
];

function normalizeScale(scale = {}) {
    return {
        pixelsPerFoot: Number(scale.pixelsPerFoot) || DEFAULT_PIXELS_PER_FOOT,
        gridSizePixels: Number(scale.gridSizePixels) || DEFAULT_GRID_SIZE
    };
}

function normalizeRoomMeta(roomMeta = {}) {
    const widthFeet = Number(roomMeta.widthFeet);
    const depthFeet = Number(roomMeta.depthFeet);
    const heightFeet = Number(roomMeta.heightFeet);

    return {
        widthFeet: Number.isFinite(widthFeet) && widthFeet > 0 ? widthFeet : null,
        depthFeet: Number.isFinite(depthFeet) && depthFeet > 0 ? depthFeet : null,
        heightFeet: Number.isFinite(heightFeet) && heightFeet > 0 ? heightFeet : null
    };
}

export function parseRoomDimensionsInput(rawValue) {
    if (typeof rawValue !== "string") {
        return null;
    }

    const normalizedValue = rawValue
        .trim()
        .toLowerCase()
        .replace(/,/g, ".")
        .replace(/[×*]/g, "x")
        .replace(/\s+/g, "");

    if (!normalizedValue) {
        return null;
    }

    const parts = normalizedValue
        .split("x")
        .map((part) => Number(part))
        .filter((part) => Number.isFinite(part) && part > 0);

    if (parts.length < 2 || parts.length > 3) {
        return null;
    }

    const [widthFeet, depthFeet, heightFeet = null] = parts;

    return {
        widthFeet,
        depthFeet,
        heightFeet
    };
}

function normalizeFootprintPoint(point = {}) {
    return {
        x: Number(point.x),
        y: Number(point.y)
    };
}

function calculateFootprintSegmentLengthFeet(pointA, pointB) {
    return Number(Math.hypot(pointB.x - pointA.x, pointB.y - pointA.y).toFixed(2));
}

export function buildFootprintRoomPlan(footprintDefinition, options = {}) {
    const rawPoints = Array.isArray(footprintDefinition)
        ? footprintDefinition
        : Array.isArray(footprintDefinition?.points)
            ? footprintDefinition.points
            : [];
    const normalizedPoints = rawPoints
        .map((point) => normalizeFootprintPoint(point))
        .filter((point) => Number.isFinite(point.x) && Number.isFinite(point.y));

    if (normalizedPoints.length < 3) {
        return {
            ok: false,
            reason: "invalid-footprint"
        };
    }

    const minX = Math.min(...normalizedPoints.map((point) => point.x));
    const maxX = Math.max(...normalizedPoints.map((point) => point.x));
    const minY = Math.min(...normalizedPoints.map((point) => point.y));
    const maxY = Math.max(...normalizedPoints.map((point) => point.y));
    const widthFeet = Number((maxX - minX).toFixed(2));
    const depthFeet = Number((maxY - minY).toFixed(2));

    if (!(widthFeet > 0) || !(depthFeet > 0)) {
        return {
            ok: false,
            reason: "invalid-footprint"
        };
    }

    const heightCandidate = Array.isArray(footprintDefinition)
        ? Number(options.heightFeet)
        : Number(footprintDefinition?.heightFeet ?? options.heightFeet);
    const pixelsPerFoot = Number(options.pixelsPerFoot) || DEFAULT_PIXELS_PER_FOOT;
    const gridSizePixels = Number(options.gridSizePixels) || DEFAULT_GRID_SIZE;
    const canvasWidth = Number(options.canvasWidth) || 800;
    const canvasHeight = Number(options.canvasHeight) || 600;
    const marginPixels = Number(options.marginPixels) || DEFAULT_ROOM_MARGIN_PIXELS;
    const roomWidthPixels = widthFeet * pixelsPerFoot;
    const roomDepthPixels = depthFeet * pixelsPerFoot;
    const availableWidth = canvasWidth - (marginPixels * 2);
    const availableHeight = canvasHeight - (marginPixels * 2);

    if (roomWidthPixels > availableWidth || roomDepthPixels > availableHeight) {
        return {
            ok: false,
            reason: "room-too-large",
            maxWidthFeet: Math.floor(availableWidth / pixelsPerFoot),
            maxDepthFeet: Math.floor(availableHeight / pixelsPerFoot)
        };
    }

    const offsetX = Math.round((canvasWidth - roomWidthPixels) / 2);
    const offsetY = Math.round((canvasHeight - roomDepthPixels) / 2);
    const walls = normalizedPoints.map((point, index) => {
        const nextPoint = normalizedPoints[(index + 1) % normalizedPoints.length];

        return {
            id: index + 1,
            type: "wall",
            x1: offsetX + Math.round((point.x - minX) * pixelsPerFoot),
            y1: offsetY + Math.round((point.y - minY) * pixelsPerFoot),
            x2: offsetX + Math.round((nextPoint.x - minX) * pixelsPerFoot),
            y2: offsetY + Math.round((nextPoint.y - minY) * pixelsPerFoot),
            lengthFeet: calculateFootprintSegmentLengthFeet(point, nextPoint)
        };
    });

    return {
        ok: true,
        dimensions: {
            widthFeet,
            depthFeet,
            heightFeet: Number.isFinite(heightCandidate) && heightCandidate > 0 ? heightCandidate : null
        },
        plan: normalizePlanState({
            scale: {
                pixelsPerFoot,
                gridSizePixels
            },
            walls,
            doors: [],
            windows: [],
            roomMeta: {
                widthFeet,
                depthFeet,
                heightFeet: Number.isFinite(heightCandidate) && heightCandidate > 0 ? heightCandidate : null
            },
            elementSemantics: {},
            cameras: []
        })
    };
}

export function buildRectangularRoomPlan(roomDimensions, options = {}) {
    const parsedDimensions = roomDimensions?.widthFeet && roomDimensions?.depthFeet
        ? roomDimensions
        : parseRoomDimensionsInput(roomDimensions);

    if (!parsedDimensions) {
        return {
            ok: false,
            reason: "invalid-dimensions"
        };
    }

    const pixelsPerFoot = Number(options.pixelsPerFoot) || DEFAULT_PIXELS_PER_FOOT;
    const gridSizePixels = Number(options.gridSizePixels) || DEFAULT_GRID_SIZE;
    const canvasWidth = Number(options.canvasWidth) || 800;
    const canvasHeight = Number(options.canvasHeight) || 600;
    const marginPixels = Number(options.marginPixels) || DEFAULT_ROOM_MARGIN_PIXELS;
    const roomWidthPixels = parsedDimensions.widthFeet * pixelsPerFoot;
    const roomDepthPixels = parsedDimensions.depthFeet * pixelsPerFoot;
    const availableWidth = canvasWidth - (marginPixels * 2);
    const availableHeight = canvasHeight - (marginPixels * 2);

    if (roomWidthPixels > availableWidth || roomDepthPixels > availableHeight) {
        return {
            ok: false,
            reason: "room-too-large",
            maxWidthFeet: Math.floor(availableWidth / pixelsPerFoot),
            maxDepthFeet: Math.floor(availableHeight / pixelsPerFoot)
        };
    }

    const startX = Math.round((canvasWidth - roomWidthPixels) / 2);
    const startY = Math.round((canvasHeight - roomDepthPixels) / 2);
    const endX = startX + roomWidthPixels;
    const endY = startY + roomDepthPixels;

    return {
        ok: true,
        dimensions: parsedDimensions,
        plan: normalizePlanState({
            scale: {
                pixelsPerFoot,
                gridSizePixels
            },
            walls: [
                { id: 1, type: "wall", x1: startX, y1: startY, x2: endX, y2: startY, lengthFeet: parsedDimensions.widthFeet },
                { id: 2, type: "wall", x1: endX, y1: startY, x2: endX, y2: endY, lengthFeet: parsedDimensions.depthFeet },
                { id: 3, type: "wall", x1: endX, y1: endY, x2: startX, y2: endY, lengthFeet: parsedDimensions.widthFeet },
                { id: 4, type: "wall", x1: startX, y1: endY, x2: startX, y2: startY, lengthFeet: parsedDimensions.depthFeet }
            ],
            doors: [],
            windows: [],
            roomMeta: parsedDimensions,
            elementSemantics: {},
            cameras: []
        })
    };
}

function normalizeSegment(segment = {}, fallbackType = "wall") {
    const normalizedSegment = {
        id: Number(segment.id) || 0,
        type: segment.type || fallbackType,
        x1: Number(segment.x1) || 0,
        y1: Number(segment.y1) || 0,
        x2: Number(segment.x2) || 0,
        y2: Number(segment.y2) || 0,
        lengthFeet: Number(segment.lengthFeet) || 0
    };

    if ((segment.type || fallbackType) === "door") {
        normalizedSegment.hingeSide = segment.hingeSide === "right" ? "right" : "left";
        normalizedSegment.swingDirection = segment.swingDirection === "outward" ? "outward" : "inward";
    };

    return normalizedSegment;
}

function normalizeSegmentCollection(items, type) {
    return Array.isArray(items) ? items.map((item) => normalizeSegment(item, type)) : [];
}

function normalizeCamera(camera = {}, index = 0) {
    return {
        id: Number(camera.id) || (index + 1),
        label: String(camera.label || `Vue ${index + 1}`),
        x: Number(camera.x) || 0,
        y: Number(camera.y) || 0,
        lookAtX: Number(camera.lookAtX) || Number(camera.x) || 0,
        lookAtY: Number(camera.lookAtY) || Number(camera.y) || 0
    };
}

function normalizeElementSemantics(elementSemantics = {}) {
    return Object.entries(elementSemantics).reduce((accumulator, [key, value]) => {
        if (!value || typeof value !== "object") {
            return accumulator;
        }

        accumulator[key] = {
            roleId: String(value.roleId || ""),
            note: String(value.note || "")
        };

        return accumulator;
    }, {});
}

function pointsEqual(pointA, pointB) {
    return pointA.x === pointB.x && pointA.y === pointB.y;
}

function buildOrderedWallLoop(walls = []) {
    if (!Array.isArray(walls) || walls.length < 3) {
        return null;
    }

    const remainingSegments = walls.map((wall) => ({
        wall,
        start: { x: wall.x1, y: wall.y1 },
        end: { x: wall.x2, y: wall.y2 }
    }));
    const orderedSegments = [remainingSegments.shift()];

    while (remainingSegments.length > 0) {
        const lastSegment = orderedSegments[orderedSegments.length - 1];
        const nextIndex = remainingSegments.findIndex((candidate) => (
            pointsEqual(candidate.start, lastSegment.end) || pointsEqual(candidate.end, lastSegment.end)
        ));

        if (nextIndex === -1) {
            return null;
        }

        const nextSegment = remainingSegments.splice(nextIndex, 1)[0];

        if (pointsEqual(nextSegment.end, lastSegment.end)) {
            orderedSegments.push({
                ...nextSegment,
                start: nextSegment.end,
                end: nextSegment.start
            });
        } else {
            orderedSegments.push(nextSegment);
        }
    }

    if (!pointsEqual(orderedSegments[0].start, orderedSegments[orderedSegments.length - 1].end)) {
        return null;
    }

    return orderedSegments;
}

function computePolygonAreaSqFt(points, pixelsPerFoot) {
    if (!Array.isArray(points) || points.length < 4) {
        return 0;
    }

    const twiceArea = points.slice(0, -1).reduce((total, point, index) => {
        const nextPoint = points[index + 1];
        return total + ((point.x * nextPoint.y) - (nextPoint.x * point.y));
    }, 0);

    return (Math.abs(twiceArea) / 2) / (pixelsPerFoot ** 2);
}

function getSegmentLengthFeet(segment, pixelsPerFoot) {
    if (Number(segment.lengthFeet) > 0) {
        return Number(segment.lengthFeet);
    }

    return Math.hypot(segment.x2 - segment.x1, segment.y2 - segment.y1) / pixelsPerFoot;
}

function distanceToSegment(point, segment) {
    const segmentLengthSquared = ((segment.x2 - segment.x1) ** 2) + ((segment.y2 - segment.y1) ** 2);

    if (segmentLengthSquared === 0) {
        return Math.hypot(point.x - segment.x1, point.y - segment.y1);
    }

    const projection = Math.max(
        0,
        Math.min(
            1,
            (((point.x - segment.x1) * (segment.x2 - segment.x1)) + ((point.y - segment.y1) * (segment.y2 - segment.y1))) / segmentLengthSquared
        )
    );

    const projectedX = segment.x1 + projection * (segment.x2 - segment.x1);
    const projectedY = segment.y1 + projection * (segment.y2 - segment.y1);

    return Math.hypot(point.x - projectedX, point.y - projectedY);
}

function formatFeetLabel(value) {
    return Number(value.toFixed(1)).toString().replace(/\.0$/, "");
}

function classifyOpeningWallLabel(segment, bounds) {
    const deltaX = Math.abs(segment.end.x - segment.start.x);
    const deltaY = Math.abs(segment.end.y - segment.start.y);
    const tolerance = 1;

    if (deltaX >= deltaY) {
        if (Math.abs(segment.start.y - bounds.minY) <= tolerance && Math.abs(segment.end.y - bounds.minY) <= tolerance) {
            return "top wall";
        }

        if (Math.abs(segment.start.y - bounds.maxY) <= tolerance && Math.abs(segment.end.y - bounds.maxY) <= tolerance) {
            return "bottom wall";
        }

        return `horizontal wall ${segment.index + 1}`;
    }

    if (Math.abs(segment.start.x - bounds.minX) <= tolerance && Math.abs(segment.end.x - bounds.minX) <= tolerance) {
        return "left wall";
    }

    if (Math.abs(segment.start.x - bounds.maxX) <= tolerance && Math.abs(segment.end.x - bounds.maxX) <= tolerance) {
        return "right wall";
    }

    return `vertical wall ${segment.index + 1}`;
}

function classifyOpeningPlacement(segment, centerPoint) {
    const deltaX = Math.abs(segment.end.x - segment.start.x);
    const deltaY = Math.abs(segment.end.y - segment.start.y);

    if (deltaX >= deltaY) {
        const minX = Math.min(segment.start.x, segment.end.x);
        const ratio = deltaX === 0 ? 0.5 : (centerPoint.x - minX) / deltaX;

        if (ratio <= 1 / 3) {
            return "left third";
        }

        if (ratio >= 2 / 3) {
            return "right third";
        }

        return "middle third";
    }

    const minY = Math.min(segment.start.y, segment.end.y);
    const ratio = deltaY === 0 ? 0.5 : (centerPoint.y - minY) / deltaY;

    if (ratio <= 1 / 3) {
        return "upper third";
    }

    if (ratio >= 2 / 3) {
        return "lower third";
    }

    return "middle third";
}

function sumSegmentLengths(segments, pixelsPerFoot) {
    return (segments || []).reduce((total, segment) => total + getSegmentLengthFeet(segment, pixelsPerFoot), 0);
}

function getBoundingAreaSqFt(plan, pixelsPerFoot) {
    const segments = [
        ...(plan.walls || []),
        ...(plan.doors || []),
        ...(plan.windows || [])
    ];

    if (segments.length === 0) {
        return 0;
    }

    const points = segments.flatMap((segment) => ([
        { x: segment.x1, y: segment.y1 },
        { x: segment.x2, y: segment.y2 }
    ]));
    const xValues = points.map((point) => point.x);
    const yValues = points.map((point) => point.y);
    const widthFeet = Math.max(((Math.max(...xValues) - Math.min(...xValues)) / pixelsPerFoot), 0);
    const depthFeet = Math.max(((Math.max(...yValues) - Math.min(...yValues)) / pixelsPerFoot), 0);

    return widthFeet * depthFeet;
}

export function getPlannerElementKey(type, id) {
    return `${type}:${id}`;
}

export function getSurfaceRoleMeta(roleId) {
    return PLANNER_SURFACE_ROLE_OPTIONS.find((option) => option.id === roleId) || null;
}

export function getPlannerRoomHeightFeet(plan = {}, fallbackHeightFeet = DEFAULT_ROOM_HEIGHT_FEET) {
    const explicitHeight = Number(plan?.roomMeta?.heightFeet);
    return Number.isFinite(explicitHeight) && explicitHeight > 0 ? explicitHeight : fallbackHeightFeet;
}

export function getClosedRoomFootprint(plan = {}) {
    const orderedLoop = buildOrderedWallLoop(plan?.walls || []);

    if (!orderedLoop || orderedLoop.length < 3) {
        return [];
    }

    return orderedLoop.map((segment) => ({ x: segment.start.x, y: segment.start.y }));
}

export function buildPlannerOpeningLayoutSummary(plan = {}) {
    const orderedLoop = buildOrderedWallLoop(plan?.walls || []);
    const openings = [
        ...(Array.isArray(plan?.doors) ? plan.doors.map((opening) => ({ ...opening, type: "door" })) : []),
        ...(Array.isArray(plan?.windows) ? plan.windows.map((opening) => ({ ...opening, type: "window" })) : [])
    ];

    if (!orderedLoop || orderedLoop.length < 3 || openings.length === 0) {
        return "";
    }

    const orderedSegments = orderedLoop.map((segment, index) => ({
        index,
        start: segment.start,
        end: segment.end,
        x1: segment.start.x,
        y1: segment.start.y,
        x2: segment.end.x,
        y2: segment.end.y
    }));
    const footprint = orderedSegments.map((segment) => segment.start);
    const bounds = {
        minX: Math.min(...footprint.map((point) => point.x)),
        maxX: Math.max(...footprint.map((point) => point.x)),
        minY: Math.min(...footprint.map((point) => point.y)),
        maxY: Math.max(...footprint.map((point) => point.y))
    };
    const pixelsPerFoot = plan?.scale?.pixelsPerFoot || DEFAULT_PIXELS_PER_FOOT;
    const openingDescriptions = openings.map((opening, openingIndex) => {
        const matchingSegment = orderedSegments.find((segment) => {
            const startDistance = distanceToSegment({ x: opening.x1, y: opening.y1 }, segment);
            const endDistance = distanceToSegment({ x: opening.x2, y: opening.y2 }, segment);

            return startDistance <= 4 && endDistance <= 4;
        });

        if (!matchingSegment) {
            return null;
        }

        const centerPoint = {
            x: (opening.x1 + opening.x2) / 2,
            y: (opening.y1 + opening.y2) / 2
        };
        const openingLengthFeet = getSegmentLengthFeet(opening, pixelsPerFoot);

        return `${opening.type} ${openingIndex + 1} on the ${classifyOpeningWallLabel(matchingSegment, bounds)}, in the ${classifyOpeningPlacement(matchingSegment, centerPoint)}, spanning about ${formatFeetLabel(openingLengthFeet)} ft`;
    }).filter(Boolean);

    if (openingDescriptions.length === 0) {
        return "";
    }

    return `Opening layout: ${openingDescriptions.join("; ")}. Keep every opening on the referenced wall and side exactly as drawn. Do not mirror left/right placement.`;
}

export function buildPlannerInsights(plan = {}) {
    const pixelsPerFoot = plan?.scale?.pixelsPerFoot || DEFAULT_PIXELS_PER_FOOT;
    const wallCount = Array.isArray(plan?.walls) ? plan.walls.length : 0;
    const doorCount = Array.isArray(plan?.doors) ? plan.doors.length : 0;
    const windowCount = Array.isArray(plan?.windows) ? plan.windows.length : 0;
    const openingCount = doorCount + windowCount;
    const cameraCount = Array.isArray(plan?.cameras) ? plan.cameras.length : 0;
    const elementSemantics = plan?.elementSemantics || {};
    const surfaceAssignments = Object.values(elementSemantics).reduce((accumulator, entry) => {
        if (!entry?.roleId) {
            return accumulator;
        }

        accumulator[entry.roleId] = (accumulator[entry.roleId] || 0) + 1;
        return accumulator;
    }, {});
    const taggedSurfaceCount = Object.values(surfaceAssignments).reduce((total, value) => total + value, 0);
    const orderedLoop = buildOrderedWallLoop(plan?.walls || []);
    const isClosed = Boolean(orderedLoop && orderedLoop.length === wallCount && wallCount >= 3);
    const enclosedAreaSqFt = isClosed
        ? computePolygonAreaSqFt([...orderedLoop.map((segment) => segment.start), orderedLoop[0].start], pixelsPerFoot)
        : 0;
    const floorAreaSqFt = Math.round(isClosed && enclosedAreaSqFt > 0 ? enclosedAreaSqFt : getBoundingAreaSqFt(plan, pixelsPerFoot));
    const wallLinearFeet = Math.round(sumSegmentLengths(plan?.walls || [], pixelsPerFoot) * 10) / 10;
    const backsplashLinearFeet = Math.round(sumTaggedLengths(plan?.walls || [], elementSemantics, "wall", "backsplash", pixelsPerFoot) * 10) / 10;
    const wetZoneLinearFeet = Math.round(sumTaggedLengths(plan?.walls || [], elementSemantics, "wall", "wet-zone", pixelsPerFoot) * 10) / 10;
    const featureWallLinearFeet = Math.round(sumTaggedLengths(plan?.walls || [], elementSemantics, "wall", "feature-wall", pixelsPerFoot) * 10) / 10;
    let completenessScore = 0;

    completenessScore += Math.min(wallCount, 4) * 8;
    completenessScore += isClosed ? 20 : 0;
    completenessScore += openingCount > 0 ? 10 : 0;
    completenessScore += taggedSurfaceCount > 0 ? 16 : 0;
    completenessScore += cameraCount > 0 ? 16 : 0;
    completenessScore += floorAreaSqFt > 0 ? 10 : 0;
    completenessScore += featureWallLinearFeet > 0 || backsplashLinearFeet > 0 || wetZoneLinearFeet > 0 ? 10 : 0;
    completenessScore = Math.min(100, completenessScore);

    const warnings = [];

    if (wallCount === 0) {
        warnings.push({ id: "missing-shell", severity: "high" });
    } else if (!isClosed) {
        warnings.push({ id: "open-shell", severity: "medium" });
    }

    if (openingCount === 0) {
        warnings.push({ id: "missing-openings", severity: "low" });
    }

    if (taggedSurfaceCount === 0) {
        warnings.push({ id: "missing-surfaces", severity: "medium" });
    }

    if (cameraCount === 0) {
        warnings.push({ id: "missing-cameras", severity: "low" });
    }

    return {
        completenessScore,
        isClosed,
        wallCount,
        doorCount,
        windowCount,
        openingCount,
        cameraCount,
        taggedSurfaceCount,
        surfaceAssignments,
        quantities: {
            floorAreaSqFt,
            wallLinearFeet,
            backsplashLinearFeet,
            wetZoneLinearFeet,
            featureWallLinearFeet
        },
        warnings
    };
}

function sumTaggedLengths(segments, elementSemantics, type, roleId, pixelsPerFoot) {
    return (segments || []).reduce((total, segment) => {
        const semanticEntry = elementSemantics[getPlannerElementKey(type, segment.id)];
        return semanticEntry?.roleId === roleId
            ? total + getSegmentLengthFeet(segment, pixelsPerFoot)
            : total;
    }, 0);
}

export function normalizePlanState(plan = {}) {
    const normalizedPlan = {
        scale: normalizeScale(plan.scale),
        walls: normalizeSegmentCollection(plan.walls, "wall"),
        doors: normalizeSegmentCollection(plan.doors, "door"),
        windows: normalizeSegmentCollection(plan.windows, "window"),
        roomMeta: normalizeRoomMeta(plan.roomMeta),
        elementSemantics: normalizeElementSemantics(plan.elementSemantics),
        cameras: Array.isArray(plan.cameras) ? plan.cameras.map((camera, index) => normalizeCamera(camera, index)) : [],
        planner3DVisualMode: normalizePlannerVisualMode(plan.planner3DVisualMode),
        planner3DSnapshot: normalizePlanner3DSnapshot(plan.planner3DSnapshot),
        multiViewSnapshots: plan.multiViewSnapshots && typeof plan.multiViewSnapshots === "object" ? plan.multiViewSnapshots : null,
        additionalPlacementFixtures: normalizeAdditionalPlacementFixtures(plan.additionalPlacementFixtures),
        manualPlacementOverrides: normalizeManualPlacementOverrides(plan.manualPlacementOverrides),
        hiddenPlacementFixtureIds: Array.isArray(plan.hiddenPlacementFixtureIds) ? plan.hiddenPlacementFixtureIds.filter((id) => typeof id === "string" && id) : [],
        lockedPlacementFixtureIds: Array.isArray(plan.lockedPlacementFixtureIds) ? plan.lockedPlacementFixtureIds.filter((id) => typeof id === "string" && id) : []
    };

    return {
        ...normalizedPlan,
        insights: buildPlannerInsights(normalizedPlan)
    };
}