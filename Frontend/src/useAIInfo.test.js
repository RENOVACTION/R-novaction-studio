import { describe, expect, it } from "vitest";

import { selectAiInfoMatch, supportsRequestedAiMode } from "./useAIInfo.js";

describe("useAIInfo helpers", () => {
    it("maps submission mode checks to renovation-submission capabilities", () => {
        expect(supportsRequestedAiMode({
            modes: {
                renovationSubmission: true
            }
        }, "submission")).toBe(true);

        expect(supportsRequestedAiMode({
            modes: {
                renovationSubmission: false
            }
        }, "submission")).toBe(false);
    });

    it("prefers a broader-scan backend when the primary match misses the requested mode", () => {
        const primaryMatch = {
            baseUrl: "http://127.0.0.1:5000",
            capabilityScore: 3,
            result: {
                modes: {
                    simple: true,
                    edit: true
                }
            }
        };
        const fallbackMatch = {
            baseUrl: "http://127.0.0.1:5001",
            capabilityScore: 6,
            result: {
                modes: {
                    simple: true,
                    edit: true,
                    inpaint: true,
                    renovationSubmission: true
                }
            }
        };

        expect(selectAiInfoMatch(primaryMatch, fallbackMatch, "submission")).toBe(fallbackMatch);
    });

    it("keeps the primary backend when it already supports the requested mode", () => {
        const primaryMatch = {
            baseUrl: "http://127.0.0.1:5000",
            capabilityScore: 6,
            result: {
                modes: {
                    simple: true,
                    inpaint: true,
                    renovationSubmission: true
                }
            }
        };
        const fallbackMatch = {
            baseUrl: "http://127.0.0.1:5001",
            capabilityScore: 4,
            result: {
                modes: {
                    simple: true,
                    renovationSubmission: true
                }
            }
        };

        expect(selectAiInfoMatch(primaryMatch, fallbackMatch, "submission")).toBe(primaryMatch);
    });
});