import { describe, expect, it } from "vitest";

import {
    buildConceptProfileCostEstimate,
    sumConceptProfileEstimatedCost
} from "./conceptProfileCostModel.js";

describe("conceptProfileCostModel", () => {
    it("estimates a higher cost for flux landscape generations than nano portrait ones", () => {
        const fluxLandscape = buildConceptProfileCostEstimate({
            profileId: "flux",
            provider: "replicate",
            imageSize: "3840x2160"
        });
        const nanoPortrait = buildConceptProfileCostEstimate({
            profileId: "nano",
            provider: "replicate",
            imageSize: "1024x1792"
        });

        expect(fluxLandscape.providerLabel).toBe("Replicate");
        expect(fluxLandscape.estimatedCostUsd).toBeGreaterThan(nanoPortrait.estimatedCostUsd);
        expect(fluxLandscape.estimatedCostLabel).toMatch(/^~US\$/);
    });

    it("sums estimated spend labels across variants", () => {
        expect(sumConceptProfileEstimatedCost([
            { estimatedCostUsd: 0.111 },
            { estimatedCostUsd: 0.222 }
        ])).toMatchObject({
            totalEstimatedCostUsd: 0.333,
            totalEstimatedCostLabel: "~US$0.333"
        });
    });
});