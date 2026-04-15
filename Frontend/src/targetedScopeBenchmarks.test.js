import { describe, expect, it } from "vitest";

import {
    blendRangeWithBenchmark,
    buildTransitionPricingAdjustment,
    buildTargetedScopeBenchmarkEstimate,
    computeTransitionBenchmarkBlendBoost,
    computeTargetedBenchmarkBlendWeight,
    matchTargetedScopeBenchmark,
    scaleItemsToTargetTotals
} from "./targetedScopeBenchmarks.js";

const estimateIntelligenceCatalogs = {
    catalogVersion: 1,
    region: "Grand Montreal",
    microScopes: [
        {
            id: "kitchen-faucet-replacement",
            roomKind: "kitchen",
            label: "Kitchen faucet replacement",
            requiredElements: ["Robinetterie"],
            excludedElements: ["Évier", "Comptoirs"],
            unitType: "fixed",
            laborRange: { low: 260, high: 520 },
            materialRange: { low: 180, high: 950 }
        },
        {
            id: "kitchen-countertop-only",
            roomKind: "kitchen",
            label: "Kitchen countertop only",
            requiredElements: ["Comptoirs"],
            unitType: "sqft-installed",
            laborRange: { low: 38, high: 68 },
            materialRange: { low: 52, high: 185 },
            minimumTotalRange: { low: 1800, high: 4200 }
        },
        {
            id: "kitchen-backsplash-only",
            roomKind: "kitchen",
            label: "Kitchen backsplash only",
            requiredElements: ["Dosseret"],
            unitType: "sqft-installed",
            laborRange: { low: 28, high: 62 },
            materialRange: { low: 12, high: 75 },
            minimumTotalRange: { low: 900, high: 2200 }
        },
        {
            id: "kitchenette-conversion-package",
            roomKind: "kitchen",
            label: "Kitchenette conversion package",
            requiredElements: ["Armoires", "Comptoirs", "Dosseret", "Évier", "Robinetterie", "Plancher"],
            unitType: "fixed",
            laborRange: { low: 6900, high: 9100 },
            materialRange: { low: 3600, high: 5600 }
        },
        {
            id: "bathroom-vanity-only",
            roomKind: "bathroom",
            label: "Bathroom vanity only",
            requiredElements: ["Meuble lavabo"],
            excludedElements: ["Lavabo", "Comptoir lavabo"],
            unitType: "fixed",
            laborRange: { low: 780, high: 1650 },
            materialRange: { low: 650, high: 2600 }
        },
        {
            id: "bathroom-vanity-countertop-sink",
            roomKind: "bathroom",
            label: "Bathroom vanity, countertop, and sink assembly",
            requiredElements: ["Meuble lavabo", "Lavabo", "Comptoir lavabo"],
            unitType: "fixed",
            laborRange: { low: 1450, high: 3200 },
            materialRange: { low: 1300, high: 5200 }
        },
        {
            id: "bathroom-shower-trim-only",
            roomKind: "bathroom",
            label: "Bathroom shower trim only",
            requiredElements: ["Robinetterie"],
            preferredContext: ["Douche"],
            unitType: "fixed",
            laborRange: { low: 320, high: 760 },
            materialRange: { low: 260, high: 1800 }
        }
    ],
    hiddenWorkTriggers: [
        {
            id: "existing-shutoff-risk",
            roomKind: "kitchen",
            requiredElements: ["Robinetterie"],
            probability: "medium",
            impactRange: { low: 90, high: 280 },
            note: "Older valves or corroded compression fittings can expand a simple faucet swap."
        }
    ],
    supplierBenchmarks: [
        {
            id: "k-faucet-benchmark",
            roomKind: "kitchen",
            elementName: "Robinetterie",
            observedRange: { low: 180, high: 950 }
        },
        {
            id: "k-backsplash-benchmark",
            roomKind: "kitchen",
            elementName: "Dosseret",
            observedRangePerSqFt: { low: 12, high: 75 }
        },
        {
            id: "k-cabinets-benchmark",
            roomKind: "kitchen",
            elementName: "Armoires",
            observedRange: { low: 323, high: 629 }
        },
        {
            id: "k-sink-benchmark",
            roomKind: "kitchen",
            elementName: "Évier",
            observedRange: { low: 359, high: 399 }
        },
        {
            id: "bathroom-vanity-benchmark",
            roomKind: "bathroom",
            elementName: "Meuble lavabo",
            observedRange: { low: 650, high: 2600 }
        },
        {
            id: "bathroom-sink-benchmark",
            roomKind: "bathroom",
            elementName: "Lavabo",
            observedRange: { low: 140, high: 740 }
        },
        {
            id: "bathroom-vanity-top-benchmark",
            roomKind: "bathroom",
            elementName: "Comptoir lavabo",
            observedRange: { low: 320, high: 1450 }
        }
    ],
    contractorActuals: [
        {
            id: "actual-k-faucet-01",
            scopeKey: "kitchen-faucet-replacement",
            roomKind: "kitchen",
            finalInvoiceAmount: 810,
            region: "Grand Montreal"
        },
        {
            id: "actual-k-faucet-02",
            scopeKey: "kitchen-faucet-replacement",
            roomKind: "kitchen",
            finalInvoiceAmount: 740,
            region: "Grand Montreal"
        },
        {
            id: "actual-b-vanity-assembly-01",
            scopeKey: "bathroom-vanity-countertop-sink",
            roomKind: "bathroom",
            finalInvoiceAmount: 5120,
            region: "Grand Montreal"
        },
        {
            id: "actual-b-vanity-assembly-02",
            scopeKey: "bathroom-vanity-countertop-sink",
            roomKind: "bathroom",
            finalInvoiceAmount: 5450,
            region: "Grand Montreal"
        }
    ],
    regionalProfiles: [
        {
            id: "grand-montreal-default",
            region: "Grand Montreal",
            propertyType: "default",
            occupancyState: "default",
            laborMultiplier: 1,
            materialMultiplier: 1,
            logisticsRisk: "standard",
            notes: ["Baseline residential profile"]
        },
        {
            id: "grand-montreal-condo-occupied",
            region: "Grand Montreal",
            propertyType: "condo",
            occupancyState: "occupied",
            laborMultiplier: 1.08,
            materialMultiplier: 1.02,
            logisticsRisk: "elevated",
            notes: ["Condo protections and access constraints add coordination."]
        },
        {
            id: "capitale-nationale-default",
            region: "Capitale-Nationale",
            propertyType: "default",
            occupancyState: "default",
            laborMultiplier: 0.97,
            materialMultiplier: 0.96,
            logisticsRisk: "standard",
            notes: ["Quebec City regional fallback"]
        }
    ],
    permitLogisticsRules: [
        {
            id: "condo-protection-package",
            roomKind: "any",
            requiredElements: [],
            category: "logistics",
            severity: "medium",
            propertyType: "condo",
            occupancyState: "occupied",
            note: "Protection package and elevator coordination usually apply in occupied condos."
        }
    ]
};

describe("targetedScopeBenchmarks", () => {
    it("matches the kitchen faucet-only benchmark", () => {
        const benchmark = matchTargetedScopeBenchmark({
            roomKind: "kitchen",
            scopedElements: ["Robinetterie"],
            estimateIntelligenceCatalogs
        });

        expect(benchmark?.id).toBe("kitchen-faucet-replacement");
    });

    it("builds a measured countertop benchmark from installed area", () => {
        const benchmark = buildTargetedScopeBenchmarkEstimate({
            roomKind: "kitchen",
            scopedElements: ["Comptoirs"],
            estimateIntelligenceCatalogs,
            estimateSource: {
                countertopProject: {
                    totalInstalledAreaSqFt: 38
                }
            }
        });

        expect(benchmark).not.toBeNull();
        expect(benchmark.quantityContext.installedUnits).toBe(38);
        expect(benchmark.totalRange.low).toBeGreaterThan(1800);
    });

    it("uses submission quantity signals when measured countertop area is missing", () => {
        const benchmark = buildTargetedScopeBenchmarkEstimate({
            roomKind: "kitchen",
            scopedElements: ["Comptoirs"],
            estimateIntelligenceCatalogs,
            estimateSource: {
                countertopProject: {
                    totalInstalledAreaSqFt: 0
                }
            },
            submissionAnalysis: {
                changeRecords: [
                    {
                        element: "Comptoirs",
                        quantitySignal: {
                            low: 12,
                            high: 18,
                            unitLabel: "sqft"
                        }
                    }
                ]
            }
        });

        expect(benchmark).not.toBeNull();
        expect(benchmark.quantityContext.installedUnits).toBe(18);
        expect(benchmark.quantityContext.unitLabel).toBe("sqft");
        expect(benchmark.totalRange.low).toBeGreaterThan(1800);
    });

    it("increases blend weight for high-confidence measured scopes", () => {
        const benchmark = buildTargetedScopeBenchmarkEstimate({
            roomKind: "kitchen",
            scopedElements: ["Dosseret"],
            estimateIntelligenceCatalogs,
            estimateSource: {
                tileProject: {
                    backsplashAreaSqFt: 24
                }
            }
        });

        const weight = computeTargetedBenchmarkBlendWeight({
            confidenceScore: 0.87,
            hasVisualComparison: true,
            hasMeasurementEvidence: true,
            benchmarkEstimate: benchmark
        });

        expect(weight).toBeGreaterThan(0.7);
    });

    it("keeps a lighter benchmark blend for quantity-based scopes without measured area", () => {
        const benchmark = buildTargetedScopeBenchmarkEstimate({
            roomKind: "kitchen",
            scopedElements: ["Comptoirs"],
            estimateIntelligenceCatalogs,
            estimateSource: {
                countertopProject: {
                    totalInstalledAreaSqFt: 0
                }
            }
        });

        const weight = computeTargetedBenchmarkBlendWeight({
            confidenceScore: 0.78,
            hasVisualComparison: true,
            hasMeasurementEvidence: false,
            benchmarkEstimate: benchmark
        });

        expect(weight).toBeLessThan(0.5);
    });

    it("keeps broad kitchenette conversion benchmarks from collapsing to supplier spot prices", () => {
        const benchmark = buildTargetedScopeBenchmarkEstimate({
            roomKind: "kitchen",
            scopedElements: ["Armoires", "Comptoirs", "Dosseret", "Évier", "Robinetterie", "Plancher"],
            estimateIntelligenceCatalogs,
            estimateSource: {
                countertopProject: {
                    totalInstalledAreaSqFt: 11
                },
                tileProject: {
                    backsplashAreaSqFt: 16,
                    floorAreaSqFt: 40
                }
            }
        });

        expect(benchmark).not.toBeNull();
        expect(benchmark.materialRange.low).toBeGreaterThan(3000);
        expect(benchmark.materialRange.high).toBeGreaterThan(5000);
    });

    it("caps benchmark blend weight for broad fixed conversion packages", () => {
        const benchmark = buildTargetedScopeBenchmarkEstimate({
            roomKind: "kitchen",
            scopedElements: ["Armoires", "Comptoirs", "Dosseret", "Évier", "Robinetterie", "Plancher"],
            estimateIntelligenceCatalogs,
            estimateSource: {
                countertopProject: {
                    totalInstalledAreaSqFt: 11
                },
                tileProject: {
                    backsplashAreaSqFt: 16,
                    floorAreaSqFt: 40
                }
            }
        });

        const weight = computeTargetedBenchmarkBlendWeight({
            confidenceScore: 0.88,
            hasVisualComparison: true,
            hasMeasurementEvidence: true,
            benchmarkEstimate: benchmark
        });

        expect(weight).toBeLessThanOrEqual(0.68);
    });

    it("rescales line items to benchmark-adjusted totals", () => {
        const items = scaleItemsToTargetTotals([
            { label: "Plomberie", low: 200, high: 400, note: "Base" },
            { label: "Finition", low: 100, high: 200, note: "Base" }
        ], {
            low: 450,
            high: 900
        });

        expect(items[0].low + items[1].low).toBe(450);
        expect(items[0].high + items[1].high).toBe(900);
        expect(items[0].note).toContain("benchmark micro-portée");
    });

    it("preserves direct-calculation items during benchmark rescaling", () => {
        const items = scaleItemsToTargetTotals([
            { label: "Gypse et panneaux de soutien", low: 126, high: 126, note: "Calcul direct pièce", preserveBenchmarkRange: true },
            { label: "Plomberie", low: 200, high: 400, note: "Base" },
            { label: "Finition", low: 100, high: 200, note: "Base" }
        ], {
            low: 576,
            high: 1026
        });

        expect(items[0].low).toBe(126);
        expect(items[0].high).toBe(126);
        expect(items[1].low + items[2].low).toBe(450);
        expect(items[1].high + items[2].high).toBe(900);
        expect(items[1].note).toContain("benchmark micro-portée");
    });

    it("blends current totals with benchmark totals", () => {
        const blended = blendRangeWithBenchmark(
            { low: 1000, high: 2400 },
            { low: 800, high: 1600 },
            0.5
        );

        expect(blended.low).toBe(900);
        expect(blended.high).toBe(2000);
    });

    it("matches the bathroom vanity-only benchmark", () => {
        const benchmark = matchTargetedScopeBenchmark({
            roomKind: "bathroom",
            scopedElements: ["Meuble lavabo"],
            estimateIntelligenceCatalogs
        });

        expect(benchmark?.id).toBe("bathroom-vanity-only");
    });

    it("builds a bathroom vanity assembly benchmark", () => {
        const benchmark = buildTargetedScopeBenchmarkEstimate({
            roomKind: "bathroom",
            scopedElements: ["Meuble lavabo", "Lavabo", "Comptoir lavabo"],
            estimateIntelligenceCatalogs,
            estimateSource: {}
        });

        expect(benchmark).not.toBeNull();
        expect(benchmark.totalRange.low).toBeGreaterThan(2600);
        expect(benchmark.totalRange.low).toBeLessThan(2800);
        expect(benchmark.contractorActualSummary?.average).toBeGreaterThan(4800);
    });

    it("matches the bathroom shower trim benchmark only when shower context is present", () => {
        const benchmark = matchTargetedScopeBenchmark({
            roomKind: "bathroom",
            scopedElements: ["Douche", "Robinetterie"],
            estimateIntelligenceCatalogs
        });

        expect(benchmark?.id).toBe("bathroom-shower-trim-only");
    });

    it("applies regional and logistics intelligence to targeted benchmark estimates", () => {
        const benchmark = buildTargetedScopeBenchmarkEstimate({
            roomKind: "kitchen",
            scopedElements: ["Robinetterie"],
            estimateIntelligenceCatalogs,
            propertyContext: {
                propertyType: "condo",
                occupancyState: "occupied"
            }
        });

        expect(benchmark.regionalAdjustmentProfile?.id).toBe("grand-montreal-condo-occupied");
        expect(benchmark.laborRange.low).toBeGreaterThan(260);
        expect(benchmark.hiddenWorkAllowanceRange.high).toBeGreaterThan(0);
        expect(benchmark.logisticsAllowanceRange.high).toBeGreaterThan(0);
    });

    it("derives the regional profile from Quebec City postal context before the default region", () => {
        const benchmark = buildTargetedScopeBenchmarkEstimate({
            roomKind: "kitchen",
            scopedElements: ["Robinetterie"],
            estimateIntelligenceCatalogs,
            propertyContext: {
                region: "Grand Montreal",
                city: "Quebec",
                postalCode: "G1M 3S4"
            }
        });

        expect(benchmark.regionalAdjustmentProfile?.id).toBe("capitale-nationale-default");
    });

    it("boosts benchmark weight for room conversions more than complete renovations", () => {
        const conversionBoost = computeTransitionBenchmarkBlendBoost({
            transitionContext: { kind: "conversion" }
        });
        const completeBoost = computeTransitionBenchmarkBlendBoost({
            transitionContext: { kind: "complete" }
        });

        expect(conversionBoost).toBeGreaterThan(completeBoost);
        expect(completeBoost).toBeGreaterThan(0);
    });

    it("builds a transition pricing adjustment for conversion workflows", () => {
        const adjustment = buildTransitionPricingAdjustment({
            submissionWorkflow: true,
            transitionContext: { kind: "conversion" },
            subtotalRange: { low: 5000, high: 9000 }
        });

        expect(adjustment).not.toBeNull();
        expect(adjustment.label).toContain("conversion");
        expect(adjustment.low).toBe(150);
        expect(adjustment.high).toBe(720);
    });
});