import { describe, expect, it } from "vitest";

import { buildPlannerSceneLayout } from "./PlannerRoomScene3D.jsx";
import {
    buildPlannerFixturePack,
    buildPlannerLayoutRecommendations,
    optimizePlannerAdditionalFixtures,
    resolvePlannerFixturePlacement
} from "./plannerLayoutIntelligence.js";
import { buildRectangularRoomPlan } from "./plannerModel.js";

function buildSceneLayout(roomDimensions = "10x14x9") {
    const result = buildRectangularRoomPlan(roomDimensions);

    if (!result.ok) {
        throw new Error("Unable to build room plan for test.");
    }

    return buildPlannerSceneLayout(result.plan, null, {
        overrides: {},
        additionalFixtures: []
    });
}

function pointInPolygon(point, polygon = []) {
    const pointOnSegment = (segmentStart, segmentEnd, tolerance = 0.04) => {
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
    };

    for (let index = 0; index < polygon.length; index += 1) {
        if (pointOnSegment(polygon[index], polygon[(index + 1) % polygon.length])) {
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
    const halfWidth = fixture.width / 2;
    const halfDepth = fixture.depth / 2;
    const cosine = Math.cos(fixture.yaw || 0);
    const sine = Math.sin(fixture.yaw || 0);

    return [
        { x: -halfWidth, y: -halfDepth },
        { x: halfWidth, y: -halfDepth },
        { x: halfWidth, y: halfDepth },
        { x: -halfWidth, y: halfDepth }
    ].map((corner) => ({
        x: fixture.center.x + ((corner.x * cosine) - (corner.y * sine)),
        y: fixture.center.z + ((corner.x * sine) + (corner.y * cosine))
    }));
}

function fixtureInsidePolygon(fixture, polygon = []) {
    return getFixtureCorners(fixture).every((corner) => pointInPolygon(corner, polygon));
}

describe("plannerLayoutIntelligence", () => {
    it("builds kitchen recommendations and material targets from a valid shell", () => {
        const sceneLayout = buildSceneLayout("10x14x9");
        const recommendations = buildPlannerLayoutRecommendations({
            sceneLayout,
            roomKind: "kitchen",
            fixtures: sceneLayout.fixtures,
            language: "fr",
            hasPhotoGuidance: false,
            planInsights: {
                warnings: []
            }
        });

        expect(recommendations.quickActions.map((action) => action.id)).toEqual(expect.arrayContaining(["kitchen-core", "kitchen-social", "storage-wall"]));
        expect(recommendations.materialTargets.map((target) => target.categoryName)).toEqual(expect.arrayContaining(["Plancher", "Eclairage"]));
        expect(recommendations.summary.length).toBeGreaterThan(20);
    });

    it("generates a kitchen core pack fully inside the room shell", () => {
        const sceneLayout = buildSceneLayout("10x14x9");
        const polygon = sceneLayout.worldPoints.map((point) => ({ x: point.x, y: point.z }));
        const packResult = buildPlannerFixturePack({
            packId: "kitchen-core",
            sceneLayout,
            roomKind: "kitchen",
            language: "fr",
            startingFixtureNumber: 1,
            existingFixtures: sceneLayout.fixtures
        });

        expect(packResult.fixtures).toHaveLength(6);
        expect(packResult.nextFixtureNumber).toBe(7);
        expect(packResult.fixtures.every((fixture) => fixture.id.includes("-manual-"))).toBe(true);
        expect(packResult.fixtures.every((fixture) => fixtureInsidePolygon(fixture, polygon))).toBe(true);
    });

    it("reflows overlapping fixtures to improve spacing inside the shell", () => {
        const sceneLayout = buildSceneLayout("10x14x9");
        const polygon = sceneLayout.worldPoints.map((point) => ({ x: point.x, y: point.z }));
        const overlappingFixtures = [
            {
                id: "table-manual-1",
                kind: "table",
                width: 4.2,
                depth: 2.4,
                height: 2.45,
                center: { x: 0, z: 0 },
                baseY: 0,
                yaw: 0,
                materialVariant: "bright"
            },
            {
                id: "island-manual-2",
                kind: "island",
                width: 4.8,
                depth: 2.6,
                height: 2.94,
                center: { x: 0, z: 0 },
                baseY: 0,
                yaw: 0,
                materialVariant: "default"
            }
        ];
        const optimizedFixtures = optimizePlannerAdditionalFixtures({
            fixtures: overlappingFixtures,
            sceneLayout,
            occupiedFixtures: []
        });

        expect(optimizedFixtures).toHaveLength(2);
        expect(optimizedFixtures[1].center.x === overlappingFixtures[1].center.x && optimizedFixtures[1].center.z === overlappingFixtures[1].center.z).toBe(false);
        expect(optimizedFixtures.every((fixture) => fixtureInsidePolygon(fixture, polygon))).toBe(true);
    });

    it("snaps a wall-aligned fixture back onto a clean wall line", () => {
        const sceneLayout = buildSceneLayout("10x14x9");
        const polygon = sceneLayout.worldPoints.map((point) => ({ x: point.x, y: point.z }));
        const targetWall = sceneLayout.walls.find((wall) => wall.length >= 10) || sceneLayout.walls[0];
        const rawFixture = {
            id: "cabinet-manual-1",
            kind: "cabinet",
            width: 3,
            depth: 2,
            height: 2.9,
            center: {
                x: ((targetWall.start.x + targetWall.end.x) / 2) + (targetWall.inwardNormal.x * 1.44),
                z: ((targetWall.start.z + targetWall.end.z) / 2) + (targetWall.inwardNormal.z * 1.44)
            },
            baseY: 0,
            yaw: targetWall.angle,
            materialVariant: "default"
        };

        const placement = resolvePlannerFixturePlacement({
            fixture: rawFixture,
            sceneLayout,
            occupiedFixtures: [],
            language: "fr",
            snapMode: "move"
        });

        expect(placement.diagnostics.snapType).toBe("wall");
        expect(placement.diagnostics.wallClearanceFeet).toBeGreaterThanOrEqual(0.08);
        expect(placement.diagnostics.wallClearanceFeet).toBeLessThanOrEqual(0.16);
        expect(placement.diagnostics.status).not.toBe("tight");
        expect(fixtureInsidePolygon(placement.fixture, polygon)).toBe(true);
    });

    it("reports collision diagnostics when another floor object is too close", () => {
        const sceneLayout = buildSceneLayout("10x14x9");
        const placement = resolvePlannerFixturePlacement({
            fixture: {
                id: "table-manual-1",
                kind: "table",
                width: 4,
                depth: 2.6,
                height: 2.45,
                center: { x: 0, z: 0 },
                baseY: 0,
                yaw: 0,
                materialVariant: "bright"
            },
            sceneLayout,
            occupiedFixtures: [{
                id: "island-manual-2",
                kind: "island",
                width: 4.4,
                depth: 2.8,
                height: 2.94,
                center: { x: 0.5, z: 0.15 },
                baseY: 0,
                yaw: 0,
                materialVariant: "default"
            }],
            language: "en",
            snapMode: "transform"
        });

        expect(placement.diagnostics.status).toBe("collision");
        expect(placement.diagnostics.fixtureGuide?.fixtureId).toBe("island-manual-2");
        expect(placement.diagnostics.fixtureClearanceFeet).toBeLessThan(0);
    });

    it("snaps a free-standing fixture edge-to-edge with a nearby parallel object", () => {
        const sceneLayout = buildSceneLayout("10x14x9");
        const movingFixture = {
            id: "bench-manual-1",
            kind: "bench",
            width: 3,
            depth: 2,
            height: 1.7,
            center: { x: 2.32, z: 0.08 },
            baseY: 0,
            yaw: 0,
            materialVariant: "default"
        };
        const placement = resolvePlannerFixturePlacement({
            fixture: movingFixture,
            sceneLayout,
            occupiedFixtures: [{
                id: "table-manual-2",
                kind: "table",
                width: 4,
                depth: 2,
                height: 2.45,
                center: { x: -1, z: 0 },
                baseY: 0,
                yaw: 0,
                materialVariant: "bright"
            }],
            language: "fr",
            snapMode: "move"
        });

        expect(placement.diagnostics.snapType).toBe("edge");
        expect(placement.diagnostics.edgeGuide?.fixtureId).toBe("table-manual-2");
        expect(placement.fixture.center.x).toBe(2.5);
        expect(placement.fixture.center.z).toBe(0);
        expect(placement.diagnostics.status).not.toBe("tight");
    });

    it("does not flag adjacent wall fixtures as collisions when their footprints only touch cleanly", () => {
        const sceneLayout = buildSceneLayout("10x14x9");
        const wall = sceneLayout.walls.find((entry) => entry.length >= 10) || sceneLayout.walls[0];
        const cabinetCenter = {
            x: ((wall.start.x + wall.end.x) / 2) + (wall.inwardNormal.x * 1),
            z: ((wall.start.z + wall.end.z) / 2) + (wall.inwardNormal.z * 1)
        };
        const neighborCenter = {
            x: cabinetCenter.x + (wall.tangent.x * 4),
            z: cabinetCenter.z + (wall.tangent.z * 4)
        };
        const placement = resolvePlannerFixturePlacement({
            fixture: {
                id: "cabinet-manual-1",
                kind: "cabinet",
                width: 4,
                depth: 2,
                height: 2.9,
                center: cabinetCenter,
                baseY: 0,
                yaw: wall.angle,
                materialVariant: "default"
            },
            sceneLayout,
            occupiedFixtures: [{
                id: "shelf-manual-2",
                kind: "shelf",
                width: 2,
                depth: 2,
                height: 2.9,
                center: neighborCenter,
                baseY: 0,
                yaw: wall.angle,
                materialVariant: "default"
            }],
            language: "fr",
            snapMode: "transform"
        });

        expect(placement.diagnostics.status).not.toBe("collision");
        expect(placement.diagnostics.fixtureClearanceFeet).toBeGreaterThanOrEqual(0);
    });

    it("ignores an integrated dishwasher inside a cabinet run when reporting collisions", () => {
        const sceneLayout = buildSceneLayout("10x14x9");
        const wall = sceneLayout.walls.find((entry) => entry.length >= 10) || sceneLayout.walls[0];
        const cabinetCenter = {
            x: ((wall.start.x + wall.end.x) / 2) + (wall.inwardNormal.x * 1),
            z: ((wall.start.z + wall.end.z) / 2) + (wall.inwardNormal.z * 1)
        };
        const dishwasherCenter = {
            x: cabinetCenter.x + (wall.tangent.x * 2.3),
            z: cabinetCenter.z + (wall.tangent.z * 2.3)
        };
        const placement = resolvePlannerFixturePlacement({
            fixture: {
                id: "cabinet-manual-1",
                kind: "cabinet",
                width: 8.4,
                depth: 2,
                height: 2.9,
                center: cabinetCenter,
                baseY: 0,
                yaw: wall.angle,
                materialVariant: "default"
            },
            sceneLayout,
            occupiedFixtures: [{
                id: "dishwasher-manual-2",
                kind: "dishwasher",
                width: 2.05,
                depth: 2.2,
                height: 2.85,
                center: dishwasherCenter,
                baseY: 0,
                yaw: wall.angle,
                materialVariant: "metal"
            }],
            language: "fr",
            snapMode: "transform"
        });

        expect(placement.diagnostics.status).not.toBe("collision");
        expect(placement.diagnostics.fixtureGuide?.fixtureId).not.toBe("dishwasher-manual-2");
    });

    it("nudges an edited fixture back inside the measured shell", () => {
        const sceneLayout = buildSceneLayout("10x14x9");
        const polygon = sceneLayout.worldPoints.map((point) => ({ x: point.x, y: point.z }));
        const targetWall = sceneLayout.walls[0];
        const outsideFixture = {
            id: "bench-manual-1",
            kind: "bench",
            width: 2.6,
            depth: 1.4,
            height: 1.7,
            center: {
                x: ((targetWall.start.x + targetWall.end.x) / 2) - (targetWall.inwardNormal.x * 0.3),
                z: ((targetWall.start.z + targetWall.end.z) / 2) - (targetWall.inwardNormal.z * 0.3)
            },
            baseY: 0,
            yaw: targetWall.angle,
            materialVariant: "default"
        };

        const placement = resolvePlannerFixturePlacement({
            fixture: outsideFixture,
            sceneLayout,
            occupiedFixtures: [],
            language: "fr",
            snapMode: "transform"
        });

        expect(placement.diagnostics.isInsideShell).toBe(true);
        expect(fixtureInsidePolygon(placement.fixture, polygon)).toBe(true);
    });
});