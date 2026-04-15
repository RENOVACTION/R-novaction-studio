import { describe, expect, it } from "vitest";

import {
    shouldRefreshGeneratedMaterialBoardAnalysis,
    shouldRunAutomaticPostGenerationAnalysis
} from "./analysisProviderPolicy.js";

describe("analysisProviderPolicy", () => {
    it("skips automatic post-generation analysis for edit and inpaint flows", () => {
        expect(shouldRunAutomaticPostGenerationAnalysis("edit")).toBe(false);
        expect(shouldRunAutomaticPostGenerationAnalysis("inpaint")).toBe(false);
        expect(shouldRunAutomaticPostGenerationAnalysis("rich")).toBe(true);
    });

    it("refreshes when the material board is missing", () => {
        expect(shouldRefreshGeneratedMaterialBoardAnalysis({
            preferredVisionProvider: "gemini",
            materialBoard: []
        })).toBe(true);
    });

    it("refreshes when strict provider routing detects a provider mismatch", () => {
        expect(shouldRefreshGeneratedMaterialBoardAnalysis({
            preferredVisionProvider: "gemini",
            currentMaterialBoardProvider: "replicate",
            visionFallbacksEnabled: false,
            materialBoard: [{}],
            materialBoardValidation: { confidence: "medium" }
        })).toBe(true);
    });

    it("accepts a fallback provider when it is in the configured candidate list", () => {
        expect(shouldRefreshGeneratedMaterialBoardAnalysis({
            preferredVisionProvider: "gemini",
            currentMaterialBoardProvider: "replicate",
            visionFallbacksEnabled: true,
            visionProviderCandidates: ["gemini", "replicate"],
            materialBoard: [{}],
            materialBoardValidation: { confidence: "medium" }
        })).toBe(false);
    });

    it("refreshes when the current provider is outside the configured fallback candidates", () => {
        expect(shouldRefreshGeneratedMaterialBoardAnalysis({
            preferredVisionProvider: "gemini",
            currentMaterialBoardProvider: "openai",
            visionFallbacksEnabled: true,
            visionProviderCandidates: ["gemini", "replicate"],
            materialBoard: [{}],
            materialBoardValidation: { confidence: "medium" }
        })).toBe(true);
    });

    it("refreshes older gemini material boards that are missing validation", () => {
        expect(shouldRefreshGeneratedMaterialBoardAnalysis({
            preferredVisionProvider: "gemini",
            currentMaterialBoardProvider: "gemini",
            visionFallbacksEnabled: false,
            materialBoard: [{}],
            materialBoardValidation: null
        })).toBe(true);
    });

    it("does not refresh a fallback board only because gemini validation is missing", () => {
        expect(shouldRefreshGeneratedMaterialBoardAnalysis({
            preferredVisionProvider: "gemini",
            currentMaterialBoardProvider: "replicate",
            visionFallbacksEnabled: true,
            visionProviderCandidates: ["gemini", "replicate"],
            materialBoard: [{}],
            materialBoardValidation: null
        })).toBe(false);
    });
});