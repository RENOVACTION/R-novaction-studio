import { describe, expect, it } from "vitest";

import { findNearestWallPlacement, resolveWallConstrainedOpeningSegment } from "./plannerOpeningPlacement";

describe("plannerOpeningPlacement", () => {
    const horizontalWall = { id: 1, x1: 100, y1: 100, x2: 300, y2: 100 };

    it("finds the nearest wall placement anchor", () => {
        const result = findNearestWallPlacement({ x: 182, y: 112 }, [horizontalWall], 20);

        expect(result).toMatchObject({
            wall: horizontalWall,
            anchorPoint: { x: 182, y: 100 }
        });
        expect(result.anchorRatio).toBeCloseTo(0.41, 1);
    });

    it("returns null when no wall is within tolerance", () => {
        expect(findNearestWallPlacement({ x: 182, y: 150 }, [horizontalWall], 20)).toBeNull();
    });

    it("keeps an opening fully inside the wall while preserving requested length", () => {
        const result = resolveWallConstrainedOpeningSegment({
            wall: horizontalWall,
            anchorRatio: 0.25,
            targetPoint: { x: 260, y: 118 },
            lengthFeet: 3,
            pixelsPerFoot: 20,
            edgeClearanceFeet: 0.25
        });

        expect(result).toMatchObject({
            wallId: 1,
            startPoint: { x: 150, y: 100 },
            endPoint: { x: 210, y: 100 },
            lengthFeet: 3
        });
    });

    it("clamps an opening near the wall edge instead of letting it overflow", () => {
        const result = resolveWallConstrainedOpeningSegment({
            wall: horizontalWall,
            anchorRatio: 0.92,
            targetPoint: { x: 296, y: 103 },
            lengthFeet: 3,
            pixelsPerFoot: 20,
            edgeClearanceFeet: 0.25
        });

        expect(result).toMatchObject({
            startPoint: { x: 235, y: 100 },
            endPoint: { x: 295, y: 100 },
            lengthFeet: 3
        });
    });

    it("shortens the opening when the wall is shorter than the requested size", () => {
        const shortWall = { id: 2, x1: 100, y1: 100, x2: 140, y2: 100 };
        const result = resolveWallConstrainedOpeningSegment({
            wall: shortWall,
            anchorRatio: 0.4,
            targetPoint: { x: 135, y: 100 },
            lengthFeet: 3,
            pixelsPerFoot: 20,
            edgeClearanceFeet: 0.25
        });

        expect(result).toMatchObject({
            startPoint: { x: 105, y: 100 },
            endPoint: { x: 135, y: 100 },
            lengthFeet: 1.5
        });
    });
});