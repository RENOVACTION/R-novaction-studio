import { describe, expect, it } from "vitest";

import {
    buildApiBaseUrlProbeOrder,
    buildClientBudgetScenario,
    buildComparableProducts,
    buildCommercialAdjustmentLineItems,
    buildContractorPricingDraft,
    getDefaultModifyModelProfile,
    buildModificationEstimate,
    buildSubmissionMeasurementReadiness,
    buildEstimateCostPolicy,
    buildSubmissionSupportMaterialLineItems,
    getUnexpectedLocalizedComparisonElements,
    buildImageTransportPayload,
    optimizeAiImageRequestPayload,
    resolveAiRequestTimeoutMs,
    buildRoomInspirationWetZoneRetryInstruction,
    elementLikelyUnchangedFromMaterialBoard,
    getComparedChangedElementsFromRequestSummary,
    getRoomInspirationWetZoneFailure,
    getSubmissionWorkflowTargetElements,
    resolveGenerationModeAfterRoomInspirationImport,
    resolveRoomInspirationTransferModelProfile,
    resolveComparisonBeforeImageUrl,
    resolveProductReferenceRoomKind,
    resolveProductReferenceWorkspaceContext,
    resolveWorkspaceRoomKindFromImageEntry,
    shouldBypassMaskedInpaintForTargetElement,
    shouldRetryRoomInspirationWetZoneConversion,
    shouldUseManualInpaintMaskForTargetElement,
    shouldFocusOnModificationEstimateView,
    shouldUseTargetedEstimateForSubmission,
    tightenSubmissionCategoryBudgetRange
} from "./App.jsx";

describe("submission before/after targeting", () => {
    it("defaults modify mode to seedream for better quality standard image edits", () => {
        expect(getDefaultModifyModelProfile()).toBe("seedream");
    });

    it("uses seedream for wall-tile and other detailed surface finish edits by default", () => {
        expect(getDefaultModifyModelProfile({
            roomKind: "bathroom",
            targetElement: "Tuiles murales",
            instructionText: "Changer la céramique des murs et du plancher pour une porcelaine ivoire mate grand format."
        })).toBe("seedream");

        expect(getDefaultModifyModelProfile({
            roomKind: "bathroom",
            targetElement: "Plancher",
            instructionText: "Change the floor tile style to a warm beige ceramic with thinner grout lines."
        })).toBe("seedream");
    });

    it("uses seedream for simpler single-object modify requests", () => {
        expect(getDefaultModifyModelProfile({
            roomKind: "bathroom",
            targetElement: "Éclairage",
            instructionText: "Add a slim black wall sconce above the mirror."
        })).toBe("seedream");
    });

    it("bypasses masked inpaint for wall and floor tile finish targets", () => {
        expect(shouldBypassMaskedInpaintForTargetElement("Tuiles murales")).toBe(true);
        expect(shouldBypassMaskedInpaintForTargetElement("Plancher")).toBe(true);
        expect(shouldBypassMaskedInpaintForTargetElement("Tuiles de sol")).toBe(true);
        expect(shouldBypassMaskedInpaintForTargetElement("Dosseret")).toBe(false);
    });

    it("ignores stale manual masks for wall and floor tile targets", () => {
        const manualMask = {
            dataUrl: "data:image/png;base64,mask"
        };

        expect(shouldUseManualInpaintMaskForTargetElement("Tuiles murales", manualMask)).toBe(false);
        expect(shouldUseManualInpaintMaskForTargetElement("Plancher", manualMask)).toBe(false);
        expect(shouldUseManualInpaintMaskForTargetElement("Dosseret", manualMask)).toBe(true);
        expect(shouldUseManualInpaintMaskForTargetElement("Robinetterie", manualMask)).toBe(true);
    });

    it("flags unrelated localized changes for strict backsplash and floor edits", () => {
        expect(getUnexpectedLocalizedComparisonElements("Dosseret", ["Dosseret", "Murs"])).toEqual(["Murs"]);
        expect(getUnexpectedLocalizedComparisonElements("Plancher", ["Plancher", "Tuiles de sol"])).toEqual([]);
        expect(getUnexpectedLocalizedComparisonElements("Tuiles murales", ["Tuiles murales", "Éclairage"])).toEqual([]);
    });

    it("uses flux by default for room-transfer while preserving an explicit nano override", () => {
        expect(resolveRoomInspirationTransferModelProfile(true, "seedream")).toBe("flux");
        expect(resolveRoomInspirationTransferModelProfile(true, "flux")).toBe("flux");
        expect(resolveRoomInspirationTransferModelProfile(true, "nano")).toBe("nano");
    });

    it("keeps estimate-analysis mode active when a room model photo is imported", () => {
        expect(resolveGenerationModeAfterRoomInspirationImport("submission")).toBe("submission");
        expect(resolveGenerationModeAfterRoomInspirationImport("rich")).toBe("inpaint");
    });

    it("switches a vanity product reference into the bathroom workspace even when the UI was still on a kitchen backsplash", () => {
        expect(resolveProductReferenceRoomKind({
            roomTypeFit: "bathroom",
            targetElement: "Meuble lavabo"
        }, "kitchen")).toBe("bathroom");

        expect(resolveProductReferenceWorkspaceContext({
            roomTypeFit: "bathroom",
            targetElement: "Meuble lavabo"
        }, "kitchen", "Dosseret")).toEqual({
            roomKind: "bathroom",
            targetElement: "Meuble lavabo"
        });
    });

    it("keeps backsplash product references in the kitchen workspace when the current target was a vanity", () => {
        expect(resolveProductReferenceRoomKind({
            roomTypeFit: "kitchen",
            targetElement: "Dosseret"
        }, "bathroom")).toBe("kitchen");

        expect(resolveProductReferenceWorkspaceContext({
            roomTypeFit: "kitchen",
            targetElement: "Dosseret"
        }, "bathroom", "Meuble lavabo")).toEqual({
            roomKind: "kitchen",
            targetElement: "Dosseret"
        });
    });

    it("preserves generated data urls when rebuilding an image transport payload", () => {
        expect(buildImageTransportPayload({
            imageUrl: "data:image/png;base64,generated-room",
            name: "Pass 1 fixtures",
            width: 2048,
            height: 2048
        })).toMatchObject({
            dataUrl: "data:image/png;base64,generated-room",
            imageUrl: "data:image/png;base64,generated-room",
            width: 2048,
            height: 2048,
            name: "Pass 1 fixtures"
        });
    });

    it("optimizes edit request payloads before upload", async () => {
        const dataUrl = "data:image/png;base64,generated-room";
        const optimizedPayload = await optimizeAiImageRequestPayload("/api/ai/edit", {
            prompt: "Replace the countertop with white quartz.",
            image: {
                dataUrl,
                imageUrl: dataUrl,
                image: dataUrl,
                width: 1200,
                height: 900
            },
            referenceImage: {
                dataUrl,
                imageUrl: dataUrl,
                width: 1200,
                height: 900
            }
        });

        expect(optimizedPayload.image).toMatchObject({
            dataUrl,
            width: 1200,
            height: 900
        });
        expect(optimizedPayload.image.imageUrl).toBeUndefined();
        expect(optimizedPayload.image.image).toBeUndefined();
        expect(optimizedPayload.referenceImage.imageUrl).toBeUndefined();
    });

    it("extends timeout windows for long-running image edit requests", () => {
        expect(resolveAiRequestTimeoutMs("/api/ai/edit", {
            modelProfile: "seedream",
            optimizeForSpeed: true
        })).toBe(180000);

        expect(resolveAiRequestTimeoutMs("/api/ai/edit", {
            modelProfile: "nano",
            optimizeForSpeed: true
        })).toBe(240000);

        expect(resolveAiRequestTimeoutMs("/api/ai/inpaint", {
            modelProfile: "flux",
            optimizeForSpeed: false,
            referenceImage: { dataUrl: "data:image/png;base64,reference" }
        })).toBe(240000);

        expect(resolveAiRequestTimeoutMs("/api/ai/generate", {
            modelProfile: "seedream"
        })).toBe(120000);
    });

    it("keeps compared changed elements when visual filtering only keeps a subset", () => {
        const generationResult = {
            requestSummary: {
                visualComparison: {
                    comparisons: [
                        {
                            element: "Armoires",
                            changed: true,
                            before: "armoires blanches shaker",
                            after: "armoires cachemire mates shaker"
                        },
                        {
                            element: "Comptoirs",
                            changed: true,
                            before: "comptoir quartz blanc",
                            after: "comptoir quartz blanc poli"
                        }
                    ]
                }
            },
            materialBoard: [
                {
                    categoryName: "Armoires",
                    value: "mélamine cachemire mat shaker"
                },
                {
                    categoryName: "Comptoirs",
                    value: "quartz blanc poli"
                }
            ]
        };

        expect(getSubmissionWorkflowTargetElements({
            roomKind: "kitchen",
            generationResult,
            comparedChangedElements: ["Armoires", "Comptoirs"]
        })).toEqual(["Armoires", "Comptoirs"]);
    });

    it("does not treat a cabinet finish shift as unchanged from the material board", () => {
        expect(elementLikelyUnchangedFromMaterialBoard("kitchen", {
            element: "Armoires",
            before: "armoires blanches shaker"
        }, [
            {
                categoryName: "Armoires",
                value: "mélamine cachemire mat shaker"
            }
        ])).toBe(false);
    });

    it("prefers structured submission target elements over raw comparison fallback", () => {
        expect(getComparedChangedElementsFromRequestSummary({
            submissionAnalysis: {
                targetElements: ["Armoires", "Comptoirs"]
            },
            changedElements: ["Armoires"],
            comparisons: [
                {
                    element: "Armoires",
                    changed: true
                }
            ]
        })).toEqual(["Armoires", "Comptoirs"]);
    });

    it("keeps room conversions on full estimates but prefers scoped before/after full-room deltas", () => {
        expect(shouldUseTargetedEstimateForSubmission({
            submissionKind: "room-conversion"
        })).toBe(false);
        expect(shouldUseTargetedEstimateForSubmission({
            submissionKind: "full-room-renovation",
            analysisMode: "before-after",
            targetElements: ["Armoires", "Comptoirs", "Évier"],
            changeRecords: [
                {
                    element: "Armoires",
                    changeType: "replaced"
                }
            ]
        })).toBe(true);
        expect(shouldUseTargetedEstimateForSubmission({
            submissionKind: "full-room-renovation",
            analysisMode: "inspiration-estimate",
            targetElements: ["Armoires", "Comptoirs", "Évier"]
        })).toBe(false);
        expect(shouldUseTargetedEstimateForSubmission({
            submissionKind: "fixture-replacement"
        })).toBe(true);
    });

    it("keeps room-conversion submissions on the full estimate view", () => {
        expect(shouldFocusOnModificationEstimateView({
            generationMode: "submission",
            shouldTargetSubmissionEstimate: false,
            directPhotoEdit: true,
            hasTargetElements: false,
            hasChangedElements: true,
            hasModificationEstimate: true
        })).toBe(false);

        expect(shouldFocusOnModificationEstimateView({
            generationMode: "submission",
            shouldTargetSubmissionEstimate: true,
            directPhotoEdit: true,
            hasTargetElements: false,
            hasChangedElements: true,
            hasModificationEstimate: true
        })).toBe(true);
    });

    it("uses Montreal-style cost policy defaults and escalates for occupied condo conversions", () => {
        expect(buildEstimateCostPolicy({
            roomKind: "kitchen"
        })).toMatchObject({
            laborInefficiencyMultiplier: 1.2,
            materialWasteMultiplier: 1.1,
            overheadPercent: 18,
            profitPercent: 15,
            reservePercent: 8
        });

        const condoConversionPolicy = buildEstimateCostPolicy({
            roomKind: "bathroom",
            propertyContext: {
                region: "Grand Montreal",
                propertyType: "condo",
                occupancyState: "occupied"
            },
            submissionAnalysis: {
                submissionKind: "room-conversion"
            },
            targetedScope: true
        });

        expect(condoConversionPolicy.overheadPercent).toBeGreaterThan(18);
        expect(condoConversionPolicy.reservePercent).toBeGreaterThan(9);
        expect(condoConversionPolicy.laborInefficiencyMultiplier).toBeGreaterThan(1.2);
    });

    it("adds support materials from structured submission change records", () => {
        const items = buildSubmissionSupportMaterialLineItems({
            roomKind: "bathroom",
            scopedElements: ["Douche", "Robinetterie"],
            submissionAnalysis: {
                changeRecords: [
                    {
                        element: "Douche",
                        changeType: "replaced",
                        quantitySignal: {
                            low: 30,
                            high: 54,
                            unitLabel: "sqft"
                        }
                    },
                    {
                        element: "Robinetterie",
                        changeType: "replaced",
                        quantitySignal: {
                            low: 1,
                            high: 1,
                            unitLabel: "count"
                        }
                    }
                ]
            },
            estimateSource: {
                tileProject: {
                    showerWallAreaSqFt: 54
                }
            }
        });

        expect(items.map((item) => item.label)).toEqual(expect.arrayContaining([
            "Adhésifs et consommables céramique",
            "Membranes et étanchéité - matériaux",
            "Raccords plomberie et scellement"
        ]));
        expect(items.find((item) => item.label === "Membranes et étanchéité - matériaux")?.high).toBeGreaterThan(300);
    });

    it("uses tighter default business-frame percentages for kitchens", () => {
        const items = buildCommercialAdjustmentLineItems({
            roomKind: "kitchen",
            subtotalRange: {
                low: 12500,
                high: 12500
            }
        });

        expect(items.find((item) => item.label === "Frais généraux d'entreprise")?.low).toBe(875);
        expect(items.find((item) => item.label === "Marge bénéficiaire")?.low).toBe(625);
        expect(items.find((item) => item.label === "Réserve chantier et imprévus")?.low).toBe(125);
    });

    it("uses a slightly heavier default business frame for bathrooms", () => {
        const items = buildCommercialAdjustmentLineItems({
            roomKind: "bathroom",
            subtotalRange: {
                low: 10000,
                high: 10000
            }
        });

        expect(items.find((item) => item.label === "Frais généraux d'entreprise")?.low).toBe(800);
        expect(items.find((item) => item.label === "Marge bénéficiaire")?.low).toBe(500);
        expect(items.find((item) => item.label === "Réserve chantier et imprévus")?.low).toBe(200);
    });

    it("prioritizes the workspace backend hint without scanning every localhost port", () => {
        expect(buildApiBaseUrlProbeOrder({
            hintedBaseUrl: "http://127.0.0.1:5003",
            preferredBaseUrl: "http://127.0.0.1:5000",
            storedBaseUrl: "http://127.0.0.1:5000"
        })).toEqual([
            "http://127.0.0.1:5003"
        ]);
    });

    it("uses the edit base image for the before/after slider before any model reference photo", () => {
        expect(resolveComparisonBeforeImageUrl({
            generationResult: {
                mode: "edit",
                requestSummary: {
                    baseImage: "data:image/jpeg;base64,base-room",
                    comparisonOriginImage: "data:image/jpeg;base64,comparison-origin",
                    referenceImage: {
                        dataUrl: "data:image/jpeg;base64,model-room"
                    }
                }
            },
            editBaseImage: {
                imageUrl: "data:image/jpeg;base64,active-base-room"
            }
        })).toBe("data:image/jpeg;base64,base-room");
    });

    it("keeps the imported reference photo as the before image for inpaint and submission flows", () => {
        expect(resolveComparisonBeforeImageUrl({
            generationResult: {
                mode: "inpaint",
                requestSummary: {
                    referenceImage: {
                        dataUrl: "data:image/jpeg;base64,source-photo"
                    },
                    baseImage: "data:image/jpeg;base64,base-room"
                }
            },
            editBaseImage: {
                imageUrl: "data:image/jpeg;base64,active-base-room"
            }
        })).toBe("data:image/jpeg;base64,source-photo");
    });

    it("detects a failed bath-to-shower conversion when the result keeps both fixtures", () => {
        const visualComparison = {
            comparisons: [
                {
                    element: "Bain",
                    before: "bain alcove blanc",
                    after: "bain alcove blanc toujours visible",
                    changed: true
                },
                {
                    element: "Douche",
                    before: "absent",
                    after: "douche vitree ajoutee a droite",
                    changed: true
                }
            ]
        };
        const renovationSpec = {
            wetZonePlan: {
                strategy: "shower-replaces-bath"
            }
        };

        expect(getRoomInspirationWetZoneFailure(visualComparison, renovationSpec)).toMatchObject({
            detected: true,
            bathtubStillVisible: true,
            showerStillVisible: true,
            conflictingWetFixturesVisible: true
        });
        expect(shouldRetryRoomInspirationWetZoneConversion(visualComparison, renovationSpec)).toBe(true);
    });

    it("builds a corrective retry instruction for bath-to-shower conversions", () => {
        const visualComparison = {
            comparisons: [
                {
                    element: "Bain",
                    before: "bain alcove blanc",
                    after: "bain alcove blanc toujours visible",
                    changed: true
                },
                {
                    element: "Douche",
                    before: "absent",
                    after: "douche vitree ajoutee a droite",
                    changed: true
                }
            ]
        };
        const renovationSpec = {
            wetZonePlan: {
                strategy: "shower-replaces-bath"
            }
        };
        const retryInstruction = buildRoomInspirationWetZoneRetryInstruction(visualComparison, renovationSpec);

        expect(retryInstruction).toContain("Wet-zone conversion retry.");
        expect(retryInstruction).toContain("Convert the existing bathtub area into the shower area within the exact same wet-zone footprint.");
        expect(retryInstruction).toContain("Remove the bathtub completely.");
        expect(retryInstruction).toContain("Do not add a separate extra shower elsewhere in the room.");
    });

    it("does not force a wet-zone retry when visual comparison is unavailable", () => {
        const renovationSpec = {
            wetZonePlan: {
                strategy: "shower-replaces-bath"
            }
        };

        expect(getRoomInspirationWetZoneFailure(null, renovationSpec)).toMatchObject({
            detected: false,
            retryRecommended: false,
            score: 0
        });
        expect(shouldRetryRoomInspirationWetZoneConversion(null, renovationSpec)).toBe(false);
    });

    it("requires room dimensions before a submission estimate is treated as ready", () => {
        expect(buildSubmissionMeasurementReadiness({
            roomKind: "kitchen",
            roomDimensionState: {
                useManual: false,
                widthFeet: "",
                lengthFeet: "",
                heightFeet: ""
            },
            cabinetMeasurementState: {
                useManual: true,
                lowerLinearFeet: "9",
                upperLinearFeet: "6",
                islandEnabled: false,
                islandLinearFeet: ""
            }
        })).toMatchObject({
            hasRequiredMeasurements: false,
            hasCabinetMeasurements: true
        });
    });

    it("builds kitchen hood comparables directly from the material board when targeting is strict", () => {
        const products = buildComparableProducts({
            roomKind: "kitchen",
            selections: {
                kitchen: {},
                bathroom: {}
            },
            targetElement: "",
            materialBoard: [
                {
                    categoryName: "Hotte",
                    value: "hotte murale noire inox"
                }
            ],
            strictTargeting: true
        });

        expect(products.some((product) => product.targetElement === "Hotte")).toBe(true);
        expect(products.find((product) => product.targetElement === "Hotte")?.detectedSelection).toContain("murale");
        expect(products.find((product) => product.targetElement === "Hotte")?.linkedMaterialCategory).toBe("Hotte");
    });

    it("carries bathroom vanity board descriptors into comparable signals", () => {
        const products = buildComparableProducts({
            roomKind: "bathroom",
            selections: {
                kitchen: {},
                bathroom: {}
            },
            targetElement: "",
            materialBoard: [
                {
                    categoryName: "Meuble lavabo",
                    value: "vanité flottante chêne clair"
                },
                {
                    categoryName: "Type de lavabo",
                    value: "vasque blanche mate"
                }
            ],
            strictTargeting: true
        });

        expect(products.some((product) => product.targetElement === "Meuble lavabo")).toBe(true);
        expect(products.find((product) => product.targetElement === "Meuble lavabo")?.detectedSelection).toContain("flottante");
        expect(products.find((product) => product.targetElement === "Meuble lavabo")?.linkedMaterialCategory).toBe("Meuble lavabo");
    });

    it("anchors comparable products to estimate material ranges when available", () => {
        const products = buildComparableProducts({
            roomKind: "kitchen",
            selections: {
                kitchen: {
                    Robinetterie: "laiton brossé"
                },
                bathroom: {}
            },
            targetElement: "Robinetterie",
            displayedEstimate: {
                materialItems: [
                    {
                        label: "Robinetterie",
                        low: 240,
                        high: 420,
                        note: "ensemble robinetterie cuisine"
                    }
                ]
            }
        });

        expect(products.find((product) => product.targetElement === "Robinetterie")?.estimateMaterialLineLabel).toBe("Robinetterie");
        expect(products.find((product) => product.targetElement === "Robinetterie")?.suggestedMaterialPriceRange).toMatchObject({
            low: 240,
            high: 360
        });
    });

    it("marks submission measurement readiness complete once room dimensions are provided", () => {
        expect(buildSubmissionMeasurementReadiness({
            roomKind: "bathroom",
            roomDimensionState: {
                useManual: true,
                widthFeet: "5",
                lengthFeet: "8",
                heightFeet: "8"
            },
            tileMeasurementState: {
                useManual: true,
                wallAreaSqFt: "72",
                showerWallAreaSqFt: "34",
                floorAreaSqFt: "40"
            }
        })).toMatchObject({
            hasRequiredMeasurements: true,
            hasDetailedMeasurements: true,
            hasTileMeasurements: true
        });
    });

    it("accepts inferred plan metrics as the required submission measurement baseline", () => {
        expect(buildSubmissionMeasurementReadiness({
            roomKind: "kitchen",
            roomMetrics: {
                widthFeet: 10,
                depthFeet: 8,
                areaSqFt: 80,
                wallLinearFeet: 36,
                wallCount: 4,
                closedRoom: true,
                plannerCompletenessScore: 72
            },
            roomDimensionState: {
                useManual: false,
                widthFeet: "",
                lengthFeet: "",
                heightFeet: ""
            }
        })).toMatchObject({
            hasRequiredMeasurements: true,
            hasRoomDimensions: false,
            hasPlannerAnchoredVolume: true,
            hasInferredRoomEnvelope: true,
            measurementBaselineSource: "plan"
        });
    });

    it("rejects empty planner metrics as a grounded submission baseline", () => {
        expect(buildSubmissionMeasurementReadiness({
            roomKind: "kitchen",
            hasPlannerAnchoredVolume: true,
            roomMetrics: {
                widthFeet: 0,
                depthFeet: 0,
                areaSqFt: 0,
                wallLinearFeet: 0,
                wallCount: 0,
                closedRoom: false,
                plannerCompletenessScore: 10
            },
            roomDimensionState: {
                useManual: false,
                widthFeet: "",
                lengthFeet: "",
                heightFeet: ""
            }
        })).toMatchObject({
            hasRequiredMeasurements: false,
            hasPlannerAnchoredVolume: false,
            measurementBaselineSource: "pending"
        });
    });

    it("accepts a planner-anchored room volume as the required measurement baseline", () => {
        expect(buildSubmissionMeasurementReadiness({
            roomKind: "kitchen",
            hasPlannerAnchoredVolume: true,
            roomDimensionState: {
                useManual: false,
                widthFeet: "",
                lengthFeet: "",
                heightFeet: ""
            }
        })).toMatchObject({
            hasRequiredMeasurements: true,
            hasRoomDimensions: false,
            hasPlannerAnchoredVolume: true,
            hasDetailedMeasurements: false
        });
    });

    it("prefers detected bathroom classification over a stale kitchen snapshot room kind", () => {
        expect(resolveWorkspaceRoomKindFromImageEntry({
            roomKind: "kitchen",
            requestSummary: {
                detectedRoomTypes: {
                    after: "salle de bain"
                }
            },
            materialBoard: [
                {
                    categoryName: "Douche",
                    value: "verre clair"
                },
                {
                    categoryName: "Meuble lavabo",
                    value: "vanité noyer"
                }
            ]
        }, "kitchen")).toBe("bathroom");
    });

    it("distributes the recommended client target across pre-submission rows within their suggested ranges", () => {
        const pricingDraft = buildContractorPricingDraft({
            roomKind: "kitchen",
            estimate: {
                categoryBudgetItems: [
                    { label: "Protections", note: "Protections chantier", low: 150, high: 250 },
                    { label: "Finitions - matériaux surfaces", note: "Comptoir et plancher", low: 900, high: 1400 },
                    { label: "Cadre entreprise", note: "Frais et marge", low: 250, high: 450 }
                ]
            },
            clientBudgetScenario: {
                low: 1300,
                high: 1700,
                mid: 1500,
                target: 1500,
                optimizationRange: { low: 1300, high: 1500 },
                note: "Budget conseillé"
            },
            pricingDraftState: {
                overridesByKey: {}
            }
        });

        expect(pricingDraft.exactTotal).toBe(1500);
        expect(pricingDraft.hasManualOverrides).toBe(false);
        expect(pricingDraft.rows.every((item) => item.exactAmount >= item.low && item.exactAmount <= item.high)).toBe(true);
    });

    it("switches the client scenario to an exact amount once the contractor overrides a line item", () => {
        const baseDraft = buildContractorPricingDraft({
            roomKind: "bathroom",
            estimate: {
                categoryBudgetItems: [
                    { label: "Protections", note: "Protections chantier", low: 120, high: 200 },
                    { label: "Plomberie - matériaux sanitaires", note: "Appareils sanitaires", low: 800, high: 1200 }
                ]
            },
            clientBudgetScenario: {
                low: 1000,
                high: 1300,
                mid: 1140,
                target: 1080,
                optimizationRange: { low: 1000, high: 1080 },
                note: "Budget conseillé"
            },
            pricingDraftState: {
                overridesByKey: {}
            }
        });

        const overriddenDraft = buildContractorPricingDraft({
            roomKind: "bathroom",
            estimate: {
                categoryBudgetItems: [
                    { label: "Protections", note: "Protections chantier", low: 120, high: 200 },
                    { label: "Plomberie - matériaux sanitaires", note: "Appareils sanitaires", low: 800, high: 1200 }
                ]
            },
            clientBudgetScenario: {
                low: 1000,
                high: 1300,
                mid: 1140,
                target: 1080,
                optimizationRange: { low: 1000, high: 1080 },
                note: "Budget conseillé"
            },
            pricingDraftState: {
                overridesByKey: {
                    [baseDraft.rows[0].itemKey]: "275"
                },
                estimateSignature: baseDraft.estimateSignature
            }
        });

        expect(overriddenDraft.rows[0].exactAmount).toBe(275);
        expect(overriddenDraft.hasManualOverrides).toBe(true);
        expect(overriddenDraft.preciseClientBudgetScenario.isPrecise).toBe(true);
        expect(overriddenDraft.preciseClientBudgetScenario.target).toBe(overriddenDraft.exactTotal);
        expect(overriddenDraft.preciseClientBudgetScenario.low).toBe(overriddenDraft.exactTotal);
        expect(overriddenDraft.preciseClientBudgetScenario.confirmedByContractor).toBe(false);
    });

    it("ignores persisted contractor overrides when they belong to an older estimate signature", () => {
        const pricingDraft = buildContractorPricingDraft({
            roomKind: "bathroom",
            estimate: {
                categoryBudgetItems: [
                    { label: "Protections", note: "Protections chantier", low: 120, high: 200 },
                    { label: "Plomberie - matériaux sanitaires", note: "Appareils sanitaires", low: 800, high: 1200 }
                ]
            },
            clientBudgetScenario: {
                low: 1000,
                high: 1300,
                mid: 1140,
                target: 1080,
                optimizationRange: { low: 1000, high: 1080 },
                note: "Budget conseillé"
            },
            pricingDraftState: {
                overridesByKey: {
                    "plomberie - main-d'oeuvre-5": "350350"
                },
                isConfirmed: false,
                estimateSignature: "legacy-signature"
            }
        });

        expect(pricingDraft.hasStaleOverrides).toBe(true);
        expect(pricingDraft.hasManualOverrides).toBe(false);
        expect(pricingDraft.exactTotal).toBe(1080);
    });

    it("keeps the recommended client budget tighter when merchant evidence exists", () => {
        const scenario = buildClientBudgetScenario({
            optimizedEstimate: {
                clientFacingRange: { low: 20664, high: 24847 },
                clientFacingMid: 22756,
                merchantSignalsApplied: [{ lineItemLabel: "Plomberie" }]
            },
            fullEstimate: {
                clientFacingRange: { low: 20664, high: 24847 }
            }
        });

        expect(scenario.low).toBe(20664);
        expect(scenario.high).toBeLessThanOrEqual(23970);
        expect(scenario.high - scenario.low).toBeLessThan(3500);
    });

    it("tightens suggested category ranges used in the pre-submission table", () => {
        const tightenedRange = tightenSubmissionCategoryBudgetRange("Plomberie - matériaux sanitaires", {
            low: 5000,
            high: 7200
        });

        expect(tightenedRange.low).toBe(5000);
        expect(tightenedRange.high).toBeLessThanOrEqual(5900);
    });
});