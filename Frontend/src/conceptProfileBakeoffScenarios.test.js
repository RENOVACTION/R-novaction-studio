import { describe, expect, it } from "vitest";

import {
    buildConceptProfileBakeoffRoomPlan,
    buildConceptProfileBakeoffScenarioCoverage,
    buildConceptProfileBakeoffScenarioId,
    listConceptProfileBakeoffScenarios,
    resolveConceptProfileBakeoffScenario
} from "./conceptProfileBakeoffScenarios.js";

describe("conceptProfileBakeoffScenarios", () => {
    it("lists the controlled kitchen and bathroom scenario matrix", () => {
        expect(listConceptProfileBakeoffScenarios("fr")).toHaveLength(6);
        expect(listConceptProfileBakeoffScenarios("fr").map((entry) => entry.id)).toEqual([
            "kitchen:budget-friendly",
            "kitchen:balanced",
            "kitchen:premium",
            "bathroom:budget-friendly",
            "bathroom:balanced",
            "bathroom:premium"
        ]);
    });

    it("normalizes only supported room kinds and concept directions", () => {
        expect(buildConceptProfileBakeoffScenarioId("Kitchen", "balanced")).toBe("kitchen:balanced");
        expect(buildConceptProfileBakeoffScenarioId("laundry", "balanced")).toBe("");
        expect(resolveConceptProfileBakeoffScenario("bathroom", "premium", "en")).toMatchObject({
            id: "bathroom:premium",
            label: "Bathroom · Premium"
        });
    });

    it("reports scenario coverage counts from comparison groups", () => {
        const coverage = buildConceptProfileBakeoffScenarioCoverage([
            { roomKind: "kitchen", conceptDirection: "balanced" },
            { roomKind: "kitchen", conceptDirection: "balanced" },
            { roomKind: "bathroom", conceptDirection: "premium" }
        ], "en");

        expect(coverage.find((entry) => entry.id === "kitchen:balanced")).toMatchObject({
            covered: true,
            comparisonGroupCount: 2
        });
        expect(coverage.find((entry) => entry.id === "bathroom:premium")).toMatchObject({
            covered: true,
            comparisonGroupCount: 1
        });
        expect(coverage.find((entry) => entry.id === "bathroom:balanced")).toMatchObject({
            covered: false,
            comparisonGroupCount: 0
        });
    });

    it("builds the pending scenario plan for the active room", () => {
        const scenarioPlan = buildConceptProfileBakeoffRoomPlan({
            roomKind: "kitchen",
            scenarioCoverage: [
                { id: "kitchen:budget-friendly", roomKind: "kitchen", covered: true, comparisonGroupCount: 1 },
                { id: "kitchen:balanced", roomKind: "kitchen", covered: false, comparisonGroupCount: 0 },
                { id: "kitchen:premium", roomKind: "kitchen", covered: true, comparisonGroupCount: 2 },
                { id: "bathroom:balanced", roomKind: "bathroom", covered: true, comparisonGroupCount: 1 }
            ],
            language: "fr"
        });

        expect(scenarioPlan).toMatchObject({
            roomKind: "kitchen",
            coveredScenarioCount: 2,
            totalScenarioCount: 3,
            ready: false,
            nextScenarioEntry: {
                id: "kitchen:balanced"
            }
        });
        expect(scenarioPlan.pendingScenarioEntries.map((entry) => entry.id)).toEqual([
            "kitchen:balanced"
        ]);
    });
});