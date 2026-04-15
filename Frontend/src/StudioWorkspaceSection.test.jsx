import { describe, expect, it } from "vitest";

import {
    buildProjectVersionEstimateSnapshotSummary,
    buildStudioEstimateTrustCards,
    createEstimateSnapshotRecord,
    normalizeEstimateSnapshotsByRoom
} from "./estimateSnapshots.js";
import {
    buildStudioDeliveryPrimaryAction,
    buildStudioGuidanceSnapshotItems,
    buildStudioOutcomeSummary
} from "./studioSectionModel.js";
import {
    buildMerchantRecommendationShowcaseItems,
    buildPreparationMeasurementBaselineLines,
    buildPreparationMaterialBoardBudgetModel,
    resolveComparableCategoryVisualKind,
    sortComparableProductsForDisplay
} from "./components/StudioWorkspaceSection.jsx";

describe("StudioWorkspaceSection", () => {
    it("keeps the primary studio action on AI visuals until an export draft exists", () => {
        expect(buildStudioDeliveryPrimaryAction({
            hasClientReadyDossier: false,
            hasExportDraft: false,
            language: "en"
        })).toMatchObject({
            buttonLabel: "Export dossier PDF",
            heroLabel: "Open AI visuals",
            usesPdfAction: false
        });
    });

    it("switches studio delivery actions to draft review before export readiness", () => {
        expect(buildStudioDeliveryPrimaryAction({
            hasClientReadyDossier: false,
            hasExportDraft: true,
            language: "en"
        })).toMatchObject({
            buttonLabel: "Review the dossier PDF",
            heroLabel: "Review PDF draft",
            usesPdfAction: true
        });
    });

    it("keeps studio delivery actions on PDF export once the dossier is ready", () => {
        expect(buildStudioDeliveryPrimaryAction({
            hasClientReadyDossier: true,
            hasExportDraft: false,
            language: "en"
        })).toMatchObject({
            buttonLabel: "Export dossier PDF",
            heroLabel: "Export PDF",
            usesPdfAction: true
        });
    });

    it("treats estimate-ready studio states as estimate-backed options", () => {
        expect(buildStudioOutcomeSummary({
            activeEstimate: {
                scopeLabel: "Cuisine complète"
            },
            submissionMeasurementReadiness: {
                hasRequiredMeasurements: false
            },
            isMaterialBoardLocked: false,
            hasGeneratedImageEstimate: false
        }, "fr")).toMatchObject({
            title: "Option appuyée par l'estimé",
            nextStepLabel: "Resserrer matériaux et mesures"
        });
    });

    it("pushes stable estimate states toward dossier assembly instead of implied client readiness", () => {
        expect(buildStudioOutcomeSummary({
            activeEstimate: {
                scopeLabel: "Cuisine complète"
            },
            submissionMeasurementReadiness: {
                hasRequiredMeasurements: true
            },
            isMaterialBoardLocked: true,
            hasGeneratedImageEstimate: false
        }, "en")).toMatchObject({
            title: "Estimate-backed option",
            detail: "Connects the visual direction to assumptions, confidence, and budget routes before dossier assembly.",
            nextStepLabel: "Prepare the dossier draft",
            nextStepDetail: "The budget is stable enough to assemble the PDF draft and the shared version."
        });
    });

    it("treats dossier-ready studio states as client-ready dossiers", () => {
        expect(buildStudioOutcomeSummary({
            hasGeneratedImageEstimate: true,
            activeStudioDossier: {
                summary: {
                    score: 82
                }
            }
        }, "en")).toMatchObject({
            title: "Export-ready dossier",
            nextStepLabel: "Export the dossier PDF"
        });
    });

    it("keeps dossiers with open checks in consolidation until export readiness is real", () => {
        expect(buildStudioOutcomeSummary({
            hasGeneratedImageEstimate: true,
            activeStudioDossier: {
                summary: {
                    score: 74,
                    pendingCount: 2
                },
                pendingItems: [
                    "Estimate evidence is still missing for the current finish scope."
                ]
            }
        }, "en")).toMatchObject({
            title: "Dossier in consolidation",
            nextStepLabel: "Close the open dossier checks"
        });
    });

    it("keeps saved dossiers without an export visual in consolidation", () => {
        expect(buildStudioOutcomeSummary({
            hasGeneratedImageEstimate: false,
            activeStudioDossier: {
                summary: {
                    score: 82,
                    pendingCount: 0
                },
                pendingItems: []
            }
        }, "en")).toMatchObject({
            title: "Dossier in consolidation",
            nextStepLabel: "Add the export visual"
        });
    });

    it("builds guidance snapshot cards from outcome and product guidance", () => {
        const items = buildStudioGuidanceSnapshotItems({
            activeEstimate: {
                scopeLabel: "Kitchen refresh"
            },
            activeProductGuidance: {
                diy: {
                    headline: "DIY friendly",
                    summary: "Painting and hardware can stay self-managed."
                },
                realism: {
                    level: "High",
                    summary: "Measurements and material cues are aligned."
                },
                education: [
                    {
                        title: "Quartz basics",
                        detail: "Quartz remains low maintenance for family kitchens."
                    }
                ]
            }
        }, "en");

        expect(items).toHaveLength(5);
        expect(items[0]).toMatchObject({
            label: "Result type",
            value: "Estimate-backed option"
        });
        expect(items[2]).toMatchObject({
            label: "DIY",
            value: "DIY friendly"
        });
        expect(items[4]).toMatchObject({
            label: "Learning",
            value: "Quartz basics"
        });
    });

    it("maps visible material board cards to the active priced finish allowances", () => {
        const budgetModel = buildPreparationMaterialBoardBudgetModel({
            roomKind: "kitchen",
            materialBoard: [
                { categoryName: "Armoires", value: "Shaker blanc" },
                { categoryName: "Dosseret", value: "Tuile métro" },
                { categoryName: "Hotte", value: "Inox" }
            ],
            estimate: {
                materialTotals: { low: 6000, high: 9000 },
                laborTotals: { low: 4200, high: 6100 },
                businessTotals: { low: 900, high: 1400 },
                clientFacingRange: { low: 11100, high: 16500 },
                categoryBudgetItems: [
                    { label: "Armoires - matériaux", low: 2300, high: 3600, note: "Façades, caissons et quincaillerie" },
                    { label: "Dosseret - matériaux", low: 650, high: 980, note: "Céramique et finition reliée" },
                    { label: "Plomberie - main-d'oeuvre", low: 580, high: 860, note: "Raccordements" }
                ]
            }
        });

        expect(budgetModel.boardBudgetedCount).toBe(2);
        expect(budgetModel.visibleBoardMaterialTotals).toMatchObject({ low: 2950, high: 4580 });
        expect(budgetModel.entries.find((entry) => entry.categoryKey === "armoires")).toMatchObject({
            budgetLabel: "Armoires - matériaux",
            budgetRange: { low: 2300, high: 3600 }
        });
        expect(budgetModel.entries.find((entry) => entry.categoryKey === "hotte")?.budgetRange).toBeNull();
    });

    it("maps bathroom floor cards to the tile floor allowance", () => {
        const budgetModel = buildPreparationMaterialBoardBudgetModel({
            roomKind: "bathroom",
            materialBoard: [
                { categoryName: "Plancher", value: "Porcelaine 12x24" }
            ],
            estimate: {
                materialTotals: { low: 3200, high: 5200 },
                laborTotals: { low: 4100, high: 6200 },
                categoryBudgetItems: [
                    { label: "Tuiles de sol - matériaux", low: 900, high: 1400, note: "Céramique de plancher" }
                ]
            }
        });

        expect(budgetModel.entries[0]).toMatchObject({
            budgetLabel: "Tuiles de sol - matériaux",
            budgetRange: { low: 900, high: 1400 }
        });
    });

    it("summarizes inferred measurement baselines before the budget is revealed", () => {
        const lines = buildPreparationMeasurementBaselineLines({
            roomKind: "kitchen",
            roomMetrics: {
                widthFeet: 10,
                depthFeet: 8,
                heightFeet: 8,
                areaSqFt: 80,
                wallLinearFeet: 36,
                openingCount: 2,
                metricSourceSummary: "Métriques déduites du plan dessiné",
                shapeLabel: "rectangle"
            },
            measurementGroundingHypotheses: {
                summary: "Le scope visible se concentre surtout sur mur du fond et mur de droite.",
                nextCheck: "Valider quelle portée du plan correspond au mur visible avant d'ouvrir le montant."
            },
            countertopProject: {
                detailLine: "surface estimée 18 pi²"
            },
            tileSuggestion: {
                detailLine: "dosseret estimé 22 pi²"
            },
            language: "fr"
        });

        expect(lines[0]).toBe("Métriques déduites du plan dessiné");
        expect(lines).toContain("Enveloppe déduite: 10 x 8 x 8 pi");
        expect(lines).toContain("Surface utile: 80 pi²");
        expect(lines).toContain("Périmètre utile: 36 pi lin.");
        expect(lines).toContain("Le scope visible se concentre surtout sur mur du fond et mur de droite.");
        expect(lines.some((line) => line.includes("Brouillon comptoir"))).toBe(true);
        expect(lines.some((line) => line.includes("Brouillon tuiles"))).toBe(true);
    });

    it("summarizes saved estimate snapshots for project versions", () => {
        const summary = buildProjectVersionEstimateSnapshotSummary({
            targetRoomKind: "kitchen",
            estimateSnapshotsByRoom: {
                kitchen: {
                    scopeLabel: "Cuisine complète",
                    range: {
                        low: 18000,
                        high: 24000,
                        mid: 21000,
                        isPrecise: false
                    },
                    decisionConfidence: {
                        label: "High"
                    }
                }
            }
        }, {
            formatCurrency: (value) => `$${value}`
        }, "en");

        expect(summary).toContain("Cuisine complète");
        expect(summary).toContain("$18000");
        expect(summary).toContain("$24000");
        expect(summary).toContain("Confidence: High");
    });

    it("builds trust cards from a saved estimate snapshot when no active analysis is loaded", () => {
        const cards = buildStudioEstimateTrustCards({
            hasSubmissionAnalysis: false,
            activeSavedEstimateSnapshot: {
                savedAt: "2026-04-05T10:00:00.000Z",
                scopeLabel: "Cuisine complète",
                pricingTierLabel: "Milieu de gamme",
                metricSourceSummary: "Plan + photo chantier",
                decisionConfidence: {
                    label: "High",
                    summary: "Plan and finish scope stay aligned."
                },
                clientBudgetScenario: {
                    low: 18000,
                    high: 24000,
                    mid: 21000,
                    isPrecise: false
                },
                materialEvidenceCount: 4,
                laborEvidenceCount: 3
            }
        }, {
            formatCurrency: (value) => `$${value}`,
            formatHistoryTimestamp: (value) => value.slice(0, 10)
        }, "en");

        expect(cards).toHaveLength(3);
        expect(cards[0]).toMatchObject({
            label: "Source",
            value: "Saved project snapshot"
        });
        expect(cards[0].detail).toContain("2026-04-05");
        expect(cards[1].value).toBe("Cuisine complète");
        expect(cards[1].detail).toContain("$18000");
        expect(cards[2]).toMatchObject({
            label: "Confidence",
            value: "High"
        });
        expect(cards[2].detail).toContain("4 material cues");
    });

    it("builds trust cards from the active fresh analysis", () => {
        const cards = buildStudioEstimateTrustCards({
            hasSubmissionAnalysis: true,
            hasFreshSubmissionAnalysis: true,
            activeEstimate: {
                scopeLabel: "Bathroom refresh",
                pricingTierLabel: "Premium",
                metricSourceSummary: "3D plan + chantier photo",
                estimateConfidence: {
                    label: "Medium",
                    summary: "Still missing tile takeoff."
                },
                materialEvidenceLines: ["tile", "vanity"],
                laborEvidenceLines: ["demo"]
            },
            activeClientBudgetScenario: {
                low: 14000,
                high: 19000,
                mid: 16500,
                isPrecise: false
            }
        }, {
            formatCurrency: (value) => `$${value}`
        }, "en");

        expect(cards).toHaveLength(3);
        expect(cards[0].value).toBe("Fresh analysis");
        expect(cards[1].value).toBe("Bathroom refresh");
        expect(cards[1].detail).toContain("$14000");
        expect(cards[2].value).toBe("Medium");
        expect(cards[2].detail).toContain("2 material cues");
    });

    it("normalizes estimate snapshots by room and drops invalid entries", () => {
        const snapshots = normalizeEstimateSnapshotsByRoom({
            kitchen: {
                savedAt: "2026-04-05T10:00:00.000Z",
                range: {
                    low: "12000",
                    high: 18000,
                    isPrecise: false
                }
            },
            bathroom: "invalid"
        });

        expect(snapshots.kitchen).toMatchObject({
            savedAt: "2026-04-05T10:00:00.000Z",
            range: {
                low: 12000,
                high: 18000,
                isPrecise: false
            }
        });
        expect(snapshots.bathroom).toBeNull();
    });

    it("creates a normalized estimate snapshot record from the active estimate", () => {
        const snapshot = createEstimateSnapshotRecord({
            savedAt: "2026-04-05T11:00:00.000Z",
            estimate: {
                scopeLabel: "Cuisine partielle",
                pricingTierLabel: "Milieu de gamme",
                metricSourceSummary: "Plan + mesures",
                clientFacingRange: {
                    low: 9000,
                    high: 13500
                },
                estimateConfidence: {
                    label: "Medium"
                },
                estimateDecisionContext: {
                    decisionConfidence: {
                        label: "Good"
                    }
                },
                materialEvidenceLines: ["cabinet"],
                laborEvidenceLines: ["demo", "install"]
            },
            clientBudgetScenario: {
                low: 9200,
                high: 13600,
                mid: 11400,
                isPrecise: false
            },
            hasSubmissionAnalysis: true,
            hasFreshSubmissionAnalysis: true,
            analysisInputSignature: "room:signature"
        });

        expect(snapshot).toMatchObject({
            savedAt: "2026-04-05T11:00:00.000Z",
            hasSubmissionAnalysis: true,
            hasFreshSubmissionAnalysis: true,
            analysisInputSignature: "room:signature",
            scopeLabel: "Cuisine partielle",
            pricingTierLabel: "Milieu de gamme",
            materialEvidenceCount: 1,
            laborEvidenceCount: 2,
            range: {
                low: 9000,
                high: 13500,
                isPrecise: false
            },
            clientBudgetScenario: {
                low: 9200,
                high: 13600,
                mid: 11400,
                isPrecise: false
            }
        });
    });

    it("sorts comparable merchant groups so the most actionable visual lanes come first", () => {
        const sorted = sortComparableProductsForDisplay([
            {
                title: "Dosseret",
                detectedSelection: "Tuile metro",
                sampleEntries: [],
                links: [{ href: "https://example.com/backsplash" }],
                suggestedMaterialPriceRange: { low: 14, high: 22 },
                observedPriceRange: null
            },
            {
                title: "Comptoirs",
                detectedSelection: "Quartz blanc",
                sampleEntries: [{ href: "https://example.com/quartz-main", title: "Quartz vein slab" }],
                links: [{ href: "https://example.com/quartz-alt" }],
                suggestedMaterialPriceRange: { low: 85, high: 135 },
                observedPriceRange: { low: 92, high: 128 },
                localSupplierSummary: "Quartz supplier shortlist"
            }
        ], "en");

        expect(sorted[0]?.title).toBe("Comptoirs");
        expect(sorted[1]?.title).toBe("Dosseret");
    });

    it("builds a merchant shortlist from primary picks first, then comparable fallbacks without duplicate hrefs", () => {
        const showcaseItems = buildMerchantRecommendationShowcaseItems({
            primaryRecommendations: [
                {
                    categoryName: "Comptoirs",
                    title: "Quartz vein slab",
                    supplierName: "Granite au Sommet",
                    href: "https://example.com/quartz-main",
                    alignmentTone: "aligned",
                    alignmentLabel: "Aligned",
                    visualMatchScore: 0.94,
                    visualMatchLabel: "Visual fit",
                    alternateCount: 1,
                    alternateReferences: [],
                    merchantCueCount: 3,
                    isAlreadyLinked: false
                }
            ],
            comparableProducts: [
                {
                    title: "Comptoirs",
                    detectedSelection: "Quartz blanc",
                    sampleEntries: [{ href: "https://example.com/quartz-main", title: "Quartz duplicate" }],
                    links: [{ href: "https://example.com/quartz-alt" }],
                    suggestedMaterialPriceRange: { low: 85, high: 135 },
                    observedPriceRange: { low: 92, high: 128 }
                },
                {
                    title: "Dosseret",
                    detectedSelection: "Tuile metro",
                    sampleEntries: [{ href: "https://example.com/backsplash", title: "Metro tile" }],
                    links: [],
                    suggestedMaterialPriceRange: { low: 14, high: 24 },
                    observedPriceRange: { low: 16, high: 22 }
                }
            ],
            roomKind: "kitchen",
            language: "en",
            limit: 4
        });

        expect(showcaseItems.map((item) => item.href)).toEqual([
            "https://example.com/quartz-main",
            "https://example.com/backsplash"
        ]);
    });

    it("ignores merchant showcase fallbacks that only point to search or category lanes", () => {
        const showcaseItems = buildMerchantRecommendationShowcaseItems({
            primaryRecommendations: [],
            comparableProducts: [
                {
                    title: "Comptoirs",
                    detectedSelection: "Stratifie beige",
                    sampleEntries: [
                        {
                            href: "https://www.ikea.com/ca/fr/cat/plans-de-travail-24264/",
                            title: "Plans de travail cuisine"
                        }
                    ],
                    links: [
                        {
                            href: "https://www.homedepot.ca/search?q=laminate%20countertop",
                            supplierName: "Home Depot Canada",
                            reasonLabel: "Recherche marchande ciblee"
                        }
                    ],
                    suggestedMaterialPriceRange: { low: 85, high: 135 },
                    observedPriceRange: { low: 92, high: 128 }
                }
            ],
            roomKind: "kitchen",
            language: "fr",
            limit: 4
        });

        expect(showcaseItems).toHaveLength(0);
    });

    it("maps merchant fallback cues to recognizable category visuals", () => {
        expect(resolveComparableCategoryVisualKind({
            categoryName: "Robinetterie",
            title: "Mitigeur noir mat"
        })).toBe("faucet");

        expect(resolveComparableCategoryVisualKind({
            categoryName: "Evier",
            title: "Cuve simple sous plan"
        })).toBe("sink");

        expect(resolveComparableCategoryVisualKind({
            categoryName: "Comptoirs",
            generatedSearchQuery: "quartz blanc effet marbre"
        })).toBe("countertop");

        expect(resolveComparableCategoryVisualKind({
            categoryName: "Divers",
            title: "Option inconnue"
        })).toBe("generic");
    });
});
