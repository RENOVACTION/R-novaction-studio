import { afterEach, describe, expect, it, vi } from "vitest";

import {
    buildGenerationDecisionSummary,
    buildGenerationRecoveryPlan,
    buildControlledConceptProfileScenarioStatus,
    buildGenerationProgressMessage,
    buildGenerationResultTypeSummary,
    formatDetectedRoomTypeLabel,
    formatVariantMeta,
    getActiveResultFootprintMedia,
    getInlineComparisonShellStyle,
    getCompactWorkspaceSourceValue,
    getControlledConceptProfileButtonLabel,
    getGenerationWorkspaceHeroCopy,
    openFilePickerById,
    pickPrimaryGenerationAssessment,
    resolveGenerationResultImageUrl,
    shouldMinimizeGenerationBoardChrome,
    shouldPrioritizeGenerationResultBoard
    ,
    shouldShowGenerationSupportGrid
} from "./components/GenerationWorkspaceSection.jsx";

describe("GenerationWorkspaceSection", () => {
    afterEach(() => {
        vi.unstubAllGlobals();
    });

    it("resets the quick import input before reopening the same file picker", () => {
        class FakeInput {
            constructor() {
                this.value = "C:\\fakepath\\source-room.png";
                this.click = vi.fn();
            }
        }

        const input = new FakeInput();

        vi.stubGlobal("HTMLInputElement", FakeInput);
        vi.stubGlobal("document", {
            getElementById: (id) => id === "quick-reference-photo-input" ? input : null
        });

        openFilePickerById("quick-reference-photo-input");

        expect(input.value).toBe("");
        expect(input.click).toHaveBeenCalledTimes(1);
    });

    it("falls back to the analyzed submission after photo when imageUrl is missing", () => {
        expect(resolveGenerationResultImageUrl({
            requestSummary: {
                submissionAfterImage: {
                    dataUrl: "data:image/jpeg;base64,after-photo"
                }
            }
        })).toBe("data:image/jpeg;base64,after-photo");
    });

    it("falls back to the reference image for standalone photo analysis results", () => {
        expect(resolveGenerationResultImageUrl({
            requestSummary: {
                referenceImage: {
                    dataUrl: "data:image/jpeg;base64,reference-photo"
                }
            }
        })).toBe("data:image/jpeg;base64,reference-photo");
    });

    it("keeps the inline comparison visible even when media dimensions are missing", () => {
        expect(getInlineComparisonShellStyle(null, {
            maxWidth: 980,
            maxHeight: 560
        })).toEqual({
            width: "100%",
            maxWidth: "980px",
            height: "min(68vh, 560px)",
            minHeight: "360px"
        });
    });

    it("preserves contained dimensions for inline comparison when media dimensions are known", () => {
        expect(getInlineComparisonShellStyle({
            width: 1600,
            height: 900
        }, {
            maxWidth: 980,
            maxHeight: 560
        })).toEqual({
            width: "980px",
            height: "551px"
        });
    });

    it("prefers the current result footprint before falling back to the edit base image", () => {
        expect(getActiveResultFootprintMedia({
            generationResult: {
                width: 1200,
                height: 1600,
                requestSummary: {
                    referenceImage: {
                        width: 900,
                        height: 1200
                    }
                }
            },
            activeEditableImage: {
                width: 1600,
                height: 900
            },
            activePhotoEditBase: {
                width: 800,
                height: 600
            },
            referencePhoto: {
                width: 700,
                height: 500
            }
        })).toEqual({
            width: 1200,
            height: 1600
        });
    });

    it("prioritizes the result board before support cards for modify flows", () => {
        expect(shouldPrioritizeGenerationResultBoard({
            isModifyMode: true,
            hasDisplayableResultBoard: true
        })).toBe(true);

        expect(shouldPrioritizeGenerationResultBoard({
            isModifyMode: false,
            hasDisplayableResultBoard: true
        })).toBe(true);

        expect(shouldPrioritizeGenerationResultBoard({
            isModifyMode: false,
            hasDisplayableResultBoard: false
        })).toBe(false);
    });

    it("hides support cards entirely for modify flows", () => {
        expect(shouldShowGenerationSupportGrid({
            isModifyMode: true,
            hasGenerationRecoveryPlan: true,
            hasGenerationDecisionSummary: true,
            hasActiveResultImage: true,
            isSubmissionResult: false
        })).toBe(false);

        expect(shouldShowGenerationSupportGrid({
            isModifyMode: false,
            hasGenerationRecoveryPlan: false,
            hasGenerationDecisionSummary: true,
            hasActiveResultImage: true,
            isSubmissionResult: false
        })).toBe(true);
    });

    it("minimizes board chrome whenever the board already has photos to show", () => {
        expect(shouldMinimizeGenerationBoardChrome({
            isModifyMode: true,
            previewItemCount: 1
        })).toBe(true);

        expect(shouldMinimizeGenerationBoardChrome({
            isModifyMode: false,
            previewItemCount: 1
        })).toBe(true);

        expect(shouldMinimizeGenerationBoardChrome({
            isModifyMode: true,
            previewItemCount: 0
        })).toBe(false);
    });

    it("formats compare variant metadata without throwing", () => {
        expect(formatVariantMeta({
            requestSummary: {
                compareVariantRank: 2,
                compareVariantProfile: "nano",
                compareVariantLabel: "Nano"
            }
        }, "14:32")).toBe("#2 - Nano - 14:32");
    });

    it("formats concept direction metadata even when there is no rank", () => {
        expect(formatVariantMeta({
            requestSummary: {
                compareVariantProfile: "balanced",
                compareVariantLabel: "Équilibrée"
            }
        }, "15:08")).toBe("Équilibrée - 15:08");
    });

    it("surfaces a clearer progress message for long flux room-transfer requests", () => {
        expect(buildGenerationProgressMessage({
            isGenerating: true,
            generationMode: "edit",
            selectedModelProfile: "flux",
            elapsedSeconds: 75,
            language: "fr"
        })).toBe("Toujours en cours côté Flux Kontext. Les retouches ancrées sur la photo source peuvent prendre jusqu'à 2 min. Temps écoulé : 1 min 15 s.");
    });

    it("keeps the nano-specific progress message available for experimental room-transfer runs", () => {
        expect(buildGenerationProgressMessage({
            isGenerating: true,
            generationMode: "inpaint",
            selectedModelProfile: "nano",
            elapsedSeconds: 45,
            language: "fr"
        })).toBe("Les retouches Nano Banana prennent souvent 30 à 120 s. Temps écoulé : 45 s.");
    });

    it("classifies whole-room results as concept renders", () => {
        expect(buildGenerationResultTypeSummary({
            result: { mode: "rich" },
            language: "fr"
        })).toMatchObject({
            title: "Rendu de concept",
            meaningLabel: "Comparer les directions"
        });
    });

    it("classifies masked retouches as localized corrections", () => {
        expect(buildGenerationResultTypeSummary({
            result: { mode: "inpaint" },
            generationExperience: {
                workflow: {
                    id: "localized-correction",
                    nextBestActionLabel: "Resserrer la zone"
                }
            },
            language: "fr"
        })).toMatchObject({
            title: "Correction localisée",
            nextStepLabel: "Resserrer la zone"
        });
    });

    it("classifies submission analysis as estimate-backed options", () => {
        expect(buildGenerationResultTypeSummary({
            result: { mode: "submission" },
            language: "en"
        })).toMatchObject({
            title: "Estimate-backed option",
            meaningLabel: "Frame the budget",
            detail: "Compares the before and after photos to frame the estimate.",
            nextStepLabel: "Open estimate prep"
        });
    });

    it("prioritizes source drift over a strong quality score when choosing the next action", () => {
        expect(pickPrimaryGenerationAssessment([
            {
                recommendedAction: "accept",
                score: 88,
                nextActionLabel: "Keep and budget"
            },
            {
                recommendedAction: "retry",
                score: 42,
                nextActionLabel: "Retry with source lock"
            }
        ])).toMatchObject({
            recommendedAction: "retry",
            nextActionLabel: "Retry with source lock"
        });
    });

    it("formats broader detected room kinds without forcing kitchen labels", () => {
        expect(formatDetectedRoomTypeLabel("basement", "fr")).toBe("sous-sol");
        expect(formatDetectedRoomTypeLabel("laundry", "en")).toBe("Laundry room");
        expect(formatDetectedRoomTypeLabel("office", "fr")).toBe("bureau");
    });

    it("summarizes the missing controlled concept-profile scenarios for the active room", () => {
        expect(buildControlledConceptProfileScenarioStatus({
            scenarioPlan: {
                roomKind: "kitchen",
                roomLabel: "Cuisine",
                coveredScenarioCount: 1,
                totalScenarioCount: 3,
                pendingScenarioEntries: [
                    { directionLabel: "Équilibrée" },
                    { directionLabel: "Premium" }
                ]
            },
            measuredRecommendation: {
                scenarioCoverage: []
            },
            language: "fr"
        })).toMatchObject({
            detail: "Cuisine : 1/3 scénarios contrôlés couverts. Manquants : Équilibrée, Premium."
        });
    });

    it("suggests switching rooms once the active scenario set is complete", () => {
        expect(buildControlledConceptProfileScenarioStatus({
            scenarioPlan: {
                roomKind: "kitchen",
                roomLabel: "Kitchen",
                coveredScenarioCount: 3,
                totalScenarioCount: 3,
                pendingScenarioEntries: []
            },
            measuredRecommendation: {
                scenarioCoverage: [
                    { covered: true, roomKind: "kitchen", roomLabel: "Kitchen" },
                    { covered: false, roomKind: "bathroom", roomLabel: "Bathroom" }
                ]
            },
            language: "en"
        })).toMatchObject({
            detail: "Kitchen is complete. Switch to bathroom to continue the curated bake-off."
        });
    });

    it("builds a specific button label for the missing controlled scenarios", () => {
        expect(getControlledConceptProfileButtonLabel({
            scenarioPlan: {
                roomLabel: "Kitchen",
                pendingScenarioEntries: [{}, {}]
            },
            language: "en"
        })).toBe("Run 2 missing kitchen scenarios");
    });

    it("builds a recovery plan that keeps retry and compare actions together after a failed edit", () => {
        expect(buildGenerationRecoveryPlan({
            generationError: "Le rendu reçu semble incomplet. L'image précédente a été conservée pour garder la planche stable.",
            generationMode: "edit",
            hasGenerationHistory: true,
            hasActiveResult: true,
            hasProductReference: true,
            language: "fr"
        })).toMatchObject({
            title: "Reprendre sans perdre la planche",
            actionIds: ["retry", "compare", "localized", "reapply-product"]
        });
    });

    it("summarizes the current shortlist and retained result", () => {
        expect(buildGenerationDecisionSummary({
            decisionState: {
                selectedSnapshotId: "https://example.com/result-a.png",
                shortlistedSnapshotIds: [
                    "https://example.com/result-a.png",
                    "https://example.com/result-b.png"
                ],
                notesByEntryKey: {
                    "https://example.com/result-a.png": "Best shell fidelity"
                }
            },
            generationResult: {
                imageUrl: "https://example.com/result-a.png"
            },
            generationHistory: [
                { imageUrl: "https://example.com/result-b.png" }
            ],
            language: "en"
        })).toMatchObject({
            shortlistCount: 2,
            currentEntryIsSelected: true,
            currentEntryIsShortlisted: true,
            statusLabel: "Retained"
        });
    });

    it("summarizes the submission source chip as a visual pair when both estimate photos are loaded", () => {
        expect(getCompactWorkspaceSourceValue({
            referencePhotoName: "cuisine-actuelle.jpg",
            submissionAfterPhotoName: "concept-retenu.png",
            generationMode: "submission",
            submissionAnalysisMode: "inspiration-estimate",
            language: "fr"
        })).toBe("Source + modèle");
    });

    it("surfaces a pair-needed summary when submission mode has no loaded photos", () => {
        expect(getCompactWorkspaceSourceValue({
            referencePhotoName: "",
            submissionAfterPhotoName: "",
            generationMode: "submission",
            submissionAnalysisMode: "before-after",
            language: "en"
        })).toBe("Pair needed");
    });

    it("builds a submission hero that asks for the missing model photo", () => {
        expect(getGenerationWorkspaceHeroCopy({
            generationMode: "submission",
            hasLaunchInputsReady: false,
            hasReferencePhoto: true,
            hasComparisonPhoto: false,
            hasSubmissionVolumeReady: false,
            hasRoomInspirationTransfer: false,
            isSubmissionInspirationEstimate: true,
            language: "en"
        })).toMatchObject({
            title: "Add the model photo"
        });
    });

    it("builds a concept hero that reflects a ready concept trio", () => {
        expect(getGenerationWorkspaceHeroCopy({
            generationMode: "rich",
            hasLaunchInputsReady: true,
            hasReferencePhoto: false,
            hasComparisonPhoto: false,
            hasSubmissionVolumeReady: false,
            hasRoomInspirationTransfer: false,
            isSubmissionInspirationEstimate: false,
            language: "fr"
        })).toMatchObject({
            title: "Prêt à générer des directions"
        });
    });
});