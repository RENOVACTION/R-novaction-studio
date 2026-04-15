import { describe, expect, it } from "vitest";

import { buildPlannerStarterPresetSeed, isPlannerStarterDemoPreset } from "./plannerDemoPresets.js";
import { buildRectangularRoomPlan } from "./plannerModel.js";

describe("plannerDemoPresets", () => {
    it("recognizes demo starter presets", () => {
        expect(isPlannerStarterDemoPreset({ seedProfileId: "kitchen-demo" })).toBe(true);
        expect(isPlannerStarterDemoPreset({ seedProfileId: "unknown" })).toBe(false);
    });

    it("seeds a kitchen demo with openings, fixtures, and presentation mode", () => {
        const result = buildRectangularRoomPlan("11x14x9");
        const seeded = buildPlannerStarterPresetSeed({
            preset: { id: "kitchen-demo", seedProfileId: "kitchen-demo" },
            basePlan: result.plan,
            roomKind: "kitchen",
            language: "en"
        });

        expect(seeded.plan.doors).toHaveLength(1);
        expect(seeded.plan.windows).toHaveLength(1);
        expect(seeded.plan.cameras).toHaveLength(1);
        expect(seeded.plan.planner3DVisualMode).toBe("presentation");
        expect(seeded.additionalPlacementFixtures.length).toBeGreaterThanOrEqual(4);
        expect(Object.values(seeded.plan.elementSemantics).some((entry) => entry.roleId === "backsplash")).toBe(true);
        expect(Object.values(seeded.plan.elementSemantics).some((entry) => entry.roleId === "circulation")).toBe(true);
    });

    it("seeds a bathroom demo with wet-zone semantics and starter fixtures", () => {
        const result = buildRectangularRoomPlan("8x10x8");
        const seeded = buildPlannerStarterPresetSeed({
            preset: { id: "bath-demo", seedProfileId: "bath-demo" },
            basePlan: result.plan,
            roomKind: "bathroom",
            language: "fr"
        });

        expect(seeded.plan.doors).toHaveLength(1);
        expect(seeded.plan.windows).toHaveLength(1);
        expect(seeded.plan.cameras).toHaveLength(1);
        expect(seeded.additionalPlacementFixtures.some((fixture) => fixture.kind === "vanity")).toBe(true);
        expect(seeded.additionalPlacementFixtures.some((fixture) => fixture.kind === "shower" || fixture.kind === "bath")).toBe(true);
        expect(Object.values(seeded.plan.elementSemantics).some((entry) => entry.roleId === "wet-zone")).toBe(true);
        expect(seeded.feedback).toContain("Démo salle de bain");
    });
});