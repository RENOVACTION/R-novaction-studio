import { describe, expect, it } from "vitest";

import {
    buildCommonMaterialBenchmarkEstimate,
    selectCommonMaterialBenchmark
} from "./supportMaterialBenchmarks.js";

const estimateIntelligenceCatalogs = {
    commonMaterialBenchmarks: [
        {
            id: "drywall-standard-4x8",
            label: "Gypse standard 1/2 po 4x8",
            materialLabel: "Gypse et panneaux de soutien",
            unitType: "sheet-4x8",
            coverageSqFtPerUnit: 32,
            wasteFactor: 1.12,
            observedUnitCostRange: { low: 18, high: 26 },
            appliesToRoomKinds: ["kitchen", "bathroom"],
            appliesToElements: ["Armoires", "Dosseret", "Évier"]
        },
        {
            id: "wet-zone-waterproofing-materials",
            label: "Membranes et accessoires d'etancheite",
            materialLabel: "Membranes et étanchéité - matériaux",
            unitType: "sqft",
            wasteFactor: 1.08,
            observedUnitCostRange: { low: 4.5, high: 10.5 },
            minimumRange: { low: 180, high: 620 },
            appliesToRoomKinds: ["bathroom"],
            appliesToElements: ["Douche", "Tuiles murales"]
        },
        {
            id: "plumbing-connectors-and-sealants",
            label: "Raccords plomberie, valves et scellement",
            materialLabel: "Raccords plomberie et scellement",
            unitType: "fixture",
            observedUnitCostRange: { low: 85, high: 220 },
            minimumRange: { low: 85, high: 220 },
            appliesToRoomKinds: ["kitchen", "bathroom"],
            appliesToElements: ["Évier", "Robinetterie", "Lavabo"]
        }
    ]
};

describe("supportMaterialBenchmarks", () => {
    it("selects the matching support benchmark for the scoped room and element", () => {
        const benchmark = selectCommonMaterialBenchmark({
            estimateIntelligenceCatalogs,
            materialLabel: "Gypse et panneaux de soutien",
            roomKind: "kitchen",
            scopedElements: ["Armoires"]
        });

        expect(benchmark?.id).toBe("drywall-standard-4x8");
    });

    it("builds a drywall range from sheet coverage and waste factor", () => {
        const estimate = buildCommonMaterialBenchmarkEstimate({
            estimateIntelligenceCatalogs,
            materialLabel: "Gypse et panneaux de soutien",
            roomKind: "kitchen",
            scopedElements: ["Armoires"],
            quantity: 96
        });

        expect(estimate?.normalizedUnits).toBe(4);
        expect(estimate?.range).toEqual({ low: 72, high: 104 });
        expect(estimate?.quantitySummary).toContain("4 feuille");
    });

    it("keeps wet-zone waterproofing above its minimum allowance", () => {
        const estimate = buildCommonMaterialBenchmarkEstimate({
            estimateIntelligenceCatalogs,
            materialLabel: "Membranes et étanchéité - matériaux",
            roomKind: "bathroom",
            scopedElements: ["Douche"],
            quantity: 18
        });

        expect(estimate?.range.low).toBe(180);
        expect(estimate?.range.high).toBe(620);
        expect(estimate?.quantitySummary).toContain("19.4");
    });

    it("builds fixture-based connector allowances from fixture counts", () => {
        const estimate = buildCommonMaterialBenchmarkEstimate({
            estimateIntelligenceCatalogs,
            materialLabel: "Raccords plomberie et scellement",
            roomKind: "kitchen",
            scopedElements: ["Évier", "Robinetterie"],
            fixtureCount: 2
        });

        expect(estimate?.range).toEqual({ low: 170, high: 440 });
        expect(estimate?.quantitySummary).toBe("2 point(s)");
    });
});