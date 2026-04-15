import { describe, expect, it } from "vitest";

import { buildGenerationDriftAssessment } from "./generationDriftPolicy.js";

describe("generationDriftPolicy", () => {
    it("accepts stable source-locked renders", () => {
        expect(buildGenerationDriftAssessment({
            visualComparison: {
                architectureDrift: {
                    detected: false,
                    score: 0,
                    retryRecommended: false,
                    changedSignals: [],
                    comparisons: []
                },
                detectedRoomTypes: {
                    before: "kitchen",
                    after: "kitchen"
                }
            },
            language: "en"
        })).toMatchObject({
            recommendedAction: "accept",
            label: "Source lock stable"
        });
    });

    it("recommends retrying renders with strong architecture drift", () => {
        expect(buildGenerationDriftAssessment({
            visualComparison: {
                architectureDrift: {
                    detected: true,
                    score: 4,
                    retryRecommended: true,
                    changedSignals: ["camera-viewpoint", "visible-windows"],
                    comparisons: [
                        { signal: "camera-viewpoint", changed: true },
                        { signal: "visible-windows", changed: true }
                    ]
                },
                detectedRoomTypes: {
                    before: "kitchen",
                    after: "kitchen"
                }
            },
            language: "fr"
        })).toMatchObject({
            recommendedAction: "retry",
            label: "Dérive structurelle"
        });
    });

    it("recommends retrying if the render drifts into another room type", () => {
        expect(buildGenerationDriftAssessment({
            visualComparison: {
                comparisons: [],
                detectedRoomTypes: {
                    before: "kitchen",
                    after: "bathroom"
                }
            },
            language: "en"
        })).toMatchObject({
            recommendedAction: "retry",
            label: "Structural drift"
        });
    });

    it("falls back to review when source comparison cannot be calculated", () => {
        expect(buildGenerationDriftAssessment({
            visualComparison: {
                comparisons: [],
                error: "Comparaison visuelle impossible."
            },
            language: "fr"
        })).toMatchObject({
            recommendedAction: "review",
            label: "À vérifier"
        });
    });
});