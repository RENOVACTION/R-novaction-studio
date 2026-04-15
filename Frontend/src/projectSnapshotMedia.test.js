import { afterEach, describe, expect, it, vi } from "vitest";

import { optimizeImageTransportForRequest, stripRedundantProjectSnapshotImages } from "./projectSnapshotMedia.js";

describe("projectSnapshotMedia", () => {
    afterEach(() => {
        vi.restoreAllMocks();
    });

    it("strips duplicate embedded reference images from saved generation metadata", () => {
        const referenceDataUrl = "data:image/jpeg;base64,reference-photo";
        const snapshot = {
            referencePhoto: {
                name: "reference.jpg",
                dataUrl: referenceDataUrl,
                width: 1200,
                height: 800,
                orientationLabel: "paysage"
            },
            generationResult: {
                imageUrl: "https://example.com/generated.jpg",
                image: "https://example.com/generated.jpg",
                requestSummary: {
                    referenceImage: {
                        name: "reference.jpg",
                        dataUrl: referenceDataUrl
                    },
                    comparisonOriginImage: referenceDataUrl
                }
            },
            generationHistory: [
                {
                    isReferenceImport: true,
                    imageUrl: referenceDataUrl,
                    image: referenceDataUrl,
                    requestSummary: {
                        referenceImage: {
                            name: "reference.jpg",
                            dataUrl: referenceDataUrl
                        },
                        comparisonOriginImage: referenceDataUrl
                    }
                }
            ]
        };

        const sanitized = stripRedundantProjectSnapshotImages(snapshot);

        expect(sanitized.generationResult.image).toBeUndefined();
        expect(sanitized.generationResult.requestSummary.referenceImage.dataUrl).toBeUndefined();
        expect(sanitized.generationResult.requestSummary.comparisonOriginImage).toBeUndefined();
        expect(sanitized.generationHistory[0].image).toBeUndefined();
        expect(sanitized.generationHistory[0].imageUrl).toBe(referenceDataUrl);
        expect(sanitized.generationHistory[0].requestSummary.referenceImage.dataUrl).toBeUndefined();
    });

    it("keeps inline reference data when an analysis result has no imageUrl fallback", () => {
        const referenceDataUrl = "data:image/jpeg;base64,reference-photo";
        const snapshot = {
            referencePhoto: {
                dataUrl: referenceDataUrl
            },
            generationResult: {
                requestSummary: {
                    referenceImage: {
                        dataUrl: referenceDataUrl
                    }
                }
            }
        };

        const sanitized = stripRedundantProjectSnapshotImages(snapshot);

        expect(sanitized.generationResult.requestSummary.referenceImage.dataUrl).toBe(referenceDataUrl);
    });

    it("strips duplicate submission comparison data when the saved target is the room inspiration image", () => {
        const referenceDataUrl = "data:image/jpeg;base64,before-photo";
        const inspirationDataUrl = "data:image/jpeg;base64,model-photo";
        const snapshot = {
            referencePhoto: {
                dataUrl: referenceDataUrl
            },
            roomInspirationImage: {
                dataUrl: inspirationDataUrl
            },
            generationResult: {
                requestSummary: {
                    submissionAfterImage: {
                        dataUrl: inspirationDataUrl
                    },
                    comparisonOriginImage: inspirationDataUrl
                }
            }
        };

        const sanitized = stripRedundantProjectSnapshotImages(snapshot);

        expect(sanitized.generationResult.requestSummary.submissionAfterImage.dataUrl).toBeUndefined();
        expect(sanitized.generationResult.requestSummary.comparisonOriginImage).toBeUndefined();
    });

    it("removes redundant inline image fields from request payloads even when no resize is needed", async () => {
        const dataUrl = "data:image/jpeg;base64,transport-photo";
        const optimized = await optimizeImageTransportForRequest({
            name: "Dernier rendu",
            dataUrl,
            imageUrl: dataUrl,
            image: dataUrl,
            width: 1280,
            height: 960
        }, {
            maxDimension: 1600,
            minBytesToOptimize: Number.MAX_SAFE_INTEGER,
            mimeType: "image/jpeg",
            quality: 0.82
        });

        expect(optimized.dataUrl).toBe(dataUrl);
        expect(optimized.imageUrl).toBeUndefined();
        expect(optimized.image).toBeUndefined();
        expect(optimized.width).toBe(1280);
        expect(optimized.height).toBe(960);
    });

    it("downscales large request images before upload", async () => {
        const originalImage = globalThis.Image;
        const originalDocument = globalThis.document;
        const createElementSpy = vi.fn((tagName) => {
            if (tagName !== "canvas") {
                return {};
            }

            return {
                width: 0,
                height: 0,
                getContext: () => ({
                    drawImage: vi.fn()
                }),
                toDataURL: () => "data:image/jpeg;base64,compressed-request"
            };
        });

        globalThis.document = {
            createElement: createElementSpy
        };

        globalThis.Image = class MockImage {
            constructor() {
                this.onload = null;
                this.onerror = null;
                this.naturalWidth = 3200;
                this.naturalHeight = 2400;
            }

            set src(_value) {
                Promise.resolve().then(() => {
                    this.onload?.();
                });
            }
        };

        try {
            const optimized = await optimizeImageTransportForRequest({
                dataUrl: `data:image/png;base64,${"a".repeat(500000)}`,
                type: "image/png",
                width: 3200,
                height: 2400
            }, {
                maxDimension: 1600,
                minBytesToOptimize: 1024,
                mimeType: "image/jpeg",
                quality: 0.8
            });

            expect(optimized.dataUrl).toBe("data:image/jpeg;base64,compressed-request");
            expect(optimized.type).toBe("image/jpeg");
            expect(optimized.width).toBe(1600);
            expect(optimized.height).toBe(1200);
            expect(createElementSpy).toHaveBeenCalledWith("canvas");
        } finally {
            globalThis.Image = originalImage;
            globalThis.document = originalDocument;
        }
    });
});