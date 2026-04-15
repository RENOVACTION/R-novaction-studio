import { describe, expect, it } from "vitest";

import {
    adjustTargetedContingencyMultiplier,
    computeTargetedRangeCompression,
    tightenTargetedEstimateLineItemRange
} from "./targetedEstimatePrecision.js";

describe("targetedEstimatePrecision", () => {
    it("compresses high-confidence material ranges when supplier and measurement evidence exist", () => {
        const item = tightenTargetedEstimateLineItemRange({
            label: "Robinetterie",
            low: 900,
            high: 2100,
            note: "Repère ciblé"
        }, {
            kind: "material",
            confidenceScore: 0.88,
            hasVisualComparison: true,
            hasSupplierEvidence: true,
            hasMeasurementEvidence: true,
            hiddenWorkCount: 0
        });

        expect(item.low).toBeGreaterThan(900);
        expect(item.high).toBeLessThan(2100);
        expect(item.high - item.low).toBeLessThan(1200);
        expect(item.note).toContain("Fourchette resserrée");
    });

    it("keeps compression modest for lower-confidence labor scopes with hidden work", () => {
        const compression = computeTargetedRangeCompression({
            kind: "labor",
            confidenceScore: 0.69,
            hasVisualComparison: false,
            hasSupplierEvidence: false,
            hasMeasurementEvidence: false,
            hiddenWorkCount: 3
        });

        expect(compression).toBeGreaterThanOrEqual(0);
        expect(compression).toBeLessThan(0.08);
    });

    it("reduces contingency for high-confidence measured targeted scopes", () => {
        const adjusted = adjustTargetedContingencyMultiplier(0.1, {
            confidenceScore: 0.86,
            hasMeasurementEvidence: true
        });

        expect(adjusted).toBeLessThan(0.1);
        expect(adjusted).toBeGreaterThanOrEqual(0.03);
    });
});