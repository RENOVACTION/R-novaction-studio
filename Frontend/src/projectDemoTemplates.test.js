import { describe, expect, it } from "vitest";

import {
    buildProjectDemoTemplateSnapshot,
    getProjectDemoTemplates
} from "./projectDemoTemplates.js";

describe("projectDemoTemplates", () => {
    it("builds a kitchen demo snapshot with seeded planner content and submission context", () => {
        const snapshot = buildProjectDemoTemplateSnapshot({
            templateId: "demo-project-kitchen",
            language: "fr"
        });

        expect(snapshot?.targetRoomKind).toBe("kitchen");
        expect(snapshot?.plan?.walls?.length).toBeGreaterThan(0);
        expect(snapshot?.plan?.additionalPlacementFixtures?.length).toBeGreaterThan(0);
        expect(snapshot?.selectedPresetIds?.kitchen).toBe("warm-family");
        expect(snapshot?.generationResult?.requestSummary?.submissionAnalysis?.submissionKind).toBe("full-room-renovation");
    });

    it("returns localized demo project cards", () => {
        const templates = getProjectDemoTemplates("en");

        expect(templates).toHaveLength(2);
        expect(templates[0]).toHaveProperty("projectName");
        expect(templates[0]).toHaveProperty("summary");
    });
});