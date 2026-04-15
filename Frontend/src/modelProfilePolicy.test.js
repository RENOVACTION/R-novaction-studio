import { describe, expect, it } from "vitest";

import {
    DEFAULT_DEMO_SAFE_MODEL_PROFILE,
    normalizeSelectedModelProfile,
    resolveDemoSafeModelProfile
} from "./modelProfilePolicy.js";

describe("modelProfilePolicy", () => {
    it("normalizes unsupported model profiles back to the demo-safe default", () => {
        expect(normalizeSelectedModelProfile("unsupported")).toBe(DEFAULT_DEMO_SAFE_MODEL_PROFILE);
    });

    it("keeps flux and seedream as demo-safe startup profiles", () => {
        expect(resolveDemoSafeModelProfile("flux")).toBe("flux");
        expect(resolveDemoSafeModelProfile("seedream")).toBe("seedream");
    });

    it("downgrades nano startup defaults to a safer fallback", () => {
        expect(resolveDemoSafeModelProfile("nano")).toBe(DEFAULT_DEMO_SAFE_MODEL_PROFILE);
        expect(resolveDemoSafeModelProfile("nano", "flux")).toBe("flux");
        expect(resolveDemoSafeModelProfile("nano", "nano")).toBe(DEFAULT_DEMO_SAFE_MODEL_PROFILE);
    });
});