import { describe, expect, it } from "vitest";
import {
    computePlannerCanvasViewport,
    projectPlannerCanvasPoint,
    projectPlannerCanvasPolygon,
    projectPlannerCanvasSegment,
    unprojectPlannerCanvasPoint
} from "./plannerCanvasViewport.js";

describe("plannerCanvasViewport", () => {
    it("returns identity viewport when there is no geometry", () => {
        expect(computePlannerCanvasViewport({})).toEqual({
            scale: 1,
            offsetX: 0,
            offsetY: 0
        });
    });

    it("scales up a compact room to occupy more of the board", () => {
        const viewport = computePlannerCanvasViewport({
            walls: [
                { x1: 0, y1: 0, x2: 100, y2: 0 },
                { x1: 100, y1: 0, x2: 100, y2: 160 },
                { x1: 100, y1: 160, x2: 0, y2: 160 },
                { x1: 0, y1: 160, x2: 0, y2: 0 }
            ]
        });

        expect(viewport.scale).toBeGreaterThan(1.5);

        const projectedCenter = projectPlannerCanvasPoint({ x: 50, y: 80 }, viewport);
        expect(projectedCenter.x).toBeGreaterThan(250);
        expect(projectedCenter.x).toBeLessThan(550);
        expect(projectedCenter.y).toBeGreaterThan(180);
        expect(projectedCenter.y).toBeLessThan(420);
    });

    it("projects and unprojects points and segments symmetrically", () => {
        const viewport = computePlannerCanvasViewport({
            walls: [{ x1: 50, y1: 50, x2: 350, y2: 250 }]
        });
        const point = { x: 120, y: 140 };
        const projectedPoint = projectPlannerCanvasPoint(point, viewport);
        const restoredPoint = unprojectPlannerCanvasPoint(projectedPoint, viewport);
        const projectedSegment = projectPlannerCanvasSegment({ x1: 50, y1: 60, x2: 150, y2: 60 }, viewport);
        const projectedPolygon = projectPlannerCanvasPolygon([{ x: 0, y: 0 }, { x: 10, y: 10 }], viewport);

        expect(restoredPoint.x).toBeCloseTo(point.x, 6);
        expect(restoredPoint.y).toBeCloseTo(point.y, 6);
        expect(projectedSegment.x2).toBeGreaterThan(projectedSegment.x1);
        expect(projectedPolygon).toHaveLength(2);
    });
});
