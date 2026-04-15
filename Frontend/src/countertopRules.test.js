import { describe, expect, it } from "vitest";

import {
    buildDirectCountertopComparableEntries,
    getCountertopPricingProfile,
    resolveCountertopMaterialSelectionFromText
} from "./countertopRules.js";

describe("countertopRules", () => {
    it("resolves quartz selections from text", () => {
        expect(resolveCountertopMaterialSelectionFromText("comptoir quartz blanc")).toBe("Quartz blanc");
    });

    it("keeps quartz installation pricier than laminate", () => {
        const quartzProfile = getCountertopPricingProfile("Quartz blanc");
        const laminateProfile = getCountertopPricingProfile("Stratifié blanc");

        expect(quartzProfile.installRate.low).toBeGreaterThan(laminateProfile.installRate.low);
        expect(quartzProfile.installRate.high).toBeGreaterThan(laminateProfile.installRate.high);
        expect(quartzProfile.sinkCutoutRate.low).toBeGreaterThan(laminateProfile.sinkCutoutRate.low);
    });

    it("returns previewable direct comparable entries for quartz countertop selections", () => {
        const entries = buildDirectCountertopComparableEntries("Quartz blanc");

        expect(entries.length).toBeGreaterThan(1);
        expect(entries.some((entry) => entry.href.includes("graniteausommet.com/comptoir-quartz"))).toBe(true);
        expect(entries.some((entry) => entry.href.includes("wilsonart.com/quartz"))).toBe(true);
        expect(entries.every((entry) => /^https?:\/\//.test(entry.href))).toBe(true);
    });

    it("keeps laminate countertop comparables on merchant pages instead of plain supplier placeholders", () => {
        const entries = buildDirectCountertopComparableEntries("Stratifié blanc");

        expect(entries.length).toBeGreaterThan(2);
        expect(entries.some((entry) => entry.href.includes("formica.com"))).toBe(true);
        expect(entries.some((entry) => entry.href.includes("wilsonart.com/laminate"))).toBe(true);
        expect(entries.some((entry) => entry.href.includes("arborite.com") || entry.href.includes("uniboard.com"))).toBe(true);
    });
});