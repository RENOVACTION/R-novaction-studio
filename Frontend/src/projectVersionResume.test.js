import { describe, expect, it } from "vitest";

import {
    hasProjectVersionBeforeAfterPair,
    hasProjectVersionResumeContent,
    selectProjectVersionForResume
} from "./projectVersionResume.js";

describe("projectVersionResume", () => {
    it("detects before and after media pairs on saved project versions", () => {
        expect(hasProjectVersionBeforeAfterPair({
            referencePhoto: { dataUrl: "data:image/jpeg;base64,before" },
            submissionAfterPhoto: { dataUrl: "data:image/jpeg;base64,after" }
        })).toBe(true);

        expect(hasProjectVersionBeforeAfterPair({
            referencePhoto: { dataUrl: "data:image/jpeg;base64,before" },
            submissionAfterPhoto: null
        })).toBe(false);
    });

    it("treats saved visual evidence as resumable project content", () => {
        expect(hasProjectVersionResumeContent({
            generationResult: { imageUrl: "https://example.com/render.png" }
        })).toBe(true);

        expect(hasProjectVersionResumeContent({
            referencePhoto: { dataUrl: "data:image/jpeg;base64,before" }
        })).toBe(true);

        expect(hasProjectVersionResumeContent({
            generationHistory: []
        })).toBe(false);
    });

    it("prefers the latest project version with before and after media over a newer empty draft", () => {
        const selected = selectProjectVersionForResume([
            {
                id: "latest-empty",
                projectId: "project-1",
                createdAt: "2026-04-06T21:18:19.442Z"
            },
            {
                id: "analysis-ready",
                projectId: "project-1",
                createdAt: "2026-04-06T21:04:53.310Z",
                referencePhoto: { dataUrl: "data:image/jpeg;base64,before" },
                submissionAfterPhoto: { dataUrl: "data:image/jpeg;base64,after" },
                generationResult: { imageUrl: "https://example.com/render.png" }
            }
        ], {
            projectId: "project-1",
            latestVersionId: "latest-empty"
        });

        expect(selected?.id).toBe("analysis-ready");
    });

    it("keeps the latest version when it already has resumable media", () => {
        const selected = selectProjectVersionForResume([
            {
                id: "latest-with-media",
                projectId: "project-1",
                createdAt: "2026-04-06T21:18:19.442Z",
                referencePhoto: { dataUrl: "data:image/jpeg;base64,before" },
                submissionAfterPhoto: { dataUrl: "data:image/jpeg;base64,after" }
            },
            {
                id: "older-with-media",
                projectId: "project-1",
                createdAt: "2026-04-06T21:04:53.310Z",
                referencePhoto: { dataUrl: "data:image/jpeg;base64,before-older" },
                submissionAfterPhoto: { dataUrl: "data:image/jpeg;base64,after-older" }
            }
        ], {
            projectId: "project-1",
            latestVersionId: "latest-with-media"
        });

        expect(selected?.id).toBe("latest-with-media");
    });
});