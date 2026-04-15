import { buildPlannerSceneLayout } from "./PlannerRoomScene3D.jsx";
import {
    buildPlannerFixturePack,
    optimizePlannerAdditionalFixtures
} from "./plannerLayoutIntelligence.js";
import { getPlannerElementKey, normalizePlanState } from "./plannerModel.js";

const SIDE_MATCH_TOLERANCE = 6;

const DEMO_PRESET_SEEDS = {
    "bath-demo": {
        visualMode: "presentation",
        packIds: ["bath-core", "bath-wet-zone"],
        openings: [
            {
                type: "door",
                side: "bottom",
                startRatio: 0.76,
                endRatio: 0.94,
                hingeSide: "right",
                swingDirection: "inward",
                roleId: "circulation"
            },
            {
                type: "window",
                side: "top",
                startRatio: 0.56,
                endRatio: 0.86,
                roleId: "focal-opening"
            }
        ],
        wallSemantics: [
            { side: "top", roleId: "primary-wall" },
            { side: "right", roleId: "wet-zone" }
        ],
        cameras: [
            {
                labelFr: "Vue salle de bain",
                labelEn: "Bathroom view",
                xRatio: 0.18,
                yRatio: 0.82,
                lookAtXRatio: 0.56,
                lookAtYRatio: 0.46
            }
        ],
        feedbackFr: "Démo salle de bain chargée avec ouvertures et vue sauvegardée. Ajoute tes objets manuellement.",
        feedbackEn: "Bathroom demo loaded with openings and a saved viewpoint. Add your objects manually."
    },
    "kitchen-demo": {
        visualMode: "presentation",
        packIds: ["kitchen-core", "kitchen-social"],
        openings: [
            {
                type: "door",
                side: "bottom",
                startRatio: 0.74,
                endRatio: 0.92,
                hingeSide: "right",
                swingDirection: "inward",
                roleId: "circulation"
            },
            {
                type: "window",
                side: "top",
                startRatio: 0.36,
                endRatio: 0.72,
                roleId: "focal-opening"
            }
        ],
        wallSemantics: [
            { side: "top", roleId: "backsplash" },
            { side: "right", roleId: "primary-wall" }
        ],
        cameras: [
            {
                labelFr: "Vue cuisine",
                labelEn: "Kitchen view",
                xRatio: 0.16,
                yRatio: 0.84,
                lookAtXRatio: 0.58,
                lookAtYRatio: 0.46
            }
        ],
        feedbackFr: "Démo cuisine chargée avec ouvertures et vue sauvegardée. Ajoute tes objets manuellement.",
        feedbackEn: "Kitchen demo loaded with openings and a saved viewpoint. Add your objects manually."
    }
};

function clampNumber(value, min, max) {
    return Math.min(Math.max(value, min), max);
}

function getSegmentLengthFeet(segment = {}) {
    const explicitLength = Number(segment.lengthFeet);

    if (Number.isFinite(explicitLength) && explicitLength > 0) {
        return explicitLength;
    }

    return Math.hypot((segment.x2 || 0) - (segment.x1 || 0), (segment.y2 || 0) - (segment.y1 || 0)) / 20;
}

function buildPlanBounds(walls = []) {
    const points = walls.flatMap((wall) => ([
        { x: Number(wall.x1) || 0, y: Number(wall.y1) || 0 },
        { x: Number(wall.x2) || 0, y: Number(wall.y2) || 0 }
    ]));

    if (!points.length) {
        return {
            minX: 0,
            maxX: 0,
            minY: 0,
            maxY: 0,
            width: 0,
            depth: 0
        };
    }

    const xValues = points.map((point) => point.x);
    const yValues = points.map((point) => point.y);
    const minX = Math.min(...xValues);
    const maxX = Math.max(...xValues);
    const minY = Math.min(...yValues);
    const maxY = Math.max(...yValues);

    return {
        minX,
        maxX,
        minY,
        maxY,
        width: maxX - minX,
        depth: maxY - minY
    };
}

function isHorizontalWall(wall = {}) {
    return Math.abs((wall.y2 || 0) - (wall.y1 || 0)) <= Math.abs((wall.x2 || 0) - (wall.x1 || 0));
}

function findBoundaryWall(walls = [], side = "top") {
    const bounds = buildPlanBounds(walls);
    const candidates = walls.filter((wall) => {
        if (side === "top") {
            return isHorizontalWall(wall)
                && Math.abs((wall.y1 || 0) - bounds.minY) <= SIDE_MATCH_TOLERANCE
                && Math.abs((wall.y2 || 0) - bounds.minY) <= SIDE_MATCH_TOLERANCE;
        }

        if (side === "bottom") {
            return isHorizontalWall(wall)
                && Math.abs((wall.y1 || 0) - bounds.maxY) <= SIDE_MATCH_TOLERANCE
                && Math.abs((wall.y2 || 0) - bounds.maxY) <= SIDE_MATCH_TOLERANCE;
        }

        if (side === "left") {
            return !isHorizontalWall(wall)
                && Math.abs((wall.x1 || 0) - bounds.minX) <= SIDE_MATCH_TOLERANCE
                && Math.abs((wall.x2 || 0) - bounds.minX) <= SIDE_MATCH_TOLERANCE;
        }

        if (side === "right") {
            return !isHorizontalWall(wall)
                && Math.abs((wall.x1 || 0) - bounds.maxX) <= SIDE_MATCH_TOLERANCE
                && Math.abs((wall.x2 || 0) - bounds.maxX) <= SIDE_MATCH_TOLERANCE;
        }

        return false;
    });

    return candidates.sort((wallA, wallB) => getSegmentLengthFeet(wallB) - getSegmentLengthFeet(wallA))[0] || null;
}

function buildOpeningFromWall(wall, openingSpec, openingId) {
    if (!wall) {
        return null;
    }

    const startRatio = clampNumber(Number(openingSpec.startRatio) || 0.1, 0.04, 0.9);
    const endRatio = clampNumber(Number(openingSpec.endRatio) || 0.3, startRatio + 0.06, 0.96);
    const wallLengthFeet = getSegmentLengthFeet(wall);

    return {
        id: openingId,
        type: openingSpec.type,
        x1: Math.round((wall.x1 || 0) + (((wall.x2 || 0) - (wall.x1 || 0)) * startRatio)),
        y1: Math.round((wall.y1 || 0) + (((wall.y2 || 0) - (wall.y1 || 0)) * startRatio)),
        x2: Math.round((wall.x1 || 0) + (((wall.x2 || 0) - (wall.x1 || 0)) * endRatio)),
        y2: Math.round((wall.y1 || 0) + (((wall.y2 || 0) - (wall.y1 || 0)) * endRatio)),
        lengthFeet: Number((wallLengthFeet * Math.abs(endRatio - startRatio)).toFixed(2)),
        hingeSide: openingSpec.type === "door" ? (openingSpec.hingeSide || "left") : undefined,
        swingDirection: openingSpec.type === "door" ? (openingSpec.swingDirection || "inward") : undefined,
        roleId: openingSpec.roleId || ""
    };
}

function buildPlanCamera(bounds, cameraSpec, index, language = "fr") {
    return {
        id: index + 1,
        label: language === "en" ? cameraSpec.labelEn : cameraSpec.labelFr,
        x: Math.round(bounds.minX + (bounds.width * cameraSpec.xRatio)),
        y: Math.round(bounds.minY + (bounds.depth * cameraSpec.yRatio)),
        lookAtX: Math.round(bounds.minX + (bounds.width * cameraSpec.lookAtXRatio)),
        lookAtY: Math.round(bounds.minY + (bounds.depth * cameraSpec.lookAtYRatio))
    };
}

function buildSeededSemantics(baseSemantics, walls, openings, seed) {
    const nextSemantics = { ...(baseSemantics || {}) };

    (seed.wallSemantics || []).forEach((semanticSpec) => {
        const wall = findBoundaryWall(walls, semanticSpec.side);

        if (!wall) {
            return;
        }

        const semanticKey = getPlannerElementKey("wall", wall.id);
        nextSemantics[semanticKey] = {
            ...(nextSemantics[semanticKey] || {}),
            roleId: semanticSpec.roleId
        };
    });

    openings.forEach((opening) => {
        if (!opening.roleId) {
            return;
        }

        const semanticKey = getPlannerElementKey(opening.type, opening.id);
        nextSemantics[semanticKey] = {
            ...(nextSemantics[semanticKey] || {}),
            roleId: opening.roleId
        };
    });

    return nextSemantics;
}

function buildSeededFixtures(seed, plan, roomKind, language) {
    let nextFixtureNumber = 1;
    let additionalFixtures = [];
    let sceneLayout = buildPlannerSceneLayout(plan, null, { additionalFixtures });

    (seed.packIds || []).forEach((packId) => {
        const packResult = buildPlannerFixturePack({
            packId,
            sceneLayout,
            roomKind,
            language,
            startingFixtureNumber: nextFixtureNumber,
            existingFixtures: sceneLayout?.fixtures || []
        });

        if (!packResult.fixtures.length) {
            return;
        }

        additionalFixtures = [...additionalFixtures, ...packResult.fixtures];
        nextFixtureNumber = packResult.nextFixtureNumber;
        sceneLayout = buildPlannerSceneLayout(plan, null, { additionalFixtures });
    });

    return {
        fixtures: optimizePlannerAdditionalFixtures({
            fixtures: additionalFixtures,
            sceneLayout: buildPlannerSceneLayout(plan, null, { additionalFixtures })
        }),
        nextFixtureNumber
    };
}

export function isPlannerStarterDemoPreset(preset = null) {
    return Boolean(preset?.seedProfileId && DEMO_PRESET_SEEDS[preset.seedProfileId]);
}

export function buildPlannerStarterPresetSeed({ preset = null, basePlan = {}, roomKind = "kitchen", language = "fr" } = {}) {
    if (!isPlannerStarterDemoPreset(preset)) {
        return null;
    }

    const seed = DEMO_PRESET_SEEDS[preset.seedProfileId];
    const normalizedPlan = normalizePlanState(basePlan);
    const maxExistingId = Math.max(
        0,
        ...(normalizedPlan.walls || []).map((segment) => Number(segment.id) || 0),
        ...(normalizedPlan.doors || []).map((segment) => Number(segment.id) || 0),
        ...(normalizedPlan.windows || []).map((segment) => Number(segment.id) || 0)
    );
    let nextOpeningId = maxExistingId + 1;

    const seededOpenings = (seed.openings || [])
        .map((openingSpec) => buildOpeningFromWall(findBoundaryWall(normalizedPlan.walls, openingSpec.side), openingSpec, nextOpeningId++))
        .filter(Boolean);

    const bounds = buildPlanBounds(normalizedPlan.walls);
    const seededPlan = normalizePlanState({
        ...normalizedPlan,
        doors: [...normalizedPlan.doors, ...seededOpenings.filter((opening) => opening.type === "door")],
        windows: [...normalizedPlan.windows, ...seededOpenings.filter((opening) => opening.type === "window")],
        elementSemantics: buildSeededSemantics(normalizedPlan.elementSemantics, normalizedPlan.walls, seededOpenings, seed),
        cameras: (seed.cameras || []).map((cameraSpec, index) => buildPlanCamera(bounds, cameraSpec, index, language)),
        planner3DVisualMode: seed.visualMode
    });
    const seededFixtureState = buildSeededFixtures(seed, seededPlan, roomKind, language);

    return {
        plan: seededPlan,
        additionalPlacementFixtures: seededFixtureState.fixtures,
        nextFixtureNumber: seededFixtureState.nextFixtureNumber,
        planner3DVisualMode: seed.visualMode,
        feedback: language === "en" ? seed.feedbackEn : seed.feedbackFr
    };
}