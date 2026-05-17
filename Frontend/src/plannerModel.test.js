import { describe, expect, it } from "vitest";

import {
    buildPlannerOpeningLayoutSummary,
    buildFootprintRoomPlan,
    buildPlannerInsights,
    buildRectangularRoomPlan,
    getClosedRoomFootprint,
    getPlannerElementKey,
    getPlannerRoomHeightFeet,
    getRoomFloorFaces,
    normalizePlanState,
    parseRoomDimensionsInput
} from "./plannerModel.js";

describe("plannerModel", () => {
    it("normalizes legacy plan state with planner metadata defaults", () => {
        const normalized = normalizePlanState({
            walls: [{ id: 1, x1: 0, y1: 0, x2: 100, y2: 0, lengthFeet: 10 }],
            doors: [{ id: 2, x1: 40, y1: 0, x2: 60, y2: 0, lengthFeet: 2 }],
            windows: []
        });

        expect(normalized.scale.pixelsPerFoot).toBe(20);
        expect(normalized.roomMeta).toEqual({ widthFeet: null, depthFeet: null, heightFeet: null });
        expect(normalized.elementSemantics).toEqual({});
        expect(normalized.cameras).toEqual([]);
        expect(normalized.insights.wallCount).toBe(1);
        expect(normalized.doors[0].hingeSide).toBe("left");
        expect(normalized.doors[0].swingDirection).toBe("inward");
    });

    it("preserves explicit door swing metadata", () => {
        const normalized = normalizePlanState({
            doors: [{ id: 5, x1: 40, y1: 0, x2: 60, y2: 0, lengthFeet: 2, hingeSide: "right", swingDirection: "outward" }]
        });

        expect(normalized.doors[0].hingeSide).toBe("right");
        expect(normalized.doors[0].swingDirection).toBe("outward");
    });

    it("preserves a valid planner 3d snapshot data url", () => {
        const normalized = normalizePlanState({
            planner3DSnapshot: "data:image/png;base64,abc123"
        });

        expect(normalized.planner3DSnapshot).toBe("data:image/png;base64,abc123");
    });

    it("normalizes planner 3d visual mode to a supported value", () => {
        const normalized = normalizePlanState({
            planner3DVisualMode: "schematic"
        });

        expect(normalized.planner3DVisualMode).toBe("schematic");
        expect(normalizePlanState({ planner3DVisualMode: "unknown" }).planner3DVisualMode).toBe("presentation");
    });

    it("preserves manual placement fixtures and overrides", () => {
        const normalized = normalizePlanState({
            additionalPlacementFixtures: [{
                id: "fridge-manual-1",
                kind: "fridge",
                width: 3,
                depth: 2.8,
                height: 6.8,
                center: { x: 1.5, z: -0.5 },
                yaw: Math.PI / 2,
                promptLabel: "Frigo inox",
                isUserAdded: true
            }],
            manualPlacementOverrides: {
                "fridge-manual-1": { x: 2.2, z: 1.1, width: 3.2 }
            }
        });

        expect(normalized.additionalPlacementFixtures).toHaveLength(1);
        expect(normalized.additionalPlacementFixtures[0].kind).toBe("fridge");
        expect(normalized.additionalPlacementFixtures[0].promptLabel).toBe("Frigo inox");
        expect(normalized.manualPlacementOverrides["fridge-manual-1"].x).toBe(2.2);
        expect(normalized.manualPlacementOverrides["fridge-manual-1"].width).toBe(3.2);
    });

    it("derives completeness, quantities, and warnings from an enriched plan", () => {
        const plan = normalizePlanState({
            walls: [
                { id: 1, x1: 0, y1: 0, x2: 100, y2: 0, lengthFeet: 10 },
                { id: 2, x1: 100, y1: 0, x2: 100, y2: 80, lengthFeet: 8 },
                { id: 3, x1: 100, y1: 80, x2: 0, y2: 80, lengthFeet: 10 },
                { id: 4, x1: 0, y1: 80, x2: 0, y2: 0, lengthFeet: 8 }
            ],
            doors: [{ id: 5, x1: 40, y1: 0, x2: 60, y2: 0, lengthFeet: 2 }],
            elementSemantics: {
                [getPlannerElementKey("wall", 1)]: { roleId: "backsplash" },
                [getPlannerElementKey("wall", 2)]: { roleId: "feature-wall" }
            },
            cameras: [{ id: 1, x: 30, y: 30, lookAtX: 70, lookAtY: 40, label: "Vue 1" }]
        });

        expect(plan.insights.isClosed).toBe(true);
        expect(plan.insights.quantities.floorAreaSqFt).toBeGreaterThan(0);
        expect(plan.insights.quantities.backsplashLinearFeet).toBe(10);
        expect(plan.insights.cameraCount).toBe(1);
        expect(plan.insights.completenessScore).toBeGreaterThanOrEqual(70);
        expect(plan.insights.warnings.some((warning) => warning.id === "missing-cameras")).toBe(false);
    });

    it("keeps warnings when the shell is partial and no semantic data exists", () => {
        const insights = buildPlannerInsights({
            scale: { pixelsPerFoot: 10, gridSizePixels: 10 },
            walls: [
                { id: 1, type: "wall", x1: 0, y1: 0, x2: 100, y2: 0, lengthFeet: 10 },
                { id: 2, type: "wall", x1: 100, y1: 0, x2: 100, y2: 80, lengthFeet: 8 }
            ],
            doors: [],
            windows: [],
            cameras: [],
            elementSemantics: {}
        });

        expect(insights.isClosed).toBe(false);
        expect(insights.warnings.some((warning) => warning.id === "open-shell")).toBe(true);
        expect(insights.warnings.some((warning) => warning.id === "missing-surfaces")).toBe(true);
    });

    it("parses compact room dimensions with optional height", () => {
        expect(parseRoomDimensionsInput("5x8x8")).toEqual({
            widthFeet: 5,
            depthFeet: 8,
            heightFeet: 8
        });

        expect(parseRoomDimensionsInput("12 x 14")).toEqual({
            widthFeet: 12,
            depthFeet: 14,
            heightFeet: null
        });
    });

    it("builds a rectangular room plan at 20 pixels per foot", () => {
        const result = buildRectangularRoomPlan("5x8x8");

        expect(result.ok).toBe(true);
        expect(result.plan.scale.pixelsPerFoot).toBe(20);
        expect(result.plan.walls).toHaveLength(4);
        expect(result.plan.walls[0].lengthFeet).toBe(5);
        expect(result.plan.walls[1].lengthFeet).toBe(8);
        expect(result.plan.roomMeta.heightFeet).toBe(8);
        expect(result.plan.insights.isClosed).toBe(true);
    });

    it("builds a non-rectangular footprint room plan and keeps the shell closed", () => {
        const result = buildFootprintRoomPlan({
            heightFeet: 9,
            points: [
                { x: 0, y: 0 },
                { x: 12, y: 0 },
                { x: 12, y: 5 },
                { x: 7, y: 5 },
                { x: 7, y: 12 },
                { x: 0, y: 12 }
            ]
        });

        expect(result.ok).toBe(true);
        expect(result.plan.walls).toHaveLength(6);
        expect(result.plan.roomMeta.widthFeet).toBe(12);
        expect(result.plan.roomMeta.depthFeet).toBe(12);
        expect(result.plan.roomMeta.heightFeet).toBe(9);
        expect(result.plan.insights.isClosed).toBe(true);
        expect(result.plan.insights.quantities.floorAreaSqFt).toBeGreaterThan(100);
    });

    it("derives a closed footprint and usable room height for 3d preview", () => {
        const plan = normalizePlanState({
            roomMeta: { widthFeet: 5, depthFeet: 8, heightFeet: 9 },
            walls: [
                { id: 1, x1: 100, y1: 100, x2: 200, y2: 100, lengthFeet: 5 },
                { id: 2, x1: 200, y1: 100, x2: 200, y2: 260, lengthFeet: 8 },
                { id: 3, x1: 200, y1: 260, x2: 100, y2: 260, lengthFeet: 5 },
                { id: 4, x1: 100, y1: 260, x2: 100, y2: 100, lengthFeet: 8 }
            ]
        });

        expect(getPlannerRoomHeightFeet(plan)).toBe(9);
        expect(getClosedRoomFootprint(plan)).toEqual([
            { x: 100, y: 100 },
            { x: 200, y: 100 },
            { x: 200, y: 260 },
            { x: 100, y: 260 }
        ]);
    });

    it("describes a bottom-left door without mirroring its side", () => {
        const plan = normalizePlanState({
            scale: { pixelsPerFoot: 20, gridSizePixels: 10 },
            walls: [
                { id: 1, x1: 100, y1: 100, x2: 300, y2: 100, lengthFeet: 10 },
                { id: 2, x1: 300, y1: 100, x2: 300, y2: 260, lengthFeet: 8 },
                { id: 3, x1: 300, y1: 260, x2: 100, y2: 260, lengthFeet: 10 },
                { id: 4, x1: 100, y1: 260, x2: 100, y2: 100, lengthFeet: 8 }
            ],
            doors: [
                { id: 5, x1: 110, y1: 260, x2: 150, y2: 260, lengthFeet: 2 }
            ]
        });

        const summary = buildPlannerOpeningLayoutSummary(plan);

        expect(summary).toContain("door 1 on the bottom wall");
        expect(summary).toContain("left third");
        expect(summary).toContain("Do not mirror left/right placement");
    });

    it("enumerates a single interior face for a rectangular room", () => {
        const plan = {
            walls: [
                { x1: 0, y1: 0, x2: 100, y2: 0 },
                { x1: 100, y1: 0, x2: 100, y2: 80 },
                { x1: 100, y1: 80, x2: 0, y2: 80 },
                { x1: 0, y1: 80, x2: 0, y2: 0 }
            ]
        };
        const faces = getRoomFloorFaces(plan);
        expect(faces).toHaveLength(1);
        expect(faces[0]).toHaveLength(4);
    });

    it("enumerates a single U-shaped interior face when the walls are non-convex", () => {
        const plan = {
            walls: [
                { x1: 0, y1: 0, x2: 30, y2: 0 },
                { x1: 30, y1: 0, x2: 30, y2: 20 },
                { x1: 30, y1: 20, x2: 70, y2: 20 },
                { x1: 70, y1: 20, x2: 70, y2: 0 },
                { x1: 70, y1: 0, x2: 100, y2: 0 },
                { x1: 100, y1: 0, x2: 100, y2: 50 },
                { x1: 100, y1: 50, x2: 0, y2: 50 },
                { x1: 0, y1: 50, x2: 0, y2: 0 }
            ]
        };
        const faces = getRoomFloorFaces(plan);
        expect(faces).toHaveLength(1);
        expect(faces[0]).toHaveLength(8);
    });

    it("enumerates two interior faces for a rectangle split by a partition", () => {
        const plan = {
            walls: [
                { x1: 0, y1: 0, x2: 100, y2: 0 },
                { x1: 100, y1: 0, x2: 100, y2: 80 },
                { x1: 100, y1: 80, x2: 0, y2: 80 },
                { x1: 0, y1: 80, x2: 0, y2: 0 },
                { x1: 50, y1: 0, x2: 50, y2: 80 }
            ]
        };
        const faces = getRoomFloorFaces(plan);
        expect(faces).toHaveLength(2);
    });
});