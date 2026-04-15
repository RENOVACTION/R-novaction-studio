import { describe, expect, it } from "vitest";

import {
    DEFAULT_CONCEPT_DIRECTION_ID,
    getConceptDirectionDefinition,
    getConceptDirectionRequestPlan,
    normalizeConceptDirectionId
} from "./conceptDirections.js";

describe("conceptDirections", () => {
    it("keeps the direction ids normalized and ordered", () => {
        expect(normalizeConceptDirectionId(" Premium ")).toBe("premium");
        expect(normalizeConceptDirectionId("luxury")).toBe("");
        expect(getConceptDirectionRequestPlan("en").map((entry) => entry.id)).toEqual([
            "budget-friendly",
            "balanced",
            "premium"
        ]);
    });

    it("returns localized direction labels and keeps balanced as the default", () => {
        expect(DEFAULT_CONCEPT_DIRECTION_ID).toBe("balanced");
        expect(getConceptDirectionDefinition("balanced", "fr")).toEqual({
            id: "balanced",
            label: "Équilibrée",
            summary: "Direction intermédiaire qui équilibre impact visuel, durabilité et maîtrise budgétaire."
        });
        expect(getConceptDirectionDefinition("budget-friendly", "en")?.label).toBe("Budget-friendly");
    });
});