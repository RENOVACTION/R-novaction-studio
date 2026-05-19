import { memo, useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { getClosedRoomFootprint, getPlannerRoomHeightFeet } from "./plannerModel.js";
import { getPlannerWallCutawayState } from "./plannerEnvelopeVisibility.js";
import { getPlannerVisualModeConfig } from "./plannerVisualMode.js";

const PLANNER_DAYLIGHT_SCENE = Object.freeze({
    background: 0xf6f1e8,
    fog: 0xf3ede4,
    wallThickness: 0.18,
    frameDepth: 0.24,
    baseboardHeight: 0.32,
    baseboardDepth: 0.06
});

function normalizeSceneText(value = "") {
    return String(value || "")
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase();
}

function normalizeRoomKind(photoGuidance = {}) {
    const directRoomKind = normalizeSceneText(photoGuidance?.roomKind || "");
    const structuredRoomKind = normalizeSceneText(photoGuidance?.structuredAnalysis?.roomType || "");
    const combinedNarrative = normalizeSceneText([
        photoGuidance?.analysis,
        photoGuidance?.note,
        photoGuidance?.structuredAnalysis?.summary,
        photoGuidance?.structuredAnalysis?.visibleProgram,
        photoGuidance?.structuredAnalysis?.cameraViewpoint
    ].filter(Boolean).join(" "));

    if (directRoomKind.includes("bathroom") || directRoomKind.includes("salle de bain")) {
        return "bathroom";
    }

    if (structuredRoomKind.includes("bathroom") || structuredRoomKind.includes("salle de bain")) {
        return "bathroom";
    }

    if (directRoomKind.includes("kitchen") || directRoomKind.includes("cuisine") || directRoomKind.includes("kitchenette") || directRoomKind.includes("cuisinette")) {
        return "kitchen";
    }

    if (structuredRoomKind.includes("kitchen") || structuredRoomKind.includes("cuisine") || structuredRoomKind.includes("kitchenette") || structuredRoomKind.includes("cuisinette")) {
        return "kitchen";
    }

    const entries = [
        ...(Array.isArray(photoGuidance?.materialBoard) ? photoGuidance.materialBoard : []),
        ...(Array.isArray(photoGuidance?.analyzedMaterialBoard) ? photoGuidance.analyzedMaterialBoard : [])
    ];
    const labels = entries.map((entry) => normalizeSceneText(entry?.categoryName || entry?.label || ""));

    if (labels.some((label) => /lavabo|douche|bain|toilette|toilet|meuble lavabo/.test(label))) {
        return "bathroom";
    }

    if (/lavabo|douche|bain|baignoire|toilette|toilet|wc|meuble lavabo|vasque|salle de bain/.test(combinedNarrative)) {
        return "bathroom";
    }

    if (/armoire|cabinet|comptoir|evier|cuisine|kitchen|cuisinette|kitchenette/.test(combinedNarrative)) {
        return "kitchen";
    }

    return "kitchen";
}

function hasGuidanceCategory(photoGuidance = {}, labels = []) {
    const targetLabels = labels.map((label) => normalizeSceneText(label)).filter(Boolean);
    const entries = [
        ...(Array.isArray(photoGuidance?.materialBoard) ? photoGuidance.materialBoard : []),
        ...(Array.isArray(photoGuidance?.analyzedMaterialBoard) ? photoGuidance.analyzedMaterialBoard : [])
    ];

    return entries.some((entry) => targetLabels.includes(normalizeSceneText(entry?.categoryName || entry?.label || "")));
}

function buildSceneDescriptor(photoGuidance = {}) {
    const roomKind = normalizeRoomKind(photoGuidance);

    /* Automatic fixture placement is disabled — the user adds objects manually
       via the prompt field or layout packs. Only roomKind is preserved so that
       wall semantics and camera defaults stay correct. */
    return {
        roomKind,
        hasBaseCabinets: false,
        hasUpperCabinets: false,
        hasCountertops: false,
        hasSink: false,
        hasFaucet: false,
        hasBacksplash: false,
        hasIsland: false,
        hasTable: false,
        hasVanity: false,
        hasShower: false,
        hasBath: false,
        hasToilet: false
    };
}

function getGuidanceEntries(photoGuidance = {}) {
    return [
        ...(Array.isArray(photoGuidance?.materialBoard) ? photoGuidance.materialBoard : []),
        ...(Array.isArray(photoGuidance?.analyzedMaterialBoard) ? photoGuidance.analyzedMaterialBoard : [])
    ];
}

function extractLinearFeetCandidates(text) {
    const source = String(text || "").replace(/,/g, ".");

    if (!source.trim()) {
        return [];
    }

    const matches = Array.from(source.matchAll(/(\d+(?:\.\d+)?)\s*(?:linear\s*)?(?:feet|foot|ft|pi(?:eds?)?|pi\s*lin(?:eaire|eaires)?|pi\s*lin\.?)/gi));
    return matches
        .map((match) => Number(match[1]))
        .filter((value) => Number.isFinite(value) && value > 0);
}

function resolveLinearRunLengthFeet(photoGuidance = {}, categoryLabels = []) {
    const normalizedLabels = categoryLabels.map((label) => normalizeSceneText(label)).filter(Boolean);
    const matchingEntries = getGuidanceEntries(photoGuidance).filter((entry) => normalizedLabels.includes(normalizeSceneText(entry?.categoryName || entry?.label || "")));

    const entryCandidates = matchingEntries.flatMap((entry) => extractLinearFeetCandidates([
        entry?.value,
        entry?.details,
        entry?.notes
    ].filter(Boolean).join(" ")));

    if (entryCandidates.length > 0) {
        return entryCandidates[0];
    }

    const combinedText = [
        photoGuidance?.analysis,
        photoGuidance?.note,
        ...matchingEntries.map((entry) => [entry?.value, entry?.details, entry?.notes].filter(Boolean).join(" "))
    ].filter(Boolean).join(" ");
    const fallbackCandidates = extractLinearFeetCandidates(combinedText);
    return fallbackCandidates.length > 0 ? fallbackCandidates[0] : null;
}

function getStructuredPlacements(photoGuidance = {}) {
    if (!photoGuidance?.structuredAnalysis || typeof photoGuidance.structuredAnalysis !== "object") {
        return {};
    }

    return photoGuidance.structuredAnalysis?.spatialLayout?.placements && typeof photoGuidance.structuredAnalysis.spatialLayout.placements === "object"
        ? photoGuidance.structuredAnalysis.spatialLayout.placements
        : {};
}

function resolveStructuredPlacement(photoGuidance = {}, labels = []) {
    const placements = getStructuredPlacements(photoGuidance);

    return labels.reduce((match, label) => {
        if (match || !label) {
            return match;
        }

        if (placements[label]) {
            return placements[label];
        }

        const normalizedLabel = normalizeSceneText(label);
        const matchingKey = Object.keys(placements).find((key) => normalizeSceneText(key) === normalizedLabel);
        return matchingKey ? placements[matchingKey] : null;
    }, null);
}

function resolveCabinetModules(photoGuidance = {}) {
    const cabinetPlacement = resolveStructuredPlacement(photoGuidance, ["Armoires"]);

    if (!Array.isArray(cabinetPlacement?.cabinetModules)) {
        return [];
    }

    return cabinetPlacement.cabinetModules.filter((module) => module && typeof module === "object");
}

function getPhotoNarrative(photoGuidance = {}) {
    const placements = getStructuredPlacements(photoGuidance);
    const placementNotes = Object.values(placements)
        .map((placement) => placement?.note)
        .filter(Boolean);

    return [
        photoGuidance?.analysis,
        photoGuidance?.note,
        photoGuidance?.structuredAnalysis?.summary,
        photoGuidance?.structuredAnalysis?.visibleProgram,
        photoGuidance?.structuredAnalysis?.cameraViewpoint,
        ...placementNotes
    ].filter(Boolean).join(" ");
}

function inferSceneRelation(value = "") {
    const normalizedValue = normalizeSceneText(value);

    if (!normalizedValue) {
        return "unknown";
    }

    if (/(face|facing|opposite|oppose|opposee|oppos[eé]|mur du fond|back wall|back-wall|fond)/.test(normalizedValue)) {
        return "facing-entry";
    }

    if (/(gauche|left)/.test(normalizedValue)) {
        return "left-of-entry";
    }

    if (/(droite|right)/.test(normalizedValue)) {
        return "right-of-entry";
    }

    if (/(entree|entry|door|porte|avant|front wall|front-wall)/.test(normalizedValue)) {
        return "entry-wall";
    }

    if (/(centre|center|milieu)/.test(normalizedValue)) {
        return "center";
    }

    return "unknown";
}

function inferSceneAlignment(value = "") {
    const normalizedValue = normalizeSceneText(value);

    if (!normalizedValue) {
        return "unknown";
    }

    if (/(gauche|left|alignement gauche|a gauche)/.test(normalizedValue)) {
        return "left";
    }

    if (/(droite|right|alignement droite|a droite)/.test(normalizedValue)) {
        return "right";
    }

    if (/(centre|center|milieu)/.test(normalizedValue)) {
        return "center";
    }

    return "unknown";
}

function resolveKnownValue(...values) {
    return values.find((value) => {
        const normalizedValue = normalizeSceneText(value || "");
        return normalizedValue && normalizedValue !== "unknown";
    }) || "";
}

function resolveNumericValue(...values) {
    return values.find((value) => Number.isFinite(Number(value)) && Number(value) > 0) || null;
}

function buildPhotoViewContext({ photoGuidance = {}, walls = [], wallCandidates = [], centroid = null, entryWall = null, primaryWall = null }) {
    const viewpointNarrative = [
        photoGuidance?.structuredAnalysis?.cameraViewpoint,
        photoGuidance?.structuredAnalysis?.visibleProgram
    ].filter(Boolean).join(" ");
    const combinedNarrative = getPhotoNarrative(photoGuidance);
    const focalWallRelation = inferSceneRelation(viewpointNarrative) !== "unknown"
        ? inferSceneRelation(viewpointNarrative)
        : inferSceneRelation(combinedNarrative);
    const focalAlignment = inferSceneAlignment(viewpointNarrative) !== "unknown"
        ? inferSceneAlignment(viewpointNarrative)
        : inferSceneAlignment(combinedNarrative);

    return {
        narrative: normalizeSceneText(combinedNarrative),
        focalWallRelation,
        focalAlignment,
        focalWall: resolveWallByRelation({ relation: focalWallRelation, walls, wallCandidates, centroid, entryWall }) || primaryWall || wallCandidates[0] || walls[0] || null
    };
}

function resolveBathShowerCombo(photoGuidance = {}, viewContext = {}) {
    const bathPlacement = resolveStructuredPlacement(photoGuidance, ["Bain", "Bath"]);
    const showerPlacement = resolveStructuredPlacement(photoGuidance, ["Douche", "Shower"]);
    const combinedNarrative = normalizeSceneText([
        getPhotoNarrative(photoGuidance),
        bathPlacement?.note,
        showerPlacement?.note
    ].filter(Boolean).join(" "));
    const mentionsBath = Boolean(bathPlacement) || /(bain|baignoire|bath|tub)/.test(combinedNarrative);
    const mentionsShower = Boolean(showerPlacement) || /(douche|shower)/.test(combinedNarrative);
    const mentionsCombo = /(bain douche|bain-douche|baignoire douche|tub shower|tub-shower|bathtub shower|bath shower|shower bath|alcove tub)/.test(combinedNarrative);
    const hasGlassEnclosure = /(vitre|vitree|vitreee|verre|glass|panel|panneau|paroi|porte coulissante|sliding)/.test(combinedNarrative);
    const hasStandaloneShowerCue = /(walk.?in|italienne|base acrylique|base ceramique|base de douche|receveur|douche autonome|cabine|stall|neo.?angle|coin douche|douche d.?angle|sans bain)/.test(combinedNarrative);
    const sharedRelation = normalizeSceneText(bathPlacement?.wallRelation || "") && normalizeSceneText(bathPlacement?.wallRelation || "") === normalizeSceneText(showerPlacement?.wallRelation || "");
    const sharedAlignment = normalizeSceneText(bathPlacement?.alignment || "") && normalizeSceneText(bathPlacement?.alignment || "") === normalizeSceneText(showerPlacement?.alignment || "");
    const shouldCombine = mentionsBath && mentionsShower && !hasStandaloneShowerCue;

    if (!shouldCombine) {
        return {
            isCombined: false,
            bathPlacement,
            showerPlacement,
            hasGlassEnclosure: false
        };
    }

    return {
        isCombined: true,
        bathPlacement,
        showerPlacement,
        hasGlassEnclosure,
        wallRelation: resolveKnownValue(bathPlacement?.wallRelation, showerPlacement?.wallRelation, viewContext.focalWallRelation) || "unknown",
        alignment: resolveKnownValue(bathPlacement?.alignment, showerPlacement?.alignment, viewContext.focalAlignment) || "center",
        widthFeet: resolveNumericValue(bathPlacement?.widthFeet, bathPlacement?.runLengthFeet, showerPlacement?.widthFeet, showerPlacement?.runLengthFeet, resolveLinearRunLengthFeet(photoGuidance, ["Bain", "Douche"])) || 5,
        depthFeet: resolveNumericValue(showerPlacement?.depthFeet, bathPlacement?.depthFeet) || 2.6
    };
}

function applyPlacementOverridesToFixtures(fixtures = [], placementOverrides = {}) {
    return fixtures.map((fixture) => {
        const override = placementOverrides?.[fixture.id];

        if (!override || typeof override !== "object") {
            return fixture;
        }

        return {
            ...fixture,
            width: Number.isFinite(Number(override.width)) ? Math.max(0.25, Number(override.width)) : fixture.width,
            depth: Number.isFinite(Number(override.depth)) ? Math.max(0.25, Number(override.depth)) : fixture.depth,
            height: Number.isFinite(Number(override.height)) ? Math.max(0.2, Number(override.height)) : fixture.height,
            center: {
                x: Number.isFinite(Number(override.x)) ? Number(override.x) : fixture.center.x,
                z: Number.isFinite(Number(override.z)) ? Number(override.z) : fixture.center.z
            },
            yaw: Number.isFinite(Number(override.yaw)) ? Number(override.yaw) : fixture.yaw,
            baseY: Number.isFinite(Number(override.baseY)) ? Math.max(0, Number(override.baseY)) : fixture.baseY,
            styleVariant: override.styleVariant || fixture.styleVariant || "standard",
            materialVariant: override.materialVariant || fixture.materialVariant,
            fixtureColor: override.fixtureColor || fixture.fixtureColor || null
        };
    });
}

function normalizePlacementConfig(placementConfig = {}) {
    if (!placementConfig || typeof placementConfig !== "object" || Array.isArray(placementConfig)) {
        return {
            overrides: {},
            additionalFixtures: []
        };
    }

    if (Object.prototype.hasOwnProperty.call(placementConfig, "overrides") || Object.prototype.hasOwnProperty.call(placementConfig, "additionalFixtures")) {
        return {
            overrides: placementConfig.overrides && typeof placementConfig.overrides === "object" ? placementConfig.overrides : {},
            additionalFixtures: Array.isArray(placementConfig.additionalFixtures) ? placementConfig.additionalFixtures : []
        };
    }

    return {
        overrides: placementConfig,
        additionalFixtures: []
    };
}

function distanceToSegment2D(point, segment) {
    const dx = segment.end.x - segment.start.x;
    const dy = segment.end.y - segment.start.y;
    const lengthSquared = (dx * dx) + (dy * dy);

    if (lengthSquared === 0) {
        return Math.hypot(point.x - segment.start.x, point.y - segment.start.y);
    }

    const projection = Math.max(0, Math.min(1, (((point.x - segment.start.x) * dx) + ((point.y - segment.start.y) * dy)) / lengthSquared));
    const projectedX = segment.start.x + (dx * projection);
    const projectedY = segment.start.y + (dy * projection);
    return Math.hypot(point.x - projectedX, point.y - projectedY);
}

function projectionRatio(point, segment) {
    const dx = segment.end.x - segment.start.x;
    const dy = segment.end.y - segment.start.y;
    const lengthSquared = (dx * dx) + (dy * dy);

    if (lengthSquared === 0) {
        return 0;
    }

    return (((point.x - segment.start.x) * dx) + ((point.y - segment.start.y) * dy)) / lengthSquared;
}

function clampNumber(value, min, max) {
    return Math.min(max, Math.max(min, value));
}

function buildPolygonCentroid(points = []) {
    if (!Array.isArray(points) || points.length < 3) {
        return null;
    }

    let signedArea = 0;
    let centroidX = 0;
    let centroidZ = 0;

    for (let index = 0; index < points.length; index += 1) {
        const point = points[index];
        const nextPoint = points[(index + 1) % points.length];
        const cross = (point.x * nextPoint.z) - (nextPoint.x * point.z);

        signedArea += cross;
        centroidX += (point.x + nextPoint.x) * cross;
        centroidZ += (point.z + nextPoint.z) * cross;
    }

    if (Math.abs(signedArea) < 0.000001) {
        const totals = points.reduce((accumulator, point) => ({
            x: accumulator.x + point.x,
            z: accumulator.z + point.z
        }), { x: 0, z: 0 });

        return {
            x: totals.x / points.length,
            z: totals.z / points.length
        };
    }

    return {
        x: centroidX / (3 * signedArea),
        z: centroidZ / (3 * signedArea)
    };
}

function normalizeVector2D(vector) {
    const length = Math.hypot(vector?.x || 0, vector?.z || 0);

    if (length < 0.00001) {
        return null;
    }

    return {
        x: vector.x / length,
        z: vector.z / length
    };
}

function dotVector2D(vectorA, vectorB) {
    if (!vectorA || !vectorB) {
        return 0;
    }

    return (vectorA.x * vectorB.x) + (vectorA.z * vectorB.z);
}

function resolveEntryWall(walls, wallOpenings) {
    const doorOpenings = wallOpenings.filter((opening) => opening.kind === "door");

    if (!doorOpenings.length) {
        return null;
    }

    const openingCoverageByWall = walls.reduce((accumulator, wall) => {
        accumulator[wall.index] = doorOpenings
            .filter((opening) => opening.wallIndex === wall.index)
            .reduce((total, opening) => total + (opening.length / Math.max(wall.length, 1)), 0);
        return accumulator;
    }, {});

    return walls
        .map((wall) => ({
            ...wall,
            doorCoverage: openingCoverageByWall[wall.index] || 0
        }))
        .sort((wallA, wallB) => wallB.doorCoverage - wallA.doorCoverage)[0] || null;
}

function resolveWallByRelation({ relation = "", walls = [], wallCandidates = [], centroid = null, entryWall = null }) {
    const normalizedRelation = normalizeSceneText(relation);

    if (!normalizedRelation || normalizedRelation === "unknown") {
        return null;
    }

    if ((normalizedRelation === "entry-wall" || normalizedRelation === "front-wall") && entryWall) {
        return entryWall;
    }

    if (!entryWall || !centroid) {
        return null;
    }

    const entryMidpoint = {
        x: (entryWall.start.x + entryWall.end.x) / 2,
        z: (entryWall.start.z + entryWall.end.z) / 2
    };
    const entryDirection = normalizeVector2D({
        x: entryMidpoint.x - centroid.x,
        z: entryMidpoint.z - centroid.z
    });
    const leftDirection = entryWall.tangent ? { x: -entryWall.tangent.x, z: -entryWall.tangent.z } : { x: 0, z: 0 };
    const rightDirection = entryWall.tangent || { x: 0, z: 0 };

    const scoredWalls = wallCandidates
        .filter((wall) => wall.index !== entryWall.index)
        .map((wall) => {
            const midpoint = {
                x: (wall.start.x + wall.end.x) / 2,
                z: (wall.start.z + wall.end.z) / 2
            };
            const midpointDirection = normalizeVector2D({
                x: midpoint.x - centroid.x,
                z: midpoint.z - centroid.z
            });
            const facingScore = -dotVector2D(entryDirection, midpointDirection);
            const leftScore = dotVector2D(leftDirection, midpointDirection);
            const rightScore = dotVector2D(rightDirection, midpointDirection);
            const parallelScore = Math.abs(dotVector2D(entryWall.tangent, wall.tangent));

            let relationScore = 0;

            if (normalizedRelation === "facing-entry" || normalizedRelation === "back-wall") {
                relationScore = (facingScore * 100) + (parallelScore * 20);
            } else if (normalizedRelation === "left-of-entry") {
                relationScore = (leftScore * 100) + ((1 - parallelScore) * 20);
            } else if (normalizedRelation === "right-of-entry") {
                relationScore = (rightScore * 100) + ((1 - parallelScore) * 20);
            } else if (normalizedRelation === "center") {
                relationScore = 0;
            }

            return {
                ...wall,
                relationScore
            };
        })
        .sort((wallA, wallB) => wallB.relationScore - wallA.relationScore);

    return scoredWalls[0] || null;
}

function resolveKitchenPrimaryWall({ walls, wallCandidates, wallOpenings, centroid }) {
    const entryWall = resolveEntryWall(walls, wallOpenings);

    if (!entryWall || !centroid) {
        return wallCandidates[0] || walls[0] || null;
    }

    const entryMidpoint = {
        x: (entryWall.start.x + entryWall.end.x) / 2,
        z: (entryWall.start.z + entryWall.end.z) / 2
    };
    const entryDirection = normalizeVector2D({
        x: entryMidpoint.x - centroid.x,
        z: entryMidpoint.z - centroid.z
    });

    const oppositeWall = wallCandidates
        .filter((wall) => wall.index !== entryWall.index)
        .map((wall) => {
            const midpoint = {
                x: (wall.start.x + wall.end.x) / 2,
                z: (wall.start.z + wall.end.z) / 2
            };
            const midpointDirection = normalizeVector2D({
                x: midpoint.x - centroid.x,
                z: midpoint.z - centroid.z
            });
            const oppositeScore = -dotVector2D(entryDirection, midpointDirection);
            const parallelScore = Math.abs(dotVector2D(entryWall.tangent, wall.tangent));
            const lengthScore = Math.min(wall.length / Math.max(entryWall.length, 0.001), 1.25);

            return {
                ...wall,
                kitchenPlacementScore: (oppositeScore * 100) + (parallelScore * 28) + (lengthScore * 6)
            };
        })
        .sort((wallA, wallB) => wallB.kitchenPlacementScore - wallA.kitchenPlacementScore)[0];

    return oppositeWall || wallCandidates[0] || walls[0] || null;
}

export function buildPlannerSceneLayout(plan = {}, photoGuidance = null, placementConfig = {}) {
    const normalizedPlacementConfig = normalizePlacementConfig(placementConfig);
    const placementOverrides = normalizedPlacementConfig.overrides;
    const additionalFixtures = normalizedPlacementConfig.additionalFixtures;
    const basementWindowMode = Boolean(placementConfig?.basementWindowMode);
    const basementWindowIds = placementConfig?.basementWindowIds instanceof Set
        ? placementConfig.basementWindowIds
        : null;
    const footprint = getClosedRoomFootprint(plan);

    /* DIAGNOSTIC — exposes the raw walls and computed footprint so we can
       see exactly what shape the floor is being built from. Inspect via
       `window.__plannerFloorDebug` in DevTools. */
    if (typeof window !== "undefined") {
        window.__plannerFloorDebug = {
            walls: Array.isArray(plan?.walls) ? plan.walls.map((w) => ({ x1: w.x1, y1: w.y1, x2: w.x2, y2: w.y2 })) : [],
            footprint,
            footprintLength: footprint.length,
            timestamp: Date.now()
        };
    }

    if (footprint.length < 3) {
        return null;
    }

    const pixelsPerFoot = plan?.scale?.pixelsPerFoot || 20;
    const heightFeet = getPlannerRoomHeightFeet(plan, 8);
    const xValues = footprint.map((point) => point.x);
    const yValues = footprint.map((point) => point.y);
    const centerX = (Math.min(...xValues) + Math.max(...xValues)) / 2;
    const centerY = (Math.min(...yValues) + Math.max(...yValues)) / 2;
    const worldPoints = footprint.map((point) => ({
        x: (point.x - centerX) / pixelsPerFoot,
            z: (point.y - centerY) / pixelsPerFoot
    }));
    const centroid = buildPolygonCentroid(worldPoints);
    const walls = worldPoints.map((start, index) => {
        const next = worldPoints[(index + 1) % worldPoints.length];
        const dx = next.x - start.x;
        const dz = next.z - start.z;
        const length = Math.hypot(dx, dz);
        const tangent = length > 0.0001 ? { x: dx / length, z: dz / length } : { x: 1, z: 0 };
        const midpoint = { x: (start.x + next.x) / 2, z: (start.z + next.z) / 2 };
        const normalA = { x: -tangent.z, z: tangent.x };
        const normalB = { x: tangent.z, z: -tangent.x };
        const sampleA = { x: midpoint.x + (normalA.x * 0.6), z: midpoint.z + (normalA.z * 0.6) };
        const sampleB = { x: midpoint.x + (normalB.x * 0.6), z: midpoint.z + (normalB.z * 0.6) };
        const inwardNormal = centroid
            ? (((sampleA.x - centroid.x) ** 2) + ((sampleA.z - centroid.z) ** 2)
                <= ((sampleB.x - centroid.x) ** 2) + ((sampleB.z - centroid.z) ** 2)
                ? normalA
                : normalB)
            : (((midpoint.x + (normalA.x * 0.6)) ** 2) + ((midpoint.z + (normalA.z * 0.6)) ** 2)
                <= ((midpoint.x + (normalB.x * 0.6)) ** 2) + ((midpoint.z + (normalB.z * 0.6)) ** 2)
                ? normalA
                : normalB);

        return {
            index,
            start,
            end: next,
            length,
            tangent,
            inwardNormal,
            angle: Math.atan2(dz, dx)
        };
    });
    const orderedSegments2D = footprint.map((start, index) => ({
        start,
        end: footprint[(index + 1) % footprint.length]
    }));

    /* ─── Interior partition walls (PIXEL + WORLD space) ─────────
     * Hoisted before wallOpenings so doors/windows drawn ON
     * interior walls in the 2D plan also extrude in 3D. Each
     * interior wall keeps its pixel-space endpoints so the
     * opening-matcher below can snap to them. */
    const interiorWallsDetected = (() => {
        const out = [];
        const rawWalls = Array.isArray(plan?.walls) ? plan.walls : [];
        if (rawWalls.length === 0 || footprint.length < 3) return out;
        const pointInsidePolygon = (px, py) => {
            let inside = false;
            for (let i = 0, j = footprint.length - 1; i < footprint.length; j = i, i += 1) {
                const xi = footprint[i].x, yi = footprint[i].y;
                const xj = footprint[j].x, yj = footprint[j].y;
                const intersect = ((yi > py) !== (yj > py))
                    && (px < ((xj - xi) * (py - yi)) / ((yj - yi) || 1e-9) + xi);
                if (intersect) inside = !inside;
            }
            return inside;
        };
        const perimeterSegments = footprint.map((p, idx) => ({
            start: { x: p.x, y: p.y },
            end: footprint[(idx + 1) % footprint.length]
        }));
        const distToPerimeter = (px, py) => {
            let best = Infinity;
            for (let i = 0; i < perimeterSegments.length; i += 1) {
                const d = distanceToSegment2D({ x: px, y: py }, perimeterSegments[i]);
                if (d < best) best = d;
            }
            return best;
        };
        const PERIMETER_TOL_PX = Math.max(6, pixelsPerFoot * 0.35);
        const INSIDE_MIN_PX = Math.max(8, pixelsPerFoot * 0.4);
        const seen = new Set();
        rawWalls.forEach((wall) => {
            const x1 = Number(wall?.x1), y1 = Number(wall?.y1);
            const x2 = Number(wall?.x2), y2 = Number(wall?.y2);
            if (![x1, y1, x2, y2].every(Number.isFinite)) return;
            const lenPx = Math.hypot(x2 - x1, y2 - y1);
            if (lenPx < pixelsPerFoot * 0.5) return;
            const mx = (x1 + x2) / 2, my = (y1 + y2) / 2;
            const samples = [0.25, 0.5, 0.75].map((t) => ({
                x: x1 + (x2 - x1) * t, y: y1 + (y2 - y1) * t
            }));
            if (!samples.every((s) => pointInsidePolygon(s.x, s.y))) return;
            if (distToPerimeter(mx, my) < PERIMETER_TOL_PX) return;
            if (distToPerimeter(mx, my) < INSIDE_MIN_PX) {
                const aDeep = distToPerimeter(x1, y1) > INSIDE_MIN_PX;
                const bDeep = distToPerimeter(x2, y2) > INSIDE_MIN_PX;
                if (!aDeep && !bDeep) return;
            }
            const key = [x1, y1, x2, y2].map((n) => Math.round(n)).sort((a, b) => a - b).join(",");
            if (seen.has(key)) return;
            seen.add(key);
            const sw = { x: (x1 - centerX) / pixelsPerFoot, z: (y1 - centerY) / pixelsPerFoot };
            const ew = { x: (x2 - centerX) / pixelsPerFoot, z: (y2 - centerY) / pixelsPerFoot };
            const dxW = ew.x - sw.x, dzW = ew.z - sw.z;
            const lenW = Math.hypot(dxW, dzW);
            out.push({
                index: out.length,
                start: sw,
                end: ew,
                length: lenW,
                tangent: lenW > 0.0001 ? { x: dxW / lenW, z: dzW / lenW } : { x: 1, z: 0 },
                angle: Math.atan2(dzW, dxW),
                pxStart: { x: x1, y: y1 },
                pxEnd: { x: x2, y: y2 },
                rawId: wall?.id != null ? String(wall.id) : null
            });
        });
        return out;
    })();
    const interiorWalls = interiorWallsDetected;
    if (typeof window !== "undefined") {
        window.__plannerInteriorWalls = { count: interiorWalls.length };
    }

    /* Build a unified list of candidate segments for opening matching.
     * Perimeter segments come first (kind="perim"), interior walls
     * after (kind="interior"). The opening loop snaps each door /
     * window to the closest candidate within tolerance, so partition
     * doors that 2D shows are no longer dropped on the 3D view. */
    const interiorPxSegments = interiorWalls.map((iw) => ({
        kind: "interior",
        interiorIndex: iw.index,
        wall: iw,
        segment: { start: iw.pxStart, end: iw.pxEnd }
    }));
    const perimeterPxCandidates = orderedSegments2D.map((segment, index) => ({
        kind: "perim",
        perimIndex: index,
        segment
    }));
    const allOpeningCandidates = [...perimeterPxCandidates, ...interiorPxSegments];

    const wallOpenings = [
        ...(Array.isArray(plan?.doors) ? plan.doors.map((opening) => ({ ...opening, kind: "door" })) : []),
        ...(Array.isArray(plan?.windows) ? plan.windows.map((opening) => ({ ...opening, kind: "window" })) : [])
    ].flatMap((opening) => {
        const matchingCandidate = allOpeningCandidates.reduce((bestMatch, candidate) => {
            const startDistance = distanceToSegment2D({ x: opening.x1, y: opening.y1 }, candidate.segment);
            const endDistance = distanceToSegment2D({ x: opening.x2, y: opening.y2 }, candidate.segment);

            if (startDistance > 4 || endDistance > 4) {
                return bestMatch;
            }

            const score = startDistance + endDistance;

            if (!bestMatch || score < bestMatch.score) {
                return { ...candidate, score };
            }

            return bestMatch;
        }, null);

        if (!matchingCandidate) {
            return [];
        }

        const startRatio = clampNumber(projectionRatio({ x: opening.x1, y: opening.y1 }, matchingCandidate.segment), 0, 1);
        const endRatio = clampNumber(projectionRatio({ x: opening.x2, y: opening.y2 }, matchingCandidate.segment), 0, 1);
        const ratioMin = Math.min(startRatio, endRatio);
        const ratioMax = Math.max(startRatio, endRatio);
        const wall = matchingCandidate.kind === "interior"
            ? matchingCandidate.wall
            : walls[matchingCandidate.perimIndex];
        if (!wall) return [];
        const matchingSegment = { index: matchingCandidate.perimIndex != null ? matchingCandidate.perimIndex : -1 };
        const openingLength = Math.max((ratioMax - ratioMin) * wall.length, 0.6);
        const openingCenter = {
            x: wall.start.x + ((wall.end.x - wall.start.x) * ((ratioMin + ratioMax) / 2)),
            z: wall.start.z + ((wall.end.z - wall.start.z) * ((ratioMin + ratioMax) / 2))
        };

        const isWindow = opening.kind === "window";
        const isBasementWindow = isWindow && (
            (basementWindowIds && Number.isFinite(Number(opening.id)) && basementWindowIds.has(Number(opening.id)))
            || basementWindowMode
        );
        const basementHopper = isBasementWindow;
        const winHeight = basementHopper ? 1.5 : Math.min(heightFeet - 0.6, 3.2);
        const winBaseY = basementHopper
            ? Math.max(heightFeet - winHeight - 0.4, 4)
            : Math.min(3, Math.max(heightFeet - 4, 2.4));
        const finalOpeningLength = basementHopper ? Math.min(openingLength, 2.4) : openingLength;

        return [{
            kind: opening.kind,
            wallIndex: matchingCandidate.kind === "perim" ? matchingCandidate.perimIndex : -1,
            interiorWallIndex: matchingCandidate.kind === "interior" ? matchingCandidate.interiorIndex : -1,
            isInterior: matchingCandidate.kind === "interior",
            center: openingCenter,
            length: finalOpeningLength,
            baseY: opening.kind === "door" ? 0 : winBaseY,
            height: opening.kind === "door" ? Math.min(heightFeet - 0.2, 7) : winHeight
        }];
    });
    const openingCoverage = walls.map((wall) => wallOpenings.filter((opening) => !opening.isInterior && opening.wallIndex === wall.index).reduce((total, opening) => total + (opening.length / Math.max(wall.length, 1)), 0));
    const wallCandidates = walls.map((wall) => ({
        ...wall,
        score: (wall.length * 10) - (openingCoverage[wall.index] * 24)
    })).sort((wallA, wallB) => wallB.score - wallA.score);
    const descriptor = buildSceneDescriptor(photoGuidance || {});
    const fixtures = [];
    const fixtureCounts = {};
    const entryWall = resolveEntryWall(walls, wallOpenings);
    const kitchenPlacement = resolveStructuredPlacement(photoGuidance, ["Comptoirs", "Armoires"]);
    const vanityPlacement = resolveStructuredPlacement(photoGuidance, ["Meuble lavabo", "Comptoir lavabo", "Lavabo"]);
    const primaryWall = descriptor.roomKind === "kitchen"
        ? (resolveWallByRelation({ relation: kitchenPlacement?.wallRelation, walls, wallCandidates, centroid, entryWall }) || resolveKitchenPrimaryWall({ walls, wallCandidates, wallOpenings, centroid }))
        : (resolveWallByRelation({ relation: vanityPlacement?.wallRelation, walls, wallCandidates, centroid, entryWall }) || wallCandidates[0] || walls[0]);
    const photoViewContext = buildPhotoViewContext({ photoGuidance, walls, wallCandidates, centroid, entryWall, primaryWall });
    const photoFocalWall = photoViewContext.focalWall || primaryWall;
    const secondaryWall = photoFocalWall && photoFocalWall.index !== primaryWall?.index
        ? photoFocalWall
        : (wallCandidates.find((wall) => wall.index !== primaryWall?.index) || primaryWall);

    const pushFixture = (options) => {
        const baseKind = String(options.kind || "fixture");
        const nextCount = (fixtureCounts[baseKind] || 0) + 1;
        fixtureCounts[baseKind] = nextCount;

        fixtures.push({
            id: options.id || `${baseKind}-${nextCount}`,
            kind: baseKind,
            width: options.width,
            depth: options.depth,
            height: options.height,
            center: options.center,
            baseY: options.baseY || 0,
            yaw: options.yaw || 0,
            materialVariant: options.materialVariant || "default"
        });
    };

    const placeWallBox = (wall, options) => {
        if (!wall) {
            return;
        }

        const minimumInset = options.allowFullSpan ? 0.05 : 0.2;
        const safeInset = clampNumber(options.inset || 0.8, minimumInset, Math.max(minimumInset, wall.length * 0.22));
        const maxLength = Math.max(1, wall.length - (safeInset * 2));
        const length = clampNumber(options.length, 0.8, maxLength);
        let startRatio = safeInset / wall.length;

        if (options.align === "end") {
            startRatio = 1 - ((safeInset + length) / wall.length);
        } else if (options.align === "center") {
            startRatio = (1 - (length / wall.length)) / 2;
        }

        startRatio = clampNumber(startRatio, safeInset / wall.length, 1 - ((safeInset + length) / wall.length));
        const endRatio = startRatio + (length / wall.length);
        const startPoint = {
            x: wall.start.x + ((wall.end.x - wall.start.x) * startRatio),
            z: wall.start.z + ((wall.end.z - wall.start.z) * startRatio)
        };
        const endPoint = {
            x: wall.start.x + ((wall.end.x - wall.start.x) * endRatio),
            z: wall.start.z + ((wall.end.z - wall.start.z) * endRatio)
        };
        const wallOffset = Number(options.offsetFromWall) || 0;
        const center = {
            x: (startPoint.x + endPoint.x) / 2 + (wall.inwardNormal.x * (wallOffset + (options.depth / 2))),
            z: (startPoint.z + endPoint.z) / 2 + (wall.inwardNormal.z * (wallOffset + (options.depth / 2)))
        };

        pushFixture({
            id: options.fixtureId,
            kind: options.kind,
            width: length,
            depth: options.depth,
            height: options.height,
            center,
            baseY: options.baseY || 0,
            yaw: wall.angle,
            materialVariant: options.materialVariant || "default"
        });
    };

    const placeWallBoxByRatios = (wall, options) => {
        if (!wall) {
            return null;
        }

        const startRatio = clampNumber(options.startRatio, 0, 1);
        const endRatio = clampNumber(options.endRatio, startRatio, 1);
        const length = Math.max(0.2, wall.length * (endRatio - startRatio));
        const startPoint = {
            x: wall.start.x + ((wall.end.x - wall.start.x) * startRatio),
            z: wall.start.z + ((wall.end.z - wall.start.z) * startRatio)
        };
        const endPoint = {
            x: wall.start.x + ((wall.end.x - wall.start.x) * endRatio),
            z: wall.start.z + ((wall.end.z - wall.start.z) * endRatio)
        };
        const depth = options.depth || 1;
        const wallOffset = Number(options.offsetFromWall) || 0;
        const center = {
            x: (startPoint.x + endPoint.x) / 2 + (wall.inwardNormal.x * (wallOffset + (depth / 2))),
            z: (startPoint.z + endPoint.z) / 2 + (wall.inwardNormal.z * (wallOffset + (depth / 2)))
        };

        pushFixture({
            id: options.fixtureId,
            kind: options.kind,
            width: length,
            depth,
            height: options.height,
            center,
            baseY: options.baseY || 0,
            yaw: wall.angle,
            materialVariant: options.materialVariant || "default"
        });

        return {
            startRatio,
            endRatio,
            length,
            center
        };
    };

    const placeFreeBox = (options) => {
        pushFixture({
            id: options.fixtureId,
            kind: options.kind,
            width: options.width,
            depth: options.depth,
            height: options.height,
            center: options.center,
            baseY: options.baseY || 0,
            yaw: options.yaw || 0,
            materialVariant: options.materialVariant || "default"
        });
    };

    if (descriptor.roomKind === "kitchen") {
        const explicitCounterRunFeet = kitchenPlacement?.runLengthFeet || kitchenPlacement?.widthFeet || resolveLinearRunLengthFeet(photoGuidance, ["Comptoirs", "Armoires"]);
        const cabinetModules = resolveCabinetModules(photoGuidance);
        const hasCabinetModules = cabinetModules.length > 0;
        let activeCounterPlacement = null;

        if (descriptor.hasBaseCabinets) {
            const baseRunLength = explicitCounterRunFeet
                ? clampNumber(explicitCounterRunFeet, 2.4, primaryWall.length)
                : clampNumber(primaryWall.length - 1.6, 4, 10);
            const baseRunInset = explicitCounterRunFeet && explicitCounterRunFeet >= (primaryWall.length - 0.35) ? 0.05 : 0.8;
            const allowFullSpan = Boolean(explicitCounterRunFeet && explicitCounterRunFeet >= (primaryWall.length - 0.35));
            const kitchenAlign = kitchenPlacement?.alignment === "left"
                ? "start"
                : kitchenPlacement?.alignment === "right"
                    ? "end"
                    : "center";

            if (hasCabinetModules) {
                const totalModuleWidth = cabinetModules.reduce((total, module) => total + (module.widthFeet || 0), 0);
                const normalizedTotalWidth = clampNumber(totalModuleWidth || baseRunLength, 1.8, primaryWall.length);
                const spareWidth = Math.max(primaryWall.length - normalizedTotalWidth, 0);
                let startOffset = baseRunInset;

                if (kitchenAlign === "center") {
                    startOffset = spareWidth / 2;
                } else if (kitchenAlign === "end") {
                    startOffset = spareWidth - baseRunInset;
                }

                startOffset = clampNumber(startOffset, 0.05, Math.max(0.05, primaryWall.length - normalizedTotalWidth));
                let cursorFeet = startOffset;
                let countertopStartRatio = null;
                let countertopEndRatio = null;

                cabinetModules.forEach((module, moduleIndex) => {
                    const moduleType = module.type || "base";
                    const moduleWidth = clampNumber(module.widthFeet || (normalizedTotalWidth / cabinetModules.length), 0.9, primaryWall.length);
                    const startRatio = clampNumber(cursorFeet / primaryWall.length, 0, 1);
                    const endRatio = clampNumber((cursorFeet + moduleWidth) / primaryWall.length, startRatio, 1);
                    const isUpperModule = moduleType === "upper";
                    const isTallModule = moduleType === "tall";
                    const moduleDepth = module.depthFeet || (isUpperModule ? 1.1 : 2);
                    const moduleHeight = module.heightFeet || (isUpperModule ? 2.4 : isTallModule ? Math.min(heightFeet - 0.25, 7.1) : 2.9);
                    const moduleBaseY = isUpperModule ? 4.5 : 0;
                    const kind = isUpperModule ? "cabinetUpper" : "cabinet";

                    placeWallBoxByRatios(primaryWall, {
                        kind,
                        startRatio,
                        endRatio,
                        depth: moduleDepth,
                        height: moduleHeight,
                        baseY: moduleBaseY,
                        materialVariant: moduleType === "open-shelf" ? "bright" : "default"
                    });

                    if (!isUpperModule && moduleType !== "tall") {
                        countertopStartRatio = countertopStartRatio === null ? startRatio : Math.min(countertopStartRatio, startRatio);
                        countertopEndRatio = countertopEndRatio === null ? endRatio : Math.max(countertopEndRatio, endRatio);
                    }

                    cursorFeet += moduleWidth;

                    if (moduleType === "corner" && moduleIndex < cabinetModules.length - 1) {
                        cursorFeet += 0.05;
                    }
                });

                if (descriptor.hasCountertops && countertopStartRatio !== null && countertopEndRatio !== null) {
                    activeCounterPlacement = placeWallBoxByRatios(primaryWall, {
                        kind: "countertop",
                        startRatio: countertopStartRatio,
                        endRatio: countertopEndRatio,
                        depth: kitchenPlacement?.depthFeet || 2.06,
                        height: 0.16,
                        baseY: 2.9,
                        materialVariant: "bright"
                    });
                }

                if (descriptor.hasBacksplash && countertopStartRatio !== null && countertopEndRatio !== null) {
                    placeWallBoxByRatios(primaryWall, {
                        kind: "backsplash",
                        startRatio: countertopStartRatio,
                        endRatio: countertopEndRatio,
                        depth: 0.08,
                        height: 1.85,
                        baseY: 3.06,
                        materialVariant: "glass"
                    });
                }
            } else {
                placeWallBox(primaryWall, { kind: "cabinet", length: baseRunLength, depth: 2, height: 2.9, align: kitchenAlign, inset: baseRunInset, allowFullSpan });

                if (descriptor.hasCountertops) {
                    activeCounterPlacement = { align: kitchenAlign, inset: baseRunInset, length: baseRunLength };
                    placeWallBox(primaryWall, { kind: "countertop", length: baseRunLength, depth: 2.06, height: 0.16, baseY: 2.9, align: kitchenAlign, inset: baseRunInset, allowFullSpan, materialVariant: "bright" });
                }

                if (descriptor.hasBacksplash) {
                    placeWallBox(primaryWall, { kind: "backsplash", length: Math.max(3.2, baseRunLength - 0.3), depth: 0.08, height: 1.85, baseY: 3.06, align: kitchenAlign, inset: allowFullSpan ? 0.08 : 0.9, allowFullSpan, materialVariant: "glass" });
                }

                if (descriptor.hasUpperCabinets) {
                    placeWallBox(primaryWall, { kind: "cabinetUpper", length: Math.max(3, baseRunLength - 0.4), depth: 1.1, height: 2.4, baseY: 4.5, align: kitchenAlign, inset: allowFullSpan ? 0.1 : 0.95, allowFullSpan });
                }
            }
        }

        if (descriptor.hasSink) {
            if (activeCounterPlacement?.startRatio !== undefined && activeCounterPlacement?.endRatio !== undefined) {
                const sinkCenterRatio = (activeCounterPlacement.startRatio + activeCounterPlacement.endRatio) / 2;
                placeWallBoxByRatios(primaryWall, {
                    kind: "sink",
                    startRatio: clampNumber(sinkCenterRatio - (1 / primaryWall.length), activeCounterPlacement.startRatio, activeCounterPlacement.endRatio),
                    endRatio: clampNumber(sinkCenterRatio + (1 / primaryWall.length), activeCounterPlacement.startRatio, activeCounterPlacement.endRatio),
                    depth: 1.45,
                    height: 0.22,
                    baseY: 2.94,
                    materialVariant: "glass"
                });
            } else {
                placeWallBox(primaryWall, { kind: "sink", length: 2, depth: 1.45, height: 0.22, baseY: 2.94, align: "center", inset: Math.max(1.2, primaryWall.length * 0.24), materialVariant: "glass" });
            }
        }

        if (descriptor.hasFaucet) {
            if (activeCounterPlacement?.startRatio !== undefined && activeCounterPlacement?.endRatio !== undefined) {
                const faucetCenterRatio = (activeCounterPlacement.startRatio + activeCounterPlacement.endRatio) / 2;
                placeWallBoxByRatios(primaryWall, {
                    kind: "faucet",
                    startRatio: clampNumber(faucetCenterRatio - (0.15 / primaryWall.length), activeCounterPlacement.startRatio, activeCounterPlacement.endRatio),
                    endRatio: clampNumber(faucetCenterRatio + (0.15 / primaryWall.length), activeCounterPlacement.startRatio, activeCounterPlacement.endRatio),
                    depth: 0.22,
                    height: 0.8,
                    baseY: 3.02,
                    materialVariant: "metal"
                });
            } else {
                placeWallBox(primaryWall, { kind: "faucet", length: 0.3, depth: 0.22, height: 0.8, baseY: 3.02, align: "center", inset: Math.max(1.2, primaryWall.length * 0.24), materialVariant: "metal" });
            }
        }

        if (descriptor.hasIsland) {
            const midpoint = {
                x: (primaryWall.start.x + primaryWall.end.x) / 2 + (primaryWall.inwardNormal.x * 3),
                z: (primaryWall.start.z + primaryWall.end.z) / 2 + (primaryWall.inwardNormal.z * 3)
            };
            placeFreeBox({ kind: "island", width: clampNumber(primaryWall.length * 0.38, 3.6, 6), depth: 2.55, height: 2.94, center: midpoint, yaw: primaryWall.angle });
            placeFreeBox({ kind: "countertop", width: clampNumber(primaryWall.length * 0.42, 3.8, 6.4), depth: 2.72, height: 0.16, baseY: 2.94, center: midpoint, yaw: primaryWall.angle, materialVariant: "bright" });
        } else if (descriptor.hasTable) {
            const tablePlacement = resolveStructuredPlacement(photoGuidance, ["Table"]);
            const chairPlacement = resolveStructuredPlacement(photoGuidance, ["Chaises", "Chairs"]);
            const tableAnchorWall = resolveWallByRelation({ relation: tablePlacement?.wallRelation, walls, wallCandidates, centroid, entryWall }) || primaryWall;
            const tableDistance = tablePlacement?.wallRelation === "center"
                ? 0
                : 3.1;
            const midpoint = tablePlacement?.wallRelation === "center"
                ? { x: centroid?.x || 0, z: centroid?.z || 0 }
                : {
                    x: (tableAnchorWall.start.x + tableAnchorWall.end.x) / 2 + (tableAnchorWall.inwardNormal.x * tableDistance),
                    z: (tableAnchorWall.start.z + tableAnchorWall.end.z) / 2 + (tableAnchorWall.inwardNormal.z * tableDistance)
                };
            const tableWidth = clampNumber(tablePlacement?.widthFeet || 4.2, 2.2, 6.5);
            const tableDepth = clampNumber(tablePlacement?.depthFeet || 2.4, 1.8, 4.2);
            const tableYaw = tablePlacement?.wallRelation === "center" ? primaryWall.angle + (Math.PI / 2) : tableAnchorWall.angle + (Math.PI / 2);

            placeFreeBox({ kind: "table", width: tableWidth, depth: tableDepth, height: 0.14, baseY: 2.45, center: midpoint, yaw: tableYaw, materialVariant: "bright" });

            const chairCount = Math.max(0, Math.min(8, Math.round(chairPlacement?.count || 4)));
            const chairOffsets = [
                { x: 0, z: -((tableDepth / 2) + 0.5) },
                { x: 0, z: (tableDepth / 2) + 0.5 },
                { x: -((tableWidth / 2) + 0.45), z: 0 },
                { x: (tableWidth / 2) + 0.45, z: 0 },
                { x: -((tableWidth / 2) + 0.45), z: -((tableDepth / 2) * 0.75) },
                { x: ((tableWidth / 2) + 0.45), z: -((tableDepth / 2) * 0.75) },
                { x: -((tableWidth / 2) + 0.45), z: ((tableDepth / 2) * 0.75) },
                { x: ((tableWidth / 2) + 0.45), z: ((tableDepth / 2) * 0.75) }
            ];
            const tangent = { x: Math.cos(tableYaw), z: Math.sin(tableYaw) };
            const normal = { x: -Math.sin(tableYaw), z: Math.cos(tableYaw) };

            chairOffsets.slice(0, chairCount).forEach((offset, index) => {
                placeFreeBox({
                    kind: `chair-${index + 1}`,
                    width: 0.55,
                    depth: 0.55,
                    height: 1.7,
                    center: {
                        x: midpoint.x + (tangent.x * offset.x) + (normal.x * offset.z),
                        z: midpoint.z + (tangent.z * offset.x) + (normal.z * offset.z)
                    },
                    baseY: 0,
                    yaw: tableYaw,
                    materialVariant: index % 2 === 0 ? "default" : "bright"
                });
            });
        }
    } else {
        const bathShowerCombo = resolveBathShowerCombo(photoGuidance, photoViewContext);
        let comboWall = null;

        if (descriptor.hasVanity) {
            const vanityLength = clampNumber(vanityPlacement?.runLengthFeet || vanityPlacement?.widthFeet || (primaryWall.length - 1.8), 2.8, 6);
            const vanityAlign = vanityPlacement?.alignment === "left" ? "start" : vanityPlacement?.alignment === "right" ? "end" : "center";
            placeWallBox(primaryWall, { kind: "vanity", length: vanityLength, depth: vanityPlacement?.depthFeet || 1.9, height: 2.8, align: vanityAlign, inset: 0.8 });
            placeWallBox(primaryWall, { kind: "countertop", length: vanityLength, depth: vanityPlacement?.depthFeet ? vanityPlacement.depthFeet + 0.06 : 1.96, height: 0.16, baseY: 2.8, align: vanityAlign, inset: 0.8, materialVariant: "bright" });
            const mirrorPlacement = resolveStructuredPlacement(photoGuidance, ["Miroir"]);
            placeWallBox(primaryWall, { kind: "mirror", length: Math.max(2.1, (mirrorPlacement?.widthFeet || vanityLength) - 0.4), depth: 0.05, height: 2.35, baseY: 3.3, align: mirrorPlacement?.alignment === "left" ? "start" : mirrorPlacement?.alignment === "right" ? "end" : vanityAlign, inset: 0.95, materialVariant: "glass" });
        }

        if (descriptor.hasSink) {
            placeWallBox(primaryWall, { kind: "sink", length: 1.75, depth: 1.1, height: 0.22, baseY: 2.86, align: "center", inset: Math.max(1, primaryWall.length * 0.24), materialVariant: "glass" });
        }

        if (descriptor.hasFaucet) {
            placeWallBox(primaryWall, { kind: "faucet", length: 0.26, depth: 0.2, height: 0.72, baseY: 2.94, align: "center", inset: Math.max(1, primaryWall.length * 0.24), materialVariant: "metal" });
        }

        if (bathShowerCombo.isCombined) {
            comboWall = resolveWallByRelation({ relation: bathShowerCombo.wallRelation, walls, wallCandidates, centroid, entryWall }) || photoFocalWall || secondaryWall;
            const comboAlign = bathShowerCombo.alignment === "left"
                ? "start"
                : bathShowerCombo.alignment === "right"
                    ? "end"
                    : "center";
            const comboLength = clampNumber(bathShowerCombo.widthFeet, 4.2, Math.max(4.2, comboWall.length - 0.4));
            const comboDepth = clampNumber(bathShowerCombo.depthFeet, 2.35, 3.2);

            placeWallBox(comboWall, {
                kind: "bath",
                length: comboLength,
                depth: comboDepth,
                height: 2.15,
                align: comboAlign,
                inset: 0.45,
                materialVariant: "bright"
            });

            if (bathShowerCombo.hasGlassEnclosure) {
                placeWallBox(comboWall, {
                    kind: "shower",
                    length: clampNumber(comboLength * 0.72, 2.2, comboLength - 0.2),
                    depth: 0.08,
                    height: 4.85,
                    baseY: 2.15,
                    align: comboAlign,
                    inset: 0.52,
                    offsetFromWall: Math.max(comboDepth - 0.16, 0.1),
                    materialVariant: "glass"
                });
            }
        } else {
            if (descriptor.hasShower) {
                const showerPlacement = bathShowerCombo.showerPlacement || resolveStructuredPlacement(photoGuidance, ["Douche", "Shower"]);
                const showerWall = resolveWallByRelation({ relation: showerPlacement?.wallRelation, walls, wallCandidates, centroid, entryWall }) || photoFocalWall || secondaryWall;
                placeWallBox(showerWall, { kind: "shower", length: clampNumber(showerPlacement?.widthFeet || showerPlacement?.runLengthFeet || (showerWall.length * 0.34), 2.8, 4.2), depth: showerPlacement?.depthFeet || 3.1, height: 7, align: showerPlacement?.alignment === "left" ? "start" : showerPlacement?.alignment === "center" ? "center" : "end", inset: 0.45, materialVariant: "glass" });
            }

            if (descriptor.hasBath) {
                const bathPlacement = bathShowerCombo.bathPlacement || resolveStructuredPlacement(photoGuidance, ["Bain", "Bath"]);
                const bathWall = resolveWallByRelation({ relation: bathPlacement?.wallRelation, walls, wallCandidates, centroid, entryWall }) || photoFocalWall || secondaryWall;
                placeWallBox(bathWall, { kind: "bath", length: clampNumber(bathPlacement?.widthFeet || bathPlacement?.runLengthFeet || (bathWall.length * 0.5), 4.2, 5.8), depth: bathPlacement?.depthFeet || 2.55, height: 2.15, align: bathPlacement?.alignment === "right" ? "end" : bathPlacement?.alignment === "center" ? "center" : "start", inset: 0.55, materialVariant: "bright" });
            }
        }

        if (descriptor.hasToilet) {
            const toiletPlacement = resolveStructuredPlacement(photoGuidance, ["Toilettes", "Toilet"]);
            const toiletWall = resolveWallByRelation({ relation: toiletPlacement?.wallRelation, walls, wallCandidates, centroid, entryWall }) || secondaryWall;
            const toiletAlign = toiletPlacement?.alignment === "left"
                ? "start"
                : toiletPlacement?.alignment === "center"
                    ? "center"
                    : comboWall && toiletWall?.index === comboWall.index
                        ? "end"
                        : (descriptor.hasShower ? "center" : "end");
            placeWallBox(toiletWall, { kind: "toilet", length: clampNumber(toiletPlacement?.widthFeet || 1.5, 1.1, 2.4), depth: toiletPlacement?.depthFeet || 2.1, height: 2.25, align: toiletAlign, inset: 0.7, materialVariant: "bright" });
        }
    }

    const xSpan = Math.max(...worldPoints.map((point) => point.x)) - Math.min(...worldPoints.map((point) => point.x));
    const zSpan = Math.max(...worldPoints.map((point) => point.z)) - Math.min(...worldPoints.map((point) => point.z));

    /* Snap ceiling-placement fixtures to actual ceiling height */
    const ceilingAdjustedAdditional = additionalFixtures.map((fixture) => {
        if (fixture.placement === "ceiling" && heightFeet > 0) {
            return { ...fixture, baseY: Math.max(0, heightFeet - (fixture.height || 0.25)) };
        }
        return fixture;
    });

    return {
        heightFeet,
        worldPoints,
        walls,
        wallOpenings,
        interiorWalls,
        fixtures: applyPlacementOverridesToFixtures([...fixtures, ...ceilingAdjustedAdditional], placementOverrides),
        cameras: Array.isArray(plan?.cameras) ? plan.cameras.map((camera) => ({
            id: camera.id,
            x: ((camera.x || 0) - centerX) / pixelsPerFoot,
            y: 1.6,
            z: (centerY - (camera.y || 0)) / pixelsPerFoot
        })) : [],
        maxSpan: Math.max(xSpan, zSpan, heightFeet, 1)
    };
}

function buildLayout(plan = {}, photoGuidance = null, placementConfig = {}) {
    return buildPlannerSceneLayout(plan, photoGuidance, placementConfig);
}

/* Builds a procedural "raw drywall" canvas texture (gypse with joint-compound
   patches and screw heads) so we can render walls in a construction-state look
   without bundling an external image asset. */
let _cachedDrywallTexture = null;
function getDrywallTexture() {
    if (_cachedDrywallTexture) {
        return _cachedDrywallTexture;
    }
    const size = 1024;
    const canvas = typeof document !== "undefined" ? document.createElement("canvas") : null;
    if (!canvas) {
        return null;
    }
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");

    /* Base off-white drywall paper (warm slightly-grey tone like reference) */
    ctx.fillStyle = "#e6e2d8";
    ctx.fillRect(0, 0, size, size);

    /* Very subtle paper grain noise (low amplitude so it stays clean) */
    const imageData = ctx.getImageData(0, 0, size, size);
    const data = imageData.data;
    for (let i = 0; i < data.length; i += 4) {
        const noise = (Math.random() - 0.5) * 8;
        data[i]     = Math.max(0, Math.min(255, data[i]     + noise));
        data[i + 1] = Math.max(0, Math.min(255, data[i + 1] + noise));
        data[i + 2] = Math.max(0, Math.min(255, data[i + 2] + noise));
    }
    ctx.putImageData(imageData, 0, 0);

    /* Joint-compound patches over screws — soft, realistic. Sized like real
       fastener spots (3-4 inches across) and only slightly lighter than base. */
    const patches = 26;
    for (let i = 0; i < patches; i += 1) {
        const cx = Math.random() * size;
        const cy = Math.random() * size;
        /* Vary radius: most small, a few larger at sheet seams */
        const radius = 18 + Math.random() * 30;
        const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, radius);
        grad.addColorStop(0,    "rgba(248, 245, 238, 0.55)");
        grad.addColorStop(0.5,  "rgba(244, 240, 232, 0.28)");
        grad.addColorStop(1,    "rgba(244, 240, 232, 0)");
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(cx, cy, radius, 0, Math.PI * 2);
        ctx.fill();
    }

    /* Tiny screw indentations: small, subtle dots */
    ctx.fillStyle = "rgba(120, 110, 95, 0.22)";
    const screwStep = 128;
    for (let y = screwStep; y < size; y += screwStep) {
        for (let x = screwStep; x < size; x += screwStep) {
            const jx = x + (Math.random() - 0.5) * 12;
            const jy = y + (Math.random() - 0.5) * 12;
            ctx.beginPath();
            ctx.arc(jx, jy, 0.9 + Math.random() * 0.5, 0, Math.PI * 2);
            ctx.fill();
        }
    }

    /* Drywall sheet seams — taped joints between 4×8 panels.
       Faint horizontal at ~mid (4 ft), faint vertical at half-canvas. */
    ctx.strokeStyle = "rgba(200, 195, 185, 0.35)";
    ctx.lineWidth = 1.2;
    /* Vertical seam */
    ctx.beginPath();
    ctx.moveTo(size * 0.5, 0);
    ctx.lineTo(size * 0.5, size);
    ctx.stroke();
    /* Horizontal seam */
    ctx.beginPath();
    ctx.moveTo(0, size * 0.5);
    ctx.lineTo(size, size * 0.5);
    ctx.stroke();

    /* Soft wider band of joint compound along seams (mudding) */
    const seamBand = 14;
    const seamGradV = ctx.createLinearGradient(size * 0.5 - seamBand, 0, size * 0.5 + seamBand, 0);
    seamGradV.addColorStop(0, "rgba(248, 245, 238, 0)");
    seamGradV.addColorStop(0.5, "rgba(248, 245, 238, 0.32)");
    seamGradV.addColorStop(1, "rgba(248, 245, 238, 0)");
    ctx.fillStyle = seamGradV;
    ctx.fillRect(size * 0.5 - seamBand, 0, seamBand * 2, size);

    const seamGradH = ctx.createLinearGradient(0, size * 0.5 - seamBand, 0, size * 0.5 + seamBand);
    seamGradH.addColorStop(0, "rgba(248, 245, 238, 0)");
    seamGradH.addColorStop(0.5, "rgba(248, 245, 238, 0.32)");
    seamGradH.addColorStop(1, "rgba(248, 245, 238, 0)");
    ctx.fillStyle = seamGradH;
    ctx.fillRect(0, size * 0.5 - seamBand, size, seamBand * 2);

    const texture = new THREE.CanvasTexture(canvas);
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.RepeatWrapping;
    texture.anisotropy = 16;
    texture.colorSpace = THREE.SRGBColorSpace;
    _cachedDrywallTexture = texture;
    return texture;
}

/* Procedural plywood / OSB subfloor texture — golden tan with wood-chip
   speckle. Tileable: no explicit seams so it conforms to any floor shape. */
let _cachedSubfloorTexture = null;
function getSubfloorTexture() {
    if (_cachedSubfloorTexture) return _cachedSubfloorTexture;
    const size = 512;
    const canvas = typeof document !== "undefined" ? document.createElement("canvas") : null;
    if (!canvas) return null;
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");

    /* Warm OSB base */
    ctx.fillStyle = "#c4a06a";
    ctx.fillRect(0, 0, size, size);

    /* Wood chip flakes (drawn twice with wraparound for seamless tiling) */
    const drawChips = (offsetX, offsetY) => {
        for (let i = 0; i < 700; i += 1) {
            const cx = ((Math.random() * size) + offsetX) % size;
            const cy = ((Math.random() * size) + offsetY) % size;
            const w = 5 + Math.random() * 18;
            const h = 2.5 + Math.random() * 6;
            const angle = Math.random() * Math.PI;
            const shade = 90 + Math.random() * 90;
            ctx.save();
            ctx.translate(cx, cy);
            ctx.rotate(angle);
            ctx.fillStyle = `rgba(${shade + 60}, ${shade + 30}, ${shade}, ${0.32 + Math.random() * 0.38})`;
            ctx.fillRect(-w / 2, -h / 2, w, h);
            ctx.restore();
        }
    };
    drawChips(0, 0);

    /* Glue dots scattered (no seam lines) */
    ctx.fillStyle = "rgba(40, 28, 16, 0.55)";
    for (let i = 0; i < 30; i += 1) {
        const jx = Math.random() * size;
        const jy = Math.random() * size;
        ctx.beginPath();
        ctx.arc(jx, jy, 0.8 + Math.random() * 0.9, 0, Math.PI * 2);
        ctx.fill();
    }

    const texture = new THREE.CanvasTexture(canvas);
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.RepeatWrapping;
    texture.anisotropy = 16;
    texture.colorSpace = THREE.SRGBColorSpace;
    _cachedSubfloorTexture = texture;
    return texture;
}

function createMaterial(kind, variant = "default") {
    const kindPalette = {
        wall: { color: 0xf6f2eb, emissive: 0x120c05, opacity: 1, roughness: 0.94, metalness: 0.01, transmission: 0, clearcoat: 0.04 },
        floor: { color: 0xcbb292, emissive: 0x1d1307, opacity: 1, roughness: 0.9, metalness: 0.02, transmission: 0, clearcoat: 0.12 },
        ceiling: { color: 0xfdf9f4, emissive: 0x241c10, opacity: 1, roughness: 0.94, metalness: 0.01, transmission: 0, clearcoat: 0.03 },
        trim: { color: 0xe6ded1, emissive: 0x130d07, opacity: 0.98, roughness: 0.76, metalness: 0.03, transmission: 0, clearcoat: 0.14 },
        doorPanel: { color: 0xe8edf1, emissive: 0x0f1114, opacity: 0.98, roughness: 0.66, metalness: 0.04, transmission: 0, clearcoat: 0.18 },
        windowFrame: { color: 0x7f95ab, emissive: 0x09141e, opacity: 0.98, roughness: 0.34, metalness: 0.24, transmission: 0, clearcoat: 0.28 },
        openingDoor: { color: 0xeef2f4, emissive: 0x0f1216, opacity: 0.94, roughness: 0.68, metalness: 0.04, transmission: 0, clearcoat: 0.16 },
        openingWindow: { color: 0xdcecf8, emissive: 0x07141d, opacity: 0.28, roughness: 0.03, metalness: 0.01, transmission: 0.62, clearcoat: 0.82 },
        hardware: { color: 0xd6dde3, emissive: 0x243241, opacity: 1, roughness: 0.22, metalness: 0.8, transmission: 0, clearcoat: 0.18 }
    };
    const variantPalette = {
        default: { color: 0xc5af95, emissive: 0x17100a, opacity: 0.98, roughness: 0.82, metalness: 0.04, transmission: 0, clearcoat: 0.1 },
        bright: { color: 0xf7f2ea, emissive: 0x15100a, opacity: 0.99, roughness: 0.72, metalness: 0.04, transmission: 0, clearcoat: 0.16 },
        glass: { color: 0xb9d8ef, emissive: 0x0a1d2c, opacity: 0.42, roughness: 0.08, metalness: 0.02, transmission: 0.38, clearcoat: 0.76 },
        metal: { color: 0xd7dde2, emissive: 0x243241, opacity: 1, roughness: 0.24, metalness: 0.76, transmission: 0, clearcoat: 0.18 },
        /* ── Wood grains ── */
        oakLight: { color: 0xd4b896, emissive: 0x1a1308, opacity: 0.98, roughness: 0.88, metalness: 0.02, transmission: 0, clearcoat: 0.08 },
        walnut: { color: 0x6b4c33, emissive: 0x0e0804, opacity: 0.98, roughness: 0.84, metalness: 0.03, transmission: 0, clearcoat: 0.14 },
        maple: { color: 0xe2c9a0, emissive: 0x18120a, opacity: 0.98, roughness: 0.86, metalness: 0.02, transmission: 0, clearcoat: 0.1 },
        cherry: { color: 0x8b4f30, emissive: 0x10080a, opacity: 0.98, roughness: 0.82, metalness: 0.03, transmission: 0, clearcoat: 0.16 },
        ebony: { color: 0x2a2018, emissive: 0x060404, opacity: 0.99, roughness: 0.78, metalness: 0.04, transmission: 0, clearcoat: 0.22 },
        /* ── Stone / Mineral ── */
        marble: { color: 0xf0ece6, emissive: 0x14100c, opacity: 0.99, roughness: 0.32, metalness: 0.06, transmission: 0, clearcoat: 0.42 },
        granite: { color: 0x8c8680, emissive: 0x0e0c0a, opacity: 0.99, roughness: 0.58, metalness: 0.08, transmission: 0, clearcoat: 0.28 },
        concrete: { color: 0xa8a29e, emissive: 0x0c0a08, opacity: 0.98, roughness: 0.94, metalness: 0.02, transmission: 0, clearcoat: 0.04 },
        /* ── Fabric ── */
        fabric: { color: 0x7a8b7e, emissive: 0x121812, opacity: 0.96, roughness: 0.96, metalness: 0.0, transmission: 0, clearcoat: 0.02 },
        leather: { color: 0x5c4033, emissive: 0x0a0604, opacity: 0.97, roughness: 0.68, metalness: 0.04, transmission: 0, clearcoat: 0.18 },
        velvet: { color: 0x3d4f6b, emissive: 0x0a0e14, opacity: 0.96, roughness: 0.98, metalness: 0.0, transmission: 0, clearcoat: 0.0 },
        /* ── Metal finishes ── */
        brass: { color: 0xc9a84c, emissive: 0x2a2010, opacity: 1, roughness: 0.28, metalness: 0.82, transmission: 0, clearcoat: 0.22 },
        matteBlack: { color: 0x2a2a2a, emissive: 0x080808, opacity: 1, roughness: 0.72, metalness: 0.6, transmission: 0, clearcoat: 0.06 },
        stainless: { color: 0xc8cdd2, emissive: 0x1e2830, opacity: 1, roughness: 0.18, metalness: 0.84, transmission: 0, clearcoat: 0.24 }
    };
    const base = kindPalette[kind] || variantPalette[variant] || variantPalette.default;
    const isGlassMaterial = variant === "glass" || kind === "openingWindow" || Number(base.transmission) > 0.01;

    return new THREE.MeshPhysicalMaterial({
        color: base.color,
        emissive: base.emissive || 0x000000,
        emissiveIntensity: kindPalette[kind] ? 0.04 : 0.08,
        transparent: isGlassMaterial || Number(base.opacity) < 0.995,
        opacity: base.opacity,
        roughness: base.roughness,
        metalness: base.metalness,
        transmission: base.transmission,
        clearcoat: base.clearcoat,
        clearcoatRoughness: kind === "wall" || kind === "ceiling" ? 0.36 : 0.18,
        ior: isGlassMaterial ? 1.08 : 1.46,
        thickness: isGlassMaterial ? 0.18 : 0,
        attenuationColor: isGlassMaterial ? new THREE.Color(0xe7f4fb) : undefined,
        attenuationDistance: isGlassMaterial ? 1.8 : undefined,
        reflectivity: 0.5,
        side: kind === "wall" || kind === "ceiling" ? THREE.DoubleSide : THREE.FrontSide
    });
}

function setMeshShadow(mesh, { castShadow = true, receiveShadow = true } = {}) {
    if (!mesh) {
        return mesh;
    }

    mesh.castShadow = castShadow;
    mesh.receiveShadow = receiveShadow;
    return mesh;
}

function collectMaterialEntriesFromObject(object) {
    if (!object) {
        return [];
    }

    const seenMaterials = new Set();
    const entries = [];

    object.traverse((child) => {
        if (!child.material) {
            return;
        }

        const materials = Array.isArray(child.material) ? child.material : [child.material];
        materials.forEach((material) => {
            if (!material || seenMaterials.has(material)) {
                return;
            }

            seenMaterials.add(material);
            entries.push({
                material,
                baseOpacity: Number.isFinite(Number(material.opacity)) ? Number(material.opacity) : 1,
                baseTransparent: material.transparent === true,
                baseDepthWrite: material.depthWrite !== false
            });
        });
    });

    return entries;
}

function buildEnvelopeEntry(object) {
    if (!object) {
        return null;
    }

    return {
        object,
        materials: collectMaterialEntriesFromObject(object)
    };
}

function applyEnvelopeEntry(entry, { visible = true, opacityFactor = 1 } = {}) {
    if (!entry?.object) {
        return;
    }

    entry.object.visible = visible;
    entry.materials.forEach(({ material, baseOpacity, baseTransparent, baseDepthWrite }) => {
        const nextOpacity = clampNumber(baseOpacity * opacityFactor, 0, 1);
        material.opacity = nextOpacity;
        material.transparent = baseTransparent || nextOpacity < 0.995;
        material.depthWrite = baseDepthWrite && nextOpacity >= 0.35;
        material.needsUpdate = true;
    });
}

function addEdges(scene, geometry, color = 0xc8f7ff, position = null, rotationY = 0, opacity = 0.34) {
    const edges = new THREE.LineSegments(
        new THREE.EdgesGeometry(geometry),
        new THREE.LineBasicMaterial({ color, transparent: true, opacity })
    );

    if (position) {
        edges.position.copy(position);
    }

    edges.rotation.y = rotationY;
    scene.add(edges);
    return edges;
}

function addLocalEdges(parent, geometry, color = 0xc8f7ff, position = null, rotation = null, opacity = 0.34) {
    const material = new THREE.LineBasicMaterial({ color, transparent: true, opacity });
    const edges = new THREE.LineSegments(new THREE.EdgesGeometry(geometry), material);

    if (position) {
        edges.position.copy(position);
    }

    if (rotation) {
        edges.rotation.copy(rotation);
    }

    parent.add(edges);
    return edges;
}

function createWallBaseboard(scene, wall, shellStyle = PLANNER_DAYLIGHT_SCENE) {
    if (!wall || wall.length < 1) {
        return null;
    }

    const geometry = new THREE.BoxGeometry(Math.max(wall.length - 0.08, 0.6), shellStyle.baseboardHeight, shellStyle.baseboardDepth);
    const mesh = setMeshShadow(new THREE.Mesh(geometry, createMaterial("trim", "bright")), {
        castShadow: false,
        receiveShadow: true
    });

    mesh.position.set(
        (wall.start.x + wall.end.x) / 2 + (wall.inwardNormal.x * ((shellStyle.wallThickness / 2) + (shellStyle.baseboardDepth / 2) - 0.01)),
        shellStyle.baseboardHeight / 2,
        (wall.start.z + wall.end.z) / 2 + (wall.inwardNormal.z * ((shellStyle.wallThickness / 2) + (shellStyle.baseboardDepth / 2) - 0.01))
    );
    mesh.rotation.y = -wall.angle;
    scene.add(mesh);
    return mesh;
}

function createArchitecturalOpening(scene, wall, opening, shellStyle = PLANNER_DAYLIGHT_SCENE, visualModeConfig = getPlannerVisualModeConfig("presentation")) {
    if (!scene || !wall || !opening) {
        return null;
    }

    const root = new THREE.Group();
    root.position.set(opening.center.x, opening.baseY + (opening.height / 2), opening.center.z);
    root.rotation.y = -wall.angle;

    const frameWidth = clampNumber(opening.kind === "door" ? opening.length * 0.08 : opening.length * 0.09, 0.08, 0.16);
    const headHeight = clampNumber(opening.height * 0.08, 0.09, 0.16);
    const frameDepth = shellStyle.frameDepth;
    const trimMaterial = createMaterial("trim", "bright").clone();
    const doorPanelMaterial = createMaterial("doorPanel", "bright").clone();
    const doorAccentMaterial = createMaterial("doorPanel", "default").clone();
    const windowFrameMaterial = createMaterial("windowFrame", "default").clone();
    const windowRevealMaterial = createMaterial("trim", "bright").clone();
    const glassMaterial = createMaterial("openingWindow", "glass").clone();
    const hardwareMaterial = createMaterial("hardware", "metal").clone();
    glassMaterial.opacity = visualModeConfig.openingGlassOpacity;
    glassMaterial.transparent = true;
    glassMaterial.depthWrite = false;
    const addPart = (geometry, material, position, options = {}) => {
        const mesh = setMeshShadow(new THREE.Mesh(geometry, material), {
            castShadow: options.castShadow !== false,
            receiveShadow: options.receiveShadow !== false
        });
        mesh.position.set(position.x || 0, position.y || 0, position.z || 0);
        root.add(mesh);
        return mesh;
    };

    addPart(
        new THREE.BoxGeometry(frameWidth, opening.height, frameDepth),
        (opening.kind === "window" ? windowFrameMaterial : trimMaterial).clone(),
        { x: -(opening.length / 2) + (frameWidth / 2), y: 0, z: 0 }
    );
    addPart(
        new THREE.BoxGeometry(frameWidth, opening.height, frameDepth),
        (opening.kind === "window" ? windowFrameMaterial : trimMaterial).clone(),
        { x: (opening.length / 2) - (frameWidth / 2), y: 0, z: 0 }
    );
    addPart(
        new THREE.BoxGeometry(opening.length, headHeight, frameDepth),
        (opening.kind === "window" ? windowFrameMaterial : trimMaterial).clone(),
        { x: 0, y: (opening.height / 2) - (headHeight / 2), z: 0 }
    );

    if (opening.kind === "window") {
        const sashDepth = 0.065;
        const sashInsetZ = -(frameDepth / 2) + (sashDepth / 2) + 0.018;
        const sashRail = clampNumber(frameWidth * 0.56, 0.045, 0.09);
        const sashWidth = Math.max(0.7, opening.length - (frameWidth * 1.36));
        const sashHeight = Math.max(0.9, opening.height - (headHeight * 1.58));
        const glassWidth = Math.max(0.34, sashWidth - (sashRail * 2.08));
        const glassHeight = Math.max(0.54, sashHeight - (sashRail * 2.08));
        const sillProjection = 0.22;
        const stoolDepth = 0.2;
        const horizonBackdropMaterial = new THREE.MeshBasicMaterial({
            color: 0xe5f0f9,
            transparent: true,
            opacity: visualModeConfig.id === "presentation" ? 0.95 : 0.82,
            side: THREE.DoubleSide,
            depthWrite: false
        });
        const skyBackdropMaterial = new THREE.MeshBasicMaterial({
            color: 0xcfe3f4,
            transparent: true,
            opacity: visualModeConfig.id === "presentation" ? 0.9 : 0.7,
            side: THREE.DoubleSide,
            depthWrite: false
        });

        addPart(
            new THREE.BoxGeometry(opening.length, headHeight * 0.82, frameDepth * 0.92),
            windowFrameMaterial.clone(),
            { x: 0, y: -(opening.height / 2) + ((headHeight * 0.82) / 2), z: 0 }
        );

        addPart(
            new THREE.BoxGeometry(opening.length + 0.16, 0.08, sillProjection),
            windowRevealMaterial.clone(),
            { x: 0, y: -(opening.height / 2) + 0.04, z: (frameDepth / 2) + (sillProjection / 2) - 0.055 },
            { castShadow: false }
        );

        addPart(
            new THREE.BoxGeometry(opening.length * 0.76, 0.12, 0.03),
            windowRevealMaterial.clone(),
            { x: 0, y: -(opening.height / 2) - 0.06, z: (frameDepth / 2) + 0.005 },
            { castShadow: false }
        );

        addPart(
            new THREE.BoxGeometry(frameWidth * 0.72, sashHeight, frameDepth * 0.58),
            windowRevealMaterial.clone(),
            { x: -(sashWidth / 2) + ((frameWidth * 0.72) / 2), y: 0, z: 0 },
            { castShadow: false }
        );
        addPart(
            new THREE.BoxGeometry(frameWidth * 0.72, sashHeight, frameDepth * 0.58),
            windowRevealMaterial.clone(),
            { x: (sashWidth / 2) - ((frameWidth * 0.72) / 2), y: 0, z: 0 },
            { castShadow: false }
        );
        addPart(
            new THREE.BoxGeometry(sashWidth, headHeight * 0.72, frameDepth * 0.58),
            windowRevealMaterial.clone(),
            { x: 0, y: (sashHeight / 2) - ((headHeight * 0.72) / 2), z: 0 },
            { castShadow: false }
        );

        addPart(
            new THREE.BoxGeometry(sashRail, sashHeight, sashDepth),
            windowFrameMaterial.clone(),
            { x: -(sashWidth / 2) + (sashRail / 2), y: 0, z: sashInsetZ },
            { castShadow: false }
        );
        addPart(
            new THREE.BoxGeometry(sashRail, sashHeight, sashDepth),
            windowFrameMaterial.clone(),
            { x: (sashWidth / 2) - (sashRail / 2), y: 0, z: sashInsetZ },
            { castShadow: false }
        );
        addPart(
            new THREE.BoxGeometry(sashWidth, sashRail, sashDepth),
            windowFrameMaterial.clone(),
            { x: 0, y: (sashHeight / 2) - (sashRail / 2), z: sashInsetZ },
            { castShadow: false }
        );
        addPart(
            new THREE.BoxGeometry(sashWidth, sashRail, sashDepth),
            windowFrameMaterial.clone(),
            { x: 0, y: -(sashHeight / 2) + (sashRail / 2), z: sashInsetZ },
            { castShadow: false }
        );

        addPart(
            new THREE.PlaneGeometry(glassWidth + 0.32, glassHeight + 0.34),
            horizonBackdropMaterial,
            { x: 0, y: -0.06, z: -(frameDepth / 2) - 0.06 },
            { castShadow: false, receiveShadow: false }
        );
        addPart(
            new THREE.PlaneGeometry(glassWidth + 0.18, glassHeight * 0.58),
            skyBackdropMaterial,
            { x: 0, y: (glassHeight * 0.18), z: -(frameDepth / 2) - 0.065 },
            { castShadow: false, receiveShadow: false }
        );

        addPart(
            new THREE.BoxGeometry(glassWidth, glassHeight, 0.028),
            glassMaterial,
            { x: 0, y: 0, z: sashInsetZ - 0.014 },
            { castShadow: false }
        );

        if (glassWidth > 2.2) {
            addPart(
                new THREE.BoxGeometry(sashRail * 0.82, glassHeight, sashDepth * 0.86),
                windowFrameMaterial.clone(),
                { x: 0, y: 0, z: sashInsetZ },
                { castShadow: false }
            );
        }

        if (glassHeight > 2.1) {
            addPart(
                new THREE.BoxGeometry(glassWidth, sashRail * 0.82, sashDepth * 0.86),
                windowFrameMaterial.clone(),
                { x: 0, y: glassHeight * 0.14, z: sashInsetZ },
                { castShadow: false }
            );
        }

        addPart(
            new THREE.BoxGeometry(opening.length + 0.08, 0.05, 0.12),
            windowFrameMaterial.clone(),
            { x: 0, y: -(opening.height / 2) + 0.04, z: -(frameDepth / 2) + 0.02 },
            { castShadow: false }
        );
    } else {
        addPart(
            new THREE.BoxGeometry(opening.length * 0.94, 0.045, frameDepth * 0.82),
            trimMaterial.clone(),
            { x: 0, y: -(opening.height / 2) + 0.0225, z: 0 },
            { castShadow: false }
        );

        const leafWidth = Math.max(0.5, opening.length - (frameWidth * 2.05));
        const leafHeight = Math.max(1.9, opening.height - headHeight - 0.08);
        const leafDepth = 0.075;
        const leafCenterY = -(opening.height / 2) + (leafHeight / 2);
        const leafCenterZ = (frameDepth / 2) - (leafDepth / 2) - 0.03;
        addPart(
            new THREE.BoxGeometry(leafWidth, leafHeight, leafDepth),
            doorPanelMaterial,
            { x: 0, y: leafCenterY, z: leafCenterZ }
        );

        const insetGeometry = new THREE.BoxGeometry(leafWidth * 0.36, leafHeight * 0.28, 0.012);
        addPart(
            insetGeometry,
            doorAccentMaterial.clone(),
            { x: 0, y: leafCenterY + (leafHeight * 0.18), z: leafCenterZ + (leafDepth / 2) },
            { castShadow: false }
        );
        addPart(
            insetGeometry,
            doorAccentMaterial.clone(),
            { x: 0, y: leafCenterY - (leafHeight * 0.18), z: leafCenterZ + (leafDepth / 2) },
            { castShadow: false }
        );
        addPart(
            new THREE.BoxGeometry(0.04, 0.22, 0.04),
            hardwareMaterial,
            { x: (leafWidth / 2) - 0.12, y: leafCenterY, z: leafCenterZ + (leafDepth / 2) + 0.03 },
            { receiveShadow: false }
        );
    }

    scene.add(root);
    return root;
}

function normalizeFixtureModelKind(kind = "") {
    const raw = String(kind || "")
        .replace(/-manual-\d+$/i, "")
        .replace(/-\d+$/i, "")
        .trim();
    // Normalize linear drain variants
    if (/linear.?drain/i.test(raw)) return "lineardrain";
    return raw;
}

function buildFixtureRoot(fixture) {
    const root = new THREE.Group();
    root.position.set(fixture.center.x, fixture.baseY + (fixture.height / 2), fixture.center.z);
    root.rotation.y = -fixture.yaw;
    return root;
}

const SHARED_HIT_TARGET_GEOMETRY = new THREE.BoxGeometry(1, 1, 1);
const SHARED_HIT_TARGET_MATERIAL = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.01, depthWrite: false });

function finalizeGroupedFixtureEntry(scene, fixture, root, highlightMeshes = [], outlineMaterials = [], baseEdgeColor = 0xcff8ff) {
    const hitPad = 0.15;
    const hitTarget = new THREE.Mesh(SHARED_HIT_TARGET_GEOMETRY, SHARED_HIT_TARGET_MATERIAL);
    hitTarget.scale.set(fixture.width + hitPad, fixture.height + hitPad, fixture.depth + hitPad);
    hitTarget.userData.fixtureId = fixture.id;
    hitTarget.userData.isSelectableFixture = true;
    hitTarget.castShadow = false;
    hitTarget.receiveShadow = false;
    root.add(hitTarget);
    root.traverse((child) => {
        if (child.isMesh && child !== hitTarget) {
            child.castShadow = true;
            child.receiveShadow = true;
        }
    });
    scene.add(root);

    const highlightMaterials = highlightMeshes.map((mesh) => mesh.material).filter(Boolean);

    return {
        id: fixture.id,
        object3D: root,
        hitTarget,
        transformTarget: root,
        highlightMaterials,
        outlineMaterials,
        baseCenter: { ...fixture.center },
        baseYaw: fixture.yaw,
        baseWidth: fixture.width,
        baseDepth: fixture.depth,
        baseHeight: fixture.height,
        baseMaterialStates: highlightMaterials.map((material) => ({
            opacity: material.opacity,
            emissive: material.emissive ? material.emissive.clone() : new THREE.Color(0x000000),
            emissiveIntensity: material.emissiveIntensity || 0
        })),
        baseEdgeColor
    };
}

function createCaseworkFixtureEntry(scene, fixture, normalizedKind, styleVariant = "standard", cabinetConfig = null) {
    const root = buildFixtureRoot(fixture);
    const isUpper   = normalizedKind === "cabinetUpper" || normalizedKind === "cabinetOverRange";
    const isPantry  = normalizedKind === "cabinetPantry";
    const isIsland  = normalizedKind === "island";
    const isVanity  = normalizedKind === "vanity";

    /* --- Vanity special variants --- */
    if (isVanity && styleVariant === "pedestal")  return createPedestalSinkEntry(scene, fixture, root);
    if (isVanity && styleVariant === "vessel")    return createVesselSinkEntry(scene, fixture, root);
    if (isVanity && styleVariant === "wallMount") return createWallMountSinkEntry(scene, fixture, root);
    if (isVanity && styleVariant === "undermount") return createUndermountSinkEntry(scene, fixture, root);
    if (isVanity && styleVariant === "integrated") return createIntegratedSinkEntry(scene, fixture, root);
    if (isVanity && styleVariant === "trough")    return createTroughSinkEntry(scene, fixture, root);

    /* ── Styles ──────────────────────────────────────────────────────── */
    // "standard" maps to shaker — the industry default for kitchen cabinets
    const resolvedStyle = cabinetConfig?.cabinetDoorStyle || (styleVariant === "standard" ? "shaker" : styleVariant) || "shaker";
    const handleStyle   = cabinetConfig?.cabinetHandleStyle || "bar";

    /* ── Materials ───────────────────────────────────────────────────── */
    const bodyMaterial = createMaterial(normalizedKind, fixture.materialVariant).clone();
    if (cabinetConfig?.cabinetColor) bodyMaterial.color.set(cabinetConfig.cabinetColor);
    bodyMaterial.opacity = isUpper ? 0.92 : 0.94;

    // Shaker frame strips sit proud of the door, catch slightly more light
    const frameMaterial = bodyMaterial.clone();
    if (Number.isFinite(frameMaterial.roughness)) frameMaterial.roughness = Math.max(0.04, frameMaterial.roughness - 0.07);

    const topMaterial = createMaterial("countertop", isVanity || isIsland ? "bright" : fixture.materialVariant).clone();
    topMaterial.opacity = 0.92;
    const accentMaterial = createMaterial(normalizedKind, "bright").clone();
    accentMaterial.opacity = 0.68;

    const handleMat = new THREE.MeshPhysicalMaterial({
        color: 0xd6e6ef, emissive: 0x3a5060, emissiveIntensity: 0.26,
        metalness: 0.80, roughness: 0.14, transparent: true, opacity: 0.90
    });

    const highlightMeshes  = [];
    const outlineMaterials = [];

    /* ── Body dimensions ─────────────────────────────────────────────── */
    // Carcass is slightly shallower than full depth — the door face protrudes to full depth
    const bodyHeight  = fixture.height * (isPantry ? 0.985 : isUpper ? 0.96 : 0.86);
    const bodyDepth   = fixture.depth  * (isUpper ? 0.90 : 0.89);
    const bodyYOffset = isUpper ? 0 : isPantry ? -(fixture.height * 0.01) : -(fixture.height * 0.06);
    const frontFaceZ  = bodyDepth / 2;
    const doorThk     = 0.065;  // physical door panel depth (~3/4 inch)
    const dGap        = 0.022;  // gap between doors / perimeter

    /* ── Carcass body ────────────────────────────────────────────────── */
    const bodyGeo  = new THREE.BoxGeometry(fixture.width, bodyHeight, bodyDepth);
    const bodyMesh = new THREE.Mesh(bodyGeo, bodyMaterial);
    bodyMesh.position.set(0, bodyYOffset, 0);
    root.add(bodyMesh);
    highlightMeshes.push(bodyMesh);
    outlineMaterials.push(addLocalEdges(root, bodyGeo, 0xcff8ff, bodyMesh.position).material);

    /* ── Build one door section (centreY = section centre in root space) ── */
    const buildDoorSection = (sectionCentreY, sectionH, doorCount, sectionIsUpper) => {
        const doorW = (fixture.width - dGap * (doorCount + 1)) / doorCount;
        const doorH = sectionH - dGap * 2;
        const doorCentreZ = frontFaceZ + doorThk / 2;

        for (let d = 0; d < doorCount; d++) {
            const doorX = -fixture.width / 2 + dGap + doorW / 2 + d * (doorW + dGap);

            /* — Door panel — */
            const doorGeo  = new THREE.BoxGeometry(doorW, doorH, doorThk);
            const doorMesh = new THREE.Mesh(doorGeo, bodyMaterial.clone());
            doorMesh.position.set(doorX, sectionCentreY, doorCentreZ);
            root.add(doorMesh);
            highlightMeshes.push(doorMesh);

            /* — Shaker frame (4 raised strips + recessed centre panel) — */
            if (resolvedStyle === "shaker" || resolvedStyle === "shaker_bar" || resolvedStyle === "shaker_knob") {
                const fW  = Math.min(doorW * 0.095, 0.115); // rail/stile width ~1.25"
                const fD  = 0.022;                           // strip protrusion depth
                const fZ  = doorCentreZ + doorThk / 2 + fD / 2;
                const iW  = doorW - fW * 2;
                const iH  = doorH - fW * 2;
                const fMt = frameMaterial.clone();

                // Top rail
                root.add(Object.assign(new THREE.Mesh(new THREE.BoxGeometry(iW, fW, fD), fMt.clone()), {
                    position: new THREE.Vector3(doorX, sectionCentreY + doorH / 2 - fW / 2, fZ)
                }));
                // Bottom rail
                root.add(Object.assign(new THREE.Mesh(new THREE.BoxGeometry(iW, fW, fD), fMt.clone()), {
                    position: new THREE.Vector3(doorX, sectionCentreY - doorH / 2 + fW / 2, fZ)
                }));
                // Left stile (full door height)
                root.add(Object.assign(new THREE.Mesh(new THREE.BoxGeometry(fW, doorH, fD), fMt.clone()), {
                    position: new THREE.Vector3(doorX - doorW / 2 + fW / 2, sectionCentreY, fZ)
                }));
                // Right stile (full door height)
                root.add(Object.assign(new THREE.Mesh(new THREE.BoxGeometry(fW, doorH, fD), fMt.clone()), {
                    position: new THREE.Vector3(doorX + doorW / 2 - fW / 2, sectionCentreY, fZ)
                }));
                // Centre recessed panel (same colour, slightly lower than frame strips)
                root.add(Object.assign(new THREE.Mesh(new THREE.BoxGeometry(iW - 0.018, iH - 0.018, fD * 0.45), bodyMaterial.clone()), {
                    position: new THREE.Vector3(doorX, sectionCentreY, fZ - fD * 0.35)
                }));
            }

            /* — Glass insert — */
            if (resolvedStyle === "glass" || resolvedStyle === "glass_bar") {
                const glassMat = new THREE.MeshPhysicalMaterial({
                    color: 0xc8dce8, emissive: 0x0a1824, emissiveIntensity: 0.08,
                    metalness: 0.04, roughness: 0.04, transparent: true, opacity: 0.26,
                    transmission: 0.72, ior: 1.52
                });
                const fW = Math.min(doorW * 0.095, 0.115);
                const gMesh = new THREE.Mesh(
                    new THREE.BoxGeometry(doorW - fW * 2 - 0.04, doorH - fW * 2 - 0.04, 0.028),
                    glassMat
                );
                gMesh.position.set(doorX, sectionCentreY, doorCentreZ + doorThk / 2 + 0.008);
                root.add(gMesh);
                highlightMeshes.push(gMesh);
            }

            /* — Handle — */
            if (!isIsland && handleStyle !== "none") {
                // Upper cabinets / top pantry section: handle at bottom of door (pull down)
                // Base cabinets / lower pantry section: handle at top of door (pull up)
                const pullDown   = sectionIsUpper;
                const handleY   = sectionCentreY + (pullDown ? -(doorH * 0.36) : doorH * 0.38);
                const handleX   = doorX + doorW * 0.24;  // slightly off-centre toward pull side
                const handleFrZ = doorCentreZ + doorThk / 2 + 0.028;

                if (handleStyle === "knob") {
                    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.065, 10, 8), handleMat.clone());
                    knob.position.set(handleX, handleY, handleFrZ);
                    root.add(knob);
                    highlightMeshes.push(knob);
                } else if (handleStyle === "cup") {
                    const cup = new THREE.Mesh(
                        new THREE.BoxGeometry(Math.min(doorW * 0.45, 0.60), 0.09, 0.07),
                        handleMat.clone()
                    );
                    cup.position.set(doorX, handleY, handleFrZ - 0.02);
                    root.add(cup);
                    highlightMeshes.push(cup);
                } else {
                    // Vertical bar handle (matches reference image)
                    const barLen = Math.min(doorH * 0.30, 0.60);
                    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.05, barLen, 0.044), handleMat.clone());
                    bar.position.set(handleX, handleY, handleFrZ);
                    root.add(bar);
                    highlightMeshes.push(bar);
                }
            }
        }
    };

    /* ── Door layout ─────────────────────────────────────────────────── */
    if (isPantry) {
        // Split pantry into upper (~58%) and lower (~38%) with mid divider
        const upperH  = bodyHeight * 0.58;
        const lowerH  = bodyHeight * 0.38;
        const midGapH = bodyHeight - upperH - lowerH;
        const upperY  = bodyYOffset + bodyHeight / 2 - upperH / 2;
        const lowerY  = bodyYOffset - bodyHeight / 2 + lowerH / 2;
        const doorCnt = Math.max(1, Math.round(fixture.width / 2.0));
        buildDoorSection(upperY, upperH, doorCnt, true);
        buildDoorSection(lowerY, lowerH, doorCnt, false);
        // Horizontal mid-rail divider
        const midRail = new THREE.Mesh(
            new THREE.BoxGeometry(fixture.width - dGap * 2, midGapH * 0.7, doorThk),
            bodyMaterial.clone()
        );
        midRail.position.set(0, bodyYOffset, frontFaceZ + doorThk / 2);
        root.add(midRail);
    } else {
        const doorCount = Math.max(1, Math.round(fixture.width / 1.5));
        buildDoorSection(bodyYOffset, bodyHeight, doorCount, isUpper);
    }

    /* ── Countertop (base / island / vanity) ─────────────────────────── */
    if ((!isUpper || isVanity || isIsland) && !isPantry) {
        const ctThk = Math.max(0.08, fixture.height * 0.06);
        const topGeo  = new THREE.BoxGeometry(fixture.width * 1.02, ctThk, fixture.depth * 1.02);
        const topMesh = new THREE.Mesh(topGeo, topMaterial);
        topMesh.position.set(0, bodyYOffset + bodyHeight / 2 + ctThk / 2 - fixture.height * 0.04, 0);
        root.add(topMesh);
        highlightMeshes.push(topMesh);
        outlineMaterials.push(addLocalEdges(root, topGeo, 0xecffff, topMesh.position).material);
    }

    /* ── Toe kick ────────────────────────────────────────────────────── */
    if (!isUpper && !isIsland) {
        const tkH   = Math.max(0.12, fixture.height * 0.08);
        const tkGeo = new THREE.BoxGeometry(fixture.width * 0.93, tkH, fixture.depth * 0.72);
        const tkMesh = new THREE.Mesh(tkGeo, accentMaterial);
        tkMesh.position.set(0, bodyYOffset - bodyHeight / 2 + tkH / 2 + fixture.height * 0.01, fixture.depth * 0.06);
        root.add(tkMesh);
        highlightMeshes.push(tkMesh);
    }

    return finalizeGroupedFixtureEntry(scene, fixture, root, highlightMeshes, outlineMaterials);
}

function createFridgeFixtureEntry(scene, fixture, styleVariant = "standard") {
    const root = buildFixtureRoot(fixture);
    const bodyMaterial = createMaterial("fridge", "metal").clone();
    bodyMaterial.opacity = 0.96;
    const accentMaterial = new THREE.MeshPhysicalMaterial({
        color: 0xe5edf5,
        emissive: 0x536579,
        emissiveIntensity: 0.2,
        metalness: 0.74,
        roughness: 0.18,
        transparent: true,
        opacity: 0.92
    });
    const highlightMeshes = [];
    const outlineMaterials = [];

    if (styleVariant === "frenchDoor") {
        /* French-door: two narrow top doors + wide freezer drawer at bottom */
        const upperH = fixture.height * 0.62;
        const lowerH = fixture.height * 0.34;
        const gap = fixture.height * 0.02;
        const doorW = (fixture.width - 0.04) / 2;

        const upperBody = new THREE.Mesh(new THREE.BoxGeometry(fixture.width, upperH, fixture.depth), bodyMaterial);
        upperBody.position.set(0, (fixture.height / 2) - (upperH / 2), 0);
        root.add(upperBody); highlightMeshes.push(upperBody);
        outlineMaterials.push(addLocalEdges(root, upperBody.geometry, 0xdff7ff, upperBody.position).material);

        const lowerBody = new THREE.Mesh(new THREE.BoxGeometry(fixture.width, lowerH, fixture.depth), bodyMaterial.clone());
        lowerBody.position.set(0, -(fixture.height / 2) + (lowerH / 2), 0);
        root.add(lowerBody); highlightMeshes.push(lowerBody);
        outlineMaterials.push(addLocalEdges(root, lowerBody.geometry, 0xdff7ff, lowerBody.position).material);

        /* Vertical seam between two top doors */
        const seamGeo = new THREE.BoxGeometry(0.02, upperH * 0.96, 0.03);
        const seam = new THREE.Mesh(seamGeo, accentMaterial.clone());
        seam.position.set(0, upperBody.position.y, (fixture.depth / 2) + 0.02);
        root.add(seam);

        /* Two top handles */
        const hGeo = new THREE.BoxGeometry(0.06, upperH * 0.34, 0.05);
        const lh = new THREE.Mesh(hGeo, accentMaterial.clone());
        lh.position.set(-(doorW * 0.15), upperBody.position.y, (fixture.depth / 2) + 0.03);
        root.add(lh); highlightMeshes.push(lh);
        const rh = new THREE.Mesh(hGeo, accentMaterial.clone());
        rh.position.set(doorW * 0.15, upperBody.position.y, (fixture.depth / 2) + 0.03);
        root.add(rh); highlightMeshes.push(rh);

        /* Bottom drawer handle */
        const dhGeo = new THREE.BoxGeometry(fixture.width * 0.35, 0.05, 0.05);
        const dh = new THREE.Mesh(dhGeo, accentMaterial.clone());
        dh.position.set(0, lowerBody.position.y + (lowerH * 0.15), (fixture.depth / 2) + 0.03);
        root.add(dh); highlightMeshes.push(dh);

    } else if (styleVariant === "sideBySide") {
        /* Side-by-side: two equal vertical doors */
        const bodyGeo = new THREE.BoxGeometry(fixture.width, fixture.height, fixture.depth);
        const body = new THREE.Mesh(bodyGeo, bodyMaterial);
        root.add(body); highlightMeshes.push(body);
        outlineMaterials.push(addLocalEdges(root, bodyGeo, 0xdff7ff, body.position).material);

        /* Vertical seam */
        const seamGeo = new THREE.BoxGeometry(0.02, fixture.height * 0.96, 0.03);
        const seam = new THREE.Mesh(seamGeo, accentMaterial.clone());
        seam.position.set(0, 0, (fixture.depth / 2) + 0.02);
        root.add(seam);

        /* Two full-height handles */
        const hGeo = new THREE.BoxGeometry(0.06, fixture.height * 0.45, 0.05);
        const lh = new THREE.Mesh(hGeo, accentMaterial.clone());
        lh.position.set(-(fixture.width * 0.12), fixture.height * 0.05, (fixture.depth / 2) + 0.03);
        root.add(lh); highlightMeshes.push(lh);
        const rh = new THREE.Mesh(hGeo, accentMaterial.clone());
        rh.position.set(fixture.width * 0.12, fixture.height * 0.05, (fixture.depth / 2) + 0.03);
        root.add(rh); highlightMeshes.push(rh);

        /* Ice/water dispenser recess on left door */
        const dispGeo = new THREE.BoxGeometry(fixture.width * 0.18, fixture.height * 0.12, 0.04);
        const disp = new THREE.Mesh(dispGeo, new THREE.MeshPhysicalMaterial({ color: 0x1a1a2a, roughness: 0.3, metalness: 0.5, transparent: true, opacity: 0.9 }));
        disp.position.set(-(fixture.width * 0.22), fixture.height * 0.14, (fixture.depth / 2) + 0.01);
        root.add(disp);

    } else if (styleVariant === "mini") {
        /* Mini fridge: compact, single door, shorter */
        const bodyGeo = new THREE.BoxGeometry(fixture.width, fixture.height, fixture.depth);
        const body = new THREE.Mesh(bodyGeo, bodyMaterial);
        root.add(body); highlightMeshes.push(body);
        outlineMaterials.push(addLocalEdges(root, bodyGeo, 0xdff7ff, body.position).material);

        /* Single handle */
        const hGeo = new THREE.BoxGeometry(0.06, fixture.height * 0.4, 0.05);
        const h = new THREE.Mesh(hGeo, accentMaterial.clone());
        h.position.set(fixture.width * 0.32, fixture.height * 0.06, (fixture.depth / 2) + 0.03);
        root.add(h); highlightMeshes.push(h);

    } else {
        /* Standard: original double-door with horizontal seam */
        const bodyGeometry = new THREE.BoxGeometry(fixture.width, fixture.height, fixture.depth);
        const bodyMesh = new THREE.Mesh(bodyGeometry, bodyMaterial);
        root.add(bodyMesh);
        highlightMeshes.push(bodyMesh);
        outlineMaterials.push(addLocalEdges(root, bodyGeometry, 0xdff7ff, bodyMesh.position).material);

        const seamGeometry = new THREE.BoxGeometry(fixture.width * 0.02, fixture.height * 0.96, 0.03);
        const seamMesh = new THREE.Mesh(seamGeometry, accentMaterial.clone());
        seamMesh.position.set(0, 0, (fixture.depth / 2) + 0.02);
        root.add(seamMesh);

        const handleGeometry = new THREE.BoxGeometry(0.08, fixture.height * 0.3, 0.06);
        const leftHandle = new THREE.Mesh(handleGeometry, accentMaterial.clone());
        leftHandle.position.set(-(fixture.width * 0.18), fixture.height * 0.12, (fixture.depth / 2) + 0.03);
        root.add(leftHandle);
        const rightHandle = new THREE.Mesh(handleGeometry, accentMaterial.clone());
        rightHandle.position.set(fixture.width * 0.18, -(fixture.height * 0.12), (fixture.depth / 2) + 0.03);
        root.add(rightHandle);
        highlightMeshes.push(leftHandle, rightHandle);
    }

    return finalizeGroupedFixtureEntry(scene, fixture, root, highlightMeshes, outlineMaterials);
}

function createTableFixtureEntry(scene, fixture, styleVariant = "standard") {
    const root = buildFixtureRoot(fixture);
    const topMaterial = createMaterial("table", fixture.materialVariant).clone();
    topMaterial.opacity = 0.94;
    const legMaterial = createMaterial("table", "default").clone();
    legMaterial.opacity = 0.86;
    const highlightMeshes = [];
    const outlineMaterials = [];
    const topThick = Math.max(0.12, fixture.height * 0.08);

    if (styleVariant === "round") {
        /* Round table — circular top + 4 turned legs */
        const radius = Math.min(fixture.width, fixture.depth) * 0.48;
        const topGeo = new THREE.CylinderGeometry(radius, radius, topThick, 32);
        const topMesh = new THREE.Mesh(topGeo, topMaterial);
        topMesh.position.set(0, fixture.height * 0.18, 0);
        root.add(topMesh);
        highlightMeshes.push(topMesh);
        outlineMaterials.push(addLocalEdges(root, topGeo, 0xecffff, topMesh.position).material);

        const legH = fixture.height * 0.72;
        const legGeo = new THREE.CylinderGeometry(0.05, 0.06, legH, 8);
        const legR = radius * 0.65;
        for (let i = 0; i < 4; i++) {
            const angle = (i / 4) * Math.PI * 2;
            const leg = new THREE.Mesh(legGeo, legMaterial.clone());
            leg.position.set(Math.cos(angle) * legR, -(fixture.height * 0.14), Math.sin(angle) * legR);
            root.add(leg);
            highlightMeshes.push(leg);
        }
    } else if (styleVariant === "oval") {
        /* Oval table — stretched cylinder top */
        const rX = fixture.width * 0.48;
        const rZ = fixture.depth * 0.48;
        const topGeo = new THREE.CylinderGeometry(1, 1, topThick, 32);
        const topMesh = new THREE.Mesh(topGeo, topMaterial);
        topMesh.scale.set(rX, 1, rZ);
        topMesh.position.set(0, fixture.height * 0.18, 0);
        root.add(topMesh);
        highlightMeshes.push(topMesh);
        outlineMaterials.push(addLocalEdges(root, topGeo, 0xecffff, topMesh.position).material);

        const legH = fixture.height * 0.72;
        const legGeo = new THREE.CylinderGeometry(0.05, 0.06, legH, 8);
        [{ x: -rX * 0.6, z: -rZ * 0.5 }, { x: rX * 0.6, z: -rZ * 0.5 }, { x: -rX * 0.6, z: rZ * 0.5 }, { x: rX * 0.6, z: rZ * 0.5 }].forEach((p) => {
            const leg = new THREE.Mesh(legGeo, legMaterial.clone());
            leg.position.set(p.x, -(fixture.height * 0.14), p.z);
            root.add(leg);
            highlightMeshes.push(leg);
        });
    } else if (styleVariant === "pedestal") {
        /* Pedestal table — round top + single center column + wide base */
        const radius = Math.min(fixture.width, fixture.depth) * 0.48;
        const topGeo = new THREE.CylinderGeometry(radius, radius, topThick, 32);
        const topMesh = new THREE.Mesh(topGeo, topMaterial);
        topMesh.position.set(0, fixture.height * 0.18, 0);
        root.add(topMesh);
        highlightMeshes.push(topMesh);
        outlineMaterials.push(addLocalEdges(root, topGeo, 0xecffff, topMesh.position).material);

        const colH = fixture.height * 0.68;
        const colGeo = new THREE.CylinderGeometry(0.12, 0.15, colH, 12);
        const colMesh = new THREE.Mesh(colGeo, legMaterial);
        colMesh.position.set(0, -(fixture.height * 0.08), 0);
        root.add(colMesh);
        highlightMeshes.push(colMesh);

        const baseGeo = new THREE.CylinderGeometry(radius * 0.55, radius * 0.6, 0.06, 24);
        const baseMesh = new THREE.Mesh(baseGeo, legMaterial.clone());
        baseMesh.position.set(0, -(fixture.height * 0.44), 0);
        root.add(baseMesh);
        highlightMeshes.push(baseMesh);
    } else if (styleVariant === "trestle") {
        /* Trestle table — rectangular top + A-frame legs connected by a stretcher */
        const topGeo = new THREE.BoxGeometry(fixture.width, topThick, fixture.depth);
        const topMesh = new THREE.Mesh(topGeo, topMaterial);
        topMesh.position.set(0, fixture.height * 0.18, 0);
        root.add(topMesh);
        highlightMeshes.push(topMesh);
        outlineMaterials.push(addLocalEdges(root, topGeo, 0xecffff, topMesh.position).material);

        const legH = fixture.height * 0.72;
        const legGeo = new THREE.BoxGeometry(fixture.depth * 0.7, legH, 0.1);
        [-1, 1].forEach((side) => {
            const leg = new THREE.Mesh(legGeo, legMaterial.clone());
            leg.position.set(side * (fixture.width * 0.36), -(fixture.height * 0.14), 0);
            root.add(leg);
            highlightMeshes.push(leg);
        });

        const stretcherGeo = new THREE.CylinderGeometry(0.04, 0.04, fixture.width * 0.6, 8);
        const stretcher = new THREE.Mesh(stretcherGeo, legMaterial.clone());
        stretcher.rotation.z = Math.PI / 2;
        stretcher.position.set(0, -(fixture.height * 0.28), 0);
        root.add(stretcher);
        highlightMeshes.push(stretcher);
    } else {
        /* Standard rectangular table */
        const topGeometry = new THREE.BoxGeometry(fixture.width, topThick, fixture.depth);
        const topMesh = new THREE.Mesh(topGeometry, topMaterial);
        topMesh.position.set(0, fixture.height * 0.18, 0);
        root.add(topMesh);
        highlightMeshes.push(topMesh);
        outlineMaterials.push(addLocalEdges(root, topGeometry, 0xecffff, topMesh.position).material);

        const legGeometry = new THREE.BoxGeometry(0.12, Math.max(0.7, fixture.height * 0.72), 0.12);
        [
            { x: -(fixture.width / 2) + 0.22, z: -(fixture.depth / 2) + 0.22 },
            { x: (fixture.width / 2) - 0.22, z: -(fixture.depth / 2) + 0.22 },
            { x: -(fixture.width / 2) + 0.22, z: (fixture.depth / 2) - 0.22 },
            { x: (fixture.width / 2) - 0.22, z: (fixture.depth / 2) - 0.22 }
        ].forEach((offset) => {
            const legMesh = new THREE.Mesh(legGeometry, legMaterial.clone());
            legMesh.position.set(offset.x, -(fixture.height * 0.14), offset.z);
            root.add(legMesh);
            highlightMeshes.push(legMesh);
        });
    }

    return finalizeGroupedFixtureEntry(scene, fixture, root, highlightMeshes, outlineMaterials);
}

function createShowerFixtureEntry(scene, fixture) {
    const styleVariant = fixture.styleVariant || "standard";

    /* ── Douche à l'italienne — walk-in open-entry ─────────────────── */
    if (styleVariant === "italienne" || styleVariant === "walk-in") {
        const root = buildFixtureRoot(fixture);
        const trayMat = createMaterial("shower", "bright").clone();
        trayMat.opacity = 0.90;
        const glassMat = new THREE.MeshPhysicalMaterial({
            color: 0xb8d4e8,
            emissive: 0x0a1824,
            emissiveIntensity: 0.06,
            metalness: 0.06,
            roughness: 0.03,
            transparent: true,
            opacity: 0.22,
            transmission: 0.78,
            ior: 1.52
        });
        const frameMat = new THREE.MeshPhysicalMaterial({
            color: 0xc8d8e4,
            emissive: 0x2a3c48,
            emissiveIntensity: 0.18,
            metalness: 0.88,
            roughness: 0.12,
            transparent: true,
            opacity: 0.92
        });
        const highlightMeshes = [], outlineMaterials = [];
        const panelThk = 0.06;
        const frameThk = 0.06;

        // Floor tray (flush / slightly recessed look)
        const trayGeo = new THREE.BoxGeometry(fixture.width, 0.08, fixture.depth);
        const trayMesh = new THREE.Mesh(trayGeo, trayMat);
        trayMesh.position.set(0, -(fixture.height / 2) + 0.04, 0);
        root.add(trayMesh);
        highlightMeshes.push(trayMesh);
        outlineMaterials.push(addLocalEdges(root, trayGeo, 0xecffff, trayMesh.position).material);

        // Linear drain (thin chrome strip on floor, front-centre)
        const drainMat = frameMat.clone();
        const drainGeo = new THREE.BoxGeometry(fixture.width * 0.72, 0.05, 0.14);
        const drainMesh = new THREE.Mesh(drainGeo, drainMat);
        drainMesh.position.set(0, -(fixture.height / 2) + 0.055, fixture.depth * 0.42);
        root.add(drainMesh);
        // Grate lines
        const grateCount = Math.max(4, Math.round(fixture.width * 0.72 / 0.12));
        for (let i = 0; i < grateCount; i++) {
            const lineGeo = new THREE.BoxGeometry(0.02, 0.06, 0.12);
            const lineMesh = new THREE.Mesh(lineGeo, frameMat.clone());
            lineMesh.position.set(
                -fixture.width * 0.36 + (i + 0.5) * (fixture.width * 0.72 / grateCount),
                -(fixture.height / 2) + 0.058,
                fixture.depth * 0.42
            );
            root.add(lineMesh);
        }

        // Back wall panel (full height)
        const backGeo = new THREE.BoxGeometry(fixture.width, fixture.height, panelThk);
        const backMesh = new THREE.Mesh(backGeo, glassMat.clone());
        backMesh.position.set(0, 0, -(fixture.depth / 2) + panelThk / 2);
        root.add(backMesh);
        highlightMeshes.push(backMesh);

        // Left side panel (full height, full depth)
        const sideGeo = new THREE.BoxGeometry(panelThk, fixture.height, fixture.depth);
        const leftPanel = new THREE.Mesh(sideGeo, glassMat.clone());
        leftPanel.position.set(-(fixture.width / 2) + panelThk / 2, 0, 0);
        root.add(leftPanel);
        highlightMeshes.push(leftPanel);

        // Right side — short return (50% of depth, open entry on the other half)
        const returnDepth = fixture.depth * 0.48;
        const returnGeo = new THREE.BoxGeometry(panelThk, fixture.height, returnDepth);
        const rightReturn = new THREE.Mesh(returnGeo, glassMat.clone());
        rightReturn.position.set(fixture.width / 2 - panelThk / 2, 0, -(fixture.depth / 2 - returnDepth / 2));
        root.add(rightReturn);
        highlightMeshes.push(rightReturn);

        // Thin metal frame top-rail
        const topRailGeo = new THREE.BoxGeometry(fixture.width + frameThk, frameThk, frameThk);
        const topRailMesh = new THREE.Mesh(topRailGeo, frameMat.clone());
        topRailMesh.position.set(0, fixture.height / 2 - frameThk / 2, -(fixture.depth / 2 - returnDepth));
        root.add(topRailMesh);
        highlightMeshes.push(topRailMesh);

        // Vertical frame posts (corners)
        const postGeo = new THREE.BoxGeometry(frameThk, fixture.height, frameThk);
        const leftPost = new THREE.Mesh(postGeo, frameMat.clone());
        leftPost.position.set(-(fixture.width / 2), 0, -(fixture.depth / 2) + frameThk);
        root.add(leftPost);
        const rightPost = new THREE.Mesh(postGeo, frameMat.clone());
        rightPost.position.set(fixture.width / 2, 0, -(fixture.depth / 2) + returnDepth);
        root.add(rightPost);
        highlightMeshes.push(leftPost, rightPost);

        return finalizeGroupedFixtureEntry(scene, fixture, root, highlightMeshes, outlineMaterials, 0xdff7ff);
    }

    /* ── Standard shower cabin ──────────────────────────────────────── */
    const root = buildFixtureRoot(fixture);
    const trayMaterial = createMaterial("shower", "bright").clone();
    trayMaterial.opacity = 0.88;
    const glassMaterial = createMaterial("shower", "glass").clone();
    glassMaterial.opacity = 0.28;
    const highlightMeshes = [];
    const outlineMaterials = [];
    const trayGeometry = new THREE.BoxGeometry(fixture.width, 0.1, fixture.depth);
    const trayMesh = new THREE.Mesh(trayGeometry, trayMaterial);
    trayMesh.position.set(0, -(fixture.height / 2) + 0.05, 0);
    root.add(trayMesh);
    highlightMeshes.push(trayMesh);
    outlineMaterials.push(addLocalEdges(root, trayGeometry, 0xecffff, trayMesh.position).material);

    const panelThickness = 0.05;
    const sidePanelGeometry = new THREE.BoxGeometry(panelThickness, fixture.height, fixture.depth);
    const rearPanelGeometry = new THREE.BoxGeometry(fixture.width, fixture.height, panelThickness);
    const leftPanel = new THREE.Mesh(sidePanelGeometry, glassMaterial.clone());
    leftPanel.position.set(-(fixture.width / 2) + (panelThickness / 2), 0, 0);
    root.add(leftPanel);
    const rearPanel = new THREE.Mesh(rearPanelGeometry, glassMaterial.clone());
    rearPanel.position.set(0, 0, -(fixture.depth / 2) + (panelThickness / 2));
    root.add(rearPanel);
    const frontReturn = new THREE.Mesh(sidePanelGeometry, glassMaterial.clone());
    frontReturn.position.set((fixture.width / 2) - (panelThickness / 2), 0, -(fixture.depth * 0.18));
    root.add(frontReturn);
    highlightMeshes.push(leftPanel, rearPanel, frontReturn);

    return finalizeGroupedFixtureEntry(scene, fixture, root, highlightMeshes, outlineMaterials);
}

/* ── Linear shower drain (for walk-in showers) ────────────────────── */
function createLinearDrainFixtureEntry(scene, fixture) {
    const root = buildFixtureRoot(fixture);
    const hl = [], outMats = [];

    const frameMat = new THREE.MeshPhysicalMaterial({
        color: 0xbcccd8,
        emissive: 0x1e2c38,
        emissiveIntensity: 0.20,
        metalness: 0.90,
        roughness: 0.10,
        transparent: true,
        opacity: 0.94
    });

    // Drain body (recessed metal channel)
    const bodyGeo = new THREE.BoxGeometry(fixture.width, 0.06, fixture.depth);
    const bodyMesh = new THREE.Mesh(bodyGeo, frameMat.clone());
    bodyMesh.position.set(0, -(fixture.height / 2) + 0.03, 0);
    root.add(bodyMesh);
    hl.push(bodyMesh);
    outMats.push(addLocalEdges(root, bodyGeo, 0xd4eeff, bodyMesh.position).material);

    // Grate slats
    const slotCount = Math.max(3, Math.round(fixture.width / 0.10));
    const slotMat = new THREE.MeshPhysicalMaterial({ color: 0x384858, metalness: 0.7, roughness: 0.3, opacity: 0.9, transparent: true });
    for (let i = 0; i < slotCount; i++) {
        const slotGeo = new THREE.BoxGeometry(0.025, 0.07, fixture.depth * 0.88);
        const slotMesh = new THREE.Mesh(slotGeo, slotMat.clone());
        slotMesh.position.set(
            -fixture.width / 2 + (i + 0.5) * (fixture.width / slotCount),
            -(fixture.height / 2) + 0.04,
            0
        );
        root.add(slotMesh);
    }

    return finalizeGroupedFixtureEntry(scene, fixture, root, hl, outMats, 0xdff7ff);
}

function createPlantFixtureEntry(scene, fixture) {
    const root = buildFixtureRoot(fixture);
    const potMaterial = createMaterial("plant", "bright").clone();
    potMaterial.opacity = 0.9;
    const foliageMaterial = new THREE.MeshPhysicalMaterial({
        color: 0x6fb58b,
        emissive: 0x224936,
        emissiveIntensity: 0.16,
        roughness: 0.6,
        metalness: 0.02,
        transparent: true,
        opacity: 0.86
    });
    const highlightMeshes = [];
    const outlineMaterials = [];
    const potGeometry = new THREE.CylinderGeometry(fixture.width * 0.28, fixture.width * 0.38, Math.max(0.6, fixture.height * 0.28), 16);
    const potMesh = new THREE.Mesh(potGeometry, potMaterial);
    potMesh.position.set(0, -(fixture.height * 0.26), 0);
    root.add(potMesh);
    highlightMeshes.push(potMesh);
    outlineMaterials.push(addLocalEdges(root, potGeometry, 0xdff7ff, potMesh.position).material);

    const foliageGeometry = new THREE.SphereGeometry(Math.max(0.45, fixture.width * 0.45), 18, 16);
    const foliageMesh = new THREE.Mesh(foliageGeometry, foliageMaterial);
    foliageMesh.position.set(0, fixture.height * 0.08, 0);
    foliageMesh.scale.set(1, Math.max(1.2, fixture.height / Math.max(fixture.width, 0.001)), 1);
    root.add(foliageMesh);
    highlightMeshes.push(foliageMesh);

    return finalizeGroupedFixtureEntry(scene, fixture, root, highlightMeshes, outlineMaterials);
}

function createMirrorFixtureEntry(scene, fixture, styleVariant = "rectangle") {
    const root = buildFixtureRoot(fixture);
    const mirrorMaterial = createMaterial("mirror", "glass").clone();
    mirrorMaterial.opacity = 0.42;
    const frameMaterial = createMaterial("mirror", "metal").clone();
    frameMaterial.opacity = 0.74;
    const highlightMeshes = [];
    const outlineMaterials = [];
    const panelDepth = Math.max(0.04, fixture.depth);
    const isRound = styleVariant === "round";
    const isOval = styleVariant === "oval";
    const isSquare = styleVariant === "square";
    /* default: rectangle */

    if (isRound) {
        const radius = Math.min(fixture.width, fixture.height) * 0.48;
        const panelGeo = new THREE.CylinderGeometry(radius, radius, panelDepth, 36);
        const panelMesh = new THREE.Mesh(panelGeo, mirrorMaterial);
        panelMesh.rotation.x = Math.PI / 2;
        root.add(panelMesh);
        highlightMeshes.push(panelMesh);
        outlineMaterials.push(addLocalEdges(root, panelGeo, 0xecffff, panelMesh.position).material);

        /* frame ring */
        const frameGeo = new THREE.TorusGeometry(radius, 0.04, 12, 48);
        const frameMesh = new THREE.Mesh(frameGeo, frameMaterial);
        frameMesh.rotation.x = Math.PI / 2;
        frameMesh.position.set(0, 0, -(panelDepth / 2));
        root.add(frameMesh);
        highlightMeshes.push(frameMesh);

    } else if (isOval) {
        const rx = fixture.width * 0.48;
        const ry = fixture.height * 0.48;
        const panelGeo = new THREE.CylinderGeometry(1, 1, panelDepth, 36);
        const panelMesh = new THREE.Mesh(panelGeo, mirrorMaterial);
        panelMesh.rotation.x = Math.PI / 2;
        panelMesh.scale.set(rx, 1, ry);                /* squash into oval */
        root.add(panelMesh);
        highlightMeshes.push(panelMesh);
        outlineMaterials.push(addLocalEdges(root, panelGeo, 0xecffff, panelMesh.position).material);

        /* oval frame */
        const frameGeo = new THREE.TorusGeometry(1, 0.04, 12, 48);
        const frameMesh = new THREE.Mesh(frameGeo, frameMaterial);
        frameMesh.rotation.x = Math.PI / 2;
        frameMesh.scale.set(rx * 1.03, ry * 1.03, 1);
        frameMesh.position.set(0, 0, -(panelDepth / 2));
        root.add(frameMesh);
        highlightMeshes.push(frameMesh);

    } else {
        /* rectangle or square */
        const w = isSquare ? Math.min(fixture.width, fixture.height) : fixture.width;
        const h = isSquare ? Math.min(fixture.width, fixture.height) : fixture.height;
        const panelGeo = new THREE.BoxGeometry(w, h, panelDepth);
        const panelMesh = new THREE.Mesh(panelGeo, mirrorMaterial);
        root.add(panelMesh);
        highlightMeshes.push(panelMesh);
        outlineMaterials.push(addLocalEdges(root, panelGeo, 0xecffff, panelMesh.position).material);

        const frameGeo = new THREE.BoxGeometry(w * 1.03, h * 1.03, 0.03);
        const frameMesh = new THREE.Mesh(frameGeo, frameMaterial);
        frameMesh.position.set(0, 0, -(panelDepth / 2));
        root.add(frameMesh);
        highlightMeshes.push(frameMesh);
    }

    return finalizeGroupedFixtureEntry(scene, fixture, root, highlightMeshes, outlineMaterials);
}

function createShelfFixtureEntry(scene, fixture, styleVariant = "standard") {
    const root = buildFixtureRoot(fixture);
    const bodyMaterial = createMaterial("shelf", fixture.materialVariant).clone();
    bodyMaterial.opacity = 0.88;
    const highlightMeshes = [];
    const outlineMaterials = [];

    if (styleVariant === "floating") {
        /* Floating shelf: single thick board, no frame */
        const boardH = Math.max(0.06, fixture.height * 0.12);
        const boardGeo = new THREE.BoxGeometry(fixture.width, boardH, fixture.depth);
        const board = new THREE.Mesh(boardGeo, bodyMaterial);
        root.add(board); highlightMeshes.push(board);
        outlineMaterials.push(addLocalEdges(root, boardGeo, 0xcff8ff, board.position).material);

        /* Small wall bracket hints */
        const bracketGeo = new THREE.BoxGeometry(0.04, boardH * 1.6, fixture.depth * 0.5);
        const bracketMat = createMaterial("shelf", "metal").clone();
        bracketMat.opacity = 0.7;
        [-0.35, 0.35].forEach((ratio) => {
            const br = new THREE.Mesh(bracketGeo, bracketMat.clone());
            br.position.set(fixture.width * ratio, -(boardH * 0.6), -(fixture.depth * 0.15));
            root.add(br);
        });

    } else if (styleVariant === "ladder") {
        /* Ladder shelf: two angled side rails + 4 shelves narrowing toward top */
        const railW = 0.06;
        const railGeo = new THREE.BoxGeometry(railW, fixture.height, fixture.depth * 0.15);
        const railMat = bodyMaterial.clone();
        /* Slight lean angle */
        const lean = 0.06;
        const leftRail = new THREE.Mesh(railGeo, railMat);
        leftRail.position.set(-(fixture.width / 2) + railW, 0, -(fixture.depth * 0.35));
        leftRail.rotation.x = lean;
        root.add(leftRail); highlightMeshes.push(leftRail);
        outlineMaterials.push(addLocalEdges(root, railGeo, 0xcff8ff, leftRail.position, leftRail.rotation).material);

        const rightRail = new THREE.Mesh(railGeo, railMat.clone());
        rightRail.position.set((fixture.width / 2) - railW, 0, -(fixture.depth * 0.35));
        rightRail.rotation.x = lean;
        root.add(rightRail); highlightMeshes.push(rightRail);

        /* 4 shelves, progressively narrower toward top */
        const shelfCount = 4;
        for (let i = 0; i < shelfCount; i++) {
            const t = i / (shelfCount - 1);
            const yPos = -(fixture.height * 0.38) + t * (fixture.height * 0.76);
            const shelfDepth = fixture.depth * (1 - t * 0.4);
            const shelfGeo = new THREE.BoxGeometry(fixture.width * 0.88, 0.06, shelfDepth);
            const shelf = new THREE.Mesh(shelfGeo, bodyMaterial.clone());
            shelf.position.set(0, yPos, (fixture.depth - shelfDepth) * 0.15);
            root.add(shelf); highlightMeshes.push(shelf);
        }

    } else {
        /* Standard bookcase */
        const frameGeometry = new THREE.BoxGeometry(fixture.width, fixture.height, fixture.depth);
        const frameMesh = new THREE.Mesh(frameGeometry, bodyMaterial);
        root.add(frameMesh); highlightMeshes.push(frameMesh);
        outlineMaterials.push(addLocalEdges(root, frameGeometry, 0xcff8ff, frameMesh.position).material);

        const shelfGeometry = new THREE.BoxGeometry(fixture.width * 0.92, 0.08, fixture.depth * 0.9);
        [-0.24, 0, 0.24].forEach((ratio) => {
            const shelfMesh = new THREE.Mesh(shelfGeometry, bodyMaterial.clone());
            shelfMesh.position.set(0, fixture.height * ratio, 0);
            root.add(shelfMesh); highlightMeshes.push(shelfMesh);
        });
    }

    return finalizeGroupedFixtureEntry(scene, fixture, root, highlightMeshes, outlineMaterials);
}

function createStairFixtureEntry(scene, fixture, variant = "straight") {
    /* Realistic straight staircase: rebuild from the fixture's
       bounding box (width × depth × height = run × ... well let's
       use depth as the run, width as the tread width, height as the
       total rise). Steps march from the FRONT (low) along +z to the
       BACK (high) along -z. Risers are skipped in "open" variant
       (floating stair) and a central steel stringer is used instead
       of side stringers. */
    const root = buildFixtureRoot(fixture);
    const treadMaterial = createMaterial("bench", fixture.materialVariant || "oakLight").clone();
    const stringerMaterial = createMaterial("bench", variant === "open" ? "metal" : "walnut").clone();
    const riserMaterial = createMaterial("trim", "bright").clone();
    const highlightMeshes = [];
    const outlineMaterials = [];

    const runFt = Math.max(fixture.depth, 4);   // total horizontal run
    const riseFt = Math.max(fixture.height, 4); // total vertical rise
    const widthFt = Math.max(fixture.width, 2.5);
    /* Code residentiel typique : contremarche ~7.5", tread ~10". */
    const targetRise = 7.5 / 12;
    const stepCount = Math.max(4, Math.round(riseFt / targetRise));
    const riseEach = riseFt / stepCount;
    const treadEach = runFt / stepCount;
    const treadThickness = variant === "open" ? 0.18 : 0.1;

    // Root y=0 is at half-height. Floor (y_local = -riseFt/2).
    for (let i = 0; i < stepCount; i += 1) {
        const treadCenterY = -(riseFt / 2) + (i * riseEach) + (riseEach - (treadThickness / 2));
        const treadCenterZ = (runFt / 2) - (i * treadEach) - (treadEach / 2);
        const treadGeo = new THREE.BoxGeometry(widthFt, treadThickness, treadEach * 1.02);
        const treadMesh = new THREE.Mesh(treadGeo, treadMaterial.clone());
        treadMesh.position.set(0, treadCenterY, treadCenterZ);
        root.add(treadMesh);
        highlightMeshes.push(treadMesh);

        if (variant !== "open") {
            const riserHeight = riseEach - treadThickness;
            const riserY = -(riseFt / 2) + (i * riseEach) + (riserHeight / 2);
            const riserZ = treadCenterZ + (treadEach / 2) - 0.04;
            const riserGeo = new THREE.BoxGeometry(widthFt * 0.98, Math.max(riserHeight, 0.05), 0.06);
            const riserMesh = new THREE.Mesh(riserGeo, riserMaterial.clone());
            riserMesh.position.set(0, riserY, riserZ);
            root.add(riserMesh);
            highlightMeshes.push(riserMesh);
        }
    }

    /* Stringers (côtés) ou limon central. */
    if (variant === "open") {
        const stringerGeo = new THREE.BoxGeometry(0.5, riseFt * 0.95, runFt * 0.98);
        const stringerMesh = new THREE.Mesh(stringerGeo, stringerMaterial);
        stringerMesh.position.set(0, 0, 0);
        root.add(stringerMesh);
        highlightMeshes.push(stringerMesh);
    } else {
        const stringerGeo = new THREE.BoxGeometry(0.18, Math.hypot(runFt, riseFt) * 0.55, 1.2);
        /* Diagonal beam visualisation: two angled stringers on each side. */
        const angle = Math.atan2(riseFt, runFt);
        [-(widthFt / 2) + 0.1, (widthFt / 2) - 0.1].forEach((xOff) => {
            const beam = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.0, Math.hypot(runFt, riseFt)), stringerMaterial.clone());
            beam.position.set(xOff, 0, 0);
            beam.rotation.x = angle;
            root.add(beam);
            highlightMeshes.push(beam);
        });
    }

    /* Garde-corps simple côté ouvert / mur, pour donner une silhouette
       d'escalier (pas un volume vide). */
    const handrailGeo = new THREE.BoxGeometry(0.08, 0.08, Math.hypot(runFt, riseFt));
    const handrailMat = createMaterial("hardware", "metal").clone();
    [-(widthFt / 2) + 0.05, (widthFt / 2) - 0.05].forEach((xOff) => {
        const rail = new THREE.Mesh(handrailGeo, handrailMat.clone());
        rail.position.set(xOff, (riseFt / 2) - 0.1, 0);
        rail.rotation.x = Math.atan2(riseFt, runFt);
        root.add(rail);
        highlightMeshes.push(rail);
    });

    return finalizeGroupedFixtureEntry(scene, fixture, root, highlightMeshes, outlineMaterials);
}

function createSpiralStairFixtureEntry(scene, fixture) {
    const root = buildFixtureRoot(fixture);
    const treadMaterial = createMaterial("bench", fixture.materialVariant || "metal").clone();
    const poleMaterial = createMaterial("hardware", "metal").clone();
    const highlightMeshes = [];
    const outlineMaterials = [];

    const radius = Math.max(fixture.width, fixture.depth) / 2;
    const riseFt = Math.max(fixture.height, 4);
    const stepCount = Math.max(10, Math.round(riseFt / 0.65));
    const riseEach = riseFt / stepCount;
    const totalSweep = Math.PI * 1.5; // 270°

    for (let i = 0; i < stepCount; i += 1) {
        const angle = (i / stepCount) * totalSweep;
        const tread = new THREE.Mesh(
            new THREE.CylinderGeometry(radius, radius, 0.08, 16, 1, false, 0, Math.PI / 8),
            treadMaterial.clone()
        );
        tread.position.y = -(riseFt / 2) + (i * riseEach);
        tread.rotation.y = angle;
        root.add(tread);
        highlightMeshes.push(tread);
    }

    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, riseFt, 16), poleMaterial);
    root.add(pole);
    highlightMeshes.push(pole);

    return finalizeGroupedFixtureEntry(scene, fixture, root, highlightMeshes, outlineMaterials);
}

function createBenchFixtureEntry(scene, fixture) {
    const root = buildFixtureRoot(fixture);
    const seatMaterial = createMaterial("bench", fixture.materialVariant).clone();
    seatMaterial.opacity = 0.92;
    const legMaterial = createMaterial("bench", "default").clone();
    legMaterial.opacity = 0.78;
    const highlightMeshes = [];
    const outlineMaterials = [];
    const seatGeometry = new THREE.BoxGeometry(fixture.width, Math.max(0.12, fixture.height * 0.16), fixture.depth);
    const seatMesh = new THREE.Mesh(seatGeometry, seatMaterial);
    seatMesh.position.set(0, -(fixture.height * 0.06), 0);
    root.add(seatMesh);
    highlightMeshes.push(seatMesh);
    outlineMaterials.push(addLocalEdges(root, seatGeometry, 0xdff7ff, seatMesh.position).material);

    const legGeometry = new THREE.BoxGeometry(0.14, Math.max(0.5, fixture.height * 0.58), 0.14);
    [-(fixture.width / 2) + 0.2, (fixture.width / 2) - 0.2].forEach((xOffset) => {
        const legMesh = new THREE.Mesh(legGeometry, legMaterial.clone());
        legMesh.position.set(xOffset, -(fixture.height * 0.34), 0);
        root.add(legMesh);
        highlightMeshes.push(legMesh);
    });

    return finalizeGroupedFixtureEntry(scene, fixture, root, highlightMeshes, outlineMaterials);
}

function createSofaFixtureEntry(scene, fixture, styleVariant = "standard") {
    const root = buildFixtureRoot(fixture);
    const fabricMaterial = createMaterial("sofa", "fabric").clone();
    fabricMaterial.opacity = 0.96;
    const cushionMaterial = new THREE.MeshPhysicalMaterial({
        color: 0x7d8e9f, emissive: 0x141e28, emissiveIntensity: 0.06,
        roughness: 0.86, metalness: 0.01, transparent: true, opacity: 0.94
    });
    const legMaterial = createMaterial("sofa", "walnut").clone();
    legMaterial.opacity = 0.88;
    const highlightMeshes = [];
    const outlineMaterials = [];

    const seatThickness = fixture.height * 0.2;
    const seatBaseY = -(fixture.height * 0.22);
    const backHeight = fixture.height * 0.58;
    const backThickness = fixture.depth * 0.2;
    const armWidth = Math.min(fixture.width * 0.1, 0.55);
    const armHeight = fixture.height * 0.38;
    const innerWidth = fixture.width - (armWidth * 2);

    const buildStandardSofa = (useTufted = false, metalLegs = false) => {
        /* --- Base / seat platform --- */
        const baseGeometry = new THREE.BoxGeometry(fixture.width, seatThickness * 0.6, fixture.depth);
        const baseMesh = new THREE.Mesh(baseGeometry, fabricMaterial.clone());
        baseMesh.position.set(0, seatBaseY - (seatThickness * 0.2), 0);
        root.add(baseMesh); highlightMeshes.push(baseMesh);
        outlineMaterials.push(addLocalEdges(root, baseGeometry, 0x8899aa, baseMesh.position).material);

        /* --- Seat cushions --- */
        const cushionCount = Math.max(2, Math.min(4, Math.round(innerWidth / 1.8)));
        const gap = 0.06;
        const cushionWidth = (innerWidth - ((cushionCount - 1) * gap)) / cushionCount;
        const cushionDepth = fixture.depth * 0.7;
        const cushionGeometry = new THREE.BoxGeometry(cushionWidth * 0.96, seatThickness, cushionDepth);
        for (let i = 0; i < cushionCount; i++) {
            const cushion = new THREE.Mesh(cushionGeometry, cushionMaterial.clone());
            const xOffset = -(innerWidth / 2) + (cushionWidth / 2) + (i * (cushionWidth + gap));
            cushion.position.set(xOffset, seatBaseY + (seatThickness * 0.3), fixture.depth * 0.08);
            root.add(cushion); highlightMeshes.push(cushion);
        }

        /* --- Back rest --- */
        const backGeometry = new THREE.BoxGeometry(fixture.width - (armWidth * 0.4), backHeight, backThickness);
        const backMesh = new THREE.Mesh(backGeometry, fabricMaterial.clone());
        backMesh.position.set(0, seatBaseY + (seatThickness / 2) + (backHeight / 2) - (seatThickness * 0.15), -(fixture.depth / 2) + (backThickness / 2));
        root.add(backMesh); highlightMeshes.push(backMesh);
        outlineMaterials.push(addLocalEdges(root, backGeometry, 0x8899aa, backMesh.position).material);

        /* --- Back cushions --- */
        const backCushionHeight = backHeight * 0.62;
        const backCushionGeometry = new THREE.BoxGeometry(cushionWidth * 0.9, backCushionHeight, backThickness * 0.7);
        for (let i = 0; i < cushionCount; i++) {
            const bc = new THREE.Mesh(backCushionGeometry, cushionMaterial.clone());
            const xOffset = -(innerWidth / 2) + (cushionWidth / 2) + (i * (cushionWidth + gap));
            bc.position.set(xOffset, seatBaseY + seatThickness + (backCushionHeight / 2) - (seatThickness * 0.12), -(fixture.depth / 2) + backThickness + (backThickness * 0.15));
            root.add(bc); highlightMeshes.push(bc);
        }

        /* --- Arms --- */
        const armDepth = fixture.depth * 0.92;
        let armGeo;
        if (useTufted) {
            /* Chesterfield: rolled arms using cylinder */
            const armR = armHeight * 0.4;
            armGeo = new THREE.CylinderGeometry(armR, armR, armDepth, 12);
            const leftArm = new THREE.Mesh(armGeo, fabricMaterial.clone());
            leftArm.rotation.x = Math.PI / 2;
            leftArm.position.set(-(fixture.width / 2) + (armWidth / 2), seatBaseY + armHeight * 0.35, 0);
            root.add(leftArm); highlightMeshes.push(leftArm);
            const rightArm = new THREE.Mesh(armGeo, fabricMaterial.clone());
            rightArm.rotation.x = Math.PI / 2;
            rightArm.position.set((fixture.width / 2) - (armWidth / 2), seatBaseY + armHeight * 0.35, 0);
            root.add(rightArm); highlightMeshes.push(rightArm);
        } else {
            armGeo = new THREE.BoxGeometry(armWidth, armHeight, armDepth);
            const leftArm = new THREE.Mesh(armGeo, fabricMaterial.clone());
            leftArm.position.set(-(fixture.width / 2) + (armWidth / 2), seatBaseY + (armHeight / 2) - (seatThickness * 0.05), (fixture.depth - armDepth) * 0.15);
            root.add(leftArm); highlightMeshes.push(leftArm);
            const rightArm = new THREE.Mesh(armGeo, fabricMaterial.clone());
            rightArm.position.set((fixture.width / 2) - (armWidth / 2), seatBaseY + (armHeight / 2) - (seatThickness * 0.05), (fixture.depth - armDepth) * 0.15);
            root.add(rightArm); highlightMeshes.push(rightArm);
        }

        /* --- Legs --- */
        const legH = fixture.height * 0.1;
        const legR = metalLegs ? 0.03 : 0.055;
        const legGeo = metalLegs
            ? new THREE.CylinderGeometry(legR, legR, legH, 8)
            : new THREE.CylinderGeometry(legR, legR * 0.8, legH, 8);
        const legMat = metalLegs ? createMaterial("sofa", "matteBlack").clone() : legMaterial.clone();
        [
            { x: -(fixture.width / 2) + armWidth * 0.6, z: -(fixture.depth / 2) + 0.22 },
            { x: (fixture.width / 2) - armWidth * 0.6, z: -(fixture.depth / 2) + 0.22 },
            { x: -(fixture.width / 2) + armWidth * 0.6, z: (fixture.depth / 2) - 0.22 },
            { x: (fixture.width / 2) - armWidth * 0.6, z: (fixture.depth / 2) - 0.22 }
        ].forEach((offset) => {
            const leg = new THREE.Mesh(legGeo, legMat.clone());
            leg.position.set(offset.x, -(fixture.height / 2) + (legH / 2), offset.z);
            root.add(leg);
        });
    };

    if (styleVariant === "modern") {
        /* Modern: clean lines, slim metal legs, no skirt */
        buildStandardSofa(false, true);
    } else if (styleVariant === "sectionalRight" || styleVariant === "sectionalLeft" || styleVariant === "sectional") {
        /*
         * L-shaped sectional sofa — true L footprint.
         *   - Main section runs along fixture.width (the back wall of the L).
         *   - Return (chaise) extends forward from one end, perpendicular.
         *   - "sectionalRight" → return on the RIGHT side (viewer facing the sofa).
         *   - "sectionalLeft"  → return on the LEFT side.
         *   - Back wraps around the L. Arms only on outer ends.
         */
        const isRight = styleVariant !== "sectionalLeft";
        const sign = isRight ? 1 : -1;

        /* L dimensions */
        const returnDepth = fixture.depth * 0.62;          /* how far the return extends forward */
        const mainDepth   = fixture.depth - returnDepth;    /* depth of the main section seat */

        /* ── Main section base (full width, narrower depth since return takes space) ── */
        const mainBaseGeo = new THREE.BoxGeometry(fixture.width, seatThickness * 0.6, mainDepth);
        const mainBase = new THREE.Mesh(mainBaseGeo, fabricMaterial.clone());
        mainBase.position.set(0, seatBaseY - (seatThickness * 0.2), -(fixture.depth / 2) + (mainDepth / 2));
        root.add(mainBase); highlightMeshes.push(mainBase);
        outlineMaterials.push(addLocalEdges(root, mainBaseGeo, 0x8899aa, mainBase.position).material);

        /* ── Main section seat cushions ── */
        const mainCushionCount = Math.max(2, Math.round((fixture.width - armWidth) / 1.8));
        const gap = 0.06;
        const mainCushionW = ((fixture.width - armWidth * 2) - (mainCushionCount - 1) * gap) / mainCushionCount;
        const mainCushionGeo = new THREE.BoxGeometry(mainCushionW * 0.96, seatThickness, mainDepth * 0.78);
        for (let i = 0; i < mainCushionCount; i++) {
            const c = new THREE.Mesh(mainCushionGeo, cushionMaterial.clone());
            const xOff = -(fixture.width / 2) + armWidth + (mainCushionW / 2) + i * (mainCushionW + gap);
            c.position.set(xOff, seatBaseY + (seatThickness * 0.3), mainBase.position.z + mainDepth * 0.05);
            root.add(c); highlightMeshes.push(c);
        }

        /* ── Main section back (along the rear wall, full width) ── */
        const mainBackGeo = new THREE.BoxGeometry(fixture.width, backHeight, backThickness);
        const mainBack = new THREE.Mesh(mainBackGeo, fabricMaterial.clone());
        mainBack.position.set(0, seatBaseY + (seatThickness / 2) + (backHeight / 2) - (seatThickness * 0.15), -(fixture.depth / 2) + (backThickness / 2));
        root.add(mainBack); highlightMeshes.push(mainBack);
        outlineMaterials.push(addLocalEdges(root, mainBackGeo, 0x8899aa, mainBack.position).material);

        /* ── Return (chaise) section ── */
        const returnWidth = fixture.width * 0.38;
        const returnX = sign * ((fixture.width / 2) - (returnWidth / 2));
        const returnZ = (fixture.depth / 2) - (returnDepth / 2);

        /* Return base */
        const retBaseGeo = new THREE.BoxGeometry(returnWidth, seatThickness * 0.6, returnDepth + mainDepth);
        const retBase = new THREE.Mesh(retBaseGeo, fabricMaterial.clone());
        retBase.position.set(returnX, seatBaseY - (seatThickness * 0.2), -(fixture.depth / 2) + (returnDepth + mainDepth) / 2);
        root.add(retBase); highlightMeshes.push(retBase);

        /* Return seat cushion (single large cushion for the chaise) */
        const retCushionGeo = new THREE.BoxGeometry(returnWidth * 0.88, seatThickness, (returnDepth + mainDepth) * 0.85);
        const retCushion = new THREE.Mesh(retCushionGeo, cushionMaterial.clone());
        retCushion.position.set(returnX, seatBaseY + (seatThickness * 0.3), retBase.position.z);
        root.add(retCushion); highlightMeshes.push(retCushion);

        /* Return outer back (runs perpendicular along the side of the return) */
        const retBackGeo = new THREE.BoxGeometry(backThickness, backHeight * 0.72, returnDepth + mainDepth);
        const retBack = new THREE.Mesh(retBackGeo, fabricMaterial.clone());
        retBack.position.set(returnX + sign * ((returnWidth / 2) - (backThickness / 2)), seatBaseY + (seatThickness / 2) + (backHeight * 0.72 / 2) - (seatThickness * 0.15), retBase.position.z);
        root.add(retBack); highlightMeshes.push(retBack);

        /* ── Arm on the OPPOSITE side of the return (outer arm of main section) ── */
        const armDepth = fixture.depth * 0.38; /* only covers main section depth */
        const outerArmGeo = new THREE.BoxGeometry(armWidth, armHeight, armDepth);
        const outerArm = new THREE.Mesh(outerArmGeo, fabricMaterial.clone());
        outerArm.position.set(-sign * ((fixture.width / 2) - (armWidth / 2)), seatBaseY + (armHeight / 2) - (seatThickness * 0.05), -(fixture.depth / 2) + (armDepth / 2));
        root.add(outerArm); highlightMeshes.push(outerArm);

        /* ── Arm at the far end of the return ── */
        const retArmGeo = new THREE.BoxGeometry(returnWidth * 0.92, armHeight * 0.7, armWidth);
        const retEndArm = new THREE.Mesh(retArmGeo, fabricMaterial.clone());
        retEndArm.position.set(returnX, seatBaseY + (armHeight * 0.7 / 2) - (seatThickness * 0.05), (fixture.depth / 2) - (armWidth / 2));
        root.add(retEndArm); highlightMeshes.push(retEndArm);

        /* ── Back cushions on main section ── */
        const backCushionH = backHeight * 0.55;
        const bcGeo = new THREE.BoxGeometry(mainCushionW * 0.85, backCushionH, backThickness * 0.65);
        for (let i = 0; i < mainCushionCount; i++) {
            const bc = new THREE.Mesh(bcGeo, cushionMaterial.clone());
            const xOff = -(fixture.width / 2) + armWidth + (mainCushionW / 2) + i * (mainCushionW + gap);
            bc.position.set(xOff, seatBaseY + seatThickness + (backCushionH / 2) - (seatThickness * 0.12), -(fixture.depth / 2) + backThickness + (backThickness * 0.15));
            root.add(bc); highlightMeshes.push(bc);
        }

        /* ── Legs ── */
        const legH = fixture.height * 0.1;
        const legGeo = new THREE.CylinderGeometry(0.055, 0.044, legH, 8);
        [
            /* Main section corners */
            { x: -sign * ((fixture.width / 2) - armWidth * 0.5), z: -(fixture.depth / 2) + 0.18 },
            { x: -sign * ((fixture.width / 2) - armWidth * 0.5), z: -(fixture.depth / 2) + mainDepth - 0.18 },
            /* Return far corners */
            { x: returnX - sign * (returnWidth * 0.35), z: (fixture.depth / 2) - 0.18 },
            { x: returnX + sign * (returnWidth * 0.35), z: (fixture.depth / 2) - 0.18 },
            /* Junction corner */
            { x: returnX + sign * (returnWidth * 0.35), z: -(fixture.depth / 2) + 0.18 }
        ].forEach((o) => {
            const leg = new THREE.Mesh(legGeo, legMaterial.clone());
            leg.position.set(o.x, -(fixture.height / 2) + (legH / 2), o.z);
            root.add(leg);
        });
    } else if (styleVariant === "chesterfield") {
        /* Chesterfield: tufted look with rolled cylinder arms */
        buildStandardSofa(true, false);
    } else {
        /* Standard classic sofa */
        buildStandardSofa(false, false);
    }

    return finalizeGroupedFixtureEntry(scene, fixture, root, highlightMeshes, outlineMaterials, 0x8899aa);
}

function createBedFixtureEntry(scene, fixture, styleVariant = "standard") {
    const root = buildFixtureRoot(fixture);
    const frameMaterial = createMaterial("bed", fixture.materialVariant).clone();
    frameMaterial.opacity = 0.94;
    const mattressMaterial = new THREE.MeshPhysicalMaterial({
        color: 0xf5f0e8, emissive: 0x18140e, emissiveIntensity: 0.06,
        roughness: 0.86, metalness: 0.01, transparent: true, opacity: 0.96
    });
    const pillowMaterial = new THREE.MeshPhysicalMaterial({
        color: 0xfaf8f4, emissive: 0x14120e, emissiveIntensity: 0.04,
        roughness: 0.78, metalness: 0.01, transparent: true, opacity: 0.94
    });
    const beddingMaterial = new THREE.MeshPhysicalMaterial({
        color: 0xd8cfc2, emissive: 0x1a150e, emissiveIntensity: 0.06,
        roughness: 0.82, metalness: 0.02, transparent: true, opacity: 0.94
    });
    const highlightMeshes = [];
    const outlineMaterials = [];

    const frameHeight = fixture.height * 0.22;
    const mattressHeight = fixture.height * 0.16;

    /* Shared: mattress + bedding + pillows on top of frame */
    const addBedding = (frameTopY) => {
        const mattGeo = new THREE.BoxGeometry(fixture.width * 0.94, mattressHeight, fixture.depth * 0.92);
        const matt = new THREE.Mesh(mattGeo, mattressMaterial);
        matt.userData.fixtureRole = "textile";
        matt.position.set(0, frameTopY + (mattressHeight / 2), fixture.depth * 0.02);
        root.add(matt); highlightMeshes.push(matt);

        const bedGeo = new THREE.BoxGeometry(fixture.width * 0.9, mattressHeight * 0.35, fixture.depth * 0.6);
        const bed = new THREE.Mesh(bedGeo, beddingMaterial);
        bed.userData.fixtureRole = "textile";
        bed.position.set(0, matt.position.y + (mattressHeight / 2) + (mattressHeight * 0.17), fixture.depth * 0.1);
        root.add(bed); highlightMeshes.push(bed);

        const pilGeo = new THREE.BoxGeometry(fixture.width * 0.28, mattressHeight * 0.55, fixture.depth * 0.16);
        [-0.2, 0.2].forEach((xr) => {
            const p = new THREE.Mesh(pilGeo, pillowMaterial.clone());
            p.userData.fixtureRole = "textile";
            p.position.set(fixture.width * xr, matt.position.y + (mattressHeight / 2) + (mattressHeight * 0.27), -(fixture.depth * 0.3));
            root.add(p); highlightMeshes.push(p);
        });
    };

    if (styleVariant === "platform") {
        /* Platform: low, wide frame, no legs, no headboard */
        const platH = frameHeight * 0.7;
        const platGeo = new THREE.BoxGeometry(fixture.width * 1.06, platH, fixture.depth * 1.02);
        const plat = new THREE.Mesh(platGeo, frameMaterial);
        plat.position.set(0, -(fixture.height / 2) + (platH / 2), 0);
        root.add(plat); highlightMeshes.push(plat);
        outlineMaterials.push(addLocalEdges(root, platGeo, 0xcff8ff, plat.position).material);

        addBedding(plat.position.y + (platH / 2));

    } else if (styleVariant === "canopy") {
        /* Canopy: classic frame + headboard + 4 tall posts + top rails */
        const frameGeo = new THREE.BoxGeometry(fixture.width, frameHeight, fixture.depth);
        const frame = new THREE.Mesh(frameGeo, frameMaterial);
        frame.position.set(0, -(fixture.height * 0.28), 0);
        root.add(frame); highlightMeshes.push(frame);
        outlineMaterials.push(addLocalEdges(root, frameGeo, 0xcff8ff, frame.position).material);

        const headH = fixture.height * 0.52;
        const headGeo = new THREE.BoxGeometry(fixture.width * 1.02, headH, fixture.depth * 0.06);
        const head = new THREE.Mesh(headGeo, frameMaterial.clone());
        head.position.set(0, fixture.height * 0.08, -(fixture.depth / 2) + (fixture.depth * 0.03));
        root.add(head); highlightMeshes.push(head);
        outlineMaterials.push(addLocalEdges(root, headGeo, 0xcff8ff, head.position).material);

        /* 4 canopy posts */
        const postH = fixture.height * 1.1;
        const postR = 0.04;
        const postGeo = new THREE.CylinderGeometry(postR, postR, postH, 8);
        const postY = (postH / 2) - (fixture.height / 2);
        [
            { x: -(fixture.width / 2) + 0.08, z: -(fixture.depth / 2) + 0.08 },
            { x: (fixture.width / 2) - 0.08, z: -(fixture.depth / 2) + 0.08 },
            { x: -(fixture.width / 2) + 0.08, z: (fixture.depth / 2) - 0.08 },
            { x: (fixture.width / 2) - 0.08, z: (fixture.depth / 2) - 0.08 }
        ].forEach((o) => {
            const post = new THREE.Mesh(postGeo, frameMaterial.clone());
            post.position.set(o.x, postY, o.z);
            root.add(post);
        });

        /* Top horizontal rails */
        const railGeoPar = new THREE.BoxGeometry(fixture.width, 0.04, 0.04);
        const railGeoPerp = new THREE.BoxGeometry(0.04, 0.04, fixture.depth);
        const topRailY = postY + (postH / 2);
        [-(fixture.depth / 2) + 0.08, (fixture.depth / 2) - 0.08].forEach((z) => {
            const r = new THREE.Mesh(railGeoPar, frameMaterial.clone());
            r.position.set(0, topRailY, z);
            root.add(r);
        });
        [-(fixture.width / 2) + 0.08, (fixture.width / 2) - 0.08].forEach((x) => {
            const r = new THREE.Mesh(railGeoPerp, frameMaterial.clone());
            r.position.set(x, topRailY, 0);
            root.add(r);
        });

        addBedding(frame.position.y + (frameHeight / 2));

        /* Legs */
        const legGeo = new THREE.BoxGeometry(0.1, fixture.height * 0.1, 0.1);
        [
            { x: -(fixture.width / 2) + 0.15, z: -(fixture.depth / 2) + 0.15 },
            { x: (fixture.width / 2) - 0.15, z: -(fixture.depth / 2) + 0.15 },
            { x: -(fixture.width / 2) + 0.15, z: (fixture.depth / 2) - 0.15 },
            { x: (fixture.width / 2) - 0.15, z: (fixture.depth / 2) - 0.15 }
        ].forEach((o) => {
            const leg = new THREE.Mesh(legGeo, frameMaterial.clone());
            leg.position.set(o.x, -(fixture.height * 0.42), o.z);
            root.add(leg);
        });

    } else {
        /* Standard classic bed */
        const frameGeo = new THREE.BoxGeometry(fixture.width, frameHeight, fixture.depth);
        const frame = new THREE.Mesh(frameGeo, frameMaterial);
        frame.position.set(0, -(fixture.height * 0.28), 0);
        root.add(frame); highlightMeshes.push(frame);
        outlineMaterials.push(addLocalEdges(root, frameGeo, 0xcff8ff, frame.position).material);

        addBedding(frame.position.y + (frameHeight / 2));

        const headboardHeight = fixture.height * 0.52;
        const headGeo = new THREE.BoxGeometry(fixture.width * 1.02, headboardHeight, fixture.depth * 0.06);
        const head = new THREE.Mesh(headGeo, frameMaterial.clone());
        head.position.set(0, fixture.height * 0.08, -(fixture.depth / 2) + (fixture.depth * 0.03));
        root.add(head); highlightMeshes.push(head);
        outlineMaterials.push(addLocalEdges(root, headGeo, 0xcff8ff, head.position).material);

        const legGeo = new THREE.BoxGeometry(0.1, fixture.height * 0.1, 0.1);
        [
            { x: -(fixture.width / 2) + 0.15, z: -(fixture.depth / 2) + 0.15 },
            { x: (fixture.width / 2) - 0.15, z: -(fixture.depth / 2) + 0.15 },
            { x: -(fixture.width / 2) + 0.15, z: (fixture.depth / 2) - 0.15 },
            { x: (fixture.width / 2) - 0.15, z: (fixture.depth / 2) - 0.15 }
        ].forEach((o) => {
            const leg = new THREE.Mesh(legGeo, frameMaterial.clone());
            leg.position.set(o.x, -(fixture.height * 0.42), o.z);
            root.add(leg);
        });
    }

    return finalizeGroupedFixtureEntry(scene, fixture, root, highlightMeshes, outlineMaterials);
}

function createTvFixtureEntry(scene, fixture) {
    const root = buildFixtureRoot(fixture);
    const screenMaterial = new THREE.MeshPhysicalMaterial({
        color: 0x0a0a0e,
        emissive: 0x0d1a2e,
        emissiveIntensity: 0.28,
        roughness: 0.04,
        metalness: 0.12,
        transparent: true,
        opacity: 0.96
    });
    const bezelMaterial = new THREE.MeshPhysicalMaterial({
        color: 0x1a1a1e,
        emissive: 0x060608,
        emissiveIntensity: 0.06,
        roughness: 0.18,
        metalness: 0.42,
        transparent: true,
        opacity: 0.98
    });
    const highlightMeshes = [];
    const outlineMaterials = [];

    const bezelGeometry = new THREE.BoxGeometry(fixture.width, fixture.height, Math.max(0.06, fixture.depth));
    const bezelMesh = new THREE.Mesh(bezelGeometry, bezelMaterial);
    root.add(bezelMesh);
    highlightMeshes.push(bezelMesh);
    outlineMaterials.push(addLocalEdges(root, bezelGeometry, 0x667788, bezelMesh.position).material);

    const screenGeometry = new THREE.BoxGeometry(fixture.width * 0.95, fixture.height * 0.92, 0.01);
    const screenMesh = new THREE.Mesh(screenGeometry, screenMaterial);
    screenMesh.position.set(0, 0, (fixture.depth / 2) + 0.005);
    root.add(screenMesh);
    highlightMeshes.push(screenMesh);

    const standWidth = fixture.width * 0.22;
    const standHeight = fixture.height * 0.04;
    const standGeometry = new THREE.BoxGeometry(standWidth, standHeight, fixture.depth * 1.6);
    [-(fixture.width * 0.28), fixture.width * 0.28].forEach((xOffset) => {
        const standMesh = new THREE.Mesh(standGeometry, bezelMaterial.clone());
        standMesh.position.set(xOffset, -(fixture.height / 2) - (standHeight / 2), 0);
        root.add(standMesh);
        highlightMeshes.push(standMesh);
    });

    return finalizeGroupedFixtureEntry(scene, fixture, root, highlightMeshes, outlineMaterials, 0x667788);
}

function createTvStandFixtureEntry(scene, fixture) {
    const root = buildFixtureRoot(fixture);
    const bodyMaterial = createMaterial("tvStand", fixture.materialVariant).clone();
    bodyMaterial.opacity = 0.92;
    const shelfMaterial = createMaterial("tvStand", "bright").clone();
    shelfMaterial.opacity = 0.88;
    const highlightMeshes = [];
    const outlineMaterials = [];

    const bodyGeometry = new THREE.BoxGeometry(fixture.width, fixture.height, fixture.depth);
    const bodyMesh = new THREE.Mesh(bodyGeometry, bodyMaterial);
    root.add(bodyMesh);
    highlightMeshes.push(bodyMesh);
    outlineMaterials.push(addLocalEdges(root, bodyGeometry, 0xcff8ff, bodyMesh.position).material);

    const topGeometry = new THREE.BoxGeometry(fixture.width * 1.02, fixture.height * 0.06, fixture.depth * 1.02);
    const topMesh = new THREE.Mesh(topGeometry, shelfMaterial);
    topMesh.position.set(0, (fixture.height / 2) - (fixture.height * 0.03), 0);
    root.add(topMesh);
    highlightMeshes.push(topMesh);

    const shelfGeometry = new THREE.BoxGeometry(fixture.width * 0.88, 0.06, fixture.depth * 0.84);
    const shelfMesh = new THREE.Mesh(shelfGeometry, shelfMaterial.clone());
    shelfMesh.position.set(0, -(fixture.height * 0.1), 0);
    root.add(shelfMesh);
    highlightMeshes.push(shelfMesh);

    const openingGeometry = new THREE.BoxGeometry(fixture.width * 0.42, fixture.height * 0.5, fixture.depth * 0.04);
    [-(fixture.width * 0.22), fixture.width * 0.22].forEach((xOffset) => {
        const openingMesh = new THREE.Mesh(openingGeometry, new THREE.MeshPhysicalMaterial({ color: 0x1e1e22, roughness: 0.92, metalness: 0.01, transparent: true, opacity: 0.72 }));
        openingMesh.position.set(xOffset, -(fixture.height * 0.12), (fixture.depth / 2) - 0.01);
        root.add(openingMesh);
    });

    return finalizeGroupedFixtureEntry(scene, fixture, root, highlightMeshes, outlineMaterials);
}

function createWasherFixtureEntry(scene, fixture) {
    const root = buildFixtureRoot(fixture);
    const bodyMaterial = createMaterial("washer", "metal").clone();
    bodyMaterial.opacity = 0.96;
    bodyMaterial.color = new THREE.Color(0xeaecee);
    const accentMaterial = new THREE.MeshPhysicalMaterial({
        color: 0xd4dbe3,
        emissive: 0x3a4a5c,
        emissiveIntensity: 0.14,
        metalness: 0.58,
        roughness: 0.22,
        transparent: true,
        opacity: 0.92
    });
    const doorMaterial = new THREE.MeshPhysicalMaterial({
        color: 0xc8d8e8,
        emissive: 0x1a2840,
        emissiveIntensity: 0.14,
        roughness: 0.06,
        metalness: 0.08,
        transmission: 0.28,
        clearcoat: 0.72,
        transparent: true,
        opacity: 0.62
    });
    const highlightMeshes = [];
    const outlineMaterials = [];

    const bodyGeometry = new THREE.BoxGeometry(fixture.width, fixture.height, fixture.depth);
    const bodyMesh = new THREE.Mesh(bodyGeometry, bodyMaterial);
    root.add(bodyMesh);
    highlightMeshes.push(bodyMesh);
    outlineMaterials.push(addLocalEdges(root, bodyGeometry, 0xdff7ff, bodyMesh.position).material);

    const controlPanelGeometry = new THREE.BoxGeometry(fixture.width * 0.8, fixture.height * 0.08, 0.03);
    const controlPanel = new THREE.Mesh(controlPanelGeometry, accentMaterial.clone());
    controlPanel.position.set(0, (fixture.height * 0.38), (fixture.depth / 2) + 0.015);
    root.add(controlPanel);
    highlightMeshes.push(controlPanel);

    const drumRadius = Math.min(fixture.width, fixture.height) * 0.24;
    const drumGeometry = new THREE.CylinderGeometry(drumRadius, drumRadius, 0.04, 28);
    const drumMesh = new THREE.Mesh(drumGeometry, doorMaterial);
    drumMesh.rotation.x = Math.PI / 2;
    drumMesh.position.set(0, -(fixture.height * 0.04), (fixture.depth / 2) + 0.02);
    root.add(drumMesh);
    highlightMeshes.push(drumMesh);

    const rimGeometry = new THREE.TorusGeometry(drumRadius, drumRadius * 0.08, 12, 28);
    const rimMesh = new THREE.Mesh(rimGeometry, accentMaterial.clone());
    rimMesh.rotation.x = Math.PI / 2;
    rimMesh.position.set(0, -(fixture.height * 0.04), (fixture.depth / 2) + 0.03);
    root.add(rimMesh);
    highlightMeshes.push(rimMesh);

    return finalizeGroupedFixtureEntry(scene, fixture, root, highlightMeshes, outlineMaterials);
}

function createDresserFixtureEntry(scene, fixture) {
    const root = buildFixtureRoot(fixture);
    const bodyMaterial = createMaterial("dresser", fixture.materialVariant).clone();
    bodyMaterial.opacity = 0.94;
    const drawerMaterial = createMaterial("dresser", "bright").clone();
    drawerMaterial.opacity = 0.9;
    const handleMaterial = new THREE.MeshPhysicalMaterial({
        color: 0xd6dde3,
        emissive: 0x243241,
        emissiveIntensity: 0.18,
        metalness: 0.68,
        roughness: 0.22,
        transparent: true,
        opacity: 0.86
    });
    const highlightMeshes = [];
    const outlineMaterials = [];

    const bodyGeometry = new THREE.BoxGeometry(fixture.width, fixture.height, fixture.depth);
    const bodyMesh = new THREE.Mesh(bodyGeometry, bodyMaterial);
    root.add(bodyMesh);
    highlightMeshes.push(bodyMesh);
    outlineMaterials.push(addLocalEdges(root, bodyGeometry, 0xcff8ff, bodyMesh.position).material);

    const topGeometry = new THREE.BoxGeometry(fixture.width * 1.02, fixture.height * 0.04, fixture.depth * 1.02);
    const topMesh = new THREE.Mesh(topGeometry, drawerMaterial);
    topMesh.position.set(0, (fixture.height / 2) - (fixture.height * 0.02), 0);
    root.add(topMesh);
    highlightMeshes.push(topMesh);

    const drawerCount = Math.max(2, Math.min(5, Math.round(fixture.height / 0.7)));
    const drawerHeight = (fixture.height * 0.85) / drawerCount;
    const drawerGeometry = new THREE.BoxGeometry(fixture.width * 0.88, drawerHeight * 0.82, 0.04);
    const handleGeometry = new THREE.BoxGeometry(fixture.width * 0.14, 0.06, 0.04);

    for (let i = 0; i < drawerCount; i++) {
        const yOffset = -(fixture.height / 2) + (fixture.height * 0.06) + (drawerHeight / 2) + (i * drawerHeight);
        const drawer = new THREE.Mesh(drawerGeometry, drawerMaterial.clone());
        drawer.position.set(0, yOffset, (fixture.depth / 2) - 0.01);
        root.add(drawer);
        highlightMeshes.push(drawer);

        const handle = new THREE.Mesh(handleGeometry, handleMaterial.clone());
        handle.position.set(0, yOffset, (fixture.depth / 2) + 0.02);
        root.add(handle);
        highlightMeshes.push(handle);
    }

    const legGeometry = new THREE.BoxGeometry(0.1, fixture.height * 0.06, 0.1);
    [
        { x: -(fixture.width / 2) + 0.12, z: -(fixture.depth / 2) + 0.12 },
        { x: (fixture.width / 2) - 0.12, z: -(fixture.depth / 2) + 0.12 },
        { x: -(fixture.width / 2) + 0.12, z: (fixture.depth / 2) - 0.12 },
        { x: (fixture.width / 2) - 0.12, z: (fixture.depth / 2) - 0.12 }
    ].forEach((offset) => {
        const leg = new THREE.Mesh(legGeometry, bodyMaterial.clone());
        leg.position.set(offset.x, -(fixture.height / 2) - (fixture.height * 0.03), offset.z);
        root.add(leg);
    });

    return finalizeGroupedFixtureEntry(scene, fixture, root, highlightMeshes, outlineMaterials);
}

function createNightstandFixtureEntry(scene, fixture) {
    const root = buildFixtureRoot(fixture);
    const bodyMaterial = createMaterial("nightstand", fixture.materialVariant).clone();
    bodyMaterial.opacity = 0.94;
    const topMat = createMaterial("nightstand", "bright").clone();
    topMat.opacity = 0.92;
    const handleMaterial = new THREE.MeshPhysicalMaterial({
        color: 0xd6dde3,
        emissive: 0x243241,
        emissiveIntensity: 0.18,
        metalness: 0.68,
        roughness: 0.22,
        transparent: true,
        opacity: 0.86
    });
    const highlightMeshes = [];
    const outlineMaterials = [];

    const bodyGeometry = new THREE.BoxGeometry(fixture.width, fixture.height, fixture.depth);
    const bodyMesh = new THREE.Mesh(bodyGeometry, bodyMaterial);
    root.add(bodyMesh);
    highlightMeshes.push(bodyMesh);
    outlineMaterials.push(addLocalEdges(root, bodyGeometry, 0xcff8ff, bodyMesh.position).material);

    const topGeometry = new THREE.BoxGeometry(fixture.width * 1.02, fixture.height * 0.06, fixture.depth * 1.02);
    const topMesh = new THREE.Mesh(topGeometry, topMat);
    topMesh.position.set(0, (fixture.height / 2) - (fixture.height * 0.03), 0);
    root.add(topMesh);
    highlightMeshes.push(topMesh);

    const drawerGeometry = new THREE.BoxGeometry(fixture.width * 0.82, fixture.height * 0.28, 0.03);
    const drawer = new THREE.Mesh(drawerGeometry, topMat.clone());
    drawer.position.set(0, 0, (fixture.depth / 2) - 0.01);
    root.add(drawer);
    highlightMeshes.push(drawer);

    const handleGeometry = new THREE.CylinderGeometry(0.03, 0.03, fixture.width * 0.18, 8);
    const handle = new THREE.Mesh(handleGeometry, handleMaterial);
    handle.rotation.z = Math.PI / 2;
    handle.position.set(0, 0, (fixture.depth / 2) + 0.02);
    root.add(handle);
    highlightMeshes.push(handle);

    const legGeometry = new THREE.BoxGeometry(0.08, fixture.height * 0.08, 0.08);
    [
        { x: -(fixture.width / 2) + 0.1, z: -(fixture.depth / 2) + 0.1 },
        { x: (fixture.width / 2) - 0.1, z: -(fixture.depth / 2) + 0.1 },
        { x: -(fixture.width / 2) + 0.1, z: (fixture.depth / 2) - 0.1 },
        { x: (fixture.width / 2) - 0.1, z: (fixture.depth / 2) - 0.1 }
    ].forEach((offset) => {
        const leg = new THREE.Mesh(legGeometry, bodyMaterial.clone());
        leg.position.set(offset.x, -(fixture.height / 2) - (fixture.height * 0.04), offset.z);
        root.add(leg);
    });

    return finalizeGroupedFixtureEntry(scene, fixture, root, highlightMeshes, outlineMaterials);
}

function createCoffeeTableFixtureEntry(scene, fixture, styleVariant = "standard") {
    const root = buildFixtureRoot(fixture);
    const topMaterial = createMaterial("coffeeTable", fixture.materialVariant).clone();
    topMaterial.opacity = 0.94;
    const legMaterial = createMaterial("coffeeTable", "metal").clone();
    legMaterial.opacity = 0.82;
    const highlightMeshes = [];
    const outlineMaterials = [];

    if (styleVariant === "round") {
        /* Round coffee table: circular top + center pedestal + disc base */
        const radius = Math.min(fixture.width, fixture.depth) / 2;
        const topH = Math.max(0.08, fixture.height * 0.1);
        const topGeo = new THREE.CylinderGeometry(radius, radius, topH, 24);
        const topMesh = new THREE.Mesh(topGeo, topMaterial);
        topMesh.position.set(0, fixture.height * 0.28, 0);
        root.add(topMesh); highlightMeshes.push(topMesh);
        outlineMaterials.push(addLocalEdges(root, topGeo, 0xecffff, topMesh.position).material);

        /* Center pedestal */
        const pedH = fixture.height * 0.6;
        const pedGeo = new THREE.CylinderGeometry(radius * 0.12, radius * 0.15, pedH, 12);
        const ped = new THREE.Mesh(pedGeo, legMaterial);
        ped.position.set(0, -(fixture.height * 0.05), 0);
        root.add(ped); highlightMeshes.push(ped);

        /* Disc base */
        const baseGeo = new THREE.CylinderGeometry(radius * 0.55, radius * 0.55, 0.04, 24);
        const baseMesh = new THREE.Mesh(baseGeo, legMaterial.clone());
        baseMesh.position.set(0, -(fixture.height / 2) + 0.02, 0);
        root.add(baseMesh);

    } else if (styleVariant === "oval") {
        /* Oval coffee table: stretched cylinder top + 4 splayed legs */
        const rx = fixture.width / 2;
        const rz = fixture.depth / 2;
        const topH = Math.max(0.08, fixture.height * 0.1);
        const topGeo = new THREE.CylinderGeometry(1, 1, topH, 24);
        const topMesh = new THREE.Mesh(topGeo, topMaterial);
        topMesh.scale.set(rx, 1, rz);
        topMesh.position.set(0, fixture.height * 0.28, 0);
        root.add(topMesh); highlightMeshes.push(topMesh);
        outlineMaterials.push(addLocalEdges(root, topGeo, 0xecffff, topMesh.position).material);

        const legH = fixture.height * 0.7;
        const legGeo = new THREE.CylinderGeometry(0.035, 0.035, legH, 8);
        const inset = 0.65;
        [
            { x: -(rx * inset), z: -(rz * inset) },
            { x: (rx * inset), z: -(rz * inset) },
            { x: -(rx * inset), z: (rz * inset) },
            { x: (rx * inset), z: (rz * inset) }
        ].forEach((o) => {
            const leg = new THREE.Mesh(legGeo, legMaterial.clone());
            leg.position.set(o.x, -(fixture.height * 0.1), o.z);
            root.add(leg); highlightMeshes.push(leg);
        });

    } else {
        /* Standard rectangular coffee table */
        const topGeometry = new THREE.BoxGeometry(fixture.width, Math.max(0.1, fixture.height * 0.1), fixture.depth);
        const topMesh = new THREE.Mesh(topGeometry, topMaterial);
        topMesh.position.set(0, fixture.height * 0.28, 0);
        root.add(topMesh); highlightMeshes.push(topMesh);
        outlineMaterials.push(addLocalEdges(root, topGeometry, 0xecffff, topMesh.position).material);

        const shelfGeometry = new THREE.BoxGeometry(fixture.width * 0.82, 0.06, fixture.depth * 0.72);
        const shelfMesh = new THREE.Mesh(shelfGeometry, topMaterial.clone());
        shelfMesh.position.set(0, -(fixture.height * 0.1), 0);
        root.add(shelfMesh); highlightMeshes.push(shelfMesh);

        const legGeometry = new THREE.CylinderGeometry(0.04, 0.04, fixture.height * 0.86, 8);
        [
            { x: -(fixture.width / 2) + 0.16, z: -(fixture.depth / 2) + 0.16 },
            { x: (fixture.width / 2) - 0.16, z: -(fixture.depth / 2) + 0.16 },
            { x: -(fixture.width / 2) + 0.16, z: (fixture.depth / 2) - 0.16 },
            { x: (fixture.width / 2) - 0.16, z: (fixture.depth / 2) - 0.16 }
        ].forEach((offset) => {
            const leg = new THREE.Mesh(legGeometry, legMaterial.clone());
            leg.position.set(offset.x, -(fixture.height * 0.08), offset.z);
            root.add(leg); highlightMeshes.push(leg);
        });
    }

    return finalizeGroupedFixtureEntry(scene, fixture, root, highlightMeshes, outlineMaterials);
}

function createRugFixtureEntry(scene, fixture) {
    const root = buildFixtureRoot(fixture);
    const rugMaterial = new THREE.MeshPhysicalMaterial({
        color: 0xc4b09a,
        emissive: 0x1e1610,
        emissiveIntensity: 0.06,
        roughness: 0.96,
        metalness: 0.0,
        transparent: true,
        opacity: 0.92
    });
    const borderMaterial = new THREE.MeshPhysicalMaterial({
        color: 0xa89078,
        emissive: 0x1a1208,
        emissiveIntensity: 0.06,
        roughness: 0.94,
        metalness: 0.0,
        transparent: true,
        opacity: 0.88
    });
    const highlightMeshes = [];
    const outlineMaterials = [];

    const rugThickness = Math.max(0.04, fixture.height);
    const rugGeometry = new THREE.BoxGeometry(fixture.width, rugThickness, fixture.depth);
    const rugMesh = new THREE.Mesh(rugGeometry, rugMaterial);
    root.add(rugMesh);
    highlightMeshes.push(rugMesh);
    outlineMaterials.push(addLocalEdges(root, rugGeometry, 0xd4c4b0, rugMesh.position).material);

    const borderWidth = Math.min(fixture.width * 0.06, 0.12);
    const borders = [
        { w: fixture.width, d: borderWidth, x: 0, z: -(fixture.depth / 2) + (borderWidth / 2) },
        { w: fixture.width, d: borderWidth, x: 0, z: (fixture.depth / 2) - (borderWidth / 2) },
        { w: borderWidth, d: fixture.depth, x: -(fixture.width / 2) + (borderWidth / 2), z: 0 },
        { w: borderWidth, d: fixture.depth, x: (fixture.width / 2) - (borderWidth / 2), z: 0 }
    ];
    borders.forEach((b) => {
        const borderGeometry = new THREE.BoxGeometry(b.w, rugThickness + 0.005, b.d);
        const borderMesh = new THREE.Mesh(borderGeometry, borderMaterial.clone());
        borderMesh.position.set(b.x, 0.002, b.z);
        root.add(borderMesh);
        highlightMeshes.push(borderMesh);
    });

    return finalizeGroupedFixtureEntry(scene, fixture, root, highlightMeshes, outlineMaterials, 0xd4c4b0);
}

function createCurtainFixtureEntry(scene, fixture) {
    const root = buildFixtureRoot(fixture);
    const fabricMaterial = new THREE.MeshPhysicalMaterial({
        color: 0xe8e2d8,
        emissive: 0x18140e,
        emissiveIntensity: 0.06,
        roughness: 0.88,
        metalness: 0.01,
        transparent: true,
        opacity: 0.86,
        side: THREE.DoubleSide
    });
    const rodMaterial = createMaterial("curtain", "metal").clone();
    rodMaterial.opacity = 0.88;
    const highlightMeshes = [];
    const outlineMaterials = [];

    const rodRadius = 0.025;
    const rodGeometry = new THREE.CylinderGeometry(rodRadius, rodRadius, fixture.width * 1.12, 10);
    const rodMesh = new THREE.Mesh(rodGeometry, rodMaterial);
    rodMesh.rotation.z = Math.PI / 2;
    rodMesh.position.set(0, (fixture.height / 2) - rodRadius, 0);
    root.add(rodMesh);
    highlightMeshes.push(rodMesh);

    const finialGeometry = new THREE.SphereGeometry(rodRadius * 1.8, 8, 8);
    [-(fixture.width * 0.56), fixture.width * 0.56].forEach((xOffset) => {
        const finial = new THREE.Mesh(finialGeometry, rodMaterial.clone());
        finial.position.set(xOffset, (fixture.height / 2) - rodRadius, 0);
        root.add(finial);
    });

    const panelCount = Math.max(8, Math.round(fixture.width / 0.3));
    const panelWidth = fixture.width / panelCount;
    const panelGeometry = new THREE.BoxGeometry(panelWidth * 0.82, fixture.height * 0.92, fixture.depth * 0.6);
    for (let i = 0; i < panelCount; i++) {
        const panel = new THREE.Mesh(panelGeometry, fabricMaterial.clone());
        const xOffset = -(fixture.width / 2) + (panelWidth / 2) + (i * panelWidth);
        const zWave = Math.sin(i * 0.45) * (fixture.depth * 0.15);
        panel.position.set(xOffset, -(fixture.height * 0.04), zWave);
        root.add(panel);
        highlightMeshes.push(panel);
    }
    outlineMaterials.push(addLocalEdges(root, rodGeometry, 0xd0c8be, rodMesh.position).material);

    return finalizeGroupedFixtureEntry(scene, fixture, root, highlightMeshes, outlineMaterials, 0xd0c8be);
}

function createDeskFixtureEntry(scene, fixture, styleVariant = "standard") {
    const root = buildFixtureRoot(fixture);
    const topMaterial = createMaterial("desk", fixture.materialVariant).clone();
    topMaterial.opacity = 0.94;
    const legMaterial = createMaterial("desk", "metal").clone();
    legMaterial.opacity = 0.84;
    const highlightMeshes = [];
    const outlineMaterials = [];

    if (styleVariant === "lShaped") {
        /* L-shaped desk: main surface + perpendicular return on right */
        const topH = Math.max(0.1, fixture.height * 0.06);
        const topGeo = new THREE.BoxGeometry(fixture.width, topH, fixture.depth);
        const topMesh = new THREE.Mesh(topGeo, topMaterial);
        topMesh.position.set(0, fixture.height * 0.22, 0);
        root.add(topMesh); highlightMeshes.push(topMesh);
        outlineMaterials.push(addLocalEdges(root, topGeo, 0xecffff, topMesh.position).material);

        /* Return wing */
        const returnW = fixture.depth * 0.9;
        const returnD = fixture.width * 0.35;
        const returnGeo = new THREE.BoxGeometry(returnD, topH, returnW);
        const returnMesh = new THREE.Mesh(returnGeo, topMaterial.clone());
        returnMesh.position.set((fixture.width / 2) + (returnD / 2) - 0.06, fixture.height * 0.22, -(fixture.depth / 2) + (returnW / 2));
        root.add(returnMesh); highlightMeshes.push(returnMesh);

        /* Legs under both surfaces */
        const legH = fixture.height * 0.78;
        const legGeo = new THREE.BoxGeometry(0.06, legH, 0.06);
        [
            { x: -(fixture.width / 2) + 0.12, z: -(fixture.depth / 2) + 0.12 },
            { x: -(fixture.width / 2) + 0.12, z: (fixture.depth / 2) - 0.12 },
            { x: (fixture.width / 2) - 0.12, z: (fixture.depth / 2) - 0.12 },
            { x: returnMesh.position.x + (returnD / 2) - 0.1, z: -(fixture.depth / 2) + 0.12 },
            { x: returnMesh.position.x + (returnD / 2) - 0.1, z: -(fixture.depth / 2) + returnW - 0.12 }
        ].forEach((offset) => {
            const leg = new THREE.Mesh(legGeo, legMaterial.clone());
            leg.position.set(offset.x, -(fixture.height * 0.12), offset.z);
            root.add(leg); highlightMeshes.push(leg);
        });

    } else if (styleVariant === "standing") {
        /* Standing desk: taller legs, T-shaped base, no drawer */
        const topH = Math.max(0.08, fixture.height * 0.05);
        const topGeo = new THREE.BoxGeometry(fixture.width, topH, fixture.depth);
        const topMesh = new THREE.Mesh(topGeo, topMaterial);
        topMesh.position.set(0, fixture.height * 0.28, 0);
        root.add(topMesh); highlightMeshes.push(topMesh);
        outlineMaterials.push(addLocalEdges(root, topGeo, 0xecffff, topMesh.position).material);

        /* Two T-shaped leg columns */
        const colW = 0.08;
        const colH = fixture.height * 0.88;
        const colGeo = new THREE.BoxGeometry(colW, colH, colW);
        const footW = fixture.depth * 0.7;
        const footGeo = new THREE.BoxGeometry(colW, 0.05, footW);
        [-1, 1].forEach((side) => {
            const col = new THREE.Mesh(colGeo, legMaterial.clone());
            col.position.set(side * (fixture.width * 0.38), -(fixture.height * 0.04), 0);
            root.add(col); highlightMeshes.push(col);
            const foot = new THREE.Mesh(footGeo, legMaterial.clone());
            foot.position.set(col.position.x, -(fixture.height / 2) + 0.03, 0);
            root.add(foot);
        });

    } else {
        /* Standard desk */
        const topGeometry = new THREE.BoxGeometry(fixture.width, Math.max(0.1, fixture.height * 0.06), fixture.depth);
        const topMesh = new THREE.Mesh(topGeometry, topMaterial);
        topMesh.position.set(0, fixture.height * 0.22, 0);
        root.add(topMesh); highlightMeshes.push(topMesh);
        outlineMaterials.push(addLocalEdges(root, topGeometry, 0xecffff, topMesh.position).material);

        const legGeometry = new THREE.BoxGeometry(0.08, fixture.height * 0.78, 0.08);
        [
            { x: -(fixture.width / 2) + 0.12, z: -(fixture.depth / 2) + 0.12 },
            { x: (fixture.width / 2) - 0.12, z: -(fixture.depth / 2) + 0.12 },
            { x: -(fixture.width / 2) + 0.12, z: (fixture.depth / 2) - 0.12 },
            { x: (fixture.width / 2) - 0.12, z: (fixture.depth / 2) - 0.12 }
        ].forEach((offset) => {
            const leg = new THREE.Mesh(legGeometry, legMaterial.clone());
            leg.position.set(offset.x, -(fixture.height * 0.12), offset.z);
            root.add(leg); highlightMeshes.push(leg);
        });

        const drawerGeometry = new THREE.BoxGeometry(fixture.width * 0.36, fixture.height * 0.22, fixture.depth * 0.78);
        const drawerMesh = new THREE.Mesh(drawerGeometry, topMaterial.clone());
        drawerMesh.position.set((fixture.width / 2) - (fixture.width * 0.2), fixture.height * 0.06, 0);
        root.add(drawerMesh); highlightMeshes.push(drawerMesh);

        const handleGeometry = new THREE.BoxGeometry(fixture.width * 0.08, 0.04, 0.04);
        const handle = new THREE.Mesh(handleGeometry, legMaterial.clone());
        handle.position.set((fixture.width / 2) - (fixture.width * 0.2), fixture.height * 0.06, (fixture.depth / 2) - (fixture.depth * 0.11) + 0.03);
        root.add(handle); highlightMeshes.push(handle);
    }

    return finalizeGroupedFixtureEntry(scene, fixture, root, highlightMeshes, outlineMaterials);
}

function createStoveFixtureEntry(scene, fixture) {
    const root = buildFixtureRoot(fixture);
    const bodyMaterial = new THREE.MeshPhysicalMaterial({ color: 0x3a3e42, emissive: 0x1a1e22, emissiveIntensity: 0.12, metalness: 0.72, roughness: 0.28, transparent: true, opacity: 0.94 });
    const topMaterial = new THREE.MeshPhysicalMaterial({ color: 0x1e2024, emissive: 0x0a0e10, emissiveIntensity: 0.06, metalness: 0.55, roughness: 0.18, transparent: true, opacity: 0.95 });
    const burnerMaterial = new THREE.MeshPhysicalMaterial({ color: 0x282c30, emissive: 0x101418, emissiveIntensity: 0.08, metalness: 0.8, roughness: 0.15, transparent: true, opacity: 0.88 });
    const handleMaterial = new THREE.MeshPhysicalMaterial({ color: 0xd0d6dc, emissive: 0x2a3040, emissiveIntensity: 0.16, metalness: 0.7, roughness: 0.2, transparent: true, opacity: 0.9 });
    const highlightMeshes = [];
    const outlineMaterials = [];

    const bodyGeometry = new THREE.BoxGeometry(fixture.width, fixture.height, fixture.depth);
    const bodyMesh = new THREE.Mesh(bodyGeometry, bodyMaterial);
    root.add(bodyMesh);
    highlightMeshes.push(bodyMesh);
    outlineMaterials.push(addLocalEdges(root, bodyGeometry, 0xcff8ff, bodyMesh.position).material);

    const topGeometry = new THREE.BoxGeometry(fixture.width * 1.01, 0.06, fixture.depth * 1.01);
    const topMesh = new THREE.Mesh(topGeometry, topMaterial);
    topMesh.position.set(0, fixture.height / 2, 0);
    root.add(topMesh);
    highlightMeshes.push(topMesh);

    const burnerRadius = Math.min(fixture.width, fixture.depth) * 0.12;
    const burnerGeometry = new THREE.TorusGeometry(burnerRadius, burnerRadius * 0.18, 8, 24);
    const burnerOffsets = [
        { x: -fixture.width * 0.2, z: -fixture.depth * 0.18 },
        { x: fixture.width * 0.2, z: -fixture.depth * 0.18 },
        { x: -fixture.width * 0.2, z: fixture.depth * 0.18 },
        { x: fixture.width * 0.2, z: fixture.depth * 0.18 }
    ];
    burnerOffsets.forEach((offset) => {
        const burner = new THREE.Mesh(burnerGeometry, burnerMaterial.clone());
        burner.rotation.x = Math.PI / 2;
        burner.position.set(offset.x, (fixture.height / 2) + 0.04, offset.z);
        root.add(burner);
        highlightMeshes.push(burner);
    });

    const handleGeometry = new THREE.CylinderGeometry(0.025, 0.025, fixture.width * 0.14, 10);
    const handleMesh = new THREE.Mesh(handleGeometry, handleMaterial);
    handleMesh.rotation.z = Math.PI / 2;
    handleMesh.position.set(0, fixture.height * 0.22, fixture.depth / 2 + 0.03);
    root.add(handleMesh);
    highlightMeshes.push(handleMesh);

    const ovenDoorGeometry = new THREE.BoxGeometry(fixture.width * 0.88, fixture.height * 0.48, 0.03);
    const ovenDoor = new THREE.Mesh(ovenDoorGeometry, topMaterial.clone());
    ovenDoor.position.set(0, -(fixture.height * 0.08), fixture.depth / 2 - 0.01);
    root.add(ovenDoor);
    highlightMeshes.push(ovenDoor);

    const windowGeometry = new THREE.BoxGeometry(fixture.width * 0.62, fixture.height * 0.28, 0.02);
    const windowMaterial = new THREE.MeshPhysicalMaterial({ color: 0x0a0e12, emissive: 0x1a0a00, emissiveIntensity: 0.35, metalness: 0.1, roughness: 0.05, transparent: true, opacity: 0.65 });
    const windowMesh = new THREE.Mesh(windowGeometry, windowMaterial);
    windowMesh.position.set(0, -(fixture.height * 0.08), fixture.depth / 2 + 0.01);
    root.add(windowMesh);
    highlightMeshes.push(windowMesh);

    return finalizeGroupedFixtureEntry(scene, fixture, root, highlightMeshes, outlineMaterials);
}

function createHoodFixtureEntry(scene, fixture) {
    const root = buildFixtureRoot(fixture);
    const metalMaterial = new THREE.MeshPhysicalMaterial({ color: 0x8a929a, emissive: 0x2a3240, emissiveIntensity: 0.14, metalness: 0.82, roughness: 0.16, transparent: true, opacity: 0.95 });
    const ventMaterial = new THREE.MeshPhysicalMaterial({ color: 0x50585e, emissive: 0x1a2028, emissiveIntensity: 0.1, metalness: 0.7, roughness: 0.3, transparent: true, opacity: 0.88 });
    const highlightMeshes = [];
    const outlineMaterials = [];

    const bodyWidth = fixture.width;
    const bodyHeight = fixture.height * 0.7;
    const bodyDepth = fixture.depth;
    const bodyShape = new THREE.Shape();
    bodyShape.moveTo(-bodyWidth / 2, -bodyHeight / 2);
    bodyShape.lineTo(-bodyWidth * 0.38, bodyHeight / 2);
    bodyShape.lineTo(bodyWidth * 0.38, bodyHeight / 2);
    bodyShape.lineTo(bodyWidth / 2, -bodyHeight / 2);
    bodyShape.closePath();
    const extrudeSettings = { depth: bodyDepth, bevelEnabled: false };
    const bodyGeometry = new THREE.ExtrudeGeometry(bodyShape, extrudeSettings);
    bodyGeometry.translate(0, 0, -bodyDepth / 2);
    const bodyMesh = new THREE.Mesh(bodyGeometry, metalMaterial);
    bodyMesh.position.set(0, fixture.height * 0.15, 0);
    root.add(bodyMesh);
    highlightMeshes.push(bodyMesh);

    const chimneyGeometry = new THREE.BoxGeometry(fixture.width * 0.35, fixture.height * 0.3, fixture.depth * 0.35);
    const chimneyMesh = new THREE.Mesh(chimneyGeometry, metalMaterial.clone());
    chimneyMesh.position.set(0, fixture.height * 0.5 - fixture.height * 0.15, 0);
    root.add(chimneyMesh);
    highlightMeshes.push(chimneyMesh);

    const ventGeometry = new THREE.BoxGeometry(fixture.width * 0.82, 0.04, fixture.depth * 0.72);
    const ventMesh = new THREE.Mesh(ventGeometry, ventMaterial);
    ventMesh.position.set(0, -(fixture.height * 0.35) + fixture.height * 0.15, 0);
    root.add(ventMesh);
    highlightMeshes.push(ventMesh);

    return finalizeGroupedFixtureEntry(scene, fixture, root, highlightMeshes, outlineMaterials);
}

function createMicrowaveFixtureEntry(scene, fixture) {
    const root = buildFixtureRoot(fixture);
    const bodyMaterial = new THREE.MeshPhysicalMaterial({ color: 0x3a3e42, emissive: 0x1a1e22, emissiveIntensity: 0.1, metalness: 0.68, roughness: 0.28, transparent: true, opacity: 0.94 });
    const doorMaterial = new THREE.MeshPhysicalMaterial({ color: 0x0e1218, emissive: 0x08100a, emissiveIntensity: 0.08, metalness: 0.12, roughness: 0.06, transparent: true, opacity: 0.72 });
    const handleMaterial = new THREE.MeshPhysicalMaterial({ color: 0xd0d6dc, emissive: 0x2a3040, emissiveIntensity: 0.16, metalness: 0.7, roughness: 0.2, transparent: true, opacity: 0.9 });
    const highlightMeshes = [];
    const outlineMaterials = [];

    const bodyGeometry = new THREE.BoxGeometry(fixture.width, fixture.height, fixture.depth);
    const bodyMesh = new THREE.Mesh(bodyGeometry, bodyMaterial);
    root.add(bodyMesh);
    highlightMeshes.push(bodyMesh);
    outlineMaterials.push(addLocalEdges(root, bodyGeometry, 0xcff8ff, bodyMesh.position).material);

    const doorGeometry = new THREE.BoxGeometry(fixture.width * 0.68, fixture.height * 0.78, 0.02);
    const doorMesh = new THREE.Mesh(doorGeometry, doorMaterial);
    doorMesh.position.set(-fixture.width * 0.08, 0, fixture.depth / 2 + 0.01);
    root.add(doorMesh);
    highlightMeshes.push(doorMesh);

    const panelGeometry = new THREE.BoxGeometry(fixture.width * 0.18, fixture.height * 0.78, 0.02);
    const panelMesh = new THREE.Mesh(panelGeometry, bodyMaterial.clone());
    panelMesh.position.set(fixture.width * 0.38, 0, fixture.depth / 2 + 0.01);
    root.add(panelMesh);
    highlightMeshes.push(panelMesh);

    const handleGeometry = new THREE.CylinderGeometry(0.02, 0.02, fixture.height * 0.48, 8);
    const handleMesh = new THREE.Mesh(handleGeometry, handleMaterial);
    handleMesh.position.set(fixture.width * 0.25, 0, fixture.depth / 2 + 0.04);
    root.add(handleMesh);
    highlightMeshes.push(handleMesh);

    return finalizeGroupedFixtureEntry(scene, fixture, root, highlightMeshes, outlineMaterials);
}

function createChairFixtureEntry(scene, fixture, styleVariant = "standard") {
    const root = buildFixtureRoot(fixture);
    const woodMaterial = createMaterial("chair", fixture.materialVariant).clone();
    woodMaterial.opacity = 0.94;
    const seatMaterial = createMaterial("chair", "bright").clone();
    seatMaterial.opacity = 0.92;
    const metalMat = createMaterial("chair", "metal").clone();
    const highlightMeshes = [];
    const outlineMaterials = [];

    if (styleVariant === "modern") {
        /* Modern chair — molded shell seat + slim metal legs */
        const shellH = fixture.height * 0.4;
        const shellGeo = new THREE.SphereGeometry(fixture.width * 0.52, 20, 12, 0, Math.PI * 2, 0.15, Math.PI * 0.55);
        const shellMesh = new THREE.Mesh(shellGeo, seatMaterial);
        shellMesh.position.set(0, fixture.height * 0.02, -(fixture.depth * 0.06));
        shellMesh.rotation.x = -0.15;
        root.add(shellMesh);
        highlightMeshes.push(shellMesh);
        outlineMaterials.push(addLocalEdges(root, shellGeo, 0xcff8ff, shellMesh.position).material);

        const legH = fixture.height * 0.58;
        const legGeo = new THREE.CylinderGeometry(0.025, 0.025, legH, 6);
        [{ x: -0.22, z: -0.22 }, { x: 0.22, z: -0.22 }, { x: -0.18, z: 0.28 }, { x: 0.18, z: 0.28 }].forEach((p) => {
            const leg = new THREE.Mesh(legGeo, metalMat.clone());
            leg.position.set(p.x, -(fixture.height * 0.22), p.z);
            root.add(leg);
            highlightMeshes.push(leg);
        });
    } else if (styleVariant === "stool" || styleVariant === "barStool") {
        /* Stool — round seat, no backrest, metal legs w/ footrest ring */
        const seatR = fixture.width * 0.42;
        const seatGeo = new THREE.CylinderGeometry(seatR, seatR, fixture.height * 0.06, 20);
        const seatMesh2 = new THREE.Mesh(seatGeo, seatMaterial);
        seatMesh2.position.set(0, fixture.height * 0.32, 0);
        root.add(seatMesh2);
        highlightMeshes.push(seatMesh2);
        outlineMaterials.push(addLocalEdges(root, seatGeo, 0xcff8ff, seatMesh2.position).material);

        /* Cushion dome */
        const domeGeo = new THREE.SphereGeometry(seatR * 0.9, 18, 8, 0, Math.PI * 2, 0, Math.PI * 0.4);
        const domeMesh = new THREE.Mesh(domeGeo, seatMaterial.clone());
        domeMesh.position.set(0, fixture.height * 0.34, 0);
        domeMesh.scale.set(1, 0.3, 1);
        root.add(domeMesh);
        highlightMeshes.push(domeMesh);

        const legH = fixture.height * 0.78;
        const legGeo = new THREE.CylinderGeometry(0.03, 0.03, legH, 6);
        for (let i = 0; i < 4; i++) {
            const angle = (i / 4) * Math.PI * 2 + Math.PI / 4;
            const leg = new THREE.Mesh(legGeo, metalMat.clone());
            const splay = 0.12;
            leg.position.set(Math.cos(angle) * (seatR * 0.6), -(fixture.height * 0.1), Math.sin(angle) * (seatR * 0.6));
            leg.rotation.x = Math.sin(angle) * splay;
            leg.rotation.z = -Math.cos(angle) * splay;
            root.add(leg);
            highlightMeshes.push(leg);
        }

        /* Footrest ring */
        const ringGeo = new THREE.TorusGeometry(seatR * 0.55, 0.02, 8, 24);
        const ringMesh = new THREE.Mesh(ringGeo, metalMat.clone());
        ringMesh.position.set(0, -(fixture.height * 0.18), 0);
        ringMesh.rotation.x = Math.PI / 2;
        root.add(ringMesh);
        highlightMeshes.push(ringMesh);
    } else {
        /* Classic chair — box seat + flat back + 4 cylindrical legs */
        const seatHeight = fixture.height * 0.42;
        const seatThickness = fixture.height * 0.06;
        const seatGeometry = new THREE.BoxGeometry(fixture.width * 0.88, seatThickness, fixture.depth * 0.88);
        const seatMesh3 = new THREE.Mesh(seatGeometry, seatMaterial);
        seatMesh3.position.set(0, seatHeight - (fixture.height / 2), 0);
        root.add(seatMesh3);
        highlightMeshes.push(seatMesh3);
        outlineMaterials.push(addLocalEdges(root, seatGeometry, 0xcff8ff, seatMesh3.position).material);

        const backHeight = fixture.height * 0.48;
        const backGeometry = new THREE.BoxGeometry(fixture.width * 0.82, backHeight, fixture.depth * 0.06);
        const backMesh = new THREE.Mesh(backGeometry, woodMaterial);
        backMesh.position.set(0, seatHeight + (backHeight / 2) - (fixture.height / 2), -(fixture.depth * 0.42));
        root.add(backMesh);
        highlightMeshes.push(backMesh);

        const legHeight = seatHeight;
        const legGeometry = new THREE.CylinderGeometry(0.04, 0.04, legHeight, 8);
        [
            { x: -(fixture.width * 0.36), z: -(fixture.depth * 0.36) },
            { x: (fixture.width * 0.36), z: -(fixture.depth * 0.36) },
            { x: -(fixture.width * 0.36), z: (fixture.depth * 0.36) },
            { x: (fixture.width * 0.36), z: (fixture.depth * 0.36) }
        ].forEach((offset) => {
            const leg = new THREE.Mesh(legGeometry, woodMaterial.clone());
            leg.position.set(offset.x, -(fixture.height / 2) + (legHeight / 2), offset.z);
            root.add(leg);
            highlightMeshes.push(leg);
        });
    }

    return finalizeGroupedFixtureEntry(scene, fixture, root, highlightMeshes, outlineMaterials);
}

function createArmchairFixtureEntry(scene, fixture, styleVariant = "standard") {
    const root = buildFixtureRoot(fixture);
    const fabricMaterial = createMaterial("armchair", fixture.materialVariant === "default" ? "fabric" : fixture.materialVariant).clone();
    fabricMaterial.opacity = 0.95;
    const cushionMaterial = fabricMaterial.clone();
    cushionMaterial.color.offsetHSL(0, 0, 0.05);
    cushionMaterial.roughness = 0.8;
    cushionMaterial.opacity = 0.93;
    const legMaterial = createMaterial("armchair", "walnut").clone();
    const highlightMeshes = [];
    const outlineMaterials = [];

    const seatHeight = fixture.height * 0.38;
    const backHeight = fixture.height * 0.52;
    const armHeight = fixture.height * 0.22;

    if (styleVariant === "club") {
        /* Club chair — deep seat, rolled arms, low back, heavy proportions */
        const seatGeo = new THREE.BoxGeometry(fixture.width * 0.78, fixture.height * 0.14, fixture.depth * 0.82);
        const seatMesh = new THREE.Mesh(seatGeo, cushionMaterial);
        seatMesh.position.set(0, seatHeight - (fixture.height / 2), fixture.depth * 0.04);
        root.add(seatMesh);
        highlightMeshes.push(seatMesh);
        outlineMaterials.push(addLocalEdges(root, seatGeo, 0xcff8ff, seatMesh.position).material);

        /* Low, thick back */
        const backGeo = new THREE.BoxGeometry(fixture.width * 0.82, backHeight * 0.7, fixture.depth * 0.22);
        const backMesh = new THREE.Mesh(backGeo, fabricMaterial);
        backMesh.position.set(0, seatHeight + (backHeight * 0.22) - (fixture.height / 2), -(fixture.depth * 0.34));
        root.add(backMesh);
        highlightMeshes.push(backMesh);

        /* Rolled arms — cylinders */
        const armR = fixture.width * 0.1;
        const armGeo = new THREE.CylinderGeometry(armR, armR, fixture.depth * 0.75, 12);
        [-1, 1].forEach((side) => {
            const arm = new THREE.Mesh(armGeo, fabricMaterial.clone());
            arm.rotation.x = Math.PI / 2;
            arm.position.set(side * (fixture.width * 0.4), seatHeight + (armHeight * 0.15) - (fixture.height / 2), fixture.depth * 0.02);
            root.add(arm);
            highlightMeshes.push(arm);
        });

        /* Short rounded feet */
        const footGeo = new THREE.SphereGeometry(0.06, 8, 6);
        [{ x: -0.38, z: -0.32 }, { x: 0.38, z: -0.32 }, { x: -0.38, z: 0.32 }, { x: 0.38, z: 0.32 }].forEach((p) => {
            const foot = new THREE.Mesh(footGeo, legMaterial.clone());
            foot.position.set(p.x * fixture.width, -(fixture.height / 2) + 0.04, p.z * fixture.depth);
            root.add(foot);
        });
    } else if (styleVariant === "wingback") {
        /* Wingback / Bergère — tall back with wing extensions */
        const seatGeo = new THREE.BoxGeometry(fixture.width * 0.8, fixture.height * 0.12, fixture.depth * 0.76);
        const seatMesh = new THREE.Mesh(seatGeo, cushionMaterial);
        seatMesh.position.set(0, seatHeight - (fixture.height / 2), fixture.depth * 0.06);
        root.add(seatMesh);
        highlightMeshes.push(seatMesh);
        outlineMaterials.push(addLocalEdges(root, seatGeo, 0xcff8ff, seatMesh.position).material);

        /* Tall back */
        const tallBack = fixture.height * 0.58;
        const backGeo = new THREE.BoxGeometry(fixture.width * 0.74, tallBack, fixture.depth * 0.16);
        const backMesh = new THREE.Mesh(backGeo, fabricMaterial);
        backMesh.position.set(0, seatHeight + (tallBack * 0.38) - (fixture.height / 2), -(fixture.depth * 0.36));
        root.add(backMesh);
        highlightMeshes.push(backMesh);

        /* Wings — angled side panels */
        const wingGeo = new THREE.BoxGeometry(fixture.depth * 0.28, tallBack * 0.7, 0.08);
        [-1, 1].forEach((side) => {
            const wing = new THREE.Mesh(wingGeo, fabricMaterial.clone());
            wing.position.set(side * (fixture.width * 0.4), seatHeight + (tallBack * 0.28) - (fixture.height / 2), -(fixture.depth * 0.14));
            wing.rotation.y = side * 0.6;
            root.add(wing);
            highlightMeshes.push(wing);
        });

        /* Slim arms */
        const armGeo = new THREE.BoxGeometry(fixture.width * 0.1, armHeight * 0.8, fixture.depth * 0.65);
        [-1, 1].forEach((side) => {
            const arm = new THREE.Mesh(armGeo, fabricMaterial.clone());
            arm.position.set(side * (fixture.width * 0.42), seatHeight + (armHeight * 0.1) - (fixture.height / 2), fixture.depth * 0.04);
            root.add(arm);
            highlightMeshes.push(arm);
        });

        /* Turned legs */
        const legGeo = new THREE.CylinderGeometry(0.04, 0.05, seatHeight * 0.55, 8);
        [{ x: -0.34, z: -0.32 }, { x: 0.34, z: -0.32 }, { x: -0.34, z: 0.32 }, { x: 0.34, z: 0.32 }].forEach((p) => {
            const leg = new THREE.Mesh(legGeo, legMaterial.clone());
            leg.position.set(p.x * fixture.width, -(fixture.height / 2) + (seatHeight * 0.55) / 2, p.z * fixture.depth);
            root.add(leg);
        });
    } else if (styleVariant === "accent") {
        /* Accent chair — slim, modern, metal legs, open sides */
        const seatGeo = new THREE.BoxGeometry(fixture.width * 0.86, fixture.height * 0.1, fixture.depth * 0.8);
        const seatMesh = new THREE.Mesh(seatGeo, cushionMaterial);
        seatMesh.position.set(0, seatHeight - (fixture.height / 2), fixture.depth * 0.02);
        root.add(seatMesh);
        highlightMeshes.push(seatMesh);
        outlineMaterials.push(addLocalEdges(root, seatGeo, 0xcff8ff, seatMesh.position).material);

        /* Angled back */
        const backGeo = new THREE.BoxGeometry(fixture.width * 0.78, backHeight * 0.8, fixture.depth * 0.08);
        const backMesh = new THREE.Mesh(backGeo, fabricMaterial);
        backMesh.position.set(0, seatHeight + (backHeight * 0.28) - (fixture.height / 2), -(fixture.depth * 0.32));
        backMesh.rotation.x = 0.12;
        root.add(backMesh);
        highlightMeshes.push(backMesh);

        /* Slim metal legs — splayed */
        const metalLeg = createMaterial("armchair", "metal").clone();
        const legGeo = new THREE.CylinderGeometry(0.025, 0.025, seatHeight * 0.8, 6);
        [{ x: -0.38, z: -0.34, rx: 0.08, rz: -0.06 }, { x: 0.38, z: -0.34, rx: 0.08, rz: 0.06 }, { x: -0.38, z: 0.34, rx: -0.06, rz: -0.06 }, { x: 0.38, z: 0.34, rx: -0.06, rz: 0.06 }].forEach((p) => {
            const leg = new THREE.Mesh(legGeo, metalLeg.clone());
            leg.position.set(p.x * fixture.width, -(fixture.height / 2) + (seatHeight * 0.4), p.z * fixture.depth);
            leg.rotation.x = p.rx;
            leg.rotation.z = p.rz;
            root.add(leg);
            highlightMeshes.push(leg);
        });
    } else {
        /* Classic armchair (standard) — original geometry */
        const seatGeometry = new THREE.BoxGeometry(fixture.width * 0.82, fixture.height * 0.12, fixture.depth * 0.78);
        const seatMesh = new THREE.Mesh(seatGeometry, cushionMaterial);
        seatMesh.position.set(0, seatHeight - (fixture.height / 2), fixture.depth * 0.04);
        root.add(seatMesh);
        highlightMeshes.push(seatMesh);
        outlineMaterials.push(addLocalEdges(root, seatGeometry, 0xcff8ff, seatMesh.position).material);

        const backGeometry = new THREE.BoxGeometry(fixture.width * 0.76, backHeight, fixture.depth * 0.18);
        const backMesh = new THREE.Mesh(backGeometry, fabricMaterial);
        backMesh.position.set(0, seatHeight + (backHeight * 0.35) - (fixture.height / 2), -(fixture.depth * 0.36));
        root.add(backMesh);
        highlightMeshes.push(backMesh);

        const armGeometry = new THREE.BoxGeometry(fixture.width * 0.12, armHeight, fixture.depth * 0.72);
        [-1, 1].forEach((side) => {
            const arm = new THREE.Mesh(armGeometry, fabricMaterial.clone());
            arm.position.set(side * (fixture.width * 0.42), seatHeight + (armHeight * 0.2) - (fixture.height / 2), fixture.depth * 0.02);
            root.add(arm);
            highlightMeshes.push(arm);
        });

        const legGeometry = new THREE.CylinderGeometry(0.04, 0.05, seatHeight * 0.55, 8);
        [{ x: -0.34, z: -0.32 }, { x: 0.34, z: -0.32 }, { x: -0.34, z: 0.32 }, { x: 0.34, z: 0.32 }].forEach((p) => {
            const leg = new THREE.Mesh(legGeometry, legMaterial.clone());
            leg.position.set(p.x * fixture.width, -(fixture.height / 2) + (seatHeight * 0.55) / 2, p.z * fixture.depth);
            root.add(leg);
        });
    }

    return finalizeGroupedFixtureEntry(scene, fixture, root, highlightMeshes, outlineMaterials);
}

function createWardrobeFixtureEntry(scene, fixture) {
    const root = buildFixtureRoot(fixture);
    const bodyMaterial = createMaterial("wardrobe", fixture.materialVariant).clone();
    bodyMaterial.opacity = 0.94;
    const doorMaterial = createMaterial("wardrobe", "bright").clone();
    doorMaterial.opacity = 0.9;
    const handleMaterial = new THREE.MeshPhysicalMaterial({ color: 0xd6dde3, emissive: 0x243241, emissiveIntensity: 0.18, metalness: 0.68, roughness: 0.22, transparent: true, opacity: 0.86 });
    const highlightMeshes = [];
    const outlineMaterials = [];

    const bodyGeometry = new THREE.BoxGeometry(fixture.width, fixture.height, fixture.depth);
    const bodyMesh = new THREE.Mesh(bodyGeometry, bodyMaterial);
    root.add(bodyMesh);
    highlightMeshes.push(bodyMesh);
    outlineMaterials.push(addLocalEdges(root, bodyGeometry, 0xcff8ff, bodyMesh.position).material);

    const doorCount = Math.max(2, Math.min(4, Math.round(fixture.width / 1.3)));
    const doorWidth = (fixture.width * 0.94) / doorCount;
    const doorGeometry = new THREE.BoxGeometry(doorWidth * 0.92, fixture.height * 0.92, 0.03);
    const handleGeometry = new THREE.CylinderGeometry(0.025, 0.025, fixture.height * 0.08, 8);

    for (let i = 0; i < doorCount; i++) {
        const xOffset = -(fixture.width * 0.47) + (doorWidth * 0.5) + (i * doorWidth);
        const door = new THREE.Mesh(doorGeometry, doorMaterial.clone());
        door.position.set(xOffset, 0, fixture.depth / 2 - 0.01);
        root.add(door);
        highlightMeshes.push(door);

        const handle = new THREE.Mesh(handleGeometry, handleMaterial.clone());
        handle.position.set(xOffset + (doorWidth * 0.35), fixture.height * 0.06, fixture.depth / 2 + 0.02);
        root.add(handle);
        highlightMeshes.push(handle);
    }

    const crownGeometry = new THREE.BoxGeometry(fixture.width * 1.02, fixture.height * 0.02, fixture.depth * 1.02);
    const crownMesh = new THREE.Mesh(crownGeometry, bodyMaterial.clone());
    crownMesh.position.set(0, fixture.height / 2 + fixture.height * 0.01, 0);
    root.add(crownMesh);
    highlightMeshes.push(crownMesh);

    return finalizeGroupedFixtureEntry(scene, fixture, root, highlightMeshes, outlineMaterials);
}

function createConvectorFixtureEntry(scene, fixture) {
    const root = buildFixtureRoot(fixture);
    const bodyMaterial = new THREE.MeshPhysicalMaterial({ color: 0xeaeef2, emissive: 0x334155, emissiveIntensity: 0.08, metalness: 0.35, roughness: 0.42, transparent: true, opacity: 0.96 });
    const grilleMaterial = new THREE.MeshPhysicalMaterial({ color: 0xd0d6dc, emissive: 0x2a3040, emissiveIntensity: 0.1, metalness: 0.6, roughness: 0.25, transparent: true, opacity: 0.85 });
    const highlightMeshes = [];
    const outlineMaterials = [];

    const bodyGeometry = new THREE.BoxGeometry(fixture.width, fixture.height, fixture.depth);
    const bodyMesh = new THREE.Mesh(bodyGeometry, bodyMaterial);
    root.add(bodyMesh);
    highlightMeshes.push(bodyMesh);
    outlineMaterials.push(addLocalEdges(root, bodyGeometry, 0xcff8ff, bodyMesh.position).material);

    const slotCount = Math.max(3, Math.round(fixture.width / 0.25));
    const slotWidth = 0.03;
    const slotSpacing = (fixture.width * 0.88) / slotCount;
    const slotGeometry = new THREE.BoxGeometry(slotWidth, fixture.height * 0.55, fixture.depth * 0.06);
    for (let i = 0; i < slotCount; i++) {
        const xOffset = -(fixture.width * 0.44) + (slotSpacing * 0.5) + i * slotSpacing;
        const slot = new THREE.Mesh(slotGeometry, grilleMaterial.clone());
        slot.position.set(xOffset, fixture.height * 0.08, fixture.depth / 2 - 0.01);
        root.add(slot);
    }

    const topVentGeometry = new THREE.BoxGeometry(fixture.width * 0.9, 0.02, fixture.depth * 0.5);
    const topVent = new THREE.Mesh(topVentGeometry, grilleMaterial.clone());
    topVent.position.set(0, fixture.height / 2 - 0.01, 0);
    root.add(topVent);
    highlightMeshes.push(topVent);

    return finalizeGroupedFixtureEntry(scene, fixture, root, highlightMeshes, outlineMaterials);
}

function createBaseboardHeaterFixtureEntry(scene, fixture) {
    const root = buildFixtureRoot(fixture);
    const bodyMaterial = new THREE.MeshPhysicalMaterial({ color: 0xe8ecf0, emissive: 0x2a3040, emissiveIntensity: 0.06, metalness: 0.3, roughness: 0.45, transparent: true, opacity: 0.96 });
    const finMaterial = new THREE.MeshPhysicalMaterial({ color: 0xc8ced4, emissive: 0x1a2030, emissiveIntensity: 0.08, metalness: 0.58, roughness: 0.28, transparent: true, opacity: 0.82 });
    const highlightMeshes = [];
    const outlineMaterials = [];

    const bodyGeometry = new THREE.BoxGeometry(fixture.width, fixture.height, fixture.depth);
    const bodyMesh = new THREE.Mesh(bodyGeometry, bodyMaterial);
    root.add(bodyMesh);
    highlightMeshes.push(bodyMesh);
    outlineMaterials.push(addLocalEdges(root, bodyGeometry, 0xcff8ff, bodyMesh.position).material);

    const finCount = Math.max(6, Math.round(fixture.width / 0.18));
    const finSpacing = (fixture.width * 0.92) / finCount;
    const finGeometry = new THREE.BoxGeometry(0.015, fixture.height * 0.65, fixture.depth * 0.7);
    for (let i = 0; i < finCount; i++) {
        const xOffset = -(fixture.width * 0.46) + (finSpacing * 0.5) + i * finSpacing;
        const fin = new THREE.Mesh(finGeometry, finMaterial.clone());
        fin.position.set(xOffset, -fixture.height * 0.05, 0);
        root.add(fin);
    }

    const capGeometry = new THREE.BoxGeometry(fixture.width * 1.01, fixture.height * 0.12, fixture.depth * 1.01);
    const topCap = new THREE.Mesh(capGeometry, bodyMaterial.clone());
    topCap.position.set(0, fixture.height / 2 - fixture.height * 0.06, 0);
    root.add(topCap);
    highlightMeshes.push(topCap);

    return finalizeGroupedFixtureEntry(scene, fixture, root, highlightMeshes, outlineMaterials);
}

function createRadiatorFixtureEntry(scene, fixture) {
    const root = buildFixtureRoot(fixture);
    const bodyMaterial = new THREE.MeshPhysicalMaterial({ color: 0xe2e6ea, emissive: 0x28323e, emissiveIntensity: 0.08, metalness: 0.42, roughness: 0.38, transparent: true, opacity: 0.95 });
    const highlightMeshes = [];
    const outlineMaterials = [];

    const sectionCount = Math.max(4, Math.round(fixture.width / 0.35));
    const sectionWidth = (fixture.width * 0.94) / sectionCount;
    const sectionGeometry = new THREE.BoxGeometry(sectionWidth * 0.8, fixture.height, fixture.depth * 0.85);
    for (let i = 0; i < sectionCount; i++) {
        const xOffset = -(fixture.width * 0.47) + (sectionWidth * 0.5) + i * sectionWidth;
        const section = new THREE.Mesh(sectionGeometry, bodyMaterial.clone());
        section.position.set(xOffset, 0, 0);
        root.add(section);
        highlightMeshes.push(section);
        if (i === 0) {
            outlineMaterials.push(addLocalEdges(root, sectionGeometry, 0xcff8ff, section.position).material);
        }
    }

    const connectorGeometry = new THREE.CylinderGeometry(fixture.height * 0.035, fixture.height * 0.035, fixture.width * 0.96, 10);
    [fixture.height * 0.35, -fixture.height * 0.35].forEach((yOffset) => {
        const connector = new THREE.Mesh(connectorGeometry, bodyMaterial.clone());
        connector.rotation.z = Math.PI / 2;
        connector.position.set(0, yOffset, 0);
        root.add(connector);
        highlightMeshes.push(connector);
    });

    return finalizeGroupedFixtureEntry(scene, fixture, root, highlightMeshes, outlineMaterials);
}

function createFireplaceFixtureEntry(scene, fixture, styleVariant = "standard") {
    const root = buildFixtureRoot(fixture);
    const mantelMaterial = createMaterial("fireplace", fixture.materialVariant).clone();
    mantelMaterial.opacity = 0.96;
    const fireplaceInsideMaterial = new THREE.MeshPhysicalMaterial({
        color: 0x1a1412, emissive: 0x3d1a08, emissiveIntensity: 0.32,
        roughness: 0.92, metalness: 0.06, transparent: true, opacity: 0.94
    });
    const highlightMeshes = [];
    const outlineMaterials = [];

    if (styleVariant === "modern") {
        /* Modern: flat, minimal, matte black surround, no mantel overhang */
        const surroundMat = createMaterial("fireplace", "matteBlack").clone();
        surroundMat.opacity = 0.96;
        const outerGeo = new THREE.BoxGeometry(fixture.width, fixture.height, fixture.depth);
        const outer = new THREE.Mesh(outerGeo, surroundMat);
        root.add(outer); highlightMeshes.push(outer);
        outlineMaterials.push(addLocalEdges(root, outerGeo, 0xcff8ff, outer.position).material);

        /* Wide opening, taller */
        const openW = fixture.width * 0.74;
        const openH = fixture.height * 0.56;
        const openGeo = new THREE.BoxGeometry(openW, openH, fixture.depth * 0.78);
        const openMesh = new THREE.Mesh(openGeo, fireplaceInsideMaterial);
        openMesh.position.set(0, -(fixture.height * 0.04), fixture.depth * 0.04);
        root.add(openMesh); highlightMeshes.push(openMesh);

        /* Glass panel hint */
        const glassMat = new THREE.MeshPhysicalMaterial({
            color: 0x88aacc, roughness: 0.05, metalness: 0.1,
            transparent: true, opacity: 0.25, transmission: 0.6
        });
        const glassGeo = new THREE.BoxGeometry(openW * 0.98, openH * 0.96, 0.02);
        const glass = new THREE.Mesh(glassGeo, glassMat);
        glass.position.set(0, openMesh.position.y, (fixture.depth / 2) - 0.02);
        root.add(glass);

    } else if (styleVariant === "linear") {
        /* Linear: wide and low horizontal fire strip */
        const bodyGeo = new THREE.BoxGeometry(fixture.width, fixture.height, fixture.depth);
        const body = new THREE.Mesh(bodyGeo, mantelMaterial);
        root.add(body); highlightMeshes.push(body);
        outlineMaterials.push(addLocalEdges(root, bodyGeo, 0xcff8ff, body.position).material);

        /* Long narrow opening */
        const openW = fixture.width * 0.85;
        const openH = fixture.height * 0.32;
        const openGeo = new THREE.BoxGeometry(openW, openH, fixture.depth * 0.78);
        const openMesh = new THREE.Mesh(openGeo, fireplaceInsideMaterial);
        openMesh.position.set(0, -(fixture.height * 0.1), fixture.depth * 0.04);
        root.add(openMesh); highlightMeshes.push(openMesh);

        /* Thin decorative ledge */
        const ledgeGeo = new THREE.BoxGeometry(fixture.width * 1.02, 0.04, fixture.depth * 0.6);
        const ledge = new THREE.Mesh(ledgeGeo, mantelMaterial.clone());
        ledge.position.set(0, fixture.height * 0.35, fixture.depth * 0.1);
        root.add(ledge);

    } else {
        /* Standard classic fireplace */
        const outerGeometry = new THREE.BoxGeometry(fixture.width, fixture.height, fixture.depth);
        const outerMesh = new THREE.Mesh(outerGeometry, mantelMaterial);
        root.add(outerMesh); highlightMeshes.push(outerMesh);
        outlineMaterials.push(addLocalEdges(root, outerGeometry, 0xcff8ff, outerMesh.position).material);

        const mantelGeometry = new THREE.BoxGeometry(fixture.width * 1.08, fixture.height * 0.06, fixture.depth * 1.04);
        const mantelMesh = new THREE.Mesh(mantelGeometry, mantelMaterial.clone());
        mantelMesh.position.set(0, (fixture.height * 0.32), 0);
        root.add(mantelMesh); highlightMeshes.push(mantelMesh);

        const openingWidth = fixture.width * 0.62;
        const openingHeight = fixture.height * 0.52;
        const openingGeometry = new THREE.BoxGeometry(openingWidth, openingHeight, fixture.depth * 0.78);
        const openingMesh = new THREE.Mesh(openingGeometry, fireplaceInsideMaterial);
        openingMesh.position.set(0, -(fixture.height * 0.08), fixture.depth * 0.04);
        root.add(openingMesh); highlightMeshes.push(openingMesh);
    }

    return finalizeGroupedFixtureEntry(scene, fixture, root, highlightMeshes, outlineMaterials);
}

/* ---------------------------------------------------------------------------
   Toilet — style variants: standard, elongated, compact, wallHung
--------------------------------------------------------------------------- */
function createToiletFixtureEntry(scene, fixture, styleVariant = "standard") {
    const root = buildFixtureRoot(fixture);
    const ceramicMat = new THREE.MeshPhysicalMaterial({
        color: 0xf5f5f2, emissive: 0xeaeae6, emissiveIntensity: 0.05,
        roughness: 0.25, metalness: 0.04, transparent: true, opacity: 0.96
    });
    const lidMat = new THREE.MeshPhysicalMaterial({
        color: 0xfcfcfa, emissive: 0xf2f2ee, emissiveIntensity: 0.06,
        roughness: 0.2, metalness: 0.03, transparent: true, opacity: 0.97
    });
    const chromeMat = new THREE.MeshPhysicalMaterial({
        color: 0xd8d8d8, metalness: 0.82, roughness: 0.15, transparent: true, opacity: 0.9
    });
    const highlightMeshes = [];
    const outlineMaterials = [];

    const W = fixture.width;
    const D = fixture.depth;
    const H = fixture.height;
    const isWallHung = styleVariant === "wallHung";
    const isCompact = styleVariant === "compact";
    const isElongated = styleVariant === "elongated";

    if (isWallHung) {
        /* ═══ WALL-HUNG TOILET ═══
           Compact ceramic body, no base, no tank, no reservoir.
           Cistern is concealed inside wall. Only the bowl hangs on the wall. */
        const bodyW = W * 0.82;
        const bodyD = D * 0.72;
        const bodyH = H * 0.48;

        /* Main body — smooth oval cylinder (horizontal oval cross-section) */
        const bodyGeo = new THREE.CylinderGeometry(0.5, 0.46, bodyH, 28, 1, false);
        const bodyMesh = new THREE.Mesh(bodyGeo, ceramicMat.clone());
        bodyMesh.scale.set(bodyW, 1, bodyD);
        bodyMesh.position.set(0, -(H * 0.12), D * 0.04);
        root.add(bodyMesh);
        highlightMeshes.push(bodyMesh);
        outlineMaterials.push(addLocalEdges(root, bodyGeo, 0xecf0f0, bodyMesh.position).material);

        /* Bowl depression inside */
        const bowlGeo = new THREE.CylinderGeometry(0.42, 0.34, bodyH * 0.55, 22);
        const bowlMat2 = new THREE.MeshPhysicalMaterial({
            color: 0xe4e8ec, roughness: 0.4, metalness: 0.02, transparent: true, opacity: 0.5
        });
        const bowlMesh = new THREE.Mesh(bowlGeo, bowlMat2);
        bowlMesh.scale.set(bodyW, 1, bodyD * 0.82);
        bowlMesh.position.set(0, bodyH * 0.15 - H * 0.12, D * 0.06);
        root.add(bowlMesh);
        highlightMeshes.push(bowlMesh);

        /* Seat / Lid — flat oval disc on top */
        const lidGeo = new THREE.CylinderGeometry(0.48, 0.47, 0.03, 28);
        const lidMesh = new THREE.Mesh(lidGeo, lidMat.clone());
        lidMesh.scale.set(bodyW, 1, bodyD * 0.92);
        lidMesh.position.set(0, bodyH * 0.5 - H * 0.12 + 0.015, D * 0.04);
        root.add(lidMesh);
        highlightMeshes.push(lidMesh);

        /* Chrome flush plate on wall — small rectangle with two push buttons */
        const fpW = W * 0.22, fpH = H * 0.1;
        const fpGeo = new THREE.BoxGeometry(fpW, fpH, 0.015);
        const fpMesh = new THREE.Mesh(fpGeo, chromeMat.clone());
        fpMesh.position.set(0, H * 0.22, -(D * 0.48));
        root.add(fpMesh);
        highlightMeshes.push(fpMesh);
        const btnGeo = new THREE.CylinderGeometry(fpW * 0.14, fpW * 0.14, 0.012, 10);
        [-1, 1].forEach((sx) => {
            const btn = new THREE.Mesh(btnGeo, chromeMat.clone());
            btn.rotation.x = Math.PI / 2;
            btn.position.set(fpW * 0.22 * sx, H * 0.22, -(D * 0.47));
            root.add(btn);
            highlightMeshes.push(btn);
        });

    } else {
        /* ═══ FLOOR-STANDING (standard / elongated / compact) ═══ */
        const bowlScale = isElongated ? 1.12 : isCompact ? 0.86 : 1.0;

        /* Pedestal base — ceramic cylinder, wider at floor */
        const baseTopR = W * 0.28;
        const baseBotR = W * 0.32;
        const baseH = H * 0.22;
        const baseGeo = new THREE.CylinderGeometry(baseTopR, baseBotR, baseH, 24);
        const baseMesh = new THREE.Mesh(baseGeo, ceramicMat.clone());
        baseMesh.position.set(0, -(H * 0.38), D * 0.04);
        baseMesh.scale.set(1, 1, bowlScale * 0.82);
        root.add(baseMesh);
        highlightMeshes.push(baseMesh);
        outlineMaterials.push(addLocalEdges(root, baseGeo, 0xecf0f0, baseMesh.position).material);

        /* Bowl — smooth oval cylinder resembling toilet bowl */
        const bwRadW = W * 0.44;
        const bwRadD = D * 0.38 * bowlScale;
        const bwH = H * 0.28;
        const bwGeo = new THREE.CylinderGeometry(0.5, 0.44, bwH, 26, 1, false);
        const bwMesh = new THREE.Mesh(bwGeo, ceramicMat.clone());
        bwMesh.scale.set(bwRadW * 2, 1, bwRadD * 2);
        bwMesh.position.set(0, -(H * 0.14), D * 0.06);
        root.add(bwMesh);
        highlightMeshes.push(bwMesh);

        /* Seat ring */
        const stGeo = new THREE.TorusGeometry(0.5, 0.025, 8, 28);
        const stMesh = new THREE.Mesh(stGeo, lidMat.clone());
        stMesh.rotation.x = Math.PI / 2;
        stMesh.scale.set(bwRadW * 1.98, bwRadD * 1.98, 1);
        stMesh.position.set(0, -(H * 0.01), D * 0.06);
        root.add(stMesh);
        highlightMeshes.push(stMesh);

        /* Lid — oval disc */
        const lidGeo = new THREE.CylinderGeometry(0.48, 0.47, 0.025, 26);
        const lidMesh = new THREE.Mesh(lidGeo, lidMat.clone());
        lidMesh.scale.set(bwRadW * 2, 1, bwRadD * 2);
        lidMesh.position.set(0, H * 0.01, D * 0.06);
        root.add(lidMesh);
        highlightMeshes.push(lidMesh);

        /* Tank — rectangular box behind the bowl */
        const tkW = W * 0.56, tkH = H * 0.3, tkD = D * 0.18;
        const tkGeo = new THREE.BoxGeometry(tkW, tkH, tkD);
        const tkMesh = new THREE.Mesh(tkGeo, ceramicMat.clone());
        tkMesh.position.set(0, H * 0.06, -(D * 0.32));
        root.add(tkMesh);
        highlightMeshes.push(tkMesh);
        outlineMaterials.push(addLocalEdges(root, tkGeo, 0xecf0f0, tkMesh.position).material);

        /* Tank lid — slightly wider overhang */
        const tlGeo = new THREE.BoxGeometry(tkW * 1.06, 0.025, tkD * 1.08);
        const tlMesh = new THREE.Mesh(tlGeo, lidMat.clone());
        tlMesh.position.set(0, H * 0.22, -(D * 0.32));
        root.add(tlMesh);
        highlightMeshes.push(tlMesh);

        /* Flush lever */
        const lvGeo = new THREE.CylinderGeometry(0.01, 0.01, W * 0.1, 6);
        const lvMesh = new THREE.Mesh(lvGeo, chromeMat.clone());
        lvMesh.rotation.z = Math.PI / 2;
        lvMesh.position.set(W * 0.32, H * 0.19, -(D * 0.3));
        root.add(lvMesh);
        highlightMeshes.push(lvMesh);
    }

    return finalizeGroupedFixtureEntry(scene, fixture, root, highlightMeshes, outlineMaterials);
}

/* ---------------------------------------------------------------------------
   Bath — realistic tub geometry (box-based construction)
   Variants: standard (alcove), freestanding, clawfoot, corner, walkIn
--------------------------------------------------------------------------- */
function createBathFixtureEntry(scene, fixture, styleVariant = "standard") {
    const root = buildFixtureRoot(fixture);
    const shellMat = new THREE.MeshPhysicalMaterial({
        color: 0xf5f5f0, emissive: 0xeaeae4, emissiveIntensity: 0.04,
        roughness: 0.22, metalness: 0.04, transparent: true, opacity: 0.96
    });
    const innerMat = new THREE.MeshPhysicalMaterial({
        color: 0xe8eef4, emissive: 0xd8e2ea, emissiveIntensity: 0.03,
        roughness: 0.3, metalness: 0.02, transparent: true, opacity: 0.65
    });
    const chromeMat = new THREE.MeshPhysicalMaterial({
        color: 0xd0d0d0, metalness: 0.82, roughness: 0.15, transparent: true, opacity: 0.92
    });
    const highlightMeshes = [];
    const outlineMaterials = [];

    const W = fixture.width;
    const D = fixture.depth;
    const H = fixture.height;
    const wallT = Math.min(W, D) * 0.06;
    const isFreestanding = styleVariant === "freestanding";
    const isClawfoot = styleVariant === "clawfoot";
    const isCorner = styleVariant === "corner";
    const isWalkIn = styleVariant === "walkIn";

    if (isCorner) {
        /* ═══ CORNER TUB — quarter-circle ═══ */
        const outerR = Math.min(W, D) * 0.5;
        const wallGeo = new THREE.CylinderGeometry(outerR, outerR, H, 32, 1, true, 0, Math.PI / 2);
        const wallMesh = new THREE.Mesh(wallGeo, shellMat.clone());
        root.add(wallMesh); highlightMeshes.push(wallMesh);
        outlineMaterials.push(addLocalEdges(root, wallGeo, 0xecf0f0, wallMesh.position).material);
        const w1Geo = new THREE.BoxGeometry(outerR, H, wallT);
        const w1 = new THREE.Mesh(w1Geo, shellMat.clone());
        w1.position.set(outerR * 0.5, 0, wallT * 0.5);
        root.add(w1); highlightMeshes.push(w1);
        const w2Geo = new THREE.BoxGeometry(wallT, H, outerR);
        const w2 = new THREE.Mesh(w2Geo, shellMat.clone());
        w2.position.set(wallT * 0.5, 0, outerR * 0.5);
        root.add(w2); highlightMeshes.push(w2);
        const flGeo = new THREE.CircleGeometry(outerR - wallT, 32, 0, Math.PI / 2);
        const fl = new THREE.Mesh(flGeo, innerMat.clone());
        fl.rotation.x = -Math.PI / 2;
        fl.position.set(0, -(H * 0.48), 0);
        root.add(fl); highlightMeshes.push(fl);
        const rimGeo = new THREE.TorusGeometry(outerR, wallT * 0.55, 8, 32, Math.PI / 2);
        const rimMesh = new THREE.Mesh(rimGeo, shellMat.clone());
        rimMesh.rotation.x = Math.PI / 2;
        rimMesh.position.set(0, H * 0.48, 0);
        root.add(rimMesh); highlightMeshes.push(rimMesh);

    } else if (isFreestanding || isClawfoot) {
        /* ═══ FREESTANDING / CLAWFOOT ═══
           Realistic curved profile using LatheGeometry revolved around Y axis,
           then scaled into an oval. Slipper effect raises the back end. */

        const segCount = 40;
        const slipperRaise = isClawfoot ? H * 0.38 : H * 0.18;

        /* ── Outer shell profile ──
           Points define cross-section from center-bottom outward and up.
           x = radius from center, y = height (normalized, −0.5 → +0.5) */
        const outerPts = [];
        const oRings = 20;
        for (let i = 0; i <= oRings; i++) {
            const t = i / oRings;                        /* 0 = bottom, 1 = rim */
            const y = (t - 0.5) * H;                     /* −H/2 → +H/2       */
            /* Realistic radius curve: narrow base, belly, slight waist, rim flare */
            let r;
            if (t < 0.06) {
                /* Flat bottom transition */
                r = 0.34 + 0.04 * (t / 0.06);
            } else if (t < 0.55) {
                /* Belly expansion – smooth sinusoidal bulge */
                const bt = (t - 0.06) / 0.49;
                r = 0.38 + 0.12 * Math.sin(bt * Math.PI * 0.5);
            } else if (t < 0.85) {
                /* Upper body – gentle inward waist */
                const wt = (t - 0.55) / 0.30;
                r = 0.50 - 0.015 * Math.sin(wt * Math.PI);
            } else {
                /* Rim flare – outward roll */
                const rt = (t - 0.85) / 0.15;
                r = 0.485 + 0.035 * rt;
            }
            outerPts.push(new THREE.Vector2(r, y));
        }
        const outerGeo = new THREE.LatheGeometry(outerPts, segCount);

        /* Slipper: raise back-end top vertices */
        const oPos = outerGeo.getAttribute("position");
        for (let i = 0; i < oPos.count; i++) {
            const py = oPos.getY(i);
            const pz = oPos.getZ(i);
            if (py > 0 && pz < 0) {
                const zF = Math.abs(pz) / (0.52 * D);
                const yF = Math.max(0, py / (H * 0.5));
                oPos.setY(i, py + slipperRaise * zF * yF);
            }
        }
        outerGeo.computeVertexNormals();
        const outerMesh = new THREE.Mesh(outerGeo, shellMat.clone());
        outerMesh.scale.set(W, 1, D);
        root.add(outerMesh); highlightMeshes.push(outerMesh);
        outlineMaterials.push(addLocalEdges(root, outerGeo, 0xecf0f0, outerMesh.position).material);

        /* ── Flat bottom disc ── */
        const botGeo = new THREE.CircleGeometry(0.5, segCount);
        const botMesh = new THREE.Mesh(botGeo, innerMat.clone());
        botMesh.rotation.x = -Math.PI / 2;
        botMesh.scale.set(W * 0.68, D * 0.68, 1);
        botMesh.position.set(0, -(H * 0.49), 0);
        root.add(botMesh); highlightMeshes.push(botMesh);

        /* ── Inner basin (curved) ── */
        const innerPts = [];
        const iRings = 14;
        for (let i = 0; i <= iRings; i++) {
            const t = i / iRings;
            const y = (t - 0.5) * H * 0.7 + H * 0.06;
            let r;
            if (t < 0.1) {
                r = 0.05 + 0.25 * (t / 0.1);
            } else if (t < 0.6) {
                const bt = (t - 0.1) / 0.5;
                r = 0.30 + 0.12 * Math.sin(bt * Math.PI * 0.5);
            } else {
                const ut = (t - 0.6) / 0.4;
                r = 0.42 + 0.03 * ut;
            }
            innerPts.push(new THREE.Vector2(r, y));
        }
        const inGeo = new THREE.LatheGeometry(innerPts, 32);
        const iPos = inGeo.getAttribute("position");
        const innerRaise = slipperRaise * 0.8;
        for (let i = 0; i < iPos.count; i++) {
            const py = iPos.getY(i);
            const pz = iPos.getZ(i);
            if (py > 0 && pz < 0) {
                const zF = Math.abs(pz) / (0.45 * D);
                const yF = Math.max(0, py / (H * 0.35));
                iPos.setY(i, py + innerRaise * zF * yF);
            }
        }
        inGeo.computeVertexNormals();
        const inMesh = new THREE.Mesh(inGeo, innerMat.clone());
        inMesh.scale.set(W - wallT * 2, 1, D - wallT * 2);
        inMesh.position.set(0, 0, 0);
        root.add(inMesh); highlightMeshes.push(inMesh);

        /* ── Rolled rim — torus lip ── */
        const rimGeo = new THREE.TorusGeometry(0.5, wallT * 0.5, 8, segCount);
        const rPos = rimGeo.getAttribute("position");
        for (let i = 0; i < rPos.count; i++) {
            const pz = rPos.getZ(i);
            if (pz < 0) {
                const zF = Math.abs(pz) / 0.5;
                rPos.setY(i, rPos.getY(i) + slipperRaise * zF * 0.65);
            }
        }
        rimGeo.computeVertexNormals();
        const rimMesh = new THREE.Mesh(rimGeo, shellMat.clone());
        rimMesh.rotation.x = Math.PI / 2;
        rimMesh.scale.set(W, D, 1);
        rimMesh.position.set(0, H * 0.49, 0);
        root.add(rimMesh); highlightMeshes.push(rimMesh);

        /* ── Feet ── */
        const footMat = new THREE.MeshPhysicalMaterial({
            color: isClawfoot ? 0xc9a94e : 0xa8a8a8,
            metalness: isClawfoot ? 0.78 : 0.5,
            roughness: isClawfoot ? 0.22 : 0.35
        });
        const footY = -(H * 0.5);
        if (isClawfoot) {
            /* Classic claw feet — tapered cabriole legs with ornate paw balls */
            const legH = H * 0.24;
            const legTopR = W * 0.018;
            const legBotR = W * 0.032;
            const pawR = W * 0.048;
            /* Cabriole leg profile (S-curve) via lathe */
            const legPts = [];
            for (let i = 0; i <= 8; i++) {
                const lt = i / 8;
                const ly = lt * legH;
                const lr = legTopR + (legBotR - legTopR) * (0.5 + 0.5 * Math.sin((lt - 0.5) * Math.PI));
                legPts.push(new THREE.Vector2(lr, ly));
            }
            const legGeo = new THREE.LatheGeometry(legPts, 8);
            const pawGeo = new THREE.SphereGeometry(pawR, 10, 8);
            [[-1, 1], [1, 1], [-1, -1], [1, -1]].forEach(([sx, sz]) => {
                const leg = new THREE.Mesh(legGeo, footMat.clone());
                leg.position.set(W * 0.32 * sx, footY - legH * 0.4, D * 0.28 * sz);
                root.add(leg); highlightMeshes.push(leg);
                const paw = new THREE.Mesh(pawGeo, footMat.clone());
                paw.position.set(W * 0.32 * sx, footY - legH * 0.85, D * 0.28 * sz);
                paw.scale.set(1.15, 0.45, 1.5);
                root.add(paw); highlightMeshes.push(paw);
            });
        } else {
            /* Modern freestanding — sleek cylindrical pads */
            const padGeo = new THREE.CylinderGeometry(W * 0.03, W * 0.038, H * 0.025, 12);
            [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([sx, sz]) => {
                const pad = new THREE.Mesh(padGeo, footMat.clone());
                pad.position.set(W * 0.34 * sx, footY - H * 0.008, D * 0.3 * sz);
                root.add(pad); highlightMeshes.push(pad);
            });
        }

        /* ── Faucet + spout ── */
        const fpGeo = new THREE.CylinderGeometry(0.018, 0.02, H * 0.32, 8);
        const fpMesh = new THREE.Mesh(fpGeo, chromeMat.clone());
        fpMesh.position.set(0, H * 0.22, -(D * 0.42));
        root.add(fpMesh); highlightMeshes.push(fpMesh);
        /* Curved gooseneck spout */
        const spoutCurve = new THREE.QuadraticBezierCurve3(
            new THREE.Vector3(0, H * 0.36, -(D * 0.42)),
            new THREE.Vector3(0, H * 0.42, -(D * 0.38)),
            new THREE.Vector3(0, H * 0.38, -(D * 0.32))
        );
        const spoutGeo = new THREE.TubeGeometry(spoutCurve, 12, 0.012, 8, false);
        const spMesh = new THREE.Mesh(spoutGeo, chromeMat.clone());
        root.add(spMesh); highlightMeshes.push(spMesh);
        /* Hot/cold handles */
        const hGeo = new THREE.CylinderGeometry(0.012, 0.012, H * 0.06, 6);
        [-1, 1].forEach((sx) => {
            const h = new THREE.Mesh(hGeo, chromeMat.clone());
            h.position.set(W * 0.05 * sx, H * 0.2, -(D * 0.42));
            root.add(h); highlightMeshes.push(h);
        });

    } else if (isWalkIn) {
        /* ═══ WALK-IN TUB — tall rectangular with door ═══ */
        const fGeo = new THREE.BoxGeometry(W, H, wallT);
        const fM = new THREE.Mesh(fGeo, shellMat.clone());
        fM.position.set(0, 0, D * 0.5 - wallT * 0.5);
        root.add(fM); highlightMeshes.push(fM);
        outlineMaterials.push(addLocalEdges(root, fGeo, 0xecf0f0, fM.position).material);
        const bkGeo = new THREE.BoxGeometry(W, H, wallT);
        const bkM = new THREE.Mesh(bkGeo, shellMat.clone());
        bkM.position.set(0, 0, -(D * 0.5 - wallT * 0.5));
        root.add(bkM); highlightMeshes.push(bkM);
        const lGeo = new THREE.BoxGeometry(wallT, H, D - wallT * 2);
        const lM = new THREE.Mesh(lGeo, shellMat.clone());
        lM.position.set(-(W * 0.5 - wallT * 0.5), 0, 0);
        root.add(lM); highlightMeshes.push(lM);
        const rGeo = new THREE.BoxGeometry(wallT, H, D - wallT * 2);
        const rM = new THREE.Mesh(rGeo, shellMat.clone());
        rM.position.set(W * 0.5 - wallT * 0.5, 0, 0);
        root.add(rM); highlightMeshes.push(rM);
        /* Bottom + inner */
        const btGeo = new THREE.BoxGeometry(W - wallT * 2, wallT, D - wallT * 2);
        const btM = new THREE.Mesh(btGeo, innerMat.clone());
        btM.position.set(0, -(H * 0.5 - wallT * 0.5), 0);
        root.add(btM); highlightMeshes.push(btM);
        const inGeo = new THREE.BoxGeometry(W - wallT * 3, H * 0.6, D - wallT * 3);
        const inM = new THREE.Mesh(inGeo, innerMat.clone());
        inM.position.set(0, H * 0.05, 0);
        root.add(inM); highlightMeshes.push(inM);
        /* Glass door */
        const dGeo = new THREE.BoxGeometry(W * 0.35, H * 0.7, 0.015);
        const dMat = new THREE.MeshPhysicalMaterial({
            color: 0xd4eaf0, metalness: 0.08, roughness: 0.35, transparent: true, opacity: 0.3
        });
        const dM = new THREE.Mesh(dGeo, dMat);
        dM.position.set(W * 0.12, -(H * 0.1), D * 0.5);
        root.add(dM); highlightMeshes.push(dM);
        const hdGeo = new THREE.CylinderGeometry(0.01, 0.01, W * 0.06, 6);
        const hdM = new THREE.Mesh(hdGeo, chromeMat.clone());
        hdM.rotation.z = Math.PI / 2;
        hdM.position.set(W * 0.24, 0, D * 0.51);
        root.add(hdM); highlightMeshes.push(hdM);

    } else {
        /* ═══ STANDARD / ALCOVE TUB ═══
           Rectangular tub with thick walls, flat rim, inner basin.
           4 wall panels + bottom + inner depression + rim strips. */
        const fGeo = new THREE.BoxGeometry(W, H, wallT);
        const fM = new THREE.Mesh(fGeo, shellMat.clone());
        fM.position.set(0, 0, D * 0.5 - wallT * 0.5);
        root.add(fM); highlightMeshes.push(fM);
        outlineMaterials.push(addLocalEdges(root, fGeo, 0xecf0f0, fM.position).material);
        const bkGeo = new THREE.BoxGeometry(W, H, wallT);
        const bkM = new THREE.Mesh(bkGeo, shellMat.clone());
        bkM.position.set(0, 0, -(D * 0.5 - wallT * 0.5));
        root.add(bkM); highlightMeshes.push(bkM);
        const lGeo = new THREE.BoxGeometry(wallT, H, D - wallT * 2);
        const lM = new THREE.Mesh(lGeo, shellMat.clone());
        lM.position.set(-(W * 0.5 - wallT * 0.5), 0, 0);
        root.add(lM); highlightMeshes.push(lM);
        const rGeo = new THREE.BoxGeometry(wallT, H, D - wallT * 2);
        const rM = new THREE.Mesh(rGeo, shellMat.clone());
        rM.position.set(W * 0.5 - wallT * 0.5, 0, 0);
        root.add(rM); highlightMeshes.push(rM);

        /* Bottom */
        const btGeo = new THREE.BoxGeometry(W - wallT * 2, wallT, D - wallT * 2);
        const btM = new THREE.Mesh(btGeo, innerMat.clone());
        btM.position.set(0, -(H * 0.5 - wallT * 0.5), 0);
        root.add(btM); highlightMeshes.push(btM);

        /* Inner basin */
        const inGeo = new THREE.BoxGeometry(W - wallT * 3, H * 0.55, D - wallT * 3);
        const inM = new THREE.Mesh(inGeo, innerMat.clone());
        inM.position.set(0, H * 0.06, 0);
        root.add(inM); highlightMeshes.push(inM);

        /* Flat rim strips along top */
        const rimH = wallT * 0.6;
        const rimY = H * 0.5 - rimH * 0.5;
        const rfGeo = new THREE.BoxGeometry(W + wallT * 0.3, rimH, wallT * 1.5);
        const rfM = new THREE.Mesh(rfGeo, shellMat.clone());
        rfM.position.set(0, rimY, D * 0.5 - wallT * 0.3);
        root.add(rfM); highlightMeshes.push(rfM);
        const rbM = new THREE.Mesh(rfGeo.clone(), shellMat.clone());
        rbM.position.set(0, rimY, -(D * 0.5 - wallT * 0.3));
        root.add(rbM); highlightMeshes.push(rbM);
        const rlGeo = new THREE.BoxGeometry(wallT * 1.5, rimH, D);
        const rlM = new THREE.Mesh(rlGeo, shellMat.clone());
        rlM.position.set(-(W * 0.5 - wallT * 0.3), rimY, 0);
        root.add(rlM); highlightMeshes.push(rlM);
        const rrM = new THREE.Mesh(rlGeo.clone(), shellMat.clone());
        rrM.position.set(W * 0.5 - wallT * 0.3, rimY, 0);
        root.add(rrM); highlightMeshes.push(rrM);

        /* Faucet + spout + handles */
        const fcGeo = new THREE.CylinderGeometry(0.02, 0.02, H * 0.22, 8);
        const fcM = new THREE.Mesh(fcGeo, chromeMat.clone());
        fcM.position.set(0, H * 0.18, -(D * 0.46));
        root.add(fcM); highlightMeshes.push(fcM);
        const spGeo = new THREE.CylinderGeometry(0.012, 0.012, D * 0.08, 6);
        const spM = new THREE.Mesh(spGeo, chromeMat.clone());
        spM.rotation.x = Math.PI / 2;
        spM.position.set(0, H * 0.26, -(D * 0.42));
        root.add(spM); highlightMeshes.push(spM);
        const thGeo = new THREE.CylinderGeometry(0.015, 0.015, H * 0.06, 8);
        [-1, 1].forEach((sx) => {
            const th = new THREE.Mesh(thGeo, chromeMat.clone());
            th.position.set(W * 0.06 * sx, H * 0.18, -(D * 0.46));
            root.add(th); highlightMeshes.push(th);
        });
    }

    return finalizeGroupedFixtureEntry(scene, fixture, root, highlightMeshes, outlineMaterials);
}

/* ---------------------------------------------------------------------------
   Sink variants: pedestal, vessel, wall-mount
--------------------------------------------------------------------------- */
function createPedestalSinkEntry(scene, fixture, root) {
    const ceramicMat = createMaterial("vanity", "bright").clone();
    ceramicMat.opacity = 0.94;
    const hlMeshes = [];
    const outMats = [];

    /* pedestal column */
    const colGeo = new THREE.CylinderGeometry(fixture.width * 0.12, fixture.width * 0.18, fixture.height * 0.72, 18);
    const colMesh = new THREE.Mesh(colGeo, ceramicMat.clone());
    colMesh.position.set(0, -(fixture.height * 0.14), 0);
    root.add(colMesh);
    hlMeshes.push(colMesh);
    outMats.push(addLocalEdges(root, colGeo, 0xcff8ff, colMesh.position).material);

    /* basin */
    const basinGeo = new THREE.CylinderGeometry(fixture.width * 0.42, fixture.width * 0.38, fixture.height * 0.18, 24);
    const basinMesh = new THREE.Mesh(basinGeo, ceramicMat.clone());
    basinMesh.position.set(0, fixture.height * 0.28, 0);
    root.add(basinMesh);
    hlMeshes.push(basinMesh);
    outMats.push(addLocalEdges(root, basinGeo, 0xecffff, basinMesh.position).material);

    /* faucet accent */
    const faucetGeo = new THREE.CylinderGeometry(0.02, 0.02, fixture.height * 0.18, 8);
    const faucetMat = new THREE.MeshPhysicalMaterial({ color: 0xd0d0d0, metalness: 0.78, roughness: 0.2 });
    const faucetMesh = new THREE.Mesh(faucetGeo, faucetMat);
    faucetMesh.position.set(0, fixture.height * 0.38, -(fixture.depth * 0.2));
    root.add(faucetMesh);
    hlMeshes.push(faucetMesh);

    return finalizeGroupedFixtureEntry(scene, fixture, root, hlMeshes, outMats);
}

function createVesselSinkEntry(scene, fixture, root) {
    const bodyMat = createMaterial("vanity", fixture.materialVariant).clone();
    bodyMat.opacity = 0.94;
    const ceramicMat = createMaterial("vanity", "bright").clone();
    ceramicMat.opacity = 0.92;
    const hlMeshes = [];
    const outMats = [];

    /* cabinet body */
    const cabGeo = new THREE.BoxGeometry(fixture.width, fixture.height * 0.74, fixture.depth * 0.9);
    const cabMesh = new THREE.Mesh(cabGeo, bodyMat);
    cabMesh.position.set(0, -(fixture.height * 0.08), 0);
    root.add(cabMesh);
    hlMeshes.push(cabMesh);
    outMats.push(addLocalEdges(root, cabGeo, 0xcff8ff, cabMesh.position).material);

    /* countertop */
    const topGeo = new THREE.BoxGeometry(fixture.width * 1.02, fixture.height * 0.05, fixture.depth * 1.02);
    const topMesh = new THREE.Mesh(topGeo, bodyMat.clone());
    topMesh.position.set(0, fixture.height * 0.28, 0);
    root.add(topMesh);
    hlMeshes.push(topMesh);

    /* vessel bowl (sitting on top) */
    const vesselGeo = new THREE.SphereGeometry(fixture.width * 0.2, 22, 16, 0, Math.PI * 2, 0, Math.PI / 2);
    const vesselMesh = new THREE.Mesh(vesselGeo, ceramicMat);
    vesselMesh.rotation.x = Math.PI;
    vesselMesh.position.set(0, fixture.height * 0.4, fixture.depth * 0.05);
    root.add(vesselMesh);
    hlMeshes.push(vesselMesh);

    return finalizeGroupedFixtureEntry(scene, fixture, root, hlMeshes, outMats);
}

function createWallMountSinkEntry(scene, fixture, root) {
    const ceramicMat = createMaterial("vanity", "bright").clone();
    ceramicMat.opacity = 0.94;
    const hlMeshes = [];
    const outMats = [];

    /* bracket */
    const bracketGeo = new THREE.BoxGeometry(fixture.width * 0.6, fixture.height * 0.15, fixture.depth * 0.3);
    const bracketMat = new THREE.MeshPhysicalMaterial({ color: 0xc0c0c0, metalness: 0.6, roughness: 0.3 });
    const bracketMesh = new THREE.Mesh(bracketGeo, bracketMat);
    bracketMesh.position.set(0, fixture.height * 0.12, -(fixture.depth * 0.3));
    root.add(bracketMesh);
    hlMeshes.push(bracketMesh);

    /* basin slab */
    const basinGeo = new THREE.BoxGeometry(fixture.width, fixture.height * 0.2, fixture.depth);
    const basinMesh = new THREE.Mesh(basinGeo, ceramicMat);
    root.add(basinMesh);
    hlMeshes.push(basinMesh);
    outMats.push(addLocalEdges(root, basinGeo, 0xecffff, basinMesh.position).material);

    /* inner depression */
    const depGeo = new THREE.BoxGeometry(fixture.width * 0.7, fixture.height * 0.12, fixture.depth * 0.6);
    const depMat = createMaterial("vanity", "default").clone();
    depMat.opacity = 0.5;
    const depMesh = new THREE.Mesh(depGeo, depMat);
    depMesh.position.set(0, fixture.height * 0.06, fixture.depth * 0.05);
    root.add(depMesh);
    hlMeshes.push(depMesh);

    return finalizeGroupedFixtureEntry(scene, fixture, root, hlMeshes, outMats);
}

function createUndermountSinkEntry(scene, fixture, root) {
    const bodyMat = createMaterial("vanity", fixture.materialVariant).clone();
    bodyMat.opacity = 0.94;
    const ceramicMat = createMaterial("vanity", "bright").clone();
    ceramicMat.opacity = 0.92;
    const hlMeshes = [];
    const outMats = [];

    /* cabinet body */
    const cabGeo = new THREE.BoxGeometry(fixture.width, fixture.height * 0.74, fixture.depth * 0.9);
    const cabMesh = new THREE.Mesh(cabGeo, bodyMat);
    cabMesh.position.set(0, -(fixture.height * 0.08), 0);
    root.add(cabMesh); hlMeshes.push(cabMesh);
    outMats.push(addLocalEdges(root, cabGeo, 0xcff8ff, cabMesh.position).material);

    /* countertop — full slab covering the undermounted basin */
    const topGeo = new THREE.BoxGeometry(fixture.width * 1.02, fixture.height * 0.06, fixture.depth * 1.02);
    const topMesh = new THREE.Mesh(topGeo, createMaterial("countertop", "bright").clone());
    topMesh.position.set(0, fixture.height * 0.28, 0);
    root.add(topMesh); hlMeshes.push(topMesh);

    /* basin recess visible through countertop (darker depression) */
    const recessGeo = new THREE.BoxGeometry(fixture.width * 0.55, fixture.height * 0.14, fixture.depth * 0.5);
    const recessMat = ceramicMat.clone(); recessMat.opacity = 0.55;
    const recessMesh = new THREE.Mesh(recessGeo, recessMat);
    recessMesh.position.set(0, fixture.height * 0.2, fixture.depth * 0.05);
    root.add(recessMesh); hlMeshes.push(recessMesh);

    /* faucet */
    const faucetMat = new THREE.MeshPhysicalMaterial({ color: 0xd0d0d0, metalness: 0.78, roughness: 0.2 });
    const faucetGeo = new THREE.CylinderGeometry(0.02, 0.02, fixture.height * 0.16, 8);
    const faucet = new THREE.Mesh(faucetGeo, faucetMat);
    faucet.position.set(0, fixture.height * 0.38, -(fixture.depth * 0.22));
    root.add(faucet); hlMeshes.push(faucet);
    /* spout arc */
    const spoutGeo = new THREE.CylinderGeometry(0.015, 0.015, fixture.depth * 0.18, 8);
    const spout = new THREE.Mesh(spoutGeo, faucetMat.clone());
    spout.rotation.x = Math.PI / 2;
    spout.position.set(0, fixture.height * 0.44, -(fixture.depth * 0.1));
    root.add(spout);

    return finalizeGroupedFixtureEntry(scene, fixture, root, hlMeshes, outMats);
}

function createIntegratedSinkEntry(scene, fixture, root) {
    const ceramicMat = createMaterial("vanity", "bright").clone();
    ceramicMat.opacity = 0.94;
    const bodyMat = createMaterial("vanity", fixture.materialVariant).clone();
    bodyMat.opacity = 0.94;
    const hlMeshes = [];
    const outMats = [];

    /* cabinet body */
    const cabGeo = new THREE.BoxGeometry(fixture.width, fixture.height * 0.72, fixture.depth * 0.88);
    const cabMesh = new THREE.Mesh(cabGeo, bodyMat);
    cabMesh.position.set(0, -(fixture.height * 0.1), 0);
    root.add(cabMesh); hlMeshes.push(cabMesh);
    outMats.push(addLocalEdges(root, cabGeo, 0xcff8ff, cabMesh.position).material);

    /* one-piece counter + basin — continuous slab with sculpted depression */
    const slabGeo = new THREE.BoxGeometry(fixture.width * 1.02, fixture.height * 0.08, fixture.depth * 1.02);
    const slabMesh = new THREE.Mesh(slabGeo, ceramicMat);
    slabMesh.position.set(0, fixture.height * 0.27, 0);
    root.add(slabMesh); hlMeshes.push(slabMesh);
    outMats.push(addLocalEdges(root, slabGeo, 0xecffff, slabMesh.position).material);

    /* integrated basin depression (same material as slab = seamless) */
    const basinGeo = new THREE.CylinderGeometry(fixture.width * 0.22, fixture.width * 0.18, fixture.height * 0.07, 20);
    const basinMesh = new THREE.Mesh(basinGeo, ceramicMat.clone());
    basinMesh.position.set(0, fixture.height * 0.23, fixture.depth * 0.08);
    root.add(basinMesh);

    /* faucet */
    const faucetMat = new THREE.MeshPhysicalMaterial({ color: 0xd0d0d0, metalness: 0.78, roughness: 0.2 });
    const faucetGeo = new THREE.CylinderGeometry(0.02, 0.02, fixture.height * 0.15, 8);
    const faucet = new THREE.Mesh(faucetGeo, faucetMat);
    faucet.position.set(0, fixture.height * 0.36, -(fixture.depth * 0.2));
    root.add(faucet); hlMeshes.push(faucet);

    return finalizeGroupedFixtureEntry(scene, fixture, root, hlMeshes, outMats);
}

function createTroughSinkEntry(scene, fixture, root) {
    const ceramicMat = createMaterial("vanity", "bright").clone();
    ceramicMat.opacity = 0.94;
    const hlMeshes = [];
    const outMats = [];

    /* long narrow trough basin — wall-hung style */
    const troughGeo = new THREE.BoxGeometry(fixture.width, fixture.height * 0.22, fixture.depth);
    const troughMesh = new THREE.Mesh(troughGeo, ceramicMat);
    root.add(troughMesh); hlMeshes.push(troughMesh);
    outMats.push(addLocalEdges(root, troughGeo, 0xecffff, troughMesh.position).material);

    /* inner channel (dark recess) */
    const channelGeo = new THREE.BoxGeometry(fixture.width * 0.88, fixture.height * 0.15, fixture.depth * 0.58);
    const channelMat = createMaterial("vanity", "default").clone();
    channelMat.opacity = 0.5;
    const channelMesh = new THREE.Mesh(channelGeo, channelMat);
    channelMesh.position.set(0, fixture.height * 0.04, fixture.depth * 0.06);
    root.add(channelMesh); hlMeshes.push(channelMesh);

    /* wall bracket */
    const bracketGeo = new THREE.BoxGeometry(fixture.width * 0.4, fixture.height * 0.12, fixture.depth * 0.25);
    const bracketMat = new THREE.MeshPhysicalMaterial({ color: 0xc0c0c0, metalness: 0.6, roughness: 0.3 });
    const bracket = new THREE.Mesh(bracketGeo, bracketMat);
    bracket.position.set(0, fixture.height * 0.1, -(fixture.depth * 0.32));
    root.add(bracket);

    /* two faucets for trough */
    const faucetMat = new THREE.MeshPhysicalMaterial({ color: 0xd0d0d0, metalness: 0.78, roughness: 0.2 });
    const faucetGeo = new THREE.CylinderGeometry(0.018, 0.018, fixture.height * 0.22, 8);
    [-0.25, 0.25].forEach((xr) => {
        const f = new THREE.Mesh(faucetGeo, faucetMat.clone());
        f.position.set(fixture.width * xr, fixture.height * 0.2, -(fixture.depth * 0.18));
        root.add(f); hlMeshes.push(f);
    });

    return finalizeGroupedFixtureEntry(scene, fixture, root, hlMeshes, outMats);
}

/* ---------------------------------------------------------------------------
   Kitchen sink (évier) — drop-in / double bowl / farmhouse / undermount
--------------------------------------------------------------------------- */
function createSinkFixtureEntry(scene, fixture, styleVariant = "standard") {
    const root = buildFixtureRoot(fixture);
    const steelMat = new THREE.MeshPhysicalMaterial({
        color: 0xd8dce0, emissive: 0x1a1c1e, emissiveIntensity: 0.06,
        metalness: 0.72, roughness: 0.22, transparent: true, opacity: 0.96
    });
    const faucetMat = new THREE.MeshPhysicalMaterial({ color: 0xc8ccd0, metalness: 0.82, roughness: 0.16 });
    const highlightMeshes = [];
    const outlineMaterials = [];

    const addFaucet = () => {
        /* vertical stem */
        const stemGeo = new THREE.CylinderGeometry(0.025, 0.025, fixture.height * 1.2, 8);
        const stem = new THREE.Mesh(stemGeo, faucetMat);
        stem.position.set(0, fixture.height * 0.6, -(fixture.depth * 0.32));
        root.add(stem); highlightMeshes.push(stem);
        /* gooseneck arc */
        const arcGeo = new THREE.CylinderGeometry(0.018, 0.018, fixture.depth * 0.28, 8);
        const arc = new THREE.Mesh(arcGeo, faucetMat.clone());
        arc.rotation.x = Math.PI / 2;
        arc.position.set(0, fixture.height * 1.1, -(fixture.depth * 0.16));
        root.add(arc);
    };

    if (styleVariant === "doubleBowl") {
        /* Double bowl: two equal basins side by side with divider */
        const rimGeo = new THREE.BoxGeometry(fixture.width, fixture.height * 0.3, fixture.depth);
        const rim = new THREE.Mesh(rimGeo, steelMat);
        rim.position.set(0, fixture.height * 0.08, 0);
        root.add(rim); highlightMeshes.push(rim);
        outlineMaterials.push(addLocalEdges(root, rimGeo, 0xdff7ff, rim.position).material);

        /* Two basin depressions */
        const basinW = (fixture.width * 0.44);
        const basinGeo = new THREE.BoxGeometry(basinW, fixture.height * 0.7, fixture.depth * 0.72);
        const depMat = steelMat.clone(); depMat.opacity = 0.55; depMat.color.set(0x9aa0a6);
        [-1, 1].forEach((side) => {
            const basin = new THREE.Mesh(basinGeo, depMat.clone());
            basin.position.set(side * (fixture.width * 0.24), -(fixture.height * 0.18), fixture.depth * 0.04);
            root.add(basin); highlightMeshes.push(basin);
        });

        /* Center divider */
        const divGeo = new THREE.BoxGeometry(fixture.width * 0.04, fixture.height * 0.6, fixture.depth * 0.7);
        const div = new THREE.Mesh(divGeo, steelMat.clone());
        div.position.set(0, -(fixture.height * 0.05), fixture.depth * 0.04);
        root.add(div);

        addFaucet();

    } else if (styleVariant === "farmhouse") {
        /* Farmhouse / apron-front: exposed front panel, deep single basin */
        /* Apron front face */
        const apronGeo = new THREE.BoxGeometry(fixture.width, fixture.height * 1.0, 0.06);
        const ceramicMat = new THREE.MeshPhysicalMaterial({
            color: 0xf5f0e8, emissive: 0x141210, emissiveIntensity: 0.04,
            roughness: 0.72, metalness: 0.02, transparent: true, opacity: 0.96
        });
        const apron = new THREE.Mesh(apronGeo, ceramicMat);
        apron.position.set(0, 0, (fixture.depth / 2) - 0.03);
        root.add(apron); highlightMeshes.push(apron);
        outlineMaterials.push(addLocalEdges(root, apronGeo, 0xecffff, apron.position).material);

        /* Basin body (deep) */
        const bodyGeo = new THREE.BoxGeometry(fixture.width, fixture.height * 0.9, fixture.depth);
        const body = new THREE.Mesh(bodyGeo, ceramicMat.clone());
        body.position.set(0, -(fixture.height * 0.05), 0);
        root.add(body); highlightMeshes.push(body);

        /* Inner basin recess */
        const recessGeo = new THREE.BoxGeometry(fixture.width * 0.88, fixture.height * 0.7, fixture.depth * 0.78);
        const recessMat = ceramicMat.clone(); recessMat.opacity = 0.5; recessMat.color.set(0xd8d0c4);
        const recess = new THREE.Mesh(recessGeo, recessMat);
        recess.position.set(0, -(fixture.height * 0.08), fixture.depth * 0.04);
        root.add(recess);

        addFaucet();

    } else if (styleVariant === "undermount") {
        /* Undermount: flush with counter, no visible rim */
        const rimGeo = new THREE.BoxGeometry(fixture.width, fixture.height * 0.15, fixture.depth);
        const rim = new THREE.Mesh(rimGeo, steelMat);
        rim.position.set(0, fixture.height * 0.18, 0);
        root.add(rim); highlightMeshes.push(rim);
        outlineMaterials.push(addLocalEdges(root, rimGeo, 0xdff7ff, rim.position).material);

        /* Basin depression (deeper, lower mounted) */
        const basinGeo = new THREE.BoxGeometry(fixture.width * 0.82, fixture.height * 0.75, fixture.depth * 0.72);
        const depMat = steelMat.clone(); depMat.opacity = 0.5; depMat.color.set(0x9aa0a6);
        const basin = new THREE.Mesh(basinGeo, depMat);
        basin.position.set(0, -(fixture.height * 0.2), fixture.depth * 0.04);
        root.add(basin); highlightMeshes.push(basin);

        addFaucet();

    } else {
        /* Standard drop-in single bowl */
        const rimGeo = new THREE.BoxGeometry(fixture.width, fixture.height * 0.3, fixture.depth);
        const rim = new THREE.Mesh(rimGeo, steelMat);
        rim.position.set(0, fixture.height * 0.08, 0);
        root.add(rim); highlightMeshes.push(rim);
        outlineMaterials.push(addLocalEdges(root, rimGeo, 0xdff7ff, rim.position).material);

        /* Single basin depression */
        const basinGeo = new THREE.BoxGeometry(fixture.width * 0.78, fixture.height * 0.7, fixture.depth * 0.72);
        const depMat = steelMat.clone(); depMat.opacity = 0.55; depMat.color.set(0x9aa0a6);
        const basin = new THREE.Mesh(basinGeo, depMat);
        basin.position.set(0, -(fixture.height * 0.18), fixture.depth * 0.04);
        root.add(basin); highlightMeshes.push(basin);

        addFaucet();
    }

    return finalizeGroupedFixtureEntry(scene, fixture, root, highlightMeshes, outlineMaterials);
}

/* ---------------------------------------------------------------------------
   Lighting fixtures — wall light (sconce), recessed (pot light), pendant
--------------------------------------------------------------------------- */
function createWallLightFixtureEntry(scene, fixture, styleVariant = "sconce") {
    const root = buildFixtureRoot(fixture);
    const lightMat = new THREE.MeshPhysicalMaterial({
        color: 0xfff8e7, emissive: 0xffe4a0, emissiveIntensity: 0.55,
        roughness: 0.35, metalness: 0.15, transparent: true, opacity: 0.92
    });
    const frameMat = new THREE.MeshPhysicalMaterial({
        color: 0xd0c8b8, metalness: 0.55, roughness: 0.3, transparent: true, opacity: 0.9
    });
    const hlMeshes = [];
    const outMats = [];

    if (styleVariant === "vanityBar") {
        /* horizontal bar with multiple bulbs */
        const barGeo = new THREE.BoxGeometry(fixture.width, fixture.height * 0.2, fixture.depth * 0.35);
        const barMesh = new THREE.Mesh(barGeo, frameMat.clone());
        root.add(barMesh);
        hlMeshes.push(barMesh);
        outMats.push(addLocalEdges(root, barGeo, 0xffeedd, barMesh.position).material);

        const bulbCount = Math.max(2, Math.round(fixture.width / 0.4));
        const bulbGeo = new THREE.SphereGeometry(fixture.height * 0.22, 14, 12);
        for (let i = 0; i < bulbCount; i++) {
            const xOff = -(fixture.width * 0.42) + (fixture.width * 0.84 / (bulbCount - 1)) * i;
            const bulb = new THREE.Mesh(bulbGeo, lightMat.clone());
            bulb.position.set(xOff, 0, fixture.depth * 0.28);
            root.add(bulb);
            hlMeshes.push(bulb);
        }
    } else {
        /* sconce — single arm + shade */
        const armGeo = new THREE.CylinderGeometry(0.025, 0.025, fixture.height * 0.5, 8);
        const armMesh = new THREE.Mesh(armGeo, frameMat.clone());
        armMesh.position.set(0, 0, -(fixture.depth * 0.15));
        root.add(armMesh);
        hlMeshes.push(armMesh);

        const shadeGeo = new THREE.CylinderGeometry(fixture.width * 0.35, fixture.width * 0.45, fixture.height * 0.55, 16);
        const shadeMesh = new THREE.Mesh(shadeGeo, lightMat.clone());
        shadeMesh.position.set(0, fixture.height * 0.1, fixture.depth * 0.12);
        root.add(shadeMesh);
        hlMeshes.push(shadeMesh);
        outMats.push(addLocalEdges(root, shadeGeo, 0xffeedd, shadeMesh.position).material);
    }

    return finalizeGroupedFixtureEntry(scene, fixture, root, hlMeshes, outMats, 0xffeedd);
}

function createRecessedLightFixtureEntry(scene, fixture, styleVariant = "standard") {
    const root = buildFixtureRoot(fixture);
    const rimMat = new THREE.MeshPhysicalMaterial({
        color: 0xe8e0d4, metalness: 0.45, roughness: 0.25, transparent: true, opacity: 0.9
    });
    const lensMat = new THREE.MeshPhysicalMaterial({
        color: 0xfffbe6, emissive: 0xffedaa, emissiveIntensity: 0.65,
        roughness: 0.2, metalness: 0.05, transparent: true, opacity: 0.88
    });
    const hlMeshes = [];
    const outMats = [];

    const isSlim = styleVariant === "slim";
    const radius = fixture.width * 0.45;
    const depth = isSlim ? fixture.height * 0.4 : fixture.height * 0.65;

    /* outer rim */
    const rimGeo = new THREE.CylinderGeometry(radius, radius * 1.05, depth, 24);
    const rimMesh = new THREE.Mesh(rimGeo, rimMat.clone());
    root.add(rimMesh);
    hlMeshes.push(rimMesh);
    outMats.push(addLocalEdges(root, rimGeo, 0xffeedd, rimMesh.position).material);

    /* inner lens */
    const lensGeo = new THREE.CylinderGeometry(radius * 0.72, radius * 0.72, depth * 0.3, 18);
    const lensMesh = new THREE.Mesh(lensGeo, lensMat.clone());
    lensMesh.position.set(0, -(depth * 0.22), 0);
    root.add(lensMesh);
    hlMeshes.push(lensMesh);

    return finalizeGroupedFixtureEntry(scene, fixture, root, hlMeshes, outMats, 0xffeedd);
}

function createExhaustFanFixtureEntry(scene, fixture) {
    const root = buildFixtureRoot(fixture);
    const housingMat = new THREE.MeshPhysicalMaterial({
        color: 0xf0ece4, metalness: 0.08, roughness: 0.7, transparent: true, opacity: 0.94
    });
    const grillMat = new THREE.MeshPhysicalMaterial({
        color: 0xd4d0c8, metalness: 0.35, roughness: 0.4, transparent: true, opacity: 0.85
    });
    const hlMeshes = [];
    const outMats = [];

    const w = fixture.width * 0.48;
    const d = fixture.depth * 0.48;
    const h = fixture.height;

    /* housing box */
    const housingGeo = new THREE.BoxGeometry(w * 2, h, d * 2);
    const housingMesh = new THREE.Mesh(housingGeo, housingMat.clone());
    housingMesh.position.set(0, 0, 0);
    root.add(housingMesh);
    hlMeshes.push(housingMesh);
    outMats.push(addLocalEdges(root, housingGeo, 0xe8e0d4, housingMesh.position).material);

    /* grill circle on bottom face */
    const grillGeo = new THREE.CylinderGeometry(w * 0.7, w * 0.7, h * 0.12, 20);
    const grillMesh = new THREE.Mesh(grillGeo, grillMat.clone());
    grillMesh.position.set(0, -(h * 0.44), 0);
    root.add(grillMesh);
    hlMeshes.push(grillMesh);

    /* inner vent slats (3 parallel bars) */
    const slatMat = grillMat.clone();
    for (let i = -1; i <= 1; i++) {
        const slatGeo = new THREE.BoxGeometry(w * 1.1, h * 0.04, d * 0.08);
        const slatMesh = new THREE.Mesh(slatGeo, slatMat);
        slatMesh.position.set(0, -(h * 0.46), i * d * 0.28);
        root.add(slatMesh);
    }

    return finalizeGroupedFixtureEntry(scene, fixture, root, hlMeshes, outMats, 0xe8e0d4);
}

function createPendantLightFixtureEntry(scene, fixture, styleVariant = "drum") {
    const root = buildFixtureRoot(fixture);
    const shadeMat = new THREE.MeshPhysicalMaterial({
        color: 0xfff5e0, emissive: 0xffe4a0, emissiveIntensity: 0.45,
        roughness: 0.42, metalness: 0.08, transparent: true, opacity: 0.88
    });
    const rodMat = new THREE.MeshPhysicalMaterial({
        color: 0xb0a898, metalness: 0.62, roughness: 0.25, transparent: true, opacity: 0.9
    });
    const hlMeshes = [];
    const outMats = [];

    /* suspension rod */
    const rodGeo = new THREE.CylinderGeometry(0.015, 0.015, fixture.height * 0.4, 6);
    const rodMesh = new THREE.Mesh(rodGeo, rodMat.clone());
    rodMesh.position.set(0, fixture.height * 0.3, 0);
    root.add(rodMesh);
    hlMeshes.push(rodMesh);

    if (styleVariant === "globe") {
        const globeGeo = new THREE.SphereGeometry(fixture.width * 0.42, 22, 18);
        const globeMesh = new THREE.Mesh(globeGeo, shadeMat.clone());
        root.add(globeMesh);
        hlMeshes.push(globeMesh);
        outMats.push(addLocalEdges(root, globeGeo, 0xffeedd, globeMesh.position).material);
    } else if (styleVariant === "linear") {
        const barGeo = new THREE.BoxGeometry(fixture.width, fixture.height * 0.18, fixture.depth * 0.3);
        const barMesh = new THREE.Mesh(barGeo, shadeMat.clone());
        root.add(barMesh);
        hlMeshes.push(barMesh);
        outMats.push(addLocalEdges(root, barGeo, 0xffeedd, barMesh.position).material);
    } else {
        /* drum */
        const drumGeo = new THREE.CylinderGeometry(fixture.width * 0.42, fixture.width * 0.42, fixture.height * 0.45, 24);
        const drumMesh = new THREE.Mesh(drumGeo, shadeMat.clone());
        root.add(drumMesh);
        hlMeshes.push(drumMesh);
        outMats.push(addLocalEdges(root, drumGeo, 0xffeedd, drumMesh.position).material);
    }

    return finalizeGroupedFixtureEntry(scene, fixture, root, hlMeshes, outMats, 0xffeedd);
}

/* ── Ottoman / Pouf ── */
function createOttomanFixtureEntry(scene, fixture) {
    const root = buildFixtureRoot(fixture);
    const hlMeshes = [];
    const outMats = [];
    const fabricMat = createMaterial("ottoman", fixture.materialVariant).clone();
    fabricMat.roughness = 0.92;
    const legMat = createMaterial("ottoman", "metal").clone();

    /* Cushion body — rounded cylinder */
    const bodyRadius = Math.min(fixture.width, fixture.depth) * 0.48;
    const bodyHeight = fixture.height * 0.65;
    const bodyGeo = new THREE.CylinderGeometry(bodyRadius, bodyRadius * 0.96, bodyHeight, 24);
    const bodyMesh = new THREE.Mesh(bodyGeo, fabricMat);
    bodyMesh.position.set(0, bodyHeight * 0.15, 0);
    root.add(bodyMesh);
    hlMeshes.push(bodyMesh);
    outMats.push(addLocalEdges(root, bodyGeo, 0xd4c4b0, bodyMesh.position).material);

    /* Top cushion dome — squashed sphere */
    const domeGeo = new THREE.SphereGeometry(bodyRadius * 0.92, 24, 12, 0, Math.PI * 2, 0, Math.PI * 0.5);
    const domeMesh = new THREE.Mesh(domeGeo, fabricMat.clone());
    domeMesh.position.set(0, bodyHeight * 0.47, 0);
    domeMesh.scale.set(1, 0.35, 1);
    root.add(domeMesh);
    hlMeshes.push(domeMesh);

    /* Short feet */
    const footRadius = 0.04;
    const footHeight = fixture.height * 0.22;
    const footGeo = new THREE.CylinderGeometry(footRadius, footRadius * 1.2, footHeight, 8);
    const legInset = bodyRadius * 0.65;
    [{ x: -legInset, z: -legInset }, { x: legInset, z: -legInset }, { x: -legInset, z: legInset }, { x: legInset, z: legInset }].forEach((p) => {
        const foot = new THREE.Mesh(footGeo, legMat.clone());
        foot.position.set(p.x, -(fixture.height * 0.28), p.z);
        root.add(foot);
        hlMeshes.push(foot);
    });

    return finalizeGroupedFixtureEntry(scene, fixture, root, hlMeshes, outMats, 0xd4c4b0);
}

/* ── Side table ── */
function createSideTableFixtureEntry(scene, fixture) {
    const root = buildFixtureRoot(fixture);
    const hlMeshes = [];
    const outMats = [];
    const topMat = createMaterial("sideTable", fixture.materialVariant).clone();
    const legMat = createMaterial("sideTable", "metal").clone();

    /* Round top */
    const topRadius = Math.min(fixture.width, fixture.depth) * 0.48;
    const topThick = Math.max(0.06, fixture.height * 0.06);
    const topGeo = new THREE.CylinderGeometry(topRadius, topRadius, topThick, 24);
    const topMesh = new THREE.Mesh(topGeo, topMat);
    topMesh.position.set(0, fixture.height * 0.35, 0);
    root.add(topMesh);
    hlMeshes.push(topMesh);
    outMats.push(addLocalEdges(root, topGeo, 0xecffff, topMesh.position).material);

    /* Single center leg — tapered cylinder */
    const legHeight = fixture.height * 0.78;
    const legGeo = new THREE.CylinderGeometry(0.04, 0.06, legHeight, 8);
    const legMesh = new THREE.Mesh(legGeo, legMat);
    legMesh.position.set(0, -(fixture.height * 0.02), 0);
    root.add(legMesh);
    hlMeshes.push(legMesh);

    /* Base disc */
    const baseGeo = new THREE.CylinderGeometry(topRadius * 0.6, topRadius * 0.65, 0.04, 24);
    const baseMesh = new THREE.Mesh(baseGeo, legMat.clone());
    baseMesh.position.set(0, -(fixture.height * 0.42), 0);
    root.add(baseMesh);
    hlMeshes.push(baseMesh);

    return finalizeGroupedFixtureEntry(scene, fixture, root, hlMeshes, outMats);
}

/* ── Console table ── */
function createConsoleTableFixtureEntry(scene, fixture) {
    const root = buildFixtureRoot(fixture);
    const hlMeshes = [];
    const outMats = [];
    const topMat = createMaterial("consoleTable", fixture.materialVariant).clone();
    const legMat = createMaterial("consoleTable", "metal").clone();

    /* Slim rectangular top */
    const topThick = Math.max(0.07, fixture.height * 0.05);
    const topGeo = new THREE.BoxGeometry(fixture.width, topThick, fixture.depth);
    const topMesh = new THREE.Mesh(topGeo, topMat);
    topMesh.position.set(0, fixture.height * 0.36, 0);
    root.add(topMesh);
    hlMeshes.push(topMesh);
    outMats.push(addLocalEdges(root, topGeo, 0xecffff, topMesh.position).material);

    /* Lower shelf */
    const shelfGeo = new THREE.BoxGeometry(fixture.width * 0.85, 0.04, fixture.depth * 0.7);
    const shelfMesh = new THREE.Mesh(shelfGeo, topMat.clone());
    shelfMesh.position.set(0, -(fixture.height * 0.22), 0);
    root.add(shelfMesh);
    hlMeshes.push(shelfMesh);

    /* Four slim legs */
    const legHeight = fixture.height * 0.9;
    const legGeo = new THREE.BoxGeometry(0.06, legHeight, 0.06);
    const insetW = (fixture.width / 2) - 0.08;
    const insetD = (fixture.depth / 2) - 0.08;
    [{ x: -insetW, z: -insetD }, { x: insetW, z: -insetD }, { x: -insetW, z: insetD }, { x: insetW, z: insetD }].forEach((p) => {
        const leg = new THREE.Mesh(legGeo, legMat.clone());
        leg.position.set(p.x, -(fixture.height * 0.04), p.z);
        root.add(leg);
        hlMeshes.push(leg);
    });

    return finalizeGroupedFixtureEntry(scene, fixture, root, hlMeshes, outMats);
}

/* ── Floor lamp / Lampadaire ── */
function createFloorLampFixtureEntry(scene, fixture) {
    const root = buildFixtureRoot(fixture);
    const hlMeshes = [];
    const outMats = [];
    const poleMat = createMaterial("floorLamp", "metal").clone();
    const shadeMat = createMaterial("floorLamp", "bright").clone();
    shadeMat.roughness = 0.78;
    shadeMat.opacity = 0.92;
    shadeMat.transparent = true;

    /* Heavy base disc */
    const baseGeo = new THREE.CylinderGeometry(fixture.width * 0.32, fixture.width * 0.35, 0.08, 24);
    const baseMesh = new THREE.Mesh(baseGeo, poleMat);
    baseMesh.position.set(0, -(fixture.height * 0.46), 0);
    root.add(baseMesh);
    hlMeshes.push(baseMesh);

    /* Pole — thin tapered cylinder */
    const poleHeight = fixture.height * 0.74;
    const poleGeo = new THREE.CylinderGeometry(0.03, 0.035, poleHeight, 8);
    const poleMesh = new THREE.Mesh(poleGeo, poleMat.clone());
    poleMesh.position.set(0, 0, 0);
    root.add(poleMesh);
    hlMeshes.push(poleMesh);

    /* Shade — truncated cone */
    const shadeTopR = fixture.width * 0.15;
    const shadeBotR = fixture.width * 0.35;
    const shadeH = fixture.height * 0.22;
    const shadeGeo = new THREE.CylinderGeometry(shadeTopR, shadeBotR, shadeH, 24, 1, true);
    const shadeMesh = new THREE.Mesh(shadeGeo, shadeMat);
    shadeMesh.position.set(0, fixture.height * 0.36, 0);
    root.add(shadeMesh);
    hlMeshes.push(shadeMesh);
    outMats.push(addLocalEdges(root, shadeGeo, 0xffeedd, shadeMesh.position).material);

    /* Glow bulb inside shade */
    const bulbGeo = new THREE.SphereGeometry(0.06, 12, 8);
    const bulbMat = new THREE.MeshPhysicalMaterial({ color: 0xfff8e0, emissive: 0xffe0a0, emissiveIntensity: 0.8, roughness: 0.3, metalness: 0, transparent: true, opacity: 0.85 });
    const bulbMesh = new THREE.Mesh(bulbGeo, bulbMat);
    bulbMesh.position.set(0, fixture.height * 0.33, 0);
    root.add(bulbMesh);
    hlMeshes.push(bulbMesh);

    return finalizeGroupedFixtureEntry(scene, fixture, root, hlMeshes, outMats, 0xffeedd);
}

/* ── Table lamp / Lampe de table ── */
function createTableLampFixtureEntry(scene, fixture) {
    const root = buildFixtureRoot(fixture);
    const hlMeshes = [];
    const outMats = [];
    const baseMat = createMaterial("tableLamp", "metal").clone();
    const shadeMat = createMaterial("tableLamp", "bright").clone();
    shadeMat.roughness = 0.78;
    shadeMat.opacity = 0.9;
    shadeMat.transparent = true;

    /* Vase-like base — LatheGeometry profile */
    const baseH = fixture.height * 0.5;
    const baseR = fixture.width * 0.22;
    const steps = 12;
    const basePoints = [];
    for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const y = t * baseH;
        /* S-curve: narrow bottom, belly, narrow neck */
        const r = baseR * (0.35 + 0.65 * Math.sin(t * Math.PI) * (1 - 0.3 * t));
        basePoints.push(new THREE.Vector2(r, y));
    }
    const baseGeo = new THREE.LatheGeometry(basePoints, 20);
    const baseMesh = new THREE.Mesh(baseGeo, baseMat);
    baseMesh.position.set(0, -(fixture.height * 0.44), 0);
    root.add(baseMesh);
    hlMeshes.push(baseMesh);
    outMats.push(addLocalEdges(root, baseGeo, 0xdde8ef, baseMesh.position).material);

    /* Shade — truncated cone, open top */
    const shadeTopR = fixture.width * 0.2;
    const shadeBotR = fixture.width * 0.42;
    const shadeH = fixture.height * 0.42;
    const shadeGeo = new THREE.CylinderGeometry(shadeTopR, shadeBotR, shadeH, 24, 1, true);
    const shadeMesh = new THREE.Mesh(shadeGeo, shadeMat);
    shadeMesh.position.set(0, fixture.height * 0.22, 0);
    root.add(shadeMesh);
    hlMeshes.push(shadeMesh);
    outMats.push(addLocalEdges(root, shadeGeo, 0xffeedd, shadeMesh.position).material);

    /* Glow bulb */
    const bulbGeo = new THREE.SphereGeometry(0.04, 12, 8);
    const bulbMat = new THREE.MeshPhysicalMaterial({ color: 0xfff8e0, emissive: 0xffe0a0, emissiveIntensity: 0.7, roughness: 0.3, metalness: 0, transparent: true, opacity: 0.8 });
    const bulbMesh = new THREE.Mesh(bulbGeo, bulbMat);
    bulbMesh.position.set(0, fixture.height * 0.12, 0);
    root.add(bulbMesh);
    hlMeshes.push(bulbMesh);

    return finalizeGroupedFixtureEntry(scene, fixture, root, hlMeshes, outMats, 0xffeedd);
}

/* ── Wall art / Tableau ── */
function createWallArtFixtureEntry(scene, fixture) {
    const root = buildFixtureRoot(fixture);
    const hlMeshes = [];
    const outMats = [];

    /* Frame — four slim beams */
    const frameThick = Math.max(0.03, fixture.depth);
    const frameBeamW = Math.min(0.08, fixture.width * 0.06);
    const frameMat = createMaterial("wallArt", "default").clone();
    frameMat.roughness = 0.55;
    frameMat.metalness = 0.12;
    frameMat.color.set(0x3e2f1c);
    frameMat.emissive.set(0x0c0704);

    const hw = fixture.width / 2;
    const hh = fixture.height / 2;
    const beams = [
        { w: fixture.width, h: frameBeamW, x: 0, y: hh - frameBeamW / 2 },       /* top */
        { w: fixture.width, h: frameBeamW, x: 0, y: -(hh - frameBeamW / 2) },    /* bottom */
        { w: frameBeamW, h: fixture.height, x: -(hw - frameBeamW / 2), y: 0 },   /* left */
        { w: frameBeamW, h: fixture.height, x: (hw - frameBeamW / 2), y: 0 }     /* right */
    ];
    beams.forEach((b) => {
        const geo = new THREE.BoxGeometry(b.w, b.h, frameThick);
        const mesh = new THREE.Mesh(geo, frameMat.clone());
        mesh.position.set(b.x, b.y, 0);
        root.add(mesh);
        hlMeshes.push(mesh);
    });

    /* Canvas/picture surface */
    const canvasGeo = new THREE.BoxGeometry(fixture.width - frameBeamW * 2, fixture.height - frameBeamW * 2, frameThick * 0.6);
    const canvasMat = new THREE.MeshPhysicalMaterial({ color: 0xe8ddd0, emissive: 0x181410, emissiveIntensity: 0.06, roughness: 0.88, metalness: 0, transparent: false });
    const canvasMesh = new THREE.Mesh(canvasGeo, canvasMat);
    canvasMesh.position.set(0, 0, -frameThick * 0.1);
    root.add(canvasMesh);
    hlMeshes.push(canvasMesh);
    outMats.push(addLocalEdges(root, canvasGeo, 0xd4c4b0, canvasMesh.position).material);

    return finalizeGroupedFixtureEntry(scene, fixture, root, hlMeshes, outMats, 0xd4c4b0);
}

/* ──────────────────────────────────────────────────────────────────────
   Faucet & shower-head fixture renderers
   ────────────────────────────────────────────────────────────────────── */

function _faucetMetal() {
    return new THREE.MeshPhysicalMaterial({ color: 0xc8ccd0, metalness: 0.82, roughness: 0.16 });
}

function createKitchenFaucetFixtureEntry(scene, fixture) {
    const root = buildFixtureRoot(fixture);
    const mat = _faucetMetal();
    const hl = [];
    const W = fixture.width, H = fixture.height, D = fixture.depth;
    /* base plate */
    const baseGeo = new THREE.CylinderGeometry(W * 0.38, W * 0.44, H * 0.06, 16);
    const base = new THREE.Mesh(baseGeo, mat); base.position.y = -(H * 0.47);
    root.add(base); hl.push(base);
    /* vertical column */
    const colGeo = new THREE.CylinderGeometry(W * 0.14, W * 0.16, H * 0.7, 10);
    const col = new THREE.Mesh(colGeo, mat); col.position.y = -(H * 0.08);
    root.add(col); hl.push(col);
    /* gooseneck: upper curve simulated with angled cylinder */
    const neckGeo = new THREE.CylinderGeometry(W * 0.1, W * 0.12, D * 0.55, 10);
    const neck = new THREE.Mesh(neckGeo, mat);
    neck.rotation.x = Math.PI * 0.38;
    neck.position.set(0, H * 0.28, D * 0.12);
    root.add(neck); hl.push(neck);
    /* spout tip (downward) */
    const tipGeo = new THREE.CylinderGeometry(W * 0.07, W * 0.09, H * 0.15, 8);
    const tip = new THREE.Mesh(tipGeo, mat);
    tip.position.set(0, H * 0.06, D * 0.32);
    root.add(tip); hl.push(tip);
    /* handle lever */
    const leverGeo = new THREE.CylinderGeometry(W * 0.06, W * 0.06, W * 0.6, 8);
    const lever = new THREE.Mesh(leverGeo, mat);
    lever.rotation.z = Math.PI / 2;
    lever.position.set(0, H * 0.24, -(D * 0.08));
    root.add(lever); hl.push(lever);

    return finalizeGroupedFixtureEntry(scene, fixture, root, hl, [], 0xdff7ff);
}

function createBathFaucetFixtureEntry(scene, fixture) {
    const root = buildFixtureRoot(fixture);
    const mat = _faucetMetal();
    const hl = [];
    const W = fixture.width, H = fixture.height, D = fixture.depth;
    /* base plate */
    const baseGeo = new THREE.BoxGeometry(W * 0.85, H * 0.12, D * 0.55);
    const base = new THREE.Mesh(baseGeo, mat);
    base.position.y = -(H * 0.44);
    root.add(base); hl.push(base);
    /* two handles */
    [-1, 1].forEach((side) => {
        const hGeo = new THREE.CylinderGeometry(W * 0.08, W * 0.08, H * 0.35, 8);
        const h = new THREE.Mesh(hGeo, mat);
        h.position.set(side * W * 0.3, -(H * 0.18), 0);
        root.add(h); hl.push(h);
        /* handle cross-bar */
        const cGeo = new THREE.CylinderGeometry(W * 0.04, W * 0.04, W * 0.2, 6);
        const c = new THREE.Mesh(cGeo, mat);
        c.rotation.z = Math.PI / 2;
        c.position.set(side * W * 0.3, -(H * 0.02), 0);
        root.add(c);
    });
    /* central spout column */
    const spoutGeo = new THREE.CylinderGeometry(W * 0.09, W * 0.11, H * 0.45, 8);
    const spout = new THREE.Mesh(spoutGeo, mat);
    spout.position.y = -(H * 0.16);
    root.add(spout); hl.push(spout);
    /* spout nozzle (horizontal, forward) */
    const nozGeo = new THREE.CylinderGeometry(W * 0.07, W * 0.07, D * 0.4, 8);
    const noz = new THREE.Mesh(nozGeo, mat);
    noz.rotation.x = Math.PI / 2;
    noz.position.set(0, H * 0.06, D * 0.14);
    root.add(noz); hl.push(noz);

    return finalizeGroupedFixtureEntry(scene, fixture, root, hl, [], 0xdff7ff);
}

function createBathFaucetWallFixtureEntry(scene, fixture) {
    const root = buildFixtureRoot(fixture);
    const mat = _faucetMetal();
    const hl = [];
    const W = fixture.width, H = fixture.height, D = fixture.depth;
    /* wall plate */
    const plateGeo = new THREE.BoxGeometry(W * 0.75, H * 0.55, D * 0.14);
    const plate = new THREE.Mesh(plateGeo, mat.clone());
    plate.material.opacity = 0.85; plate.material.transparent = true;
    plate.position.set(0, 0, -(D * 0.43));
    root.add(plate); hl.push(plate);
    /* two valve knobs */
    [-1, 1].forEach((side) => {
        const kGeo = new THREE.CylinderGeometry(W * 0.09, W * 0.09, D * 0.22, 12);
        const k = new THREE.Mesh(kGeo, mat);
        k.rotation.x = Math.PI / 2;
        k.position.set(side * W * 0.28, 0, -(D * 0.28));
        root.add(k); hl.push(k);
    });
    /* spout arm (horizontal) */
    const armGeo = new THREE.CylinderGeometry(W * 0.07, W * 0.07, D * 0.65, 8);
    const arm = new THREE.Mesh(armGeo, mat);
    arm.rotation.x = Math.PI / 2;
    arm.position.set(0, -(H * 0.15), -(D * 0.06));
    root.add(arm); hl.push(arm);
    /* spout tip (downward) */
    const tipGeo = new THREE.CylinderGeometry(W * 0.06, W * 0.07, H * 0.22, 8);
    const tip = new THREE.Mesh(tipGeo, mat);
    tip.position.set(0, -(H * 0.26), D * 0.22);
    root.add(tip); hl.push(tip);

    return finalizeGroupedFixtureEntry(scene, fixture, root, hl, [], 0xdff7ff);
}

function createBathFaucetFreestandFixtureEntry(scene, fixture) {
    const root = buildFixtureRoot(fixture);
    const mat = _faucetMetal();
    const hl = [];
    const W = fixture.width, H = fixture.height, D = fixture.depth;
    /* floor base disc */
    const baseGeo = new THREE.CylinderGeometry(W * 0.42, W * 0.48, H * 0.02, 16);
    const base = new THREE.Mesh(baseGeo, mat);
    base.position.y = -(H * 0.49);
    root.add(base); hl.push(base);
    /* tall column */
    const colGeo = new THREE.CylinderGeometry(W * 0.14, W * 0.18, H * 0.88, 10);
    const col = new THREE.Mesh(colGeo, mat);
    col.position.y = -(H * 0.04);
    root.add(col); hl.push(col);
    /* spout nozzle at top (angled forward) */
    const nozGeo = new THREE.CylinderGeometry(W * 0.1, W * 0.1, D * 0.6, 8);
    const noz = new THREE.Mesh(nozGeo, mat);
    noz.rotation.x = Math.PI * 0.35;
    noz.position.set(0, H * 0.38, D * 0.12);
    root.add(noz); hl.push(noz);
    /* hand-shower hose */
    const hoseGeo = new THREE.CylinderGeometry(W * 0.06, W * 0.06, H * 0.5, 6);
    const hose = new THREE.Mesh(hoseGeo, mat.clone());
    hose.material.opacity = 0.5; hose.material.transparent = true;
    hose.position.set(W * 0.12, -(H * 0.02), D * 0.1);
    root.add(hose);

    return finalizeGroupedFixtureEntry(scene, fixture, root, hl, [], 0xdff7ff);
}

function createShowerHeadRainFixtureEntry(scene, fixture) {
    const root = buildFixtureRoot(fixture);
    const mat = _faucetMetal();
    const hl = [];
    /* flat disc head */
    const discGeo = new THREE.CylinderGeometry(fixture.width * 0.45, fixture.width * 0.45, fixture.height * 0.35, 24);
    const disc = new THREE.Mesh(discGeo, mat);
    root.add(disc); hl.push(disc);
    /* nozzle face (slightly darker) */
    const faceGeo = new THREE.CircleGeometry(fixture.width * 0.42, 24);
    const faceMat = mat.clone(); faceMat.color.set(0xa0a4a8); faceMat.roughness = 0.4;
    const face = new THREE.Mesh(faceGeo, faceMat);
    face.rotation.x = Math.PI / 2;
    face.position.y = -(fixture.height * 0.18);
    root.add(face); hl.push(face);
    /* short arm stub */
    const armGeo = new THREE.CylinderGeometry(fixture.width * 0.06, fixture.width * 0.06, fixture.height * 0.6, 8);
    const arm = new THREE.Mesh(armGeo, mat);
    arm.position.y = fixture.height * 0.35;
    root.add(arm); hl.push(arm);

    return finalizeGroupedFixtureEntry(scene, fixture, root, hl, [], 0xdff7ff);
}

function createShowerHeadHandFixtureEntry(scene, fixture) {
    const root = buildFixtureRoot(fixture);
    const mat = _faucetMetal();
    const hl = [];
    const W = fixture.width, H = fixture.height, D = fixture.depth;
    /* wall bracket */
    const bracketGeo = new THREE.CylinderGeometry(W * 0.12, W * 0.12, H * 0.08, 10);
    const bracket = new THREE.Mesh(bracketGeo, mat);
    bracket.rotation.x = Math.PI / 2;
    bracket.position.set(0, H * 0.35, -(D * 0.35));
    root.add(bracket); hl.push(bracket);
    /* slide bar (vertical rail) */
    const barGeo = new THREE.CylinderGeometry(W * 0.06, W * 0.06, H * 0.85, 8);
    const bar = new THREE.Mesh(barGeo, mat);
    bar.position.set(0, 0, -(D * 0.32));
    root.add(bar); hl.push(bar);
    /* head body (tapered) */
    const headGeo = new THREE.CylinderGeometry(W * 0.2, W * 0.3, H * 0.22, 12);
    const head = new THREE.Mesh(headGeo, mat);
    head.position.set(0, H * 0.32, 0);
    root.add(head); hl.push(head);
    /* nozzle face */
    const faceGeo = new THREE.CircleGeometry(W * 0.28, 16);
    const faceMat = mat.clone(); faceMat.color.set(0xa0a4a8); faceMat.roughness = 0.4;
    const face = new THREE.Mesh(faceGeo, faceMat);
    face.rotation.x = Math.PI / 2;
    face.position.set(0, H * 0.21, 0);
    root.add(face);
    /* hose */
    const hoseGeo = new THREE.CylinderGeometry(W * 0.04, W * 0.04, H * 0.6, 6);
    const hoseMat = mat.clone(); hoseMat.opacity = 0.5; hoseMat.transparent = true;
    const hose = new THREE.Mesh(hoseGeo, hoseMat);
    hose.position.set(0, -(H * 0.05), -(D * 0.15));
    root.add(hose);

    return finalizeGroupedFixtureEntry(scene, fixture, root, hl, [], 0xdff7ff);
}

function createShowerHeadFixedFixtureEntry(scene, fixture) {
    const root = buildFixtureRoot(fixture);
    const mat = _faucetMetal();
    const hl = [];
    const W = fixture.width, H = fixture.height, D = fixture.depth;
    /* wall arm (horizontal) */
    const armGeo = new THREE.CylinderGeometry(W * 0.12, W * 0.12, D * 0.7, 8);
    const arm = new THREE.Mesh(armGeo, mat);
    arm.rotation.x = Math.PI / 2;
    arm.position.set(0, H * 0.15, -(D * 0.15));
    root.add(arm); hl.push(arm);
    /* ball joint */
    const jointGeo = new THREE.SphereGeometry(W * 0.14, 10, 10);
    const joint = new THREE.Mesh(jointGeo, mat);
    joint.position.set(0, H * 0.15, D * 0.12);
    root.add(joint); hl.push(joint);
    /* head disc (angled) */
    const headGeo = new THREE.CylinderGeometry(W * 0.4, W * 0.42, H * 0.25, 16);
    const head = new THREE.Mesh(headGeo, mat);
    head.rotation.x = Math.PI * 0.15;
    head.position.set(0, H * 0.0, D * 0.12);
    root.add(head); hl.push(head);
    /* nozzle face */
    const faceGeo = new THREE.CircleGeometry(W * 0.38, 16);
    const faceMat = mat.clone(); faceMat.color.set(0xa0a4a8); faceMat.roughness = 0.4;
    const face = new THREE.Mesh(faceGeo, faceMat);
    face.rotation.x = Math.PI * 0.65;
    face.position.set(0, -(H * 0.12), D * 0.16);
    root.add(face);

    return finalizeGroupedFixtureEntry(scene, fixture, root, hl, [], 0xdff7ff);
}

function createShowerPanelFixtureEntry(scene, fixture) {
    const root = buildFixtureRoot(fixture);
    const mat = _faucetMetal();
    const panelMat = mat.clone(); panelMat.roughness = 0.28;
    const hl = [];
    const W = fixture.width, H = fixture.height, D = fixture.depth;
    /* tall panel body */
    const panelGeo = new THREE.BoxGeometry(W * 0.6, H * 0.9, D * 0.15);
    const panel = new THREE.Mesh(panelGeo, panelMat);
    root.add(panel); hl.push(panel);
    const outMats = [addLocalEdges(root, panelGeo, 0xdff7ff, panel.position).material];
    /* top rain head */
    const headGeo = new THREE.CylinderGeometry(W * 0.25, W * 0.25, H * 0.04, 16);
    const head = new THREE.Mesh(headGeo, mat);
    head.position.set(0, H * 0.42, D * 0.12);
    root.add(head); hl.push(head);
    /* body jets (two small discs) */
    [-0.12, 0.12].forEach((yOff) => {
        const jetGeo = new THREE.CylinderGeometry(W * 0.08, W * 0.08, D * 0.22, 8);
        const jet = new THREE.Mesh(jetGeo, mat);
        jet.rotation.x = Math.PI / 2;
        jet.position.set(0, H * yOff, D * 0.12);
        root.add(jet); hl.push(jet);
    });
    /* control knob */
    const knobGeo = new THREE.CylinderGeometry(W * 0.1, W * 0.1, D * 0.18, 10);
    const knob = new THREE.Mesh(knobGeo, mat);
    knob.rotation.x = Math.PI / 2;
    knob.position.set(0, -(H * 0.2), D * 0.12);
    root.add(knob); hl.push(knob);
    /* hand shower bracket at bottom */
    const hookGeo = new THREE.CylinderGeometry(W * 0.06, W * 0.06, H * 0.06, 8);
    const hook = new THREE.Mesh(hookGeo, mat);
    hook.position.set(0, -(H * 0.38), D * 0.1);
    root.add(hook);

    return finalizeGroupedFixtureEntry(scene, fixture, root, hl, outMats, 0xdff7ff);
}

function createFixtureEntry(scene, fixture, cabinetConfig = null) {
    const normalizedKind = normalizeFixtureModelKind(fixture.kind);
    const styleVariant = fixture.styleVariant || "standard";
    let entry = null;

    if (normalizedKind === "toilet") {
        entry = createToiletFixtureEntry(scene, fixture, styleVariant);
    } else if (["cabinet", "cabinetUpper", "cabinetPantry", "cabinetOverRange", "vanity", "island"].includes(normalizedKind)) {
        entry = createCaseworkFixtureEntry(scene, fixture, normalizedKind, styleVariant, cabinetConfig);
    } else if (normalizedKind === "fridge") {
        entry = createFridgeFixtureEntry(scene, fixture, styleVariant);
    } else if (normalizedKind === "sink") {
        entry = createSinkFixtureEntry(scene, fixture, styleVariant);
    } else if (normalizedKind === "table") {
        entry = createTableFixtureEntry(scene, fixture, styleVariant);
    } else if (normalizedKind === "bath") {
        entry = createBathFixtureEntry(scene, fixture, styleVariant);
    } else if (normalizedKind === "shower") {
        entry = createShowerFixtureEntry(scene, fixture);
    } else if (normalizedKind === "kitchenFaucet") {
        entry = createKitchenFaucetFixtureEntry(scene, fixture);
    } else if (normalizedKind === "bathFaucet") {
        entry = createBathFaucetFixtureEntry(scene, fixture);
    } else if (normalizedKind === "bathFaucetWall") {
        entry = createBathFaucetWallFixtureEntry(scene, fixture);
    } else if (normalizedKind === "bathFaucetFreestand") {
        entry = createBathFaucetFreestandFixtureEntry(scene, fixture);
    } else if (normalizedKind === "showerHeadRain") {
        entry = createShowerHeadRainFixtureEntry(scene, fixture);
    } else if (normalizedKind === "showerHeadHand") {
        entry = createShowerHeadHandFixtureEntry(scene, fixture);
    } else if (normalizedKind === "showerHeadFixed") {
        entry = createShowerHeadFixedFixtureEntry(scene, fixture);
    } else if (normalizedKind === "showerPanel") {
        entry = createShowerPanelFixtureEntry(scene, fixture);
    } else if (normalizedKind === "lineardrain" || normalizedKind === "linear_drain" || normalizedKind === "lineardrain") {
        entry = createLinearDrainFixtureEntry(scene, fixture);
    } else if (normalizedKind === "plant") {
        entry = createPlantFixtureEntry(scene, fixture);
    } else if (normalizedKind === "mirror") {
        entry = createMirrorFixtureEntry(scene, fixture, styleVariant);
    } else if (normalizedKind === "shelf") {
        entry = createShelfFixtureEntry(scene, fixture, styleVariant);
    } else if (normalizedKind === "bench") {
        entry = createBenchFixtureEntry(scene, fixture);
    } else if (normalizedKind === "stairStraight" || normalizedKind === "stairLanding") {
        entry = createStairFixtureEntry(scene, fixture, "straight");
    } else if (normalizedKind === "stairStraightOpen") {
        entry = createStairFixtureEntry(scene, fixture, "open");
    } else if (normalizedKind === "stairSpiral") {
        entry = createSpiralStairFixtureEntry(scene, fixture);
    } else if (normalizedKind === "sofa") {
        entry = createSofaFixtureEntry(scene, fixture, styleVariant);
    } else if (normalizedKind === "bed") {
        entry = createBedFixtureEntry(scene, fixture, styleVariant);
    } else if (normalizedKind === "tv") {
        entry = createTvFixtureEntry(scene, fixture);
    } else if (normalizedKind === "tvStand" || normalizedKind === "mediaConsole") {
        entry = createTvStandFixtureEntry(scene, fixture);
    } else if (normalizedKind === "washer" || normalizedKind === "dryer") {
        entry = createWasherFixtureEntry(scene, fixture);
    } else if (normalizedKind === "dresser" || normalizedKind === "commode") {
        entry = createDresserFixtureEntry(scene, fixture);
    } else if (normalizedKind === "nightstand") {
        entry = createNightstandFixtureEntry(scene, fixture);
    } else if (normalizedKind === "coffeeTable") {
        entry = createCoffeeTableFixtureEntry(scene, fixture, styleVariant);
    } else if (normalizedKind === "rug") {
        entry = createRugFixtureEntry(scene, fixture);
    } else if (normalizedKind === "curtain") {
        entry = createCurtainFixtureEntry(scene, fixture);
    } else if (normalizedKind === "desk") {
        entry = createDeskFixtureEntry(scene, fixture, styleVariant);
    } else if (normalizedKind === "fireplace") {
        entry = createFireplaceFixtureEntry(scene, fixture, styleVariant);
    } else if (normalizedKind === "stove" || normalizedKind === "oven" || normalizedKind === "range") {
        entry = createStoveFixtureEntry(scene, fixture);
    } else if (normalizedKind === "hood" || normalizedKind === "rangeHood") {
        entry = createHoodFixtureEntry(scene, fixture);
    } else if (normalizedKind === "microwave") {
        entry = createMicrowaveFixtureEntry(scene, fixture);
    } else if (normalizedKind === "chair" || normalizedKind === "stool") {
        entry = createChairFixtureEntry(scene, fixture, styleVariant);
    } else if (normalizedKind === "armchair") {
        entry = createArmchairFixtureEntry(scene, fixture, styleVariant);
    } else if (normalizedKind === "wardrobe" || normalizedKind === "closet") {
        entry = createWardrobeFixtureEntry(scene, fixture);
    } else if (normalizedKind === "convector") {
        entry = createConvectorFixtureEntry(scene, fixture);
    } else if (normalizedKind === "baseboardHeater") {
        entry = createBaseboardHeaterFixtureEntry(scene, fixture);
    } else if (normalizedKind === "radiator") {
        entry = createRadiatorFixtureEntry(scene, fixture);
    } else if (normalizedKind === "lightWall") {
        entry = createWallLightFixtureEntry(scene, fixture, styleVariant);
    } else if (normalizedKind === "lightRecessed") {
        entry = createRecessedLightFixtureEntry(scene, fixture, styleVariant);
    } else if (normalizedKind === "exhaustFan" || normalizedKind === "exhaustfan") {
        entry = createExhaustFanFixtureEntry(scene, fixture);
    } else if (normalizedKind === "lightPendant") {
        entry = createPendantLightFixtureEntry(scene, fixture, styleVariant);
    } else if (normalizedKind === "ottoman") {
        entry = createOttomanFixtureEntry(scene, fixture);
    } else if (normalizedKind === "sideTable") {
        entry = createSideTableFixtureEntry(scene, fixture);
    } else if (normalizedKind === "consoleTable") {
        entry = createConsoleTableFixtureEntry(scene, fixture);
    } else if (normalizedKind === "floorLamp") {
        entry = createFloorLampFixtureEntry(scene, fixture);
    } else if (normalizedKind === "tableLamp") {
        entry = createTableLampFixtureEntry(scene, fixture);
    } else if (normalizedKind === "wallArt") {
        entry = createWallArtFixtureEntry(scene, fixture);
    } else {
        const geometry = new THREE.BoxGeometry(fixture.width, fixture.height, fixture.depth);
        const mesh = setMeshShadow(new THREE.Mesh(geometry, createMaterial(fixture.kind, fixture.materialVariant)));
        mesh.position.set(fixture.center.x, fixture.baseY + (fixture.height / 2), fixture.center.z);
        mesh.rotation.y = -fixture.yaw;
        mesh.userData.fixtureId = fixture.id;
        mesh.userData.isSelectableFixture = true;

        scene.add(mesh);
        const edgeLines = addEdges(scene, geometry, 0xccd8df, mesh.position, mesh.rotation.y, 0.28);

        entry = {
            id: fixture.id,
            object3D: mesh,
            hitTarget: mesh,
            transformTarget: mesh,
            linkedOutlineObject: edgeLines,
            highlightMaterials: [mesh.material],
            outlineMaterials: [edgeLines.material],
            baseCenter: { ...fixture.center },
            baseYaw: fixture.yaw,
            baseWidth: fixture.width,
            baseDepth: fixture.depth,
            baseHeight: fixture.height,
            baseMaterialStates: [{
                opacity: mesh.material.opacity,
                emissive: mesh.material.emissive.clone(),
                emissiveIntensity: mesh.material.emissiveIntensity
            }],
            baseEdgeColor: 0xcff8ff
        };
    }

    /* ── Apply user fixture color override ── */
    if (entry && fixture.fixtureColor) {
        const userColor = new THREE.Color(fixture.fixtureColor);
        const target = entry.object3D || entry.transformTarget;
        if (target) {
            target.traverse((child) => {
                if (child.isMesh && child.material && !child.material._isHitTarget) {
                    const mat = child.material;
                    /* Skip chrome / metallic parts, transparent glass, and textile (sheets/pillows) */
                    if (mat.metalness > 0.5 || mat.opacity < 0.35) return;
                    if (child.userData.fixtureRole === "textile") return;
                    mat.color.copy(userColor);
                    if (mat.emissive) {
                        mat.emissive.copy(userColor).multiplyScalar(0.12);
                    }
                }
            });
        }
        /* Also update baseMaterialStates so highlight toggle preserves tint */
        if (entry.baseMaterialStates) {
            entry.baseMaterialStates.forEach((state) => {
                state.emissive = userColor.clone().multiplyScalar(0.12);
            });
        }
    }

    return entry;
}

function getPlacementGuideColor(status = "clear") {
    if (status === "collision") {
        return 0xff7d6f;
    }

    if (status === "tight") {
        return 0xf5ca72;
    }

    return 0x7fe4ff;
}

function disposeSceneObject(object) {
    if (!object) {
        return;
    }

    object.traverse((child) => {
        if (child.geometry && child.geometry !== SHARED_HIT_TARGET_GEOMETRY) {
            child.geometry.dispose();
        }

        if (child.material && child.material !== SHARED_HIT_TARGET_MATERIAL) {
            if (Array.isArray(child.material)) {
                child.material.forEach((material) => material.dispose());
            } else {
                child.material.dispose();
            }
        }
    });

    object.parent?.remove(object);
}

function clearPlacementGuideObjects(guideObjectsRef) {
    if (!Array.isArray(guideObjectsRef.current) || guideObjectsRef.current.length === 0) {
        return;
    }

    guideObjectsRef.current.forEach((object) => disposeSceneObject(object));
    guideObjectsRef.current = [];
}

function createPlacementGuideLine(points = [], color = 0x7fe4ff, opacity = 0.9) {
    const geometry = new THREE.BufferGeometry().setFromPoints(points.map((point) => new THREE.Vector3(point.x, point.y, point.z)));
    const material = new THREE.LineBasicMaterial({
        color,
        transparent: true,
        opacity
    });

    return new THREE.Line(geometry, material);
}

function buildPlacementGuideLoopPoints({ center, width, depth, yaw = 0, offset = 0 }) {
    const halfWidth = (Math.max(0.2, Number(width) || 0) / 2) + offset;
    const halfDepth = (Math.max(0.2, Number(depth) || 0) / 2) + offset;
    const cosine = Math.cos(Number(yaw) || 0);
    const sine = Math.sin(Number(yaw) || 0);

    return [
        { x: -halfWidth, z: -halfDepth },
        { x: halfWidth, z: -halfDepth },
        { x: halfWidth, z: halfDepth },
        { x: -halfWidth, z: halfDepth }
    ].map((point) => ({
        x: center.x + ((point.x * cosine) - (point.z * sine)),
        z: center.z + ((point.x * sine) + (point.z * cosine))
    }));
}

function createPlacementGuideLoop(points = [], color = 0x7fe4ff, opacity = 0.42) {
    const geometry = new THREE.BufferGeometry().setFromPoints(points.map((point) => new THREE.Vector3(point.x, point.y, point.z)));
    const material = new THREE.LineBasicMaterial({
        color,
        transparent: true,
        opacity
    });

    return new THREE.LineLoop(geometry, material);
}

function applyPlacementAssistGuides(scene, guideObjectsRef, placementAssist) {
    clearPlacementGuideObjects(guideObjectsRef);

    if (!scene || !placementAssist?.fixtureCenter) {
        return;
    }

    const guideObjects = [];
    const color = getPlacementGuideColor(placementAssist.status);
    const fixtureCenter = {
        x: Number(placementAssist.fixtureCenter.x) || 0,
        y: 0.06,
        z: Number(placementAssist.fixtureCenter.z) || 0
    };

    if (placementAssist.fixtureFootprint) {
        const minimumLoop = createPlacementGuideLoop(
            buildPlacementGuideLoopPoints({
                center: placementAssist.fixtureCenter,
                width: placementAssist.fixtureFootprint.width,
                depth: placementAssist.fixtureFootprint.depth,
                yaw: placementAssist.fixtureFootprint.yaw,
                offset: Number(placementAssist.tightClearanceFeet) || 0
            }).map((point) => ({ ...point, y: 0.022 })),
            placementAssist.status === "collision" ? 0xff7d6f : 0xf5ca72,
            placementAssist.status === "collision" ? 0.86 : 0.58
        );
        const comfortLoop = createPlacementGuideLoop(
            buildPlacementGuideLoopPoints({
                center: placementAssist.fixtureCenter,
                width: placementAssist.fixtureFootprint.width,
                depth: placementAssist.fixtureFootprint.depth,
                yaw: placementAssist.fixtureFootprint.yaw,
                offset: Number(placementAssist.comfortClearanceFeet) || 0
            }).map((point) => ({ ...point, y: 0.03 })),
            0x6be8cf,
            0.36
        );

        scene.add(minimumLoop);
        scene.add(comfortLoop);
        guideObjects.push(minimumLoop, comfortLoop);
    }

    if (placementAssist.wallGuide?.projectedPoint) {
        const wallPoint = {
            x: Number(placementAssist.wallGuide.projectedPoint.x) || 0,
            y: 0.06,
            z: Number(placementAssist.wallGuide.projectedPoint.z) || 0
        };
        const wallLine = createPlacementGuideLine([fixtureCenter, wallPoint], color, 0.92);
        const wallMarker = new THREE.Mesh(
            new THREE.SphereGeometry(0.09, 16, 16),
            new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9 })
        );
        wallMarker.position.set(wallPoint.x, wallPoint.y, wallPoint.z);
        scene.add(wallLine);
        scene.add(wallMarker);
        guideObjects.push(wallLine, wallMarker);
    }

    if (placementAssist.fixtureGuide?.center && (placementAssist.status !== "clear" || Number(placementAssist.fixtureGuide.clearanceFeet) <= 1.2 || placementAssist.edgeGuide)) {
        const otherCenter = {
            x: Number(placementAssist.fixtureGuide.center.x) || 0,
            y: 0.08,
            z: Number(placementAssist.fixtureGuide.center.z) || 0
        };
        const fixtureLine = createPlacementGuideLine([fixtureCenter, otherCenter], placementAssist.edgeGuide ? 0x6be8cf : color, placementAssist.edgeGuide ? 0.86 : 0.72);
        scene.add(fixtureLine);
        guideObjects.push(fixtureLine);

        if (placementAssist.edgeGuide) {
            const otherMarker = new THREE.Mesh(
                new THREE.SphereGeometry(0.075, 16, 16),
                new THREE.MeshBasicMaterial({ color: 0x6be8cf, transparent: true, opacity: 0.9 })
            );
            otherMarker.position.set(otherCenter.x, otherCenter.y, otherCenter.z);
            scene.add(otherMarker);
            guideObjects.push(otherMarker);
        }
    }

    guideObjectsRef.current = guideObjects;
}

function PlannerRoomScene3D({ className = "", plan, orbit, photoGuidance = null, placementOverrides = null, additionalPlacementFixtures = null, hiddenFixtureIds = null, placementAssist = null, placementModeEnabled = false, selectedFixtureId = null, onSelectFixture = null, onUpdateFixtureOverride = null, onSnapshotChange = null, onMultiViewSnapshotsChange = null, visualMode = "presentation", surfaceOverrides = null, onWallClick = null, onGizmoScreenPos = null, wallFinish = "paint", interiorView = false, basementWindowMode = false, basementWindowIds = null }) {
    const mountRef = useRef(null);
    const rendererRef = useRef(null);
    const cameraRef = useRef(null);
    const sceneRef = useRef(null);
    const renderRef = useRef(() => {});
    const layoutRef = useRef(null);
    const fixtureMeshesRef = useRef([]);
    const placementGuideObjectsRef = useRef([]);
    const placementModeEnabledRef = useRef(placementModeEnabled);
    const onSelectFixtureRef = useRef(onSelectFixture);
    const onUpdateFixtureOverrideRef = useRef(onUpdateFixtureOverride);
    const onSnapshotChangeRef = useRef(onSnapshotChange);
    const onMultiViewSnapshotsChangeRef = useRef(onMultiViewSnapshotsChange);
    const fixtureDragStateRef = useRef(null);
    const hoveredFixtureIdRef = useRef(null);
    const prevSelectedFixtureIdRef = useRef(null);
    const selectedFixtureIdRef = useRef(selectedFixtureId);
    const envelopeObjectsRef = useRef({ ceiling: null, walls: [] });
    const surfaceMaterialsRef = useRef({ floorMaterial: null, wallMaterials: [] });
    const snapshotTimeoutRef = useRef(null);
    const multiViewCapturedRef = useRef(false);
    const lastSnapshotRef = useRef("");
    const orbitRef = useRef(orbit);
    const visualModeRef = useRef(visualMode);
    /* Holds the latest applySurfaceOverrides closure so the scene-build effect
       can synchronously re-apply textures to freshly created floor/wall
       materials without waiting for a re-render. Eliminates the visible flash
       between rebuild and the next render pass. */
    const applySurfaceOverridesRef = useRef(null);

    /* Stable fingerprint of geometry-altering override props (styleVariant, materialVariant).
       When any override's styleVariant changes, this string changes and triggers a full rebuild. */
    const overrideGeometryKey = useMemo(() => {
        const overridesStr = !placementOverrides ? "" :
            Object.keys(placementOverrides).sort().map((id) => {
                const o = placementOverrides[id];
                return `${id}:${o.styleVariant || ""}:${o.materialVariant || ""}`;
            }).join("|");
        const cabKey = `cab:${surfaceOverrides?.cabinetHandleStyle || "bar"}:${surfaceOverrides?.cabinetDoorStyle || "standard"}:${surfaceOverrides?.cabinetColor || "#f5f2ec"}`;
        return overridesStr + "|" + cabKey;
    }, [placementOverrides, surfaceOverrides?.cabinetHandleStyle, surfaceOverrides?.cabinetDoorStyle, surfaceOverrides?.cabinetColor]);

    function syncEnvelopeVisibility(camera, visualModeConfig) {
        const envelopeObjects = envelopeObjectsRef.current;

        if (!camera || !envelopeObjects) {
            return;
        }

        if (envelopeObjects.ceiling) {
            // See-through ceiling: when the camera is above the ceiling looking
            // down into the room, the ceiling occludes everything. Drop its
            // opacity instead of hiding it outright so users can keep placing
            // objects while still seeing the room volume from above.
            const layout = layoutRef.current;
            const ceilingY = Number(layout?.heightFeet) || 0;
            const cameraAboveCeiling = ceilingY > 0 && camera.position.y > ceilingY * 0.92;
            const cutawayCeilingOpacity = typeof visualModeConfig.cutawayCeilingOpacity === "number"
                ? visualModeConfig.cutawayCeilingOpacity
                : 0.16;
            const cutawayCeilingEdgeMultiplier = typeof visualModeConfig.cutawayCeilingEdgeOpacityMultiplier === "number"
                ? visualModeConfig.cutawayCeilingEdgeOpacityMultiplier
                : 0.22;
            // Respect the mode's "hide ceiling" intent (e.g. schematic). When the
            // ceiling is meant to be visible, cut it away into a see-through layer
            // whenever the camera looks down at the room from above.
            let ceilingOpacity;
            let ceilingEdgeOpacity;
            if (!visualModeConfig.showCeiling) {
                ceilingOpacity = 0;
                ceilingEdgeOpacity = 0;
            } else if (cameraAboveCeiling) {
                ceilingOpacity = cutawayCeilingOpacity;
                ceilingEdgeOpacity = cutawayCeilingEdgeMultiplier;
            } else {
                ceilingOpacity = 1;
                ceilingEdgeOpacity = 1;
            }

            applyEnvelopeEntry(envelopeObjects.ceiling.meshEntry, {
                visible: ceilingOpacity > 0.01,
                opacityFactor: ceilingOpacity
            });
            applyEnvelopeEntry(envelopeObjects.ceiling.edgeEntry, {
                visible: ceilingEdgeOpacity > 0.02,
                opacityFactor: ceilingEdgeOpacity
            });
        }

        envelopeObjects.walls.forEach((wallEntry) => {
            const cutawayState = getPlannerWallCutawayState({
                wall: wallEntry.wall,
                cameraPosition: camera.position,
                wallOpacity: visualModeConfig.wallOpacity,
                cutawayWallOpacity: visualModeConfig.cutawayWallOpacity,
                cutawayOpeningOpacityMultiplier: visualModeConfig.cutawayOpeningOpacityMultiplier,
                cutawayEdgeOpacityMultiplier: visualModeConfig.cutawayWallEdgeOpacityMultiplier,
                cutawayThreshold: visualModeConfig.cutawayThreshold
            });

            if (wallEntry.mesh) {
                wallEntry.mesh.castShadow = !cutawayState.isCutaway;
            }

            applyEnvelopeEntry(wallEntry.meshEntry, {
                visible: true,
                opacityFactor: cutawayState.wallOpacity
            });
            applyEnvelopeEntry(wallEntry.edgeEntry, {
                visible: cutawayState.edgeOpacityMultiplier > 0.02,
                opacityFactor: cutawayState.edgeOpacityMultiplier
            });
            applyEnvelopeEntry(wallEntry.baseboardEntry, {
                visible: visualModeConfig.showBaseboards && cutawayState.showBaseboard,
                opacityFactor: 1
            });
            wallEntry.openingEntries.forEach((openingEntry) => {
                applyEnvelopeEntry(openingEntry, {
                    visible: true,
                    opacityFactor: cutawayState.openingOpacityMultiplier
                });
            });
        });
    }

    function buildPlannerViewBounds(layout) {
        const bounds = new THREE.Box3();

        if (!layout?.worldPoints?.length) {
            return bounds;
        }

        const xValues = layout.worldPoints.map((point) => point.x);
        const zValues = layout.worldPoints.map((point) => point.z);

        bounds.min.set(
            Math.min(...xValues),
            0,
            Math.min(...zValues)
        );
        bounds.max.set(
            Math.max(...xValues),
            Math.max(layout.heightFeet, 0.1),
            Math.max(...zValues)
        );

        fixtureMeshesRef.current.forEach((entry) => {
            if (!entry?.transformTarget) {
                return;
            }

            entry.transformTarget.updateWorldMatrix(true, true);
            bounds.expandByObject(entry.transformTarget);
        });

        return bounds;
    }

    function syncCameraToScene(nextOrbit = orbit, nextVisualMode = visualMode) {
        const camera = cameraRef.current;
        const layout = layoutRef.current;

        if (!camera || !layout) {
            return;
        }

        const visualModeConfig = getPlannerVisualModeConfig(nextVisualMode);
        const bounds = buildPlannerViewBounds(layout);

        if (bounds.isEmpty()) {
            return;
        }

        const sceneSphere = bounds.getBoundingSphere(new THREE.Sphere());
        const sceneSize = bounds.getSize(new THREE.Vector3());
        const halfVerticalFov = THREE.MathUtils.degToRad(visualModeConfig.fov) / 2;
        const halfHorizontalFov = Math.atan(Math.tan(halfVerticalFov) * Math.max(camera.aspect || 1, 0.7));
        const limitingHalfFov = Math.max(Math.min(halfVerticalFov, halfHorizontalFov), THREE.MathUtils.degToRad(18));
        const zoomFactor = Math.max(nextOrbit?.zoom || 1, 0.35);
        const fittedRadius = ((Math.max(sceneSphere.radius, 0.8) * 1.06) / Math.sin(limitingHalfFov)) * visualModeConfig.cameraRadiusScale;
        const radius = Math.max(fittedRadius, Math.max(layout.maxSpan * 1.0, 5.5) * visualModeConfig.cameraRadiusScale) / zoomFactor;
        const yaw = nextOrbit?.yaw || 0;
        const pitch = nextOrbit?.pitch || 0.4;
        const panX = nextOrbit?.panX || 0;
        const panZ = nextOrbit?.panZ || 0;
        const horizontalRadius = Math.cos(pitch) * radius;
        const verticalPadding = Math.min(Math.max(sceneSize.y * 0.18, 0.6), Math.max(sceneSize.y * 0.4, 0.6));
        const targetYMin = bounds.min.y + verticalPadding;
        const targetYMax = bounds.max.y - verticalPadding;
        const defaultTargetY = layout.heightFeet * visualModeConfig.targetYFactor;
        const targetY = targetYMin <= targetYMax
            ? clampNumber(defaultTargetY, targetYMin, targetYMax)
            : sceneSphere.center.y;

        camera.fov = visualModeConfig.fov;
        camera.near = Math.max(0.08, Math.min(0.45, radius / 42));
        camera.far = Math.max(160, radius * 9 + (sceneSphere.radius * 4));
        camera.updateProjectionMatrix();

        if (interiorView) {
            /* Interior camera: stand near the room centroid at eye level and
               look outward along the orbit yaw. Replicates the BMR/U-kitchen
               first-person feel where you walk inside the room instead of
               orbiting it from outside. */
            const eyeHeight = Math.min(Math.max(layout.heightFeet * 0.55, 4.5), 6.0);
            const lookDistance = Math.max(layout.maxSpan, 8);
            /* Tiny offset from centroid so the camera isn't exactly on top of
               objects placed at the center; still well inside the room. */
            const eyeOffset = 0.4;
            camera.fov = Math.max(visualModeConfig.fov, 72);
            camera.near = 0.08;
            camera.updateProjectionMatrix();
            camera.position.set(
                sceneSphere.center.x + panX + (Math.sin(yaw + Math.PI) * eyeOffset),
                eyeHeight + (Math.sin(pitch) * 0.8),
                sceneSphere.center.z + panZ + (Math.cos(yaw + Math.PI) * eyeOffset)
            );
            camera.lookAt(
                sceneSphere.center.x + panX + (Math.sin(yaw) * lookDistance),
                eyeHeight - (Math.sin(pitch) * 1.2),
                sceneSphere.center.z + panZ + (Math.cos(yaw) * lookDistance)
            );
            syncEnvelopeVisibility(camera, visualModeConfig);
            renderRef.current();
            return;
        }

        camera.position.set(
            sceneSphere.center.x + panX + (Math.sin(yaw) * horizontalRadius),
            targetY + (Math.sin(pitch) * radius),
            sceneSphere.center.z + panZ + (Math.cos(yaw) * horizontalRadius)
        );
        camera.position.y = Math.max(camera.position.y, 0.5);
        camera.lookAt(sceneSphere.center.x + panX, targetY, sceneSphere.center.z + panZ);
        syncEnvelopeVisibility(camera, visualModeConfig);
        renderRef.current();
    }

    useEffect(() => {
        placementModeEnabledRef.current = placementModeEnabled;
    }, [placementModeEnabled]);

    useEffect(() => {
        selectedFixtureIdRef.current = selectedFixtureId;
    }, [selectedFixtureId]);

    useEffect(() => {
        onSelectFixtureRef.current = onSelectFixture;
    }, [onSelectFixture]);

    const onWallClickRef = useRef(onWallClick);
    useEffect(() => {
        onWallClickRef.current = onWallClick;
    }, [onWallClick]);

    const onGizmoScreenPosRef = useRef(onGizmoScreenPos);
    const lastGizmoScreenRef = useRef({ x: -1, y: -1, visible: false });
    useEffect(() => {
        onGizmoScreenPosRef.current = onGizmoScreenPos;
    }, [onGizmoScreenPos]);

    useEffect(() => {
        onUpdateFixtureOverrideRef.current = onUpdateFixtureOverride;
    }, [onUpdateFixtureOverride]);

    useEffect(() => {
        onSnapshotChangeRef.current = onSnapshotChange;
    }, [onSnapshotChange]);

    useEffect(() => {
        onMultiViewSnapshotsChangeRef.current = onMultiViewSnapshotsChange;
    }, [onMultiViewSnapshotsChange]);

    useEffect(() => {
        orbitRef.current = orbit;
    }, [orbit]);

    useEffect(() => {
        visualModeRef.current = visualMode;
    }, [visualMode]);

    useEffect(() => {
        if (!surfaceOverrides) {
            applySurfaceOverridesRef.current = null;
            return;
        }
        const apply = () => {
            const { floorMaterial, wallMaterials } = surfaceMaterialsRef.current;
            if (!surfaceOverrides) return;
            // eslint-disable-next-line no-console
            console.info("[planner3D] applySurfaceOverrides", {
                floorColor: surfaceOverrides.floorColor,
                floorPose: surfaceOverrides.floorPose,
                floorMaterialPresent: !!floorMaterial,
                wallColor: surfaceOverrides.wallColor,
                wallPose: surfaceOverrides.wallPose,
                wallMaterialsCount: wallMaterials?.length || 0,
                cabinetColor: surfaceOverrides.cabinetColor
            });

        /* ──────────────────────────────────────────────────────────────
           PRO TILE TEXTURE BUILDER  v3
           ────────────────────────────────────────────────────────────── */

        // ── Color utils ──────────────────────────────────────────────
        function hexToRgb(hex) {
            return [parseInt(hex.slice(1,3),16), parseInt(hex.slice(3,5),16), parseInt(hex.slice(5,7),16)];
        }
        function rgbStr(r,g,b) { return `rgb(${Math.round(Math.max(0,Math.min(255,r)))},${Math.round(Math.max(0,Math.min(255,g)))},${Math.round(Math.max(0,Math.min(255,b)))})`;  }

        /* ── Draw one realistic tile ─────────────────────────────────
           baseHex  : tile color hex string
           finish   : "mat" | "satiné" | "lustré"
           seed     : integer for deterministic per-tile variation       */
        function drawTile(ctx, x, y, w, h, baseHex, finish, seed) {
            if (w <= 0 || h <= 0) return;
            const [tr, tg, tb] = hexToRgb(baseHex);

            // Per-tile micro colour variation (seeded, ±9 on luminance)
            const v = ((seed * 2654435761) >>> 0) % 19 - 9;
            ctx.fillStyle = rgbStr(tr + v, tg + v * 0.92, tb + v * 0.85);
            ctx.fillRect(x, y, w, h);

            // ── Directional overhead light (top-left bright, bottom-right shadow) ──
            const li = finish === "lustré" ? 0.16 : finish === "satiné" ? 0.09 : 0.04;
            const lg = ctx.createLinearGradient(x, y, x + w, y + h);
            lg.addColorStop(0,    `rgba(255,255,255,${li})`);
            lg.addColorStop(0.42, `rgba(255,255,255,0)`);
            lg.addColorStop(1,    `rgba(0,0,0,${li * 0.75})`);
            ctx.fillStyle = lg; ctx.fillRect(x, y, w, h);

            // ── Ceramic glaze radial (top-left focal point) ──
            if (finish !== "mat") {
                const gs = finish === "lustré" ? 0.20 : 0.09;
                const gx = x + w * 0.26, gy = y + h * 0.20;
                const gr = Math.max(w, h) * 1.15;
                const glazeG = ctx.createRadialGradient(gx, gy, 0, gx, gy, gr);
                glazeG.addColorStop(0,    `rgba(255,255,255,${gs})`);
                glazeG.addColorStop(0.3,  `rgba(255,255,255,${gs * 0.45})`);
                glazeG.addColorStop(0.65, `rgba(255,255,255,0)`);
                glazeG.addColorStop(1,    `rgba(0,0,0,${gs * 0.28})`);
                ctx.fillStyle = glazeG; ctx.fillRect(x, y, w, h);
            }

            // ── Bevel: 4 directional gradients ──
            const bev = Math.max(1.5, Math.min(w, h) * 0.062);

            const topG = ctx.createLinearGradient(x, y, x, y + bev);
            topG.addColorStop(0, "rgba(255,255,255,0.38)"); topG.addColorStop(1, "rgba(255,255,255,0)");
            ctx.fillStyle = topG; ctx.fillRect(x, y, w, bev);

            const leftG = ctx.createLinearGradient(x, y, x + bev, y);
            leftG.addColorStop(0, "rgba(255,255,255,0.24)"); leftG.addColorStop(1, "rgba(255,255,255,0)");
            ctx.fillStyle = leftG; ctx.fillRect(x, y, bev, h);

            const botG = ctx.createLinearGradient(x, y + h - bev, x, y + h);
            botG.addColorStop(0, "rgba(0,0,0,0)"); botG.addColorStop(1, "rgba(0,0,0,0.26)");
            ctx.fillStyle = botG; ctx.fillRect(x, y + h - bev, w, bev);

            const rightG = ctx.createLinearGradient(x + w - bev, y, x + w, y);
            rightG.addColorStop(0, "rgba(0,0,0,0)"); rightG.addColorStop(1, "rgba(0,0,0,0.18)");
            ctx.fillStyle = rightG; ctx.fillRect(x + w - bev, y, bev, h);

            // ── Specular glare spot (lustré only) ──
            if (finish === "lustré") {
                // Main hot spot — stronger, sharper
                const sx = x + w * 0.19, sy = y + h * 0.14, sr = Math.min(w, h) * 0.32;
                const specG = ctx.createRadialGradient(sx, sy, 0, sx, sy, sr);
                specG.addColorStop(0,    "rgba(255,255,255,0.75)");
                specG.addColorStop(0.22, "rgba(255,255,255,0.32)");
                specG.addColorStop(0.55, "rgba(255,255,255,0.06)");
                specG.addColorStop(1,    "rgba(255,255,255,0)");
                ctx.fillStyle = specG; ctx.fillRect(x, y, w, h);

                // Secondary micro-highlight (offset)
                const sx2 = x + w * 0.72, sy2 = y + h * 0.21, sr2 = Math.min(w, h) * 0.15;
                const spec2 = ctx.createRadialGradient(sx2, sy2, 0, sx2, sy2, sr2);
                spec2.addColorStop(0,   "rgba(255,255,255,0.38)");
                spec2.addColorStop(0.5, "rgba(255,255,255,0.09)");
                spec2.addColorStop(1,   "rgba(255,255,255,0)");
                ctx.fillStyle = spec2; ctx.fillRect(x, y, w, h);

                // Subtle fresnel edge-darkening
                const midX = x + w * 0.5, midY = y + h * 0.5;
                const frInner = Math.min(w, h) * 0.30, frOuter = Math.min(w, h) * 0.56;
                const fr = ctx.createRadialGradient(midX, midY, frInner, midX, midY, frOuter);
                fr.addColorStop(0, "rgba(0,0,0,0)");
                fr.addColorStop(1, "rgba(0,0,0,0.11)");
                ctx.fillStyle = fr; ctx.fillRect(x, y, w, h);
            }
        }

        /* ── Draw one hexagonal tile (path-clipped) ──────────────── */
        function drawHexTile(ctx, cx, cy, r, baseHex, finish, seed) {
            if (r <= 0) return;
            const [tr, tg, tb] = hexToRgb(baseHex);
            const v = ((seed * 2654435761) >>> 0) % 19 - 9;
            ctx.save();
            ctx.beginPath();
            for (let i = 0; i < 6; i++) {
                const a = (Math.PI / 3) * i - Math.PI / 6;
                const px = cx + r * Math.cos(a), py = cy + r * Math.sin(a);
                if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
            }
            ctx.closePath();
            ctx.clip();
            ctx.fillStyle = rgbStr(tr + v, tg + v * 0.92, tb + v * 0.85);
            ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
            // light gradient
            const li = finish === "lustré" ? 0.16 : finish === "satiné" ? 0.09 : 0.04;
            const lg = ctx.createLinearGradient(cx - r, cy - r, cx + r, cy + r);
            lg.addColorStop(0, `rgba(255,255,255,${li})`); lg.addColorStop(0.45, "rgba(255,255,255,0)"); lg.addColorStop(1, `rgba(0,0,0,${li * 0.7})`);
            ctx.fillStyle = lg; ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
            if (finish !== "mat") {
                const gs = finish === "lustré" ? 0.20 : 0.09;
                const glazeG = ctx.createRadialGradient(cx - r * 0.3, cy - r * 0.35, 0, cx - r * 0.3, cy - r * 0.35, r * 1.4);
                glazeG.addColorStop(0, `rgba(255,255,255,${gs})`); glazeG.addColorStop(0.5, `rgba(255,255,255,0)`); glazeG.addColorStop(1, `rgba(0,0,0,${gs * 0.3})`);
                ctx.fillStyle = glazeG; ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
            }
            if (finish === "lustré") {
                const specG = ctx.createRadialGradient(cx - r * 0.38, cy - r * 0.42, 0, cx - r * 0.38, cy - r * 0.42, r * 0.45);
                specG.addColorStop(0, "rgba(255,255,255,0.52)"); specG.addColorStop(0.5, "rgba(255,255,255,0.14)"); specG.addColorStop(1, "rgba(255,255,255,0)");
                ctx.fillStyle = specG; ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
            }
            // hex inner edge highlight
            ctx.beginPath();
            for (let i = 0; i < 6; i++) {
                const a = (Math.PI / 3) * i - Math.PI / 6;
                const pr = r - 1.5;
                const px = cx + pr * Math.cos(a), py = cy + pr * Math.sin(a);
                if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
            }
            ctx.closePath();
            ctx.strokeStyle = "rgba(255,255,255,0.22)"; ctx.lineWidth = 1; ctx.stroke();
            ctx.restore();
        }

        /* ── Add micro surface noise ─────────────────────────────── */
        function addSurfaceNoise(ctx, w, h, finish) {
            const alpha = finish === "lustré" ? 6 : finish === "satiné" ? 12 : 22;
            if (alpha === 0) return;
            const id = ctx.getImageData(0, 0, w, h);
            const d = id.data;
            for (let i = 0; i < d.length; i += 4) {
                const n = (Math.random() - 0.5) * alpha;
                d[i] = Math.max(0,Math.min(255,d[i] + n));
                d[i+1] = Math.max(0,Math.min(255,d[i+1] + n));
                d[i+2] = Math.max(0,Math.min(255,d[i+2] + n));
            }
            ctx.putImageData(id, 0, 0);
        }

        /* ── Add recessed grout depth highlight ─────────────────── */
        function addGroutDepth(ctx, SIZE, groutColor, tileWPx, tileHPx, groutPx, pose) {
            if (pose === "hexagonal" || pose === "diagonal" || pose === "herringbone") return;
            const [gr, gg, gb] = hexToRgb(groutColor);
            // Midline highlight (center of each grout channel)
            const hlR = Math.min(255, gr + 18), hlG = Math.min(255, gg + 18), hlB = Math.min(255, gb + 18);
            ctx.strokeStyle = `rgba(${hlR},${hlG},${hlB},0.38)`;
            ctx.lineWidth = 1;
            const stepW = tileWPx + groutPx;
            const stepH = tileHPx + groutPx;
            // horizontal channels
            for (let y = stepH - groutPx / 2; y < SIZE + stepH; y += stepH) {
                ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(SIZE, y); ctx.stroke();
            }
            // vertical channels (subway has offset — skip vertical midlines for subway)
            if (pose !== "subway_offset") {
                for (let x = stepW - groutPx / 2; x < SIZE + stepW; x += stepW) {
                    ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, SIZE); ctx.stroke();
                }
            }
        }

        /* ── Deterministic pseudo-RNG (mulberry32) ─────────────── */
        function mulberry32(seed) {
            let s = seed | 0;
            return function() {
                s = s + 0x6D2B79F5 | 0;
                let t = Math.imul(s ^ s >>> 15, 1 | s);
                t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
                return ((t ^ t >>> 14) >>> 0) / 4294967296;
            };
        }

        /* ── Marble / stone slab surface (fbm turbulence + sin bands) ── */
        // Professional procedural marble using:
        //   1) Fractional Brownian Motion (fbm) precomputed on 128×128 grid
        //   2) Bilinear interpolation at pixel level (fast)
        //   3) sin(position + turbulence) → natural geological vein bands
        //   4) 3-layer hierarchy: primary veins, secondary, micro hairlines
        function drawMarbleSurface(ctx, W, H, baseHex, variant, finish) {
            const [tr, tg, tb] = hexToRgb(baseHex);
            const isStriped = variant === "marble_striped";
            const lum = (tr * 0.299 + tg * 0.587 + tb * 0.114) / 255;

            // ── Build value-noise grids (GS×GS, tiling) ──────────────
            const GS = 48;
            const rng1 = mulberry32(0xBEEFCAFE ^ (isStriped ? 0x5a5a : 0));
            const rng2 = mulberry32(0xDEADF00D ^ (isStriped ? 0xa1b2 : 0));
            const rng3 = mulberry32(0xC0FFEE42 ^ (isStriped ? 0xc3d4 : 0));
            const G1 = new Float32Array((GS+1)*(GS+1));
            const G2 = new Float32Array((GS+1)*(GS+1));
            const G3 = new Float32Array((GS+1)*(GS+1));
            for (let i = 0; i < (GS+1)*(GS+1); i++) { G1[i]=rng1(); G2[i]=rng2(); G3[i]=rng3(); }

            function fade(t) { return t*t*(3-2*t); }
            function vn(G, nx, ny) {
                const ix=((Math.floor(nx)|0)%GS+GS)%GS, iy=((Math.floor(ny)|0)%GS+GS)%GS;
                const fx=nx-Math.floor(nx), fy=ny-Math.floor(ny);
                const tx=fade(fx), ty=fade(fy);
                const a=G[iy*(GS+1)+ix], b=G[iy*(GS+1)+ix+1];
                const c=G[(iy+1)*(GS+1)+ix], d=G[(iy+1)*(GS+1)+ix+1];
                return a*(1-tx)*(1-ty)+b*tx*(1-ty)+c*(1-tx)*ty+d*tx*ty;
            }
            function fbm(G, nx, ny, oct) {
                let v=0, a=0.5, f=1, s=0;
                for (let o=0;o<oct;o++) { v+=vn(G,nx*f,ny*f)*a; s+=a; f*=2.1; a*=0.5; }
                return v/s;
            }

            // ── Precompute 3 turbulence fields at 128×128 ─────────────
            // This avoids per-pixel fbm (1M calls) — interpolate instead
            const TW=128, TH=128, sc=GS*0.88;
            const TB1=new Float32Array(TW*TH), TB2=new Float32Array(TW*TH);
            const TB3=new Float32Array(TW*TH), TBC=new Float32Array(TW*TH);
            for (let ty=0;ty<TH;ty++) for (let tx=0;tx<TW;tx++) {
                const nx=tx/TW*sc, ny=ty/TH*sc;
                TB1[ty*TW+tx] = fbm(G1, nx,        ny,        6)*2-1;
                TB2[ty*TW+tx] = fbm(G2, nx+19.3,   ny+13.7,   5)*2-1;
                TB3[ty*TW+tx] = fbm(G3, nx*3.1+5,  ny*3.1+7,  4)*2-1;
                TBC[ty*TW+tx] = fbm(G1, nx*0.22,   ny*0.22,   4);
            }

            // Bilinear interpolation from 128×128 field at normalized [0,1] coords
            function lerp(F, fx, fy) {
                const gx=fx*(TW-1), gy=fy*(TH-1);
                const ix=gx|0, iy=gy|0;
                const ix1=Math.min(ix+1,TW-1), iy1=Math.min(iy+1,TH-1);
                const txf=gx-ix, tyf=gy-iy;
                const a=F[iy*TW+ix], b=F[iy*TW+ix1], c=F[iy1*TW+ix], d=F[iy1*TW+ix1];
                return a+txf*(b-a)+tyf*(c-a)+txf*tyf*(a-b-c+d);
            }

            // ── Vein palette (driven by base luminosity) ──────────────
            let v1r,v1g,v1b, v2r,v2g,v2b;
            if (lum > 0.70) {
                // White/cream marble (Calacatta, Carrara) → dark grey/charcoal veins
                v1r=Math.max(0,tr-138); v1g=Math.max(0,tg-120); v1b=Math.max(0,tb-94);
                v2r=Math.max(0,tr-72);  v2g=Math.max(0,tg-58);  v2b=Math.max(0,tb-40);
            } else if (lum > 0.50) {
                // Warm beige/travertine → brown/taupe veins
                v1r=Math.max(0,tr-108); v1g=Math.max(0,tg-90);  v1b=Math.max(0,tb-64);
                v2r=Math.min(255,tr+68); v2g=Math.min(255,tg+62); v2b=Math.min(255,tb+84);
            } else if (lum > 0.28) {
                // Mid grey marble → silver/light veins + darker accent
                v1r=Math.min(255,tr+112); v1g=Math.min(255,tg+106); v1b=Math.min(255,tb+116);
                v2r=Math.max(0,tr-50);    v2g=Math.max(0,tg-46);    v2b=Math.max(0,tb-38);
            } else {
                // Dark marble (noir, emeraude) → pale gold/silver veins
                v1r=Math.min(255,tr+152); v1g=Math.min(255,tg+142); v1b=Math.min(255,tb+122);
                v2r=Math.min(255,tr+74);  v2g=Math.min(255,tg+70);  v2b=Math.min(255,tb+90);
            }

            // ── Geological vein parameters ────────────────────────────
            const va   = isStriped ? 0.32  : 0.58;   // vein angle (radians)
            const vCos = Math.cos(va), vSin = Math.sin(va);
            const ws1  = isStriped ? 0.26  : 0.38;   // primary turbulence warp
            const ws2  = isStriped ? 0.17  : 0.24;   // secondary warp
            const vf1  = isStriped ? 3.8   : 2.5;    // primary band frequency
            const vf2  = isStriped ? 7.5   : 5.2;    // secondary frequency
            const vw1  = isStriped ? 0.13  : 0.095;  // primary vein softness
            const vw2  = isStriped ? 0.068 : 0.050;  // secondary softness

            // ── Pixel pass ────────────────────────────────────────────
            const imageData = ctx.createImageData(W, H);
            const px = imageData.data;

            for (let y=0; y<H; y++) {
                const fy = y/H;
                for (let x=0; x<W; x++) {
                    const fx = x/W;
                    const t1=lerp(TB1,fx,fy), t2=lerp(TB2,fx,fy);
                    const t3=lerp(TB3,fx,fy), tc=lerp(TBC,fx,fy);

                    // Cloud base mottling (low-frequency color variation)
                    const co = (tc-0.5)*30;
                    let pr=tr+co, pg=tg+co*0.80, pb=tb+co*0.64;

                    // Primary veins: turbulence-warped sin bands along geological direction
                    const p1  = fx*vCos + fy*vSin + t1*ws1;
                    const s1  = Math.sin(p1 * Math.PI * vf1);
                    const m1  = Math.min(1, Math.exp(-Math.abs(s1) / vw1 * 0.88));
                    pr+=(v1r-pr)*m1; pg+=(v1g-pg)*m1; pb+=(v1b-pb)*m1;

                    // Secondary veins: cross-direction, finer
                    const p2  = fx*vSin - fy*vCos + t2*ws2;
                    const s2  = Math.sin(p2 * Math.PI * vf2);
                    const m2  = Math.min(1, Math.exp(-Math.abs(s2) / vw2 * 1.1)) * 0.56;
                    pr+=(v2r-pr)*m2; pg+=(v2g-pg)*m2; pb+=(v2b-pb)*m2;

                    // Micro hairline cracks (very fine, low opacity)
                    const p3  = fx*(vCos*0.72+vSin*0.28) + fy*(vSin*0.72-vCos*0.28) + t3*0.11;
                    const s3  = Math.sin(p3 * Math.PI * 14.5);
                    const m3  = Math.min(1, Math.exp(-Math.abs(s3) / 0.027 * 1.5)) * 0.24;
                    const hr  = m1>0.32 ? v2r : v1r;
                    const hg  = m1>0.32 ? v2g : v1g;
                    const hb  = m1>0.32 ? v2b : v1b;
                    pr+=(hr-pr)*m3; pg+=(hg-pg)*m3; pb+=(hb-pb)*m3;

                    const i4 = (y*W+x)*4;
                    px[i4  ] = Math.round(Math.min(255,Math.max(0,pr)));
                    px[i4+1] = Math.round(Math.min(255,Math.max(0,pg)));
                    px[i4+2] = Math.round(Math.min(255,Math.max(0,pb)));
                    px[i4+3] = 255;
                }
            }
            ctx.putImageData(imageData, 0, 0);

            // Polished sheen overlay
            if (finish !== "mat") {
                const gs = (finish==="lustré"||finish==="porcelaine") ? 0.15 : 0.06;
                const sh = ctx.createLinearGradient(0, 0, W*0.76, H*0.52);
                sh.addColorStop(0,   `rgba(255,255,255,${gs})`);
                sh.addColorStop(0.4, `rgba(255,255,255,${gs*0.28})`);
                sh.addColorStop(0.7, "rgba(0,0,0,0)");
                sh.addColorStop(1,   `rgba(0,0,0,${gs*0.14})`);
                ctx.fillStyle = sh;
                ctx.fillRect(0, 0, W, H);
                if (finish === "lustré" || finish === "porcelaine") {
                    const sg = ctx.createRadialGradient(W*0.24, H*0.16, 0, W*0.24, H*0.16, W*0.40);
                    sg.addColorStop(0,   "rgba(255,255,255,0.22)");
                    sg.addColorStop(0.5, "rgba(255,255,255,0.07)");
                    sg.addColorStop(1,   "rgba(255,255,255,0)");
                    ctx.fillStyle = sg;
                    ctx.fillRect(0, 0, W, H);
                }
            }
        }

        /* ── Main texture builder ────────────────────────────────── */
        // tileWPx = canvas px per tile in the WIDTH (horizontal) axis — proportional to real width
        // tileHPx = canvas px per tile in the HEIGHT (vertical) axis — proportional to real height
        // Using density-based sizing (52 px/ft): pxW=52*ftW, pxH=52*ftH ensures correct aspect ratio
        /* ── Solid paint wall texture ─────────────────────────────────── */
        function drawPaintSurface(ctx, W, H, baseHex, finish) {
            const [pr, pg, pb] = hexToRgb(baseHex);
            ctx.fillStyle = rgbStr(pr, pg, pb);
            ctx.fillRect(0, 0, W, H);
            const li = finish === "lustré" ? 0.07 : finish === "satiné" ? 0.04 : 0.02;
            const grad = ctx.createLinearGradient(0, 0, W, H);
            grad.addColorStop(0, `rgba(255,255,255,${li})`);
            grad.addColorStop(0.5, "rgba(255,255,255,0)");
            grad.addColorStop(1, `rgba(0,0,0,${li * 0.7})`);
            ctx.fillStyle = grad;
            ctx.fillRect(0, 0, W, H);
        }

        /* ── Hardwood plank floor texture ────────────────────────────── */
        /* ── Hardwood plank floor texture ─────────────────────────────────
           Canvas layout: planks run VERTICALLY (along Y).
           • W  = total width  = N planks × (plankW + gap)
           • H  = plank length segment (tiling repeats along Y)
           Achieves realistic looking individual boards with:
           - seeded per-plank colour variation (warm/cool tint)
           - dense multi-layer grain (long parallel fibres + cross-figure)
           - knot simulation (dark oval ring clusters)
           - medullary-ray shimmer (radial light streaks)
           - per-edge bevel shadows that clearly separate each plank
           - horizontal end-joint at a randomised position                */
        function drawWoodPlankSurface(ctx, W, H, baseHex, finish) {
            const [br, bg, bb] = hexToRgb(baseHex);

            // ── seeded LCG ──────────────────────────────────────────────
            function lcg(s) { return ((s * 1664525 + 1013904223) >>> 0); }
            function frand(s) { return (s >>> 0) / 4294967295; }

            // ── 1-D value noise (tiled, period = sz) ───────────────────
            function makeNoise1D(sz, seed0) {
                const arr = new Float32Array(sz + 1);
                let s = seed0 >>> 0;
                for (let i = 0; i <= sz; i++) { s = lcg(s); arr[i] = frand(s) * 2 - 1; }
                arr[sz] = arr[0]; // wrap
                return (t) => { const i = (t * sz) | 0; const f = t * sz - i; return arr[i] + (arr[i + 1] - arr[i]) * f; };
            }

            // ── gap between planks (dark groove) ──────────────────────
            const GAP = 2;
            const NUM = 8;                          // planks across canvas width
            const PLANK_W = Math.floor((W - GAP * NUM) / NUM);
            const PERIOD  = PLANK_W + GAP;

            // gap fill – deep groove
            const gapR = Math.round(br * 0.30), gapG = Math.round(bg * 0.30), gapB = Math.round(bb * 0.30);
            ctx.fillStyle = rgbStr(gapR, gapG, gapB);
            ctx.fillRect(0, 0, W, H);

            const li = finish === "lustré" ? 0.18 : finish === "satiné" ? 0.09 : 0.04;

            for (let pi = 0; pi < NUM; pi++) {
                const x0 = pi * PERIOD;
                let seed = (pi * 2246822519 + 3266489917) >>> 0;

                // ── per-plank base colour (warm/cool/dark variation) ───
                seed = lcg(seed);
                const bv  = frand(seed) * 26 - 13;   // luminance ±13
                seed = lcg(seed);
                const sat = frand(seed) * 14 - 7;    // saturation shift
                seed = lcg(seed);
                const hue = frand(seed) * 10 - 5;    // hue drift

                const plankR = Math.round(br + bv + hue);
                const plankG = Math.round(bg + bv * 0.78 + sat * 0.4);
                const plankB = Math.round(bb + bv * 0.55 - sat * 0.6);

                ctx.fillStyle = rgbStr(plankR, plankG, plankB);
                ctx.fillRect(x0, 0, PLANK_W, H);

                // ── LAYER 1: dense longitudinal grain fibres ───────────
                seed = lcg(seed);
                const n1 = makeNoise1D(64, seed);
                const n2 = makeNoise1D(32, lcg(seed));
                const nFibres = 28;
                for (let fi = 0; fi < nFibres; fi++) {
                    const frac  = (fi + 0.5) / nFibres;
                    const gx0   = x0 + frac * PLANK_W;
                    const aBase = 0.04 + frand(lcg(seed + fi * 7)) * 0.10;
                    const dark  = frand(lcg(seed + fi * 3)) > 0.5;
                    ctx.strokeStyle = dark
                        ? `rgba(0,0,0,${aBase})`
                        : `rgba(255,255,255,${aBase * 0.7})`;
                    ctx.lineWidth = 0.5 + frand(lcg(seed + fi * 11)) * 0.9;
                    ctx.beginPath();
                    ctx.moveTo(gx0, 0);
                    for (let y = 0; y <= H; y += 4) {
                        const t = y / H;
                        const ox = (n1(t) * 2.4 + n2(t * 1.7) * 1.0);
                        ctx.lineTo(gx0 + ox, y);
                    }
                    ctx.stroke();
                }

                // ── LAYER 2: cross-figure (medullary rays, 45° diagonal) ─
                seed = lcg(seed + 1);
                const nRays = 4 + (seed & 3);
                for (let ri = 0; ri < nRays; ri++) {
                    seed = lcg(seed);
                    const ryStart = frand(seed) * H;
                    seed = lcg(seed);
                    const rxFrac = frand(seed);
                    const a = 0.06 + frand(lcg(seed)) * 0.10;
                    ctx.strokeStyle = `rgba(255,245,220,${a})`;
                    ctx.lineWidth   = 0.5 + frand(lcg(seed + 1)) * 1.2;
                    ctx.beginPath();
                    ctx.moveTo(x0, ryStart);
                    ctx.lineTo(x0 + PLANK_W * rxFrac, ryStart - PLANK_W * rxFrac * 0.35);
                    ctx.stroke();
                }

                // ── LAYER 3: knots ────────────────────────────────────
                seed = lcg(seed + 2);
                const nKnots = seed & 1; // 0 or 1 knot per plank
                for (let ki = 0; ki < nKnots; ki++) {
                    seed = lcg(seed);
                    const kx = x0 + PLANK_W * 0.2 + frand(seed) * PLANK_W * 0.6;
                    seed = lcg(seed);
                    const ky = frand(seed) * H;
                    const kr = 3 + frand(lcg(seed)) * 6;
                    // concentric dark rings
                    for (let ring = 3; ring >= 0; ring--) {
                        const alpha = ring === 0 ? 0.55 : 0.14 - ring * 0.02;
                        ctx.beginPath();
                        ctx.ellipse(kx, ky, kr * (ring * 0.45 + 0.5), kr * (ring * 0.35 + 0.35) * 0.6, 0, 0, Math.PI * 2);
                        ctx.strokeStyle = `rgba(0,0,0,${alpha})`;
                        ctx.lineWidth = ring === 0 ? 1.5 : 1;
                        ctx.stroke();
                    }
                    // grain curves that bend around knot
                    const nGrainBend = 10;
                    for (let gb = 0; gb < nGrainBend; gb++) {
                        const gfrac = gb / nGrainBend;
                        const gya   = ky + (gfrac - 0.5) * kr * 3.5;
                        ctx.beginPath();
                        ctx.moveTo(x0, gya);
                        for (let sy = 0; sy <= PLANK_W; sy += 3) {
                            const dx  = sy;
                            const dy  = gya + Math.sin(dx / PLANK_W * Math.PI) * (kr * 1.2) * (gfrac < 0.5 ? 1 : -1);
                            ctx.lineTo(x0 + dx, dy);
                        }
                        ctx.strokeStyle = `rgba(0,0,0,0.035)`;
                        ctx.lineWidth = 0.5;
                        ctx.stroke();
                    }
                }

                // ── LAYER 4: directional light sheen ─────────────────
                const sheen = ctx.createLinearGradient(x0, 0, x0 + PLANK_W, 0);
                sheen.addColorStop(0,   `rgba(255,255,255,${li * 2.8})`);
                sheen.addColorStop(0.08, `rgba(255,255,255,${li * 1.2})`);
                sheen.addColorStop(0.5,  `rgba(255,255,255,0)`);
                sheen.addColorStop(1,    `rgba(0,0,0,${li * 1.1})`);
                ctx.fillStyle = sheen;
                ctx.fillRect(x0, 0, PLANK_W, H);

                // ── LAYER 5: edge bevels (left bright, right shadow) ──
                const bevW = Math.max(2, Math.round(PLANK_W * 0.07));
                // left edge: bright
                const bLeft = ctx.createLinearGradient(x0, 0, x0 + bevW, 0);
                bLeft.addColorStop(0, `rgba(255,255,255,${li * 3.5})`);
                bLeft.addColorStop(1, `rgba(255,255,255,0)`);
                ctx.fillStyle = bLeft;
                ctx.fillRect(x0, 0, bevW, H);
                // right edge: dark
                const bRight = ctx.createLinearGradient(x0 + PLANK_W - bevW, 0, x0 + PLANK_W, 0);
                bRight.addColorStop(0, `rgba(0,0,0,0)`);
                bRight.addColorStop(1, `rgba(0,0,0,${0.22 + li * 0.5})`);
                ctx.fillStyle = bRight;
                ctx.fillRect(x0 + PLANK_W - bevW, 0, bevW, H);

                // ── LAYER 6: end-joint (horizontal seam at random Y) ──
                seed = lcg(seed + 3);
                const jointY = Math.round(H * (0.3 + frand(seed) * 0.4));
                // shadow above
                const jShadow = ctx.createLinearGradient(0, jointY - 4, 0, jointY);
                jShadow.addColorStop(0, "rgba(0,0,0,0)");
                jShadow.addColorStop(1, "rgba(0,0,0,0.22)");
                ctx.fillStyle = jShadow;
                ctx.fillRect(x0, jointY - 4, PLANK_W, 4);
                // dark groove line
                ctx.fillStyle = rgbStr(gapR, gapG, gapB);
                ctx.fillRect(x0, jointY, PLANK_W, GAP);
                // highlight below joint
                const jLight = ctx.createLinearGradient(0, jointY + GAP, 0, jointY + GAP + 4);
                jLight.addColorStop(0, `rgba(255,255,255,${li * 2})`);
                jLight.addColorStop(1, "rgba(255,255,255,0)");
                ctx.fillStyle = jLight;
                ctx.fillRect(x0, jointY + GAP, PLANK_W, 4);
            }
        }

        function buildTexture(tileColor, groutColor, finish, pose, tileWPx, tileHPx, groutPx) {
            const _tileHPx = tileHPx || tileWPx;
            let SIZE_W, SIZE_H;
            if (pose === "paint") {
                SIZE_W = 128; SIZE_H = 128;
            } else if (pose === "wood_plank") {
                // 8 planks wide, long plank length in Y for visible grain
                SIZE_W = 512; SIZE_H = 1024;
            } else {
                const minCols = Math.max(4, Math.ceil(512 / (tileWPx + 1)));
                const minRows = Math.max(4, Math.ceil(512 / (_tileHPx + 1)));
                SIZE_W = Math.min(2048, Math.pow(2, Math.ceil(Math.log2((tileWPx + 1) * minCols))));
                SIZE_H = Math.min(2048, Math.pow(2, Math.ceil(Math.log2((_tileHPx + 1) * minRows))));
            }
            const canvas = document.createElement("canvas");
            canvas.width = SIZE_W; canvas.height = SIZE_H;
            const ctx = canvas.getContext("2d");

            /* ── Marble / stone slab: no grout grid ────────────────── */
            if (pose === "marble" || pose === "marble_striped") {
                drawMarbleSurface(ctx, SIZE_W, SIZE_H, tileColor, pose, finish);
                addSurfaceNoise(ctx, SIZE_W, SIZE_H, finish);
                const mTex = new THREE.CanvasTexture(canvas);
                mTex.wrapS = THREE.RepeatWrapping;
                mTex.wrapT = THREE.RepeatWrapping;
                mTex.anisotropy = rendererRef.current?.capabilities?.getMaxAnisotropy?.() || 16;
                return mTex;
            }

            /* ── Paint: solid colour, no grid ───────────────────────── */
            if (pose === "paint") {
                drawPaintSurface(ctx, SIZE_W, SIZE_H, tileColor, finish);
                addSurfaceNoise(ctx, SIZE_W, SIZE_H, finish);
                const pTex = new THREE.CanvasTexture(canvas);
                pTex.wrapS = THREE.RepeatWrapping;
                pTex.wrapT = THREE.RepeatWrapping;
                pTex.anisotropy = rendererRef.current?.capabilities?.getMaxAnisotropy?.() || 16;
                return pTex;
            }

            /* ── Wood planks ─────────────────────────────────────────── */
            if (pose === "wood_plank") {
                drawWoodPlankSurface(ctx, SIZE_W, SIZE_H, tileColor, finish);
                addSurfaceNoise(ctx, SIZE_W, SIZE_H, "satiné");
                const wdTex = new THREE.CanvasTexture(canvas);
                wdTex.wrapS = THREE.RepeatWrapping;
                wdTex.wrapT = THREE.RepeatWrapping;
                wdTex.anisotropy = rendererRef.current?.capabilities?.getMaxAnisotropy?.() || 16;
                return wdTex;
            }

            // Grout background — slightly darker for recessed depth illusion
            const [gr, gg, gb] = hexToRgb(groutColor);
            ctx.fillStyle = rgbStr(gr - 14, gg - 14, gb - 14);
            ctx.fillRect(0, 0, SIZE_W, SIZE_H);

            let s = 0;
            const g = groutPx;

            if (pose === "straight") {
                // Non-square tiles: tileWPx drives columns, _tileHPx drives rows
                for (let row = -1; row <= Math.ceil(SIZE_H / _tileHPx) + 1; row++) {
                    for (let col = -1; col <= Math.ceil(SIZE_W / tileWPx) + 1; col++) {
                        drawTile(ctx, col * (tileWPx + g), row * (_tileHPx + g), tileWPx - g, _tileHPx - g, tileColor, finish, ++s);
                    }
                }

            } else if (pose === "subway_offset") {
                const bw = tileWPx, bh = _tileHPx;
                for (let row = -1; row <= Math.ceil(SIZE_H / bh) + 2; row++) {
                    const off = row % 2 === 0 ? 0 : (bw + g) / 2;
                    for (let col = -1; col <= Math.ceil(SIZE_W / bw) + 2; col++) {
                        drawTile(ctx, col * (bw + g) + off, row * (bh + g), bw - g, bh - g, tileColor, finish, ++s);
                    }
                }

            } else if (pose === "herringbone") {
                ctx.save();
                ctx.translate(SIZE_W / 2, SIZE_H / 2);
                ctx.rotate(Math.PI / 4);
                const bw = tileWPx, bh = _tileHPx;
                const ext = Math.ceil(Math.max(SIZE_W, SIZE_H) * 0.85);
                for (let row = -Math.ceil(ext / bh) - 1; row <= Math.ceil(ext / bh) + 1; row++) {
                    const off = row % 2 === 0 ? 0 : (bw + g) / 2;
                    for (let col = -Math.ceil(ext / bw) - 1; col <= Math.ceil(ext / bw) + 1; col++) {
                        drawTile(ctx, col * (bw + g) + off - ext / 2, row * (bh + g) - ext / 2, bw - g, bh - g, tileColor, finish, ++s);
                    }
                }
                ctx.restore();

            } else if (pose === "hexagonal") {
                const r = tileWPx * 0.92;
                const hexH = r * 2, hexW = Math.sqrt(3) * r;
                for (let row = -2; row <= Math.ceil(SIZE_H / (hexH * 0.75)) + 2; row++) {
                    for (let col = -2; col <= Math.ceil(SIZE_W / hexW) + 2; col++) {
                        const cx = col * (hexW + g) + (row % 2 === 0 ? 0 : (hexW + g) / 2);
                        const cy = row * (hexH * 0.75 + g * 0.5);
                        drawHexTile(ctx, cx, cy, r - g / 2, tileColor, finish, ++s);
                    }
                }

            } else if (pose === "diagonal") {
                ctx.save();
                ctx.translate(SIZE_W / 2, SIZE_H / 2);
                ctx.rotate(Math.PI / 4);
                const dt = tileWPx * 1.35;
                const ext2 = Math.ceil(Math.max(SIZE_W, SIZE_H) * 0.82);
                for (let row = -Math.ceil(ext2 / dt) - 1; row <= Math.ceil(ext2 / dt) + 1; row++) {
                    for (let col = -Math.ceil(ext2 / dt) - 1; col <= Math.ceil(ext2 / dt) + 1; col++) {
                        drawTile(ctx, col * (dt + g) - ext2 / 2, row * (dt + g) - ext2 / 2, dt - g, dt - g, tileColor, finish, ++s);
                    }
                }
                ctx.restore();

            } else if (pose === "mosaic") {
                const mt = Math.round(tileWPx * 0.52);
                for (let row = -1; row <= Math.ceil(SIZE_H / mt) + 1; row++) {
                    for (let col = -1; col <= Math.ceil(SIZE_W / mt) + 1; col++) {
                        drawTile(ctx, col * (mt + g), row * (mt + g), mt - g, mt - g, tileColor, finish, ++s);
                    }
                }
            }

            // Grout highlight depth lines
            addGroutDepth(ctx, Math.max(SIZE_W, SIZE_H), groutColor, tileWPx, _tileHPx, groutPx, pose);

            // Surface noise
            addSurfaceNoise(ctx, SIZE_W, SIZE_H, finish);

            const tex = new THREE.CanvasTexture(canvas);
            tex.wrapS = THREE.RepeatWrapping;
            tex.wrapT = THREE.RepeatWrapping;
            tex.anisotropy = rendererRef.current?.capabilities?.getMaxAnisotropy?.() || 16;
            return tex;
        }

        /* ── PBR material properties per finish ────────────────────── */
        const FINISH = {
            mat:        { roughness: 0.91, metalness: 0.01, clearcoat: 0.03, clearcoatRoughness: 0.80 },
            satiné:     { roughness: 0.48, metalness: 0.03, clearcoat: 0.28, clearcoatRoughness: 0.26 },
            lustré:     { roughness: 0.09, metalness: 0.06, clearcoat: 0.92, clearcoatRoughness: 0.04 },
            porcelaine: { roughness: 0.04, metalness: 0.05, clearcoat: 0.98, clearcoatRoughness: 0.02 },
            marbre:     { roughness: 0.06, metalness: 0.04, clearcoat: 0.90, clearcoatRoughness: 0.04 }
        };

        const layout = layoutRef.current;

        /* ── Apply floor ────────────────────────────────────────────── */
        /* Construction view leaves the raw subfloor/concrete look intact. */
        /* User color overrides win over the construction (drywall) default.
           Construction view is only a fallback look when nothing was picked. */
        if (surfaceOverrides.floorColor && floorMaterial) {
            const fTileWFt = surfaceOverrides.floorTileWFt || surfaceOverrides.floorTileFt || surfaceOverrides.tileFt || 1.0;
            const fTileHFt = surfaceOverrides.floorTileHFt || fTileWFt;
            const fTileWPx = surfaceOverrides.floorTileWPx || surfaceOverrides.floorTilePx || surfaceOverrides.tilePx || 52;
            const fTileHPx = surfaceOverrides.floorTileHPx || fTileWPx;
            const fGroutPx = surfaceOverrides.floorGroutPx || surfaceOverrides.groutPx || 1;
            const fFinish  = surfaceOverrides.floorFinish  || surfaceOverrides.finish  || "mat";
            const fPose    = surfaceOverrides.floorPose    || surfaceOverrides.pose    || "straight";
            const fProps   = FINISH[fFinish] || FINISH.mat;
            const roomW = layout?.widthFeet  || 12;
            const roomD = layout?.depthFeet  || 12;

            const oldTex = floorMaterial.map;
            const tex = buildTexture(surfaceOverrides.floorColor, surfaceOverrides.floorGrout || "#999", fFinish, fPose, fTileWPx, fTileHPx, fGroutPx);
            if (fPose === "marble" || fPose === "marble_striped") {
                tex.repeat.set(1, 1);
            } else if (fPose === "paint") {
                tex.repeat.set(roomW / 2, roomD / 2);
            } else if (fPose === "wood_plank") {
                // 512×1024 canvas ≈ 2 ft wide (8 planks ~3″ each) × 4 ft long
                tex.repeat.set(roomW / 2, roomD / 4);
            } else {
                // Correct repeat: tiles per axis = roomDim / tileFt; repeats = tilesOnSurface / tilesPerCanvas
                tex.repeat.set(roomW * fTileWPx / (tex.image.width * fTileWFt), roomD * fTileHPx / (tex.image.height * fTileHFt));
            }
            floorMaterial.map = tex;
            floorMaterial.color.set(0xffffff);
            Object.assign(floorMaterial, fProps);
            floorMaterial.needsUpdate = true;
            if (oldTex && oldTex !== tex) oldTex.dispose();
        }

        /* ── Apply walls ─────────────────────────────────────────────── */
        /* User color overrides win over the construction (drywall) default. */
        if (surfaceOverrides.wallColor && wallMaterials.length > 0) {
            const wTileWFt = surfaceOverrides.wallTileWFt || surfaceOverrides.wallTileFt || surfaceOverrides.tileFt || 0.5;
            const wTileHFt = surfaceOverrides.wallTileHFt || wTileWFt;
            const wTileWPx = surfaceOverrides.wallTileWPx || surfaceOverrides.wallTilePx || surfaceOverrides.tilePx || 44;
            const wTileHPx = surfaceOverrides.wallTileHPx || wTileWPx;
            const wGroutPx = surfaceOverrides.wallGroutPx || surfaceOverrides.groutPx || 1;
            const wFinish  = surfaceOverrides.wallFinish  || surfaceOverrides.finish  || "satiné";
            const wPose    = surfaceOverrides.wallPose    || surfaceOverrides.pose    || "subway_offset";
            const wProps   = FINISH[wFinish] || FINISH.satiné;
            const roomH    = layout?.heightFeet || 8;
            const wTargets = surfaceOverrides.wallTargets;
            const isMarble = wPose === "marble" || wPose === "marble_striped";

            const wallTexBase = buildTexture(surfaceOverrides.wallColor, surfaceOverrides.wallGrout || "#aaa", wFinish, wPose, wTileWPx, wTileHPx, wGroutPx);

            wallMaterials.forEach(({ material: mat, wallIndex, wallLength }) => {
                const inTarget = !wTargets || wTargets === "all" || (Array.isArray(wTargets) && wTargets.includes(wallIndex));
                const oldTex = mat.map;
                if (inTarget) {
                    const wTex = wallTexBase.clone();
                    wTex.wrapS = THREE.RepeatWrapping;
                    wTex.wrapT = THREE.RepeatWrapping;
                    wTex.anisotropy = wallTexBase.anisotropy;
                    if (isMarble) {
                        wTex.repeat.set(1, 1);
                    } else if (wPose === "paint") {
                        const wLen = wallLength || 10;
                        wTex.repeat.set(wLen / 2, roomH / 2);
                    } else {
                        const wLen = wallLength || 10;
                        const cW = wallTexBase.image?.width  || wTileWPx * 8;
                        const cH = wallTexBase.image?.height || wTileHPx * 8;
                        wTex.repeat.set(
                            wLen  * wTileWPx / (cW * wTileWFt),
                            roomH * wTileHPx / (cH * wTileHFt)
                        );
                    }
                    wTex.needsUpdate = true;
                    mat.map = wTex;
                    mat.color.set(0xffffff);
                    Object.assign(mat, wProps);
                    if (oldTex) oldTex.dispose();
                } else {
                    if (oldTex) { mat.map = null; oldTex.dispose(); }
                    const paintCol = new THREE.Color(surfaceOverrides.wallColor || "#f0ece4");
                    paintCol.lerp(new THREE.Color(0xffffff), 0.52);
                    mat.color.copy(paintCol);
                    mat.roughness = 0.82; mat.metalness = 0.0;
                    mat.clearcoat = 0.04; mat.clearcoatRoughness = 0.80;
                }
                mat.needsUpdate = true;
            });
            wallTexBase.dispose();
        }

        renderRef.current?.();
        };
        applySurfaceOverridesRef.current = apply;
        apply();
    }, [surfaceOverrides, wallFinish]);

    useEffect(() => {
        const mountNode = mountRef.current;

        const scheduleSnapshot = () => {
            if (snapshotTimeoutRef.current) {
                clearTimeout(snapshotTimeoutRef.current);
            }

            if (typeof onSnapshotChangeRef.current !== "function") {
                return;
            }

            snapshotTimeoutRef.current = window.setTimeout(() => {
                snapshotTimeoutRef.current = null;

                try {
                    const nextSnapshot = rendererRef.current?.domElement?.toDataURL("image/png") || "";

                    if (nextSnapshot && nextSnapshot !== lastSnapshotRef.current) {
                        lastSnapshotRef.current = nextSnapshot;
                        onSnapshotChangeRef.current?.(nextSnapshot);
                    }
                } catch {
                    // Ignore snapshot capture failures and keep the live scene interactive.
                }
            }, 500);
        };

        if (!mountNode) {
            return undefined;
        }

        const layout = buildLayout(plan, photoGuidance, {
            overrides: placementOverrides || {},
            additionalFixtures: additionalPlacementFixtures || [],
            basementWindowMode,
            basementWindowIds
        });
        const visualModeConfig = getPlannerVisualModeConfig(visualMode);
        const shellStyle = {
            ...PLANNER_DAYLIGHT_SCENE,
            background: visualModeConfig.background,
            fog: visualModeConfig.fog
        };

        if (!layout) {
            mountNode.innerHTML = "";
            lastSnapshotRef.current = "";
            onSnapshotChangeRef.current?.("");
            return undefined;
        }

        layoutRef.current = layout;

        const scene = new THREE.Scene();
        scene.background = new THREE.Color(shellStyle.background);
        scene.fog = new THREE.Fog(shellStyle.fog, Math.max(layout.maxSpan * 4.4, 28), Math.max(layout.maxSpan * 8.5, 90));

        const camera = new THREE.PerspectiveCamera(48, 1, 0.1, 1000);
        const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, preserveDrawingBuffer: true });
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
        renderer.outputColorSpace = THREE.SRGBColorSpace;
        renderer.toneMapping = THREE.ACESFilmicToneMapping;
        renderer.toneMappingExposure = visualModeConfig.toneMappingExposure;
        renderer.shadowMap.enabled = true;
        renderer.shadowMap.type = THREE.PCFSoftShadowMap;

        mountNode.innerHTML = "";
        mountNode.appendChild(renderer.domElement);

        sceneRef.current = scene;
        cameraRef.current = camera;
        rendererRef.current = renderer;
        fixtureMeshesRef.current = [];
        envelopeObjectsRef.current = { ceiling: null, walls: [] };
        surfaceMaterialsRef.current = { floorMaterial: null, wallMaterials: [] };

        scene.add(new THREE.HemisphereLight(0xfff8f2, 0xc8bca8, 0.58));
        scene.add(new THREE.AmbientLight(0xfff4ec, 0.11));

        const keyLight = new THREE.DirectionalLight(0xfffaf0, 2.05);
        keyLight.position.set(layout.maxSpan * 0.76, layout.heightFeet * 1.95, layout.maxSpan * 0.5);
        keyLight.castShadow = true;
        keyLight.shadow.mapSize.set(2048, 2048);
        keyLight.shadow.bias = -0.00008;
        keyLight.shadow.normalBias = 0.04;
        keyLight.shadow.camera.near = 0.5;
        keyLight.shadow.camera.far = Math.max(layout.maxSpan * 8, 36);
        keyLight.shadow.camera.left = -Math.max(layout.maxSpan * 1.4, 10);
        keyLight.shadow.camera.right = Math.max(layout.maxSpan * 1.4, 10);
        keyLight.shadow.camera.top = Math.max(layout.maxSpan * 1.4, 10);
        keyLight.shadow.camera.bottom = -Math.max(layout.maxSpan * 1.4, 10);
        scene.add(keyLight);

        const skyFill = new THREE.DirectionalLight(0xdcecff, 0.72);
        skyFill.position.set(-layout.maxSpan * 0.8, layout.heightFeet * 1.1, -layout.maxSpan * 0.72);
        scene.add(skyFill);

        const warmBounce = new THREE.DirectionalLight(0xf4e0ca, 0.28);
        warmBounce.position.set(0, layout.heightFeet * 0.5, -layout.maxSpan * 0.36);
        scene.add(warmBounce);

        // Simulated ceiling pot lights — warm pools of light like real interior photography
        const _cx = layout.worldPoints.reduce((s, p) => s + p.x, 0) / layout.worldPoints.length;
        const _cz = layout.worldPoints.reduce((s, p) => s + p.z, 0) / layout.worldPoints.length;
        const _cY = layout.heightFeet * 0.97;
        const _pr = Math.max(layout.maxSpan * 0.30, 1.6);
        const _pd = Math.max(layout.maxSpan * 2.1, 11);
        [[-_pr, -_pr], [_pr, _pr], [-_pr * 0.5, _pr * 0.85], [_pr * 0.7, -_pr * 0.6]].forEach(([ox, oz]) => {
            const pl = new THREE.PointLight(0xfff6e8, 2.8, _pd, 1.6);
            pl.position.set(_cx + ox, _cY, _cz + oz);
            scene.add(pl);
        });

        const grid = new THREE.GridHelper(Math.max(layout.maxSpan * 2.3, 18), Math.max(Math.round(layout.maxSpan * 4), 10), 0xb4c1c8, 0xdcd3c7);
        grid.position.y = 0.015;
        const gridMaterials = Array.isArray(grid.material) ? grid.material : [grid.material];
        gridMaterials.forEach((material, index) => {
            material.transparent = true;
            material.opacity = index === 0 ? visualModeConfig.gridPrimaryOpacity : visualModeConfig.gridSecondaryOpacity;
        });
        grid.visible = visualModeConfig.showGrid;
        scene.add(grid);

        /* Le plancher remplit TOUJOURS l'intégralité de la pièce, sans
           exception. On utilise le contour extérieur (worldPoints), qui
           suit exactement la forme dessinée par l'utilisateur.

           IMPORTANT — la Shape vit dans le plan local XY. Après
           `rotateX(-π/2)`, le Y local devient -Z monde. Pour aligner le
           plancher avec les murs (qui utilisent +Z directement), on doit
           NÉGER la composante Z dans la Shape. Sans ça, un L (et toute
           forme non-symétrique) se retrouve miroiré et dépasse les murs. */
        const floorShape = new THREE.Shape(layout.worldPoints.map((point) => new THREE.Vector2(point.x, -point.z)));
        const floorGeometry = new THREE.ShapeGeometry(floorShape);
        floorGeometry.rotateX(-Math.PI / 2);
        const floorMesh = setMeshShadow(new THREE.Mesh(floorGeometry, createMaterial("floor")), { castShadow: false, receiveShadow: true });
        if (wallFinish === "drywall") {
            const subTex = getSubfloorTexture();
            if (subTex && floorMesh.material) {
                const localTex = subTex.clone();
                localTex.needsUpdate = true;
                const span = Math.max(layout.maxSpan || 12, 6);
                /* OSB sheets are 4×8 ft. Repeat once per ~4 ft. */
                localTex.repeat.set(Math.max(1, span / 4), Math.max(1, span / 4));
                floorMesh.material.map = localTex;
                floorMesh.material.color = new THREE.Color(0xffffff);
                floorMesh.material.roughness = 0.95;
                floorMesh.material.clearcoat = 0;
                floorMesh.material.metalness = 0;
                floorMesh.material.needsUpdate = true;
            }
        }
        surfaceMaterialsRef.current.floorMaterial = floorMesh.material;
        scene.add(floorMesh);
        addEdges(scene, floorGeometry, visualModeConfig.floorEdgeColor, floorMesh.position, floorMesh.rotation.y, 0.14 * visualModeConfig.edgeOpacityMultiplier);

        const ceilingGeometry = new THREE.ShapeGeometry(floorShape);
        ceilingGeometry.rotateX(-Math.PI / 2);
        const ceilingMesh = setMeshShadow(new THREE.Mesh(ceilingGeometry, createMaterial("ceiling")), { castShadow: false, receiveShadow: true });
        if (wallFinish === "drywall") {
            const drywallTex = getDrywallTexture();
            if (drywallTex && ceilingMesh.material) {
                const localTex = drywallTex.clone();
                localTex.needsUpdate = true;
                /* Use the floor span as a rough proxy for ceiling area. */
                const span = Math.max(layout.maxSpan || 12, 6);
                localTex.repeat.set(Math.max(0.5, span / 8), Math.max(0.5, span / 8));
                ceilingMesh.material.map = localTex;
                ceilingMesh.material.color = new THREE.Color(0xffffff);
                ceilingMesh.material.roughness = 0.98;
                ceilingMesh.material.clearcoat = 0;
                ceilingMesh.material.needsUpdate = true;
            }
        }
        ceilingMesh.position.y = layout.heightFeet;
        scene.add(ceilingMesh);
        const ceilingEdges = addEdges(scene, ceilingGeometry, visualModeConfig.ceilingEdgeColor, ceilingMesh.position, ceilingMesh.rotation.y, 0.08 * visualModeConfig.edgeOpacityMultiplier);
        envelopeObjectsRef.current.ceiling = {
            meshEntry: buildEnvelopeEntry(ceilingMesh),
            edgeEntry: buildEnvelopeEntry(ceilingEdges)
        };

        layout.walls.forEach((wall) => {
            const geometry = new THREE.BoxGeometry(wall.length, layout.heightFeet, shellStyle.wallThickness);
            const mesh = setMeshShadow(new THREE.Mesh(geometry, createMaterial("wall")), { castShadow: true, receiveShadow: true });

            /* Construction-state finish: apply procedural drywall texture so
               walls read as raw gypse with joint compound and screw heads. */
            if (wallFinish === "drywall") {
                const drywallTex = getDrywallTexture();
                if (drywallTex && mesh.material) {
                    const localTex = drywallTex.clone();
                    localTex.needsUpdate = true;
                    /* One canvas covers ~8×8 ft of wall so the panel seams don't
                       look like a tight grid. Walls shorter than 8 ft show <1
                       repeat, which keeps the surface clean. */
                    const tileFeet = 8;
                    localTex.repeat.set(Math.max(0.5, wall.length / tileFeet), Math.max(0.5, layout.heightFeet / tileFeet));
                    mesh.material.map = localTex;
                    mesh.material.color = new THREE.Color(0xffffff);
                    mesh.material.roughness = 0.96;
                    mesh.material.clearcoat = 0;
                    mesh.material.metalness = 0;
                    mesh.material.needsUpdate = true;
                }
            }

            surfaceMaterialsRef.current.wallMaterials.push({ material: mesh.material, wallIndex: wall.index, wallLength: wall.length });
            mesh.position.set((wall.start.x + wall.end.x) / 2, layout.heightFeet / 2, (wall.start.z + wall.end.z) / 2);
            mesh.rotation.y = -wall.angle;
            mesh.userData.isWallMesh = true;
            mesh.userData.wallIndex = wall.index;
            scene.add(mesh);

            const wallEntry = {
                wall,
                mesh,
                meshEntry: buildEnvelopeEntry(mesh),
                edgeEntry: null,
                baseboardEntry: null,
                openingEntries: []
            };

            if (visualModeConfig.showBaseboards && !layout.wallOpenings.some((opening) => opening.wallIndex === wall.index && opening.kind === "door")) {
                wallEntry.baseboardEntry = buildEnvelopeEntry(createWallBaseboard(scene, wall, shellStyle));
            }

            wallEntry.edgeEntry = buildEnvelopeEntry(addEdges(scene, geometry, visualModeConfig.wallEdgeColor, mesh.position, mesh.rotation.y, 0.16 * visualModeConfig.edgeOpacityMultiplier));
            envelopeObjectsRef.current.walls.push(wallEntry);
        });

        layout.wallOpenings.forEach((opening) => {
            const wall = opening.isInterior
                ? (Array.isArray(layout.interiorWalls) ? layout.interiorWalls[opening.interiorWallIndex] : null)
                : layout.walls[opening.wallIndex];

            if (!wall) {
                return;
            }

            const openingGroup = createArchitecturalOpening(scene, wall, opening, shellStyle, visualModeConfig);
            if (!opening.isInterior) {
                const wallEntry = envelopeObjectsRef.current.walls.find((entry) => entry.wall.index === opening.wallIndex);
                if (wallEntry && openingGroup) {
                    wallEntry.openingEntries.push(buildEnvelopeEntry(openingGroup));
                }
            }
        });

        /* ─── Interior partition walls ───────────────────────────────
         * Extrude every wall the user drew inside the room footprint
         * (detected in buildPlannerSceneLayout) as its own slim box so
         * multi-room plans show their separations in 3D. They share the
         * same height + thickness as perimeter walls, get the same
         * drywall finish when wallFinish==="drywall", and are tagged
         * `isInteriorWallMesh` for downstream picking. */
        if (Array.isArray(layout.interiorWalls) && layout.interiorWalls.length > 0) {
            layout.interiorWalls.forEach((wall) => {
                const geometry = new THREE.BoxGeometry(wall.length, layout.heightFeet, shellStyle.wallThickness);
                const mesh = setMeshShadow(new THREE.Mesh(geometry, createMaterial("wall")), { castShadow: true, receiveShadow: true });

                if (wallFinish === "drywall") {
                    const drywallTex = getDrywallTexture();
                    if (drywallTex && mesh.material) {
                        const localTex = drywallTex.clone();
                        localTex.needsUpdate = true;
                        const tileFeet = 8;
                        localTex.repeat.set(Math.max(0.5, wall.length / tileFeet), Math.max(0.5, layout.heightFeet / tileFeet));
                        mesh.material.map = localTex;
                        mesh.material.color = new THREE.Color(0xffffff);
                        mesh.material.roughness = 0.96;
                        mesh.material.clearcoat = 0;
                        mesh.material.metalness = 0;
                        mesh.material.needsUpdate = true;
                    }
                }

                mesh.position.set((wall.start.x + wall.end.x) / 2, layout.heightFeet / 2, (wall.start.z + wall.end.z) / 2);
                mesh.rotation.y = -wall.angle;
                mesh.userData.isInteriorWallMesh = true;
                mesh.userData.wallIndex = wall.index;
                scene.add(mesh);

                addEdges(scene, geometry, visualModeConfig.wallEdgeColor, mesh.position, mesh.rotation.y, 0.14 * visualModeConfig.edgeOpacityMultiplier);

                envelopeObjectsRef.current.walls.push({
                    wall,
                    mesh,
                    meshEntry: buildEnvelopeEntry(mesh),
                    edgeEntry: null,
                    baseboardEntry: null,
                    openingEntries: [],
                    interior: true
                });
            });
        }

        const hiddenSet = hiddenFixtureIds instanceof Set && hiddenFixtureIds.size > 0 ? hiddenFixtureIds : null;
        const cabinetConfig = {
            cabinetHandleStyle: surfaceOverrides?.cabinetHandleStyle || "bar",
            cabinetDoorStyle:   surfaceOverrides?.cabinetDoorStyle   || "standard",
            cabinetColor:       surfaceOverrides?.cabinetColor       || "#f5f2ec"
        };

        layout.fixtures.forEach((fixture) => {
            if (hiddenSet && hiddenSet.has(fixture.id)) {
                return;
            }

            const entry = createFixtureEntry(scene, fixture, cabinetConfig);
            entry.outlineMaterials.forEach((material) => {
                material.opacity = clampNumber((material.opacity || 0.28) * visualModeConfig.fixtureEdgeOpacityMultiplier, 0.08, 0.5);
            });
            fixtureMeshesRef.current.push(entry);
        });

        applyPlacementAssistGuides(scene, placementGuideObjectsRef, placementAssist);

        layout.cameras.forEach((cameraMarker) => {
            const geometry = new THREE.ConeGeometry(0.24, 0.62, 6);
            const mesh = setMeshShadow(new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ color: 0x4f7565, emissive: 0x112820, emissiveIntensity: 0.18, roughness: 0.42, metalness: 0.08 })), { castShadow: false, receiveShadow: true });
            mesh.position.set(cameraMarker.x, cameraMarker.y, cameraMarker.z);
            mesh.rotation.x = Math.PI;
            scene.add(mesh);
        });

        const resize = () => {
            if (!mountNode || !rendererRef.current || !cameraRef.current) {
                return;
            }

            const width = Math.max(mountNode.clientWidth, 120);
            const height = Math.max(mountNode.clientHeight, 120);
            rendererRef.current.setSize(width, height, false);
            cameraRef.current.aspect = width / height;
            cameraRef.current.updateProjectionMatrix();
            syncCameraToScene(orbitRef.current, visualModeRef.current);
        };

        renderRef.current = () => {
            if (rendererRef.current && sceneRef.current && cameraRef.current) {
                rendererRef.current.render(sceneRef.current, cameraRef.current);
                scheduleSnapshot();
                /* Project selected fixture position to screen for the floating
                   gizmo overlay rendered by the parent component. */
                emitGizmoScreenPos();
            }
        };

        const _gizmoProjectionVec = new THREE.Vector3();
        const emitGizmoScreenPos = () => {
            const callback = onGizmoScreenPosRef.current;
            if (!callback) return;
            const selectedId = selectedFixtureIdRef.current;
            const camera = cameraRef.current;
            const renderer = rendererRef.current;
            if (!selectedId || !camera || !renderer) {
                if (lastGizmoScreenRef.current.visible) {
                    lastGizmoScreenRef.current = { x: -1, y: -1, visible: false };
                    callback(null);
                }
                return;
            }
            const entry = fixtureMeshesRef.current.find((e) => e.id === selectedId);
            const target = entry?.transformTarget;
            if (!target) {
                if (lastGizmoScreenRef.current.visible) {
                    lastGizmoScreenRef.current = { x: -1, y: -1, visible: false };
                    callback(null);
                }
                return;
            }
            target.updateWorldMatrix(true, false);
            const halfHeight = (entry.baseHeight || 0) / 2;
            const bounds = renderer.domElement.getBoundingClientRect();

            /* Helper: project a world-Y offset from the fixture centre to screen. */
            const projectYOffset = (yOff) => {
                _gizmoProjectionVec.setFromMatrixPosition(target.matrixWorld);
                _gizmoProjectionVec.y += yOff;
                _gizmoProjectionVec.project(camera);
                return {
                    x: bounds.left + ((_gizmoProjectionVec.x + 1) / 2) * bounds.width,
                    y: bounds.top  + ((1 - _gizmoProjectionVec.y) / 2) * bounds.height,
                    z: _gizmoProjectionVec.z,
                };
            };

            const gizmoPos   = projectYOffset(halfHeight + 0.25);  // floating gizmo strip above top
            const topEdge    = projectYOffset(halfHeight);           // actual top edge of fixture
            const bottomEdge = projectYOffset(-halfHeight);          // actual bottom edge of fixture

            const screenX = gizmoPos.x;
            const screenY = gizmoPos.y;
            const visible = gizmoPos.z < 1 && gizmoPos.z > -1;
            const pxPerFt = Math.abs(bottomEdge.y - topEdge.y) / Math.max(0.1, entry.baseHeight || 1);

            const last = lastGizmoScreenRef.current;
            if (visible !== last.visible || Math.abs(screenX - last.x) > 0.5 || Math.abs(screenY - last.y) > 0.5) {
                lastGizmoScreenRef.current = { x: screenX, y: screenY, visible };
                callback(visible ? {
                    x: screenX, y: screenY,
                    topEdgeX: topEdge.x, topEdgeY: topEdge.y,
                    bottomX: bottomEdge.x, bottomY: bottomEdge.y,
                    pxPerFt
                } : null);
            }
        };

        // Synchronously re-apply photo-derived textures onto the freshly
        // created floor/wall materials. Without this, a rebuild momentarily
        // resets the surfaces to their default colors before the next
        // surfaceOverrides effect tick repaints them.
        applySurfaceOverridesRef.current?.();

        resize();

        const raycaster = new THREE.Raycaster();
        const pointer = new THREE.Vector2();
        const intersectionPoint = new THREE.Vector3();

        const updatePointer = (event) => {
            const bounds = renderer.domElement.getBoundingClientRect();

            if (!bounds.width || !bounds.height) {
                return false;
            }

            pointer.set(
                (((event.clientX - bounds.left) / bounds.width) * 2) - 1,
                -((((event.clientY - bounds.top) / bounds.height) * 2) - 1)
            );

            return true;
        };

        const DRAG_THRESHOLD_PX = 3;

        const handlePointerDown = (event) => {
            if (!cameraRef.current || !rendererRef.current) {
                return;
            }

            if (!updatePointer(event)) {
                return;
            }
            raycaster.setFromCamera(pointer, cameraRef.current);
            const hitTargets = placementModeEnabledRef.current ? getHitTargets() : [];
            const hit = hitTargets.length > 0 ? raycaster.intersectObjects(hitTargets, false)[0] : null;

            if (!hit?.object?.userData?.fixtureId) {
                if (placementModeEnabledRef.current) {
                    onSelectFixtureRef.current?.(null);
                }

                /* No fixture hit — try wall click for the contextual toolbar.
                   Available regardless of placement mode so users can act on a
                   wall (add window, fill cabinets, change paint) directly. */
                if (onWallClickRef.current) {
                    const wallMeshes = envelopeObjectsRef.current.walls
                        .map((entry) => entry.mesh)
                        .filter(Boolean);
                    const wallHit = wallMeshes.length > 0 ? raycaster.intersectObjects(wallMeshes, false)[0] : null;
                    if (wallHit?.object?.userData?.isWallMesh) {
                        const wallIndex = wallHit.object.userData.wallIndex;
                        onWallClickRef.current(wallIndex, {
                            screenX: event.clientX,
                            screenY: event.clientY,
                            worldPoint: { x: wallHit.point.x, y: wallHit.point.y, z: wallHit.point.z }
                        });
                    } else {
                        onWallClickRef.current(null, null);
                    }
                }
                return;
            }

            event.preventDefault();
            event.stopPropagation();
            onSelectFixtureRef.current?.(hit.object.userData.fixtureId);
            onWallClickRef.current?.(null, null);

            /* Use a floor-level drag plane (y=0) so that elevated wall-mounted
               objects track the cursor predictably instead of drifting due to
               perspective projection onto a high horizontal plane. */
            const dragPlaneY = 0;
            const dragPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -dragPlaneY);

            if (!raycaster.ray.intersectPlane(dragPlane, intersectionPoint)) {
                return;
            }

            fixtureDragStateRef.current = {
                fixtureId: hit.object.userData.fixtureId,
                pointerId: event.pointerId,
                plane: dragPlane,
                offsetX: hit.object.position.x - intersectionPoint.x,
                offsetZ: hit.object.position.z - intersectionPoint.z,
                startClientX: event.clientX,
                startClientY: event.clientY,
                isDragging: false
            };

            renderer.domElement.setPointerCapture?.(event.pointerId);
        };

        const HOVER_COLOR = new THREE.Color(0x4a6a8a);
        const SELECTION_COLOR = new THREE.Color(0x9a6a16);
        let cachedHitTargets = null;

        const getHitTargets = () => {
            const entries = fixtureMeshesRef.current;

            if (!cachedHitTargets || cachedHitTargets.length !== entries.length) {
                cachedHitTargets = entries.map((entry) => entry.hitTarget);
            }

            return cachedHitTargets;
        };

        const invalidateHitTargetCache = () => {
            cachedHitTargets = null;
        };

        const applyHoverHighlight = (nextHoveredId) => {
            const previousId = hoveredFixtureIdRef.current;

            if (previousId === nextHoveredId) {
                return;
            }

            hoveredFixtureIdRef.current = nextHoveredId;
            const currentSelectedId = selectedFixtureIdRef.current;
            let changed = false;

            fixtureMeshesRef.current.forEach((entry) => {
                if (entry.id !== previousId && entry.id !== nextHoveredId) {
                    return;
                }

                // Don't touch materials of the currently selected fixture
                if (entry.id === currentSelectedId) {
                    return;
                }

                const isHovered = entry.id === nextHoveredId;

                entry.highlightMaterials.forEach((material, index) => {
                    const baseState = entry.baseMaterialStates[index];

                    if (!baseState) {
                        return;
                    }

                    if (material.emissive) {
                        material.emissive.copy(isHovered ? HOVER_COLOR : baseState.emissive);
                    }

                    material.emissiveIntensity = isHovered ? 0.35 : baseState.emissiveIntensity;
                });

                entry.outlineMaterials.forEach((material) => {
                    material.color.setHex(isHovered ? 0xc8dff0 : entry.baseEdgeColor);
                });

                changed = true;
            });

            if (changed) {
                renderRef.current();
            }

            renderer.domElement.style.cursor = nextHoveredId ? "pointer" : "";
        };

        let dragRafId = null;

        const handlePointerMove = (event) => {
            const dragState = fixtureDragStateRef.current;

            if (!dragState) {
                if (placementModeEnabledRef.current && cameraRef.current && fixtureMeshesRef.current.length > 0 && updatePointer(event)) {
                    raycaster.setFromCamera(pointer, cameraRef.current);
                    const hoverHit = raycaster.intersectObjects(getHitTargets(), false)[0];
                    applyHoverHighlight(hoverHit?.object?.userData?.fixtureId || null);
                }
                return;
            }

            if (dragState.pointerId !== event.pointerId || typeof onUpdateFixtureOverrideRef.current !== "function" || !cameraRef.current) {
                return;
            }

            if (!dragState.isDragging) {
                const dx = event.clientX - dragState.startClientX;
                const dy = event.clientY - dragState.startClientY;

                if (Math.sqrt(dx * dx + dy * dy) < DRAG_THRESHOLD_PX) {
                    return;
                }

                dragState.isDragging = true;
            }

            if (!updatePointer(event)) {
                return;
            }

            event.preventDefault();
            event.stopPropagation();

            raycaster.setFromCamera(pointer, cameraRef.current);

            if (!raycaster.ray.intersectPlane(dragState.plane, intersectionPoint)) {
                return;
            }

            /* Store latest position and coalesce into one dispatch per frame */
            dragState.pendingX = intersectionPoint.x + dragState.offsetX;
            dragState.pendingZ = intersectionPoint.z + dragState.offsetZ;

            if (dragRafId == null) {
                dragRafId = requestAnimationFrame(() => {
                    dragRafId = null;
                    const currentDrag = fixtureDragStateRef.current;

                    if (currentDrag && currentDrag.pendingX != null && typeof onUpdateFixtureOverrideRef.current === "function") {
                        onUpdateFixtureOverrideRef.current(currentDrag.fixtureId, {
                            x: currentDrag.pendingX,
                            z: currentDrag.pendingZ,
                            _liveDrag: true
                        });
                        currentDrag.pendingX = null;
                        currentDrag.pendingZ = null;
                    }
                });
            }
        };

        const clearDragState = (event) => {
            const dragState = fixtureDragStateRef.current;

            if (!dragState) {
                return;
            }

            /* Cancel any pending rAF before finalising */
            if (dragRafId != null) {
                cancelAnimationFrame(dragRafId);
                dragRafId = null;
            }

            if (event && dragState.pointerId !== event.pointerId) {
                return;
            }

            /* If the user actually dragged, fire one last update WITHOUT _liveDrag
               so that grid / wall / edge snapping settles the fixture into place. */
            if (dragState.isDragging && typeof onUpdateFixtureOverrideRef.current === "function") {
                const meshEntry = fixtureMeshesRef.current.find((entry) => entry.id === dragState.fixtureId);

                if (meshEntry) {
                    onUpdateFixtureOverrideRef.current(dragState.fixtureId, {
                        x: meshEntry.transformTarget.position.x,
                        z: meshEntry.transformTarget.position.z
                    });
                }
            }

            fixtureDragStateRef.current = null;
            renderer.domElement.releasePointerCapture?.(event?.pointerId);
        };

        renderer.domElement.addEventListener("pointerdown", handlePointerDown);
        renderer.domElement.addEventListener("pointermove", handlePointerMove);
        renderer.domElement.addEventListener("pointerup", clearDragState);
        renderer.domElement.addEventListener("pointerleave", clearDragState);
        window.addEventListener("resize", resize);

        /* ── Multi-view capture (front, top, right, hero perspective) ── */
        if (typeof onMultiViewSnapshotsChangeRef.current === "function" && !multiViewCapturedRef.current) {
            try {
                const mvLayout = layoutRef.current;
                const mvBounds = buildPlannerViewBounds(mvLayout);
                if (!mvBounds.isEmpty()) {
                    const mvSphere = mvBounds.getBoundingSphere(new THREE.Sphere());
                    const mvSize = mvBounds.getSize(new THREE.Vector3());
                    const cx = mvSphere.center.x;
                    const cy = mvSphere.center.y;
                    const cz = mvSphere.center.z;
                    const halfFov = THREE.MathUtils.degToRad(43) / 2;
                    const fitR = (Math.max(mvSphere.radius, 0.8) * 1.28) / Math.sin(halfFov);
                    const snapWidth = 800;
                    const snapHeight = 600;
                    renderer.setSize(snapWidth, snapHeight, false);
                    camera.aspect = snapWidth / snapHeight;
                    camera.fov = 43;
                    camera.near = 0.08;
                    camera.far = Math.max(200, fitR * 10);
                    camera.updateProjectionMatrix();
                    const mvViews = [
                        { id: "front", label: "Vue de face", yaw: 0, pitch: 0.08 },
                        { id: "top", label: "Vue de dessus", yaw: 0, pitch: Math.PI / 2 - 0.05 },
                        { id: "right", label: "Vue de droite", yaw: -Math.PI / 2, pitch: 0.08 },
                        { id: "hero", label: "Vue perspective", yaw: -0.56, pitch: 0.32 }
                    ];
                    const mvCeilingObj = envelopeObjectsRef.current?.ceiling;
                    const mvSnapshots = {};
                    mvViews.forEach((view) => {
                        const showCeiling = view.id === "top";
                        if (mvCeilingObj) {
                            if (mvCeilingObj.meshEntry?.transformTarget) mvCeilingObj.meshEntry.transformTarget.visible = showCeiling;
                            if (mvCeilingObj.edgeEntry?.transformTarget) mvCeilingObj.edgeEntry.transformTarget.visible = showCeiling;
                        }
                        const hR = Math.cos(view.pitch) * fitR;
                        const tY = view.id === "top" ? cy : mvLayout.heightFeet * 0.39;
                        camera.position.set(
                            cx + Math.sin(view.yaw) * hR,
                            tY + Math.sin(view.pitch) * fitR,
                            cz + Math.cos(view.yaw) * hR
                        );
                        camera.lookAt(cx, view.id === "top" ? 0 : tY, cz);
                        envelopeObjectsRef.current.walls.forEach((wallEntry) => {
                            const cutaway = getPlannerWallCutawayState({
                                wall: wallEntry.wall,
                                cameraPosition: camera.position,
                                wallOpacity: 1,
                                cutawayWallOpacity: view.id === "top" ? 0 : 0.18,
                                cutawayOpeningOpacityMultiplier: 0.18,
                                cutawayEdgeOpacityMultiplier: 0.3,
                                cutawayThreshold: -0.08
                            });
                            if (wallEntry.meshEntry?.transformTarget?.material) {
                                wallEntry.meshEntry.transformTarget.material.opacity = cutaway.wallOpacity;
                                wallEntry.meshEntry.transformTarget.material.transparent = cutaway.wallOpacity < 0.99;
                            }
                        });
                        renderer.render(scene, camera);
                        mvSnapshots[view.id] = {
                            id: view.id,
                            label: view.label,
                            dataUrl: renderer.domElement.toDataURL("image/png")
                        };
                    });
                    /* Restore ceiling visibility */
                    if (mvCeilingObj) {
                        if (mvCeilingObj.meshEntry?.transformTarget) mvCeilingObj.meshEntry.transformTarget.visible = false;
                        if (mvCeilingObj.edgeEntry?.transformTarget) mvCeilingObj.edgeEntry.transformTarget.visible = false;
                    }
                    /* Restore original canvas size */
                    const restoreW = Math.max(mountNode.clientWidth, 120);
                    const restoreH = Math.max(mountNode.clientHeight, 120);
                    renderer.setSize(restoreW, restoreH, false);
                    camera.aspect = restoreW / restoreH;
                    camera.updateProjectionMatrix();
                    syncCameraToScene(orbitRef.current, visualModeRef.current);
                    multiViewCapturedRef.current = true;
                    onMultiViewSnapshotsChangeRef.current(mvSnapshots);
                }
            } catch { /* Ignore multi-view capture failures */ }
        }

        return () => {
            if (dragRafId != null) {
                cancelAnimationFrame(dragRafId);
                dragRafId = null;
            }
            renderer.domElement.removeEventListener("pointerdown", handlePointerDown);
            renderer.domElement.removeEventListener("pointermove", handlePointerMove);
            renderer.domElement.removeEventListener("pointerup", clearDragState);
            renderer.domElement.removeEventListener("pointerleave", clearDragState);
            window.removeEventListener("resize", resize);
            if (snapshotTimeoutRef.current) {
                clearTimeout(snapshotTimeoutRef.current);
                snapshotTimeoutRef.current = null;
            }
            clearPlacementGuideObjects(placementGuideObjectsRef);
            scene.traverse((object) => {
                if (object.geometry && object.geometry !== SHARED_HIT_TARGET_GEOMETRY) {
                    object.geometry.dispose();
                }

                if (object.material && object.material !== SHARED_HIT_TARGET_MATERIAL) {
                    if (Array.isArray(object.material)) {
                        object.material.forEach((material) => material.dispose());
                    } else {
                        object.material.dispose();
                    }
                }
            });
            renderer.dispose();
            fixtureMeshesRef.current = [];
            fixtureDragStateRef.current = null;
            envelopeObjectsRef.current = { ceiling: null, walls: [] };
            mountNode.innerHTML = "";
        };
    }, [plan, photoGuidance, additionalPlacementFixtures, hiddenFixtureIds, visualMode, overrideGeometryKey, wallFinish, interiorView, basementWindowMode, basementWindowIds]);

    useEffect(() => {
        const fixtureEntries = fixtureMeshesRef.current;

        if (!fixtureEntries.length) {
            return;
        }

        fixtureEntries.forEach((entry) => {
            const override = placementOverrides?.[entry.id];
            const nextX = Number.isFinite(Number(override?.x)) ? Number(override.x) : entry.baseCenter.x;
            const nextZ = Number.isFinite(Number(override?.z)) ? Number(override.z) : entry.baseCenter.z;
            const nextYaw = Number.isFinite(Number(override?.yaw)) ? Number(override.yaw) : entry.baseYaw;
            const nextWidth = Number.isFinite(Number(override?.width)) ? Math.max(0.25, Number(override.width)) : entry.baseWidth;
            const nextDepth = Number.isFinite(Number(override?.depth)) ? Math.max(0.25, Number(override.depth)) : entry.baseDepth;
            const nextHeight = Number.isFinite(Number(override?.height)) ? Math.max(0.2, Number(override.height)) : entry.baseHeight;

            entry.transformTarget.position.set(nextX, entry.transformTarget.position.y, nextZ);
            entry.transformTarget.rotation.y = -nextYaw;
            entry.transformTarget.scale.set(nextWidth / Math.max(entry.baseWidth, 0.001), nextHeight / Math.max(entry.baseHeight, 0.001), nextDepth / Math.max(entry.baseDepth, 0.001));

            if (entry.linkedOutlineObject) {
                entry.linkedOutlineObject.position.copy(entry.transformTarget.position);
                entry.linkedOutlineObject.rotation.y = entry.transformTarget.rotation.y;
                entry.linkedOutlineObject.scale.copy(entry.transformTarget.scale);
            }

            /* ── Live color override — tint non-metallic fixture meshes ── */
            const colorHex = override?.fixtureColor || null;
            const target = entry.object3D || entry.transformTarget;
            if (target) {
                if (colorHex) {
                    const userColor = new THREE.Color(colorHex);
                    target.traverse((child) => {
                        if (child.isMesh && child.material) {
                            const mat = child.material;
                            if (mat.metalness > 0.5 || mat.opacity < 0.35 || mat.visible === false) return;
                            if (child.userData.fixtureRole === "textile") return;
                            if (!mat._origColor) mat._origColor = mat.color.clone();
                            if (!mat._origEmissive && mat.emissive) mat._origEmissive = mat.emissive.clone();
                            mat.color.copy(userColor);
                            if (mat.emissive) mat.emissive.copy(userColor).multiplyScalar(0.12);
                        }
                    });
                } else {
                    /* Reset to original colors when color is cleared */
                    target.traverse((child) => {
                        if (child.isMesh && child.material) {
                            const mat = child.material;
                            if (mat._origColor) { mat.color.copy(mat._origColor); }
                            if (mat._origEmissive && mat.emissive) { mat.emissive.copy(mat._origEmissive); }
                        }
                    });
                }
            }
        });

        if (placementModeEnabledRef.current) {
            renderRef.current();
            return;
        }

        syncCameraToScene(orbitRef.current, visualModeRef.current);
    }, [placementOverrides]);

    useEffect(() => {
        const fixtureEntries = fixtureMeshesRef.current;

        if (!fixtureEntries.length) {
            return;
        }

        hoveredFixtureIdRef.current = null;

        const prevId = prevSelectedFixtureIdRef.current;
        prevSelectedFixtureIdRef.current = selectedFixtureId;

        const entriesToUpdate = (prevId === null && selectedFixtureId === null)
            ? []
            : fixtureEntries.filter((entry) => entry.id === selectedFixtureId || entry.id === prevId);

        if (entriesToUpdate.length === 0 && prevId === null && selectedFixtureId === null) {
            return;
        }

        // If we have no specific entries (e.g. first render), update all
        const targets = entriesToUpdate.length > 0 ? entriesToUpdate : fixtureEntries;

        targets.forEach((entry) => {
            const isSelected = entry.id === selectedFixtureId;

            entry.highlightMaterials.forEach((material, index) => {
                const baseState = entry.baseMaterialStates[index];

                if (!baseState) {
                    return;
                }

                if (material.emissive) {
                    material.emissive.copy(isSelected ? new THREE.Color(0x9a6a16) : baseState.emissive);
                }

                material.emissiveIntensity = isSelected ? 0.64 : baseState.emissiveIntensity;
                material.opacity = isSelected ? Math.min(1, baseState.opacity + 0.18) : baseState.opacity;
            });

            entry.outlineMaterials.forEach((material) => {
                material.color.setHex(isSelected ? 0xffefb0 : entry.baseEdgeColor);
            });
        });

        renderRef.current();
    }, [selectedFixtureId]);

    useEffect(() => {
        const scene = sceneRef.current;

        if (!scene) {
            return;
        }

        applyPlacementAssistGuides(scene, placementGuideObjectsRef, placementAssist);
        renderRef.current();

        return () => {
            clearPlacementGuideObjects(placementGuideObjectsRef);
        };
    }, [placementAssist]);

    useEffect(() => {
        const camera = cameraRef.current;
        const layout = layoutRef.current;
        const visualModeConfig = getPlannerVisualModeConfig(visualMode);

        if (!camera || !layout) {
            return;
        }

        syncCameraToScene(orbit, visualMode);
    }, [orbit, visualMode]);

    return <div className={className} ref={mountRef}></div>;
}

export default memo(PlannerRoomScene3D);