import { describe, expect, it } from "vitest";
import { buildPlannerFixturePromptLabel, sanitizePlannerFixturePromptLabel } from "./plannerFixtureLabel.js";

describe("plannerFixtureLabel", () => {
    it("removes inline dimension specs from prompt-driven object labels", () => {
        expect(sanitizePlannerFixturePromptLabel("frigo inox 3x2.8x6.8")).toBe("frigo inox");
        expect(sanitizePlannerFixturePromptLabel("banquette en chene 4 x 1.8 x 1.7")).toBe("banquette en chene");
    });

    it("falls back to a stable label when the prompt is only dimensions", () => {
        expect(buildPlannerFixturePromptLabel("3x2.8x6.8", "Objet IA")).toBe("Objet IA");
    });

    it("keeps descriptive prompt text when no dimensions are present", () => {
        expect(buildPlannerFixturePromptLabel("etagere murale en noyer", "Objet IA")).toBe("etagere murale en noyer");
    });
});