import { describe, expect, it } from "vitest";

import {
    buildEstimatePhotoCoverageAssessment,
    buildEstimatePhotoQualityAssessment,
    buildGenerationQualityAssessment
} from "./generationQualityPolicy.js";

describe("generationQualityPolicy", () => {
    it("accepts solid estimate source photos", () => {
        expect(buildEstimatePhotoQualityAssessment({
            meanBrightness: 148,
            variance: 610,
            nearWhiteRatio: 0.08,
            darkPixelRatio: 0.14,
            edgeContrast: 31,
            shortestEdge: 1180,
            reason: "ok",
            language: "fr"
        })).toMatchObject({
            recommendedAction: "accept",
            label: "Preuve solide"
        });
    });

    it("flags blurry or low-detail estimate photos for manual confirmation", () => {
        expect(buildEstimatePhotoQualityAssessment({
            meanBrightness: 132,
            variance: 260,
            nearWhiteRatio: 0.09,
            darkPixelRatio: 0.18,
            edgeContrast: 16,
            shortestEdge: 920,
            reason: "low-detail",
            language: "en"
        })).toMatchObject({
            recommendedAction: "review",
            label: "Needs confirmation",
            nextActionLabel: "Add a sharper angle"
        });
    });

    it("recommends retaking underexposed estimate photos", () => {
        expect(buildEstimatePhotoQualityAssessment({
            meanBrightness: 58,
            variance: 210,
            nearWhiteRatio: 0.02,
            darkPixelRatio: 0.67,
            edgeContrast: 14,
            shortestEdge: 960,
            reason: "too-dark",
            language: "fr"
        })).toMatchObject({
            recommendedAction: "retake",
            label: "À reprendre",
            nextActionLabel: "Reprendre une photo plus éclairée"
        });
    });

    it("flags single-angle bathroom coverage as incomplete", () => {
        expect(buildEstimatePhotoCoverageAssessment({
            roomKind: "bathroom",
            photos: [{
                dataUrl: "data:image/png;base64,abc",
                estimatePhotoQualityAssessment: { recommendedAction: "accept" }
            }],
            language: "fr"
        })).toMatchObject({
            recommendedAction: "add-angle",
            label: "Angle unique",
            nextActionLabel: "Ajouter un angle opposé montrant douche ou bain, vanité et plancher."
        });
    });

    it("accepts multi-angle kitchen coverage when enough usable photos are present", () => {
        expect(buildEstimatePhotoCoverageAssessment({
            roomKind: "kitchen",
            photos: [
                { dataUrl: "data:image/png;base64,a", estimatePhotoQualityAssessment: { recommendedAction: "accept" } },
                { dataUrl: "data:image/png;base64,b", estimatePhotoQualityAssessment: { recommendedAction: "review" } },
                { dataUrl: "data:image/png;base64,c", estimatePhotoQualityAssessment: { recommendedAction: "accept" } }
            ],
            language: "en"
        })).toMatchObject({
            recommendedAction: "accept",
            label: "Multi-angle coverage"
        });
    });

    it("recommends keeping strong renders", () => {
        expect(buildGenerationQualityAssessment({
            meanBrightness: 176,
            variance: 520,
            nearWhiteRatio: 0.08,
            lowSaturationRatio: 0.34,
            reason: "ok",
            language: "en"
        })).toMatchObject({
            recommendedAction: "accept",
            label: "Strong",
            summary: "The render looks stable enough to keep, compare, and connect to budgeting and dossier assembly."
        });
    });

    it("recommends refinement for middling renders", () => {
        expect(buildGenerationQualityAssessment({
            meanBrightness: 226,
            variance: 265,
            nearWhiteRatio: 0.27,
            lowSaturationRatio: 0.74,
            reason: "ok",
            language: "fr"
        })).toMatchObject({
            recommendedAction: "refine",
            label: "À resserrer"
        });
    });

    it("recommends retrying washed-out renders", () => {
        expect(buildGenerationQualityAssessment({
            meanBrightness: 244,
            variance: 140,
            nearWhiteRatio: 0.81,
            lowSaturationRatio: 0.93,
            reason: "washed-out",
            language: "en"
        })).toMatchObject({
            recommendedAction: "retry",
            label: "Retry recommended"
        });
    });
});
