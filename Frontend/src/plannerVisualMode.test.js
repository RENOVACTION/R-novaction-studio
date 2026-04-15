import { describe, expect, it } from "vitest";

import {
    getDefaultPlannerPreviewOrbit,
    getPlannerVisualModeConfig,
    normalizePlannerVisualMode,
    resolveDefaultFixedPresetId
} from "./plannerVisualMode.js";

describe("plannerVisualMode", () => {
    it("defaults unknown values to presentation", () => {
        expect(normalizePlannerVisualMode()).toBe("presentation");
        expect(normalizePlannerVisualMode("draft")).toBe("presentation");
    });

    it("returns a more technical schematic scene config", () => {
        const schematic = getPlannerVisualModeConfig("schematic");
        const presentation = getPlannerVisualModeConfig("presentation");

        expect(schematic.showGrid).toBe(true);
        expect(schematic.showBaseboards).toBe(false);
        expect(schematic.showCeiling).toBe(false);
        expect(presentation.showCeiling).toBe(false);
        expect(schematic.edgeOpacityMultiplier).toBeGreaterThan(presentation.edgeOpacityMultiplier);
        expect(schematic.fov).toBeGreaterThan(presentation.fov);
        expect(schematic.cutawayWallOpacity).toBeGreaterThan(presentation.cutawayWallOpacity);
    });

    it("uses hero framing for presentation and front framing for schematic", () => {
        expect(resolveDefaultFixedPresetId("presentation")).toBe("hero");
        expect(resolveDefaultFixedPresetId("schematic")).toBe("front");
        expect(getDefaultPlannerPreviewOrbit("presentation").zoom).toBeGreaterThan(getDefaultPlannerPreviewOrbit("schematic").zoom);
    });
});