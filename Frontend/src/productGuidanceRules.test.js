import { describe, expect, it } from "vitest";

import {
    buildDiyGuidance,
    buildEducationalInsights,
    buildFixtureGuidancePreview,
    buildRealismGuidance
} from "./productGuidanceRules.js";

describe("productGuidanceRules", () => {
    it("flags quartz countertops as pro-recommended work", () => {
        const guidance = buildDiyGuidance({
            roomKind: "kitchen",
            selections: {
                kitchen: {
                    Comptoirs: "Quartz blanc"
                }
            },
            language: "fr"
        });

        expect(guidance.items.some((item) => item.label.includes("comptoir") || item.label.includes("Comptoir"))).toBe(true);
        expect(guidance.items.some((item) => item.level === "Pro recommandé")).toBe(true);
    });

    it("keeps ceramic backsplash in a diy-possible band", () => {
        const guidance = buildDiyGuidance({
            roomKind: "kitchen",
            selections: {
                kitchen: {
                    Dosserets: "Céramique métro blanc"
                }
            },
            language: "fr"
        });

        expect(guidance.items.some((item) => item.level === "DIY possible")).toBe(true);
    });

    it("raises realism confidence when visual evidence and manual measurements exist", () => {
        const guidance = buildRealismGuidance({
            language: "en",
            hasGeneratedImageEstimate: true,
            hasActiveImageMaterialBoard: true,
            shouldPreferImageDrivenMaterialBoard: true,
            validationHighlights: [],
            hasManualRoomDimensions: true,
            hasManualCountertopMeasurements: false,
            hasManualTileMeasurements: true,
            shouldFocusOnModificationEstimate: true
        });

        expect(guidance.level).toBe("Elevated confidence");
    });

    it("explains quartz as durable but specialist-sensitive", () => {
        const insights = buildEducationalInsights({
            roomKind: "kitchen",
            selections: {
                kitchen: {
                    Comptoirs: "Quartz blanc"
                }
            },
            language: "en"
        });

        expect(insights.some((item) => item.detail.toLowerCase().includes("specialist"))).toBe(true);
    });

    it("builds fixture previews with budget, diy, and rationale metadata", () => {
        const preview = buildFixtureGuidancePreview({
            roomKind: "bathroom",
            selections: {
                bathroom: {
                    Robinetterie: "Chrome"
                }
            },
            fixture: {
                id: "b-fixture-2",
                name: "Mitigeur arche fine",
                category: "Robinetterie",
                finish: "Noir mat",
                selectionPatch: {
                    Robinetterie: "Noir mat"
                }
            },
            language: "fr",
            guidanceContext: {
                hasGeneratedImageEstimate: true,
                hasActiveImageMaterialBoard: false,
                shouldPreferImageDrivenMaterialBoard: false,
                validationHighlights: [],
                hasManualRoomDimensions: false
            },
            budgetDeltaRange: {
                low: 120,
                high: 260
            }
        });

        expect(preview.budgetImpactLabel).toBeTruthy();
        expect(preview.budgetDeltaLabel).toContain("+");
        expect(preview.budgetDeltaTone).toBe("increase");
        expect(preview.diyLevel).toBeTruthy();
        expect(preview.groupLabel).toBeTruthy();
        expect(preview.realismLevel).toBeTruthy();
        expect(preview.rationale).toBeTruthy();
        expect(preview.whyItWorks).toBeTruthy();
        expect(preview.bestPairedWith).toBeTruthy();
        expect(preview.warningNotes.length).toBeGreaterThan(0);
    });

    it("adds compact-room warnings for statement sink presets", () => {
        const preview = buildFixtureGuidancePreview({
            roomKind: "kitchen",
            selections: {
                kitchen: {
                    Comptoirs: "Quartz blanc"
                }
            },
            fixture: {
                id: "k-fixture-1",
                name: "Evier composite noir",
                category: "Evier",
                finish: "Noir graphite",
                selectionPatch: {
                    "Fixtures et electro": "Evier composite noir"
                }
            },
            language: "fr",
            guidanceContext: {
                hasManualRoomDimensions: true,
                roomMetrics: {
                    widthFeet: 8.4,
                    depthFeet: 10.2,
                    areaSqFt: 85.68
                }
            },
            budgetDeltaRange: {
                low: 450,
                high: 980
            }
        });

        expect(preview.warningNotes.some((warning) => warning.toLowerCase().includes("compacte") || warning.toLowerCase().includes("proportions"))).toBe(true);
    });

    it("uses the current finish family when building pairing guidance", () => {
        const preview = buildFixtureGuidancePreview({
            roomKind: "kitchen",
            selections: {
                kitchen: {
                    Poignées: "Nickel brossé",
                    Comptoirs: "Quartz blanc"
                }
            },
            fixture: {
                id: "k-fixture-2",
                name: "Poignée rail satin",
                category: "Poignées",
                finish: "Nickel brossé",
                selectionPatch: {
                    Poignées: "Nickel brossé"
                }
            },
            language: "fr",
            guidanceContext: {
                hasManualRoomDimensions: true,
                hasGeneratedImageEstimate: true,
                roomMetrics: {
                    widthFeet: 11,
                    depthFeet: 12,
                    areaSqFt: 132
                }
            },
            budgetDeltaRange: {
                low: 80,
                high: 180
            }
        });

        expect(preview.bestPairedWith.toLowerCase()).toContain("famille métallique actuelle");
        expect(preview.confidenceScore).toBeGreaterThanOrEqual(64);
    });

    it("suppresses very weak-fit presets instead of surfacing them", () => {
        const preview = buildFixtureGuidancePreview({
            roomKind: "kitchen",
            selections: {
                kitchen: {
                    Poignées: "Chrome",
                    Comptoirs: "Quartz blanc"
                }
            },
            fixture: {
                id: "k-fixture-1",
                name: "Évier ferme graphite",
                category: "Évier",
                finish: "Composite noir",
                selectionPatch: {
                    Évier: "Composite noir"
                }
            },
            language: "fr",
            guidanceContext: {
                hasManualRoomDimensions: true,
                hasGeneratedImageEstimate: true,
                roomMetrics: {
                    widthFeet: 8.1,
                    depthFeet: 9.6,
                    areaSqFt: 77.76
                }
            },
            budgetDeltaRange: {
                low: 650,
                high: 1220
            }
        });

        expect(preview.shouldDisplay).toBe(false);
        expect(preview.confidenceLevel).toBe("low");
    });
});