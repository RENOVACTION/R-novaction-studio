import { describe, expect, it } from "vitest";

import {
    applyRecommendationAction,
    applyRecommendationView,
    buildRecommendationAnalyticsList
} from "./recommendationAnalytics.js";

describe("recommendationAnalytics", () => {
    it("increments views without losing existing usage data", () => {
        const nextEntry = applyRecommendationView({ count: 2, views: 1, title: "Reco" }, "Reco", "2026-03-19T00:00:00.000Z");

        expect(nextEntry.views).toBe(2);
        expect(nextEntry.count).toBe(2);
    });

    it("increments actions and stores the last outcome", () => {
        const nextEntry = applyRecommendationAction({ views: 3, count: 1 }, "Reco", "opened-budget", "2026-03-19T00:00:00.000Z");

        expect(nextEntry.count).toBe(2);
        expect(nextEntry.lastOutcome).toBe("opened-budget");
        expect(nextEntry.views).toBe(3);
    });

    it("builds room-scoped analytics with ignored counts", () => {
        const analytics = buildRecommendationAnalyticsList({
            "kitchen:budget-focus": { title: "Budget", count: 2, views: 5 },
            "kitchen:validation-gap": { title: "Validation", count: 0, views: 4 },
            "bathroom:premium-anchor": { title: "Premium", count: 8, views: 9 }
        }, "kitchen");

        expect(analytics).toHaveLength(2);
        expect(analytics[0].title).toBe("Budget");
        expect(analytics[0].ignoredCount).toBe(3);
        expect(analytics[1].ignoredCount).toBe(4);
    });
});