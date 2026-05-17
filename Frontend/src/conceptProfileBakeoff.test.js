import { describe, expect, it } from "vitest";

import {
    buildConceptProfileBakeoffEntry,
    rankConceptProfileBakeoffEntries,
    summarizeConceptProfileBakeoffHistory
} from "./conceptProfileBakeoff.js";

describe("conceptProfileBakeoff", () => {
    it("normalizes latency and assessment scores into a comparable bake-off entry", () => {
        expect(buildConceptProfileBakeoffEntry({
            profileId: "flux",
            profileLabel: "Flux",
            modelIdentifier: "black-forest-labs/flux-kontext-pro",
            provider: "replicate",
            imageSize: "3840x2160",
            latencyMs: 18420,
            qualityAssessment: {
                recommendedAction: "accept",
                score: 86,
                label: "Accept"
            },
            driftAssessment: {
                recommendedAction: "refine",
                score: 68,
                label: "Needs refinement"
            }
        })).toMatchObject({
            profileId: "flux",
            profileLabel: "Flux",
            modelIdentifier: "black-forest-labs/flux-kontext-pro",
            provider: "replicate",
            latencyMs: 18420,
            latencyLabel: "18 s",
            estimatedCostLabel: "~US$0.315",
            qualityScore: 86,
            sourceLockScore: 68,
            overallScore: 78,
            rank: 0
        });
    });

    it("prefers backend billing estimates when they are present on the variant result", () => {
        expect(buildConceptProfileBakeoffEntry({
            profileId: "flux",
            profileLabel: "Flux",
            modelIdentifier: "black-forest-labs/flux-kontext-pro",
            provider: "replicate",
            imageSize: "3840x2160",
            latencyMs: 18420,
            billingEstimate: {
                provider: "replicate",
                providerLabel: "Replicate",
                estimatedCostUsd: 0.187,
                estimatedCostLabel: "~US$0.187",
                source: "server-rate-card"
            },
            qualityAssessment: {
                recommendedAction: "accept",
                score: 86,
                label: "Accept"
            },
            driftAssessment: {
                recommendedAction: "refine",
                score: 68,
                label: "Needs refinement"
            }
        })).toMatchObject({
            provider: "replicate",
            estimatedCostUsd: 0.187,
            estimatedCostLabel: "~US$0.187",
            billingSource: "server-rate-card"
        });
    });

    it("ranks source-lock discipline ahead of raw polish when sorting concept engines", () => {
        const rankedEntries = rankConceptProfileBakeoffEntries([
            buildConceptProfileBakeoffEntry({
                profileId: "seedream",
                profileLabel: "Seedream",
                latencyMs: 12000,
                qualityAssessment: {
                    recommendedAction: "accept",
                    score: 92
                },
                driftAssessment: {
                    recommendedAction: "refine",
                    score: 58
                }
            }),
            buildConceptProfileBakeoffEntry({
                profileId: "flux",
                profileLabel: "Flux",
                latencyMs: 19000,
                qualityAssessment: {
                    recommendedAction: "accept",
                    score: 81
                },
                driftAssessment: {
                    recommendedAction: "accept",
                    score: 88
                }
            }),
            buildConceptProfileBakeoffEntry({
                profileId: "nano",
                profileLabel: "Nano",
                latencyMs: 9500,
                qualityAssessment: {
                    recommendedAction: "refine",
                    score: 74
                },
                driftAssessment: {
                    recommendedAction: "accept",
                    score: 90
                }
            })
        ], "flux");

        expect(rankedEntries.map((entry) => entry.profileId)).toEqual([
            "nano",
            "flux",
            "seedream"
        ]);
        expect(rankedEntries[0]).toMatchObject({
            rank: 1,
            profileId: "nano"
        });
    });

    it("aggregates unique comparison groups and recommends a stable measured default", () => {
        const summary = summarizeConceptProfileBakeoffHistory([
            {
                imageUrl: "comparison-1-a",
                requestSummary: {
                    compareVariantType: "concept-profile",
                    compareVariantGroupId: "comparison-1",
                    compareVariantProfiles: [
                        { profileId: "seedream", profileLabel: "Seedream", rank: 1, overallScore: 88, sourceLockScore: 90, qualityScore: 84, latencyMs: 16000 },
                        { profileId: "flux", profileLabel: "Flux", rank: 2, overallScore: 79, sourceLockScore: 84, qualityScore: 76, latencyMs: 21000 },
                        { profileId: "nano", profileLabel: "Nano", rank: 3, overallScore: 72, sourceLockScore: 78, qualityScore: 68, latencyMs: 12000 }
                    ]
                }
            },
            {
                imageUrl: "comparison-1-b",
                requestSummary: {
                    compareVariantType: "concept-profile",
                    compareVariantGroupId: "comparison-1",
                    compareVariantProfiles: [
                        { profileId: "seedream", profileLabel: "Seedream", rank: 1, overallScore: 88, sourceLockScore: 90, qualityScore: 84, latencyMs: 16000 },
                        { profileId: "flux", profileLabel: "Flux", rank: 2, overallScore: 79, sourceLockScore: 84, qualityScore: 76, latencyMs: 21000 },
                        { profileId: "nano", profileLabel: "Nano", rank: 3, overallScore: 72, sourceLockScore: 78, qualityScore: 68, latencyMs: 12000 }
                    ]
                }
            },
            {
                imageUrl: "comparison-2",
                requestSummary: {
                    compareVariantType: "concept-profile",
                    compareVariantGroupId: "comparison-2",
                    compareVariantProfiles: [
                        { profileId: "seedream", profileLabel: "Seedream", rank: 1, overallScore: 86, sourceLockScore: 88, qualityScore: 82, latencyMs: 15000 },
                        { profileId: "flux", profileLabel: "Flux", rank: 2, overallScore: 81, sourceLockScore: 82, qualityScore: 80, latencyMs: 19000 },
                        { profileId: "nano", profileLabel: "Nano", rank: 3, overallScore: 69, sourceLockScore: 76, qualityScore: 66, latencyMs: 11000 }
                    ]
                }
            },
            {
                imageUrl: "comparison-3",
                requestSummary: {
                    compareVariantType: "concept-profile",
                    compareVariantGroupId: "comparison-3",
                    compareVariantProfiles: [
                        { profileId: "seedream", profileLabel: "Seedream", rank: 1, overallScore: 90, sourceLockScore: 91, qualityScore: 86, latencyMs: 17000 },
                        { profileId: "flux", profileLabel: "Flux", rank: 2, overallScore: 82, sourceLockScore: 85, qualityScore: 78, latencyMs: 22000 },
                        { profileId: "nano", profileLabel: "Nano", rank: 3, overallScore: 71, sourceLockScore: 79, qualityScore: 67, latencyMs: 13000 }
                    ]
                }
            }
        ], {
            preferredProfile: "flux",
            minimumGroupCount: 3,
            minimumScoreMargin: 4
        });

        expect(summary).toMatchObject({
            comparisonGroupCount: 3,
            stableRecommendation: true,
            recommendedProfileId: "seedream",
            recommendedProfileLabel: "Seedream"
        });
        expect(summary.profileSummaries[0]).toMatchObject({
            rank: 1,
            profileId: "seedream",
            comparisonCount: 3,
            winCount: 3
        });
    });

    it("keeps building history until enough comparison groups exist", () => {
        const summary = summarizeConceptProfileBakeoffHistory([
            {
                imageUrl: "comparison-a",
                requestSummary: {
                    compareVariantType: "concept-profile",
                    compareVariantGroupId: "comparison-a",
                    compareVariantProfiles: [
                        { profileId: "flux", profileLabel: "Flux", rank: 1, overallScore: 84, sourceLockScore: 86, qualityScore: 82, latencyMs: 20000 },
                        { profileId: "seedream", profileLabel: "Seedream", rank: 2, overallScore: 82, sourceLockScore: 84, qualityScore: 80, latencyMs: 17000 }
                    ]
                }
            },
            {
                imageUrl: "comparison-b",
                requestSummary: {
                    compareVariantType: "concept-profile",
                    compareVariantGroupId: "comparison-b",
                    compareVariantProfiles: [
                        { profileId: "seedream", profileLabel: "Seedream", rank: 1, overallScore: 87, sourceLockScore: 90, qualityScore: 82, latencyMs: 16000 },
                        { profileId: "flux", profileLabel: "Flux", rank: 2, overallScore: 83, sourceLockScore: 85, qualityScore: 79, latencyMs: 21000 }
                    ]
                }
            }
        ], {
            minimumGroupCount: 3,
            minimumScoreMargin: 4
        });

        expect(summary).toMatchObject({
            comparisonGroupCount: 2,
            stableRecommendation: false,
            recommendedProfileId: ""
        });
    });

    it("keeps the leader provisional until enough controlled scenarios are covered", () => {
        const summary = summarizeConceptProfileBakeoffHistory([
            {
                imageUrl: "kitchen-balanced-a",
                requestSummary: {
                    roomKind: "kitchen",
                    conceptDirection: "balanced",
                    compareVariantType: "concept-profile",
                    compareVariantGroupId: "kitchen-balanced-a",
                    compareVariantProfiles: [
                        { profileId: "seedream", profileLabel: "Seedream", rank: 1, overallScore: 87, sourceLockScore: 90, qualityScore: 82, latencyMs: 16000 },
                        { profileId: "flux", profileLabel: "Flux", rank: 2, overallScore: 80, sourceLockScore: 84, qualityScore: 77, latencyMs: 21000 }
                    ]
                }
            },
            {
                imageUrl: "bathroom-balanced-a",
                requestSummary: {
                    roomKind: "bathroom",
                    conceptDirection: "balanced",
                    compareVariantType: "concept-profile",
                    compareVariantGroupId: "bathroom-balanced-a",
                    compareVariantProfiles: [
                        { profileId: "seedream", profileLabel: "Seedream", rank: 1, overallScore: 88, sourceLockScore: 91, qualityScore: 84, latencyMs: 15000 },
                        { profileId: "flux", profileLabel: "Flux", rank: 2, overallScore: 81, sourceLockScore: 85, qualityScore: 78, latencyMs: 20500 }
                    ]
                }
            },
            {
                imageUrl: "kitchen-premium-a",
                requestSummary: {
                    roomKind: "kitchen",
                    conceptDirection: "premium",
                    compareVariantType: "concept-profile",
                    compareVariantGroupId: "kitchen-premium-a",
                    compareVariantProfiles: [
                        { profileId: "seedream", profileLabel: "Seedream", rank: 1, overallScore: 89, sourceLockScore: 92, qualityScore: 85, latencyMs: 17000 },
                        { profileId: "flux", profileLabel: "Flux", rank: 2, overallScore: 82, sourceLockScore: 86, qualityScore: 79, latencyMs: 22000 }
                    ]
                }
            }
        ], {
            minimumGroupCount: 3,
            minimumScoreMargin: 4,
            minimumScenarioCount: 4,
            language: "fr"
        });

        expect(summary).toMatchObject({
            comparisonGroupCount: 3,
            coveredScenarioCount: 3,
            totalScenarioCount: 24,
            scenarioCoverageReady: false,
            stableRecommendation: false,
            leadingProfileId: "seedream",
            recommendedProfileId: ""
        });
    });

    it("locks the measured default once enough controlled scenarios are covered", () => {
        const summary = summarizeConceptProfileBakeoffHistory([
            {
                imageUrl: "kitchen-budget-a",
                requestSummary: {
                    roomKind: "kitchen",
                    conceptDirection: "budget-friendly",
                    compareVariantType: "concept-profile",
                    compareVariantGroupId: "kitchen-budget-a",
                    compareVariantProfiles: [
                        { profileId: "seedream", profileLabel: "Seedream", rank: 1, overallScore: 86, sourceLockScore: 88, qualityScore: 82, latencyMs: 16000 },
                        { profileId: "flux", profileLabel: "Flux", rank: 2, overallScore: 80, sourceLockScore: 84, qualityScore: 77, latencyMs: 21000 }
                    ]
                }
            },
            {
                imageUrl: "kitchen-balanced-a",
                requestSummary: {
                    roomKind: "kitchen",
                    conceptDirection: "balanced",
                    compareVariantType: "concept-profile",
                    compareVariantGroupId: "kitchen-balanced-a",
                    compareVariantProfiles: [
                        { profileId: "seedream", profileLabel: "Seedream", rank: 1, overallScore: 87, sourceLockScore: 90, qualityScore: 82, latencyMs: 16000 },
                        { profileId: "flux", profileLabel: "Flux", rank: 2, overallScore: 80, sourceLockScore: 84, qualityScore: 77, latencyMs: 21000 }
                    ]
                }
            },
            {
                imageUrl: "bathroom-balanced-a",
                requestSummary: {
                    roomKind: "bathroom",
                    conceptDirection: "balanced",
                    compareVariantType: "concept-profile",
                    compareVariantGroupId: "bathroom-balanced-a",
                    compareVariantProfiles: [
                        { profileId: "seedream", profileLabel: "Seedream", rank: 1, overallScore: 88, sourceLockScore: 91, qualityScore: 84, latencyMs: 15000 },
                        { profileId: "flux", profileLabel: "Flux", rank: 2, overallScore: 81, sourceLockScore: 85, qualityScore: 78, latencyMs: 20500 }
                    ]
                }
            },
            {
                imageUrl: "kitchen-premium-a",
                requestSummary: {
                    roomKind: "kitchen",
                    conceptDirection: "premium",
                    compareVariantType: "concept-profile",
                    compareVariantGroupId: "kitchen-premium-a",
                    compareVariantProfiles: [
                        { profileId: "seedream", profileLabel: "Seedream", rank: 1, overallScore: 89, sourceLockScore: 92, qualityScore: 85, latencyMs: 17000 },
                        { profileId: "flux", profileLabel: "Flux", rank: 2, overallScore: 82, sourceLockScore: 86, qualityScore: 79, latencyMs: 22000 }
                    ]
                }
            }
        ], {
            minimumGroupCount: 3,
            minimumScoreMargin: 4,
            minimumScenarioCount: 4,
            language: "fr"
        });

        expect(summary).toMatchObject({
            comparisonGroupCount: 4,
            coveredScenarioCount: 4,
            totalScenarioCount: 24,
            scenarioCoverageReady: true,
            stableRecommendation: true,
            recommendedProfileId: "seedream"
        });
    });

    it("tracks provider mix and estimated spend across measured bake-off history", () => {
        const summary = summarizeConceptProfileBakeoffHistory([
            {
                imageUrl: "kitchen-budget-a",
                requestSummary: {
                    roomKind: "kitchen",
                    conceptDirection: "budget-friendly",
                    compareVariantType: "concept-profile",
                    compareVariantGroupId: "kitchen-budget-a",
                    compareVariantProfiles: [
                        {
                            profileId: "seedream",
                            profileLabel: "Seedream",
                            provider: "replicate",
                            providerLabel: "Replicate",
                            rank: 1,
                            overallScore: 86,
                            sourceLockScore: 88,
                            qualityScore: 82,
                            latencyMs: 16000,
                            estimatedCostUsd: 0.232,
                            estimatedCostLabel: "~US$0.232"
                        },
                        {
                            profileId: "flux",
                            profileLabel: "Flux",
                            provider: "replicate",
                            providerLabel: "Replicate",
                            rank: 2,
                            overallScore: 80,
                            sourceLockScore: 84,
                            qualityScore: 77,
                            latencyMs: 21000,
                            estimatedCostUsd: 0.315,
                            estimatedCostLabel: "~US$0.315"
                        }
                    ]
                }
            }
        ], {
            minimumGroupCount: 3,
            minimumScenarioCount: 4
        });

        expect(summary.providerLabels).toEqual(["Replicate"]);
        expect(summary.totalEstimatedCostLabel).toBe("~US$0.547");
        expect(summary.leadingProfileAverageEstimatedCostLabel).toBe("~US$0.232");
    });
});