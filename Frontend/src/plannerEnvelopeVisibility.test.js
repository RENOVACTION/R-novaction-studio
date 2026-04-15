import { describe, expect, it } from "vitest";

import {
    getPlannerWallCutawayState,
    isPlannerWallOccludingCamera
} from "./plannerEnvelopeVisibility.js";

const SAMPLE_WALL = {
    start: { x: -4, z: -3 },
    end: { x: 4, z: -3 },
    inwardNormal: { x: 0, z: 1 }
};

describe("plannerEnvelopeVisibility", () => {
    it("detects a wall between the camera and the room", () => {
        expect(isPlannerWallOccludingCamera(SAMPLE_WALL, { x: 0, z: -8 })).toBe(true);
        expect(isPlannerWallOccludingCamera(SAMPLE_WALL, { x: 0, z: 0 })).toBe(false);
    });

    it("returns a cutaway visibility state for occluding walls", () => {
        expect(getPlannerWallCutawayState({
            wall: SAMPLE_WALL,
            cameraPosition: { x: 0, z: -8 },
            cutawayWallOpacity: 0.12,
            cutawayOpeningOpacityMultiplier: 0.15,
            cutawayEdgeOpacityMultiplier: 0.24
        })).toEqual({
            isCutaway: true,
            wallOpacity: 0.12,
            openingOpacityMultiplier: 0.15,
            edgeOpacityMultiplier: 0.24,
            showBaseboard: false
        });
    });

    it("keeps walls solid when the camera is inside the room envelope", () => {
        expect(getPlannerWallCutawayState({
            wall: SAMPLE_WALL,
            cameraPosition: { x: 0, z: 1 },
            wallOpacity: 0.96,
            openingOpacityMultiplier: 1,
            edgeOpacityMultiplier: 1
        })).toEqual({
            isCutaway: false,
            wallOpacity: 0.96,
            openingOpacityMultiplier: 1,
            edgeOpacityMultiplier: 1,
            showBaseboard: true
        });
    });
});