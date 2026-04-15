import { describe, expect, it } from "vitest";

import { resolvePromptTargetingStrategy } from "./modificationTargetingPolicy.js";

describe("resolvePromptTargetingStrategy", () => {
    it("keeps a single detected target available for prompt locks and masks", () => {
        expect(resolvePromptTargetingStrategy({
            detectedElements: ["Plancher"],
            fallbackTargetElement: "Dosseret"
        })).toEqual({
            detectedElements: ["Plancher"],
            primaryTargetElement: "Plancher",
            promptTargetElement: "Plancher",
            hasMultipleDetectedElements: false,
            shouldAvoidAutomaticSingleTargetMask: false
        });
    });

    it("drops single-target prompt locks for multi-element edit requests", () => {
        expect(resolvePromptTargetingStrategy({
            detectedElements: ["Tuiles murales", "Plancher"],
            fallbackTargetElement: "Plancher"
        })).toEqual({
            detectedElements: ["Tuiles murales", "Plancher"],
            primaryTargetElement: "Tuiles murales",
            promptTargetElement: "",
            hasMultipleDetectedElements: true,
            shouldAvoidAutomaticSingleTargetMask: true
        });
    });

    it("falls back to the selected target when nothing explicit is detected", () => {
        expect(resolvePromptTargetingStrategy({
            detectedElements: [],
            fallbackTargetElement: "Robinetterie"
        })).toEqual({
            detectedElements: [],
            primaryTargetElement: "Robinetterie",
            promptTargetElement: "Robinetterie",
            hasMultipleDetectedElements: false,
            shouldAvoidAutomaticSingleTargetMask: false
        });
    });
});