import { describe, expect, it } from "vitest";

import {
    buildLocalMerchantCoverageSummary,
    getLocalMerchantCategoryRecommendations,
    buildSupplierLocalityReason,
    getSupplierLocalityMatch,
    normalizeCanadianPostalCode,
    normalizeSupplierRadiusKm,
    sortSupplierIdsByLocality
} from "./quebecMerchantDirectory.js";

describe("quebecMerchantDirectory", () => {
    it("clamps merchant radius to a safe range", () => {
        expect(normalizeSupplierRadiusKm("5", 50)).toBe(10);
        expect(normalizeSupplierRadiusKm("500", 50)).toBe(250);
        expect(normalizeSupplierRadiusKm("bad", 50)).toBe(50);
    });

    it("normalizes chantier postal codes before merchant lookups", () => {
        expect(normalizeCanadianPostalCode("h2x1y4")).toBe("H2X 1Y4");
        expect(normalizeCanadianPostalCode("J6E-4N7")).toBe("J6E 4N7");
    });

    it("detects a local supplier within the selected city radius", () => {
        const locality = getSupplierLocalityMatch("patrickMorin", {
            city: "Joliette",
            supplierRadiusKm: 50
        });

        expect(locality.withinRadius).toBe(true);
        expect(locality.nearestCity).toBe("Joliette");
        expect(buildSupplierLocalityReason(locality)).toContain("Marchand local");
    });

    it("resolves merchant locality from postal code when city is omitted", () => {
        const locality = getSupplierLocalityMatch("homeDepot", {
            postalCode: "H7N 1A1",
            supplierRadiusKm: 40
        });

        expect(locality.selectedCity).toBe("Laval");
        expect(locality.nearestCity).toBe("Laval");
        expect(locality.withinRadius).toBe(true);
        expect(locality.distanceKm).toBeGreaterThan(0);
        expect(locality.distanceLabel).toMatch(/km/);
    });

    it("prioritizes local suppliers before broader networks", () => {
        const sortedSuppliers = sortSupplierIdsByLocality(
            ["ciot", "homeDepot", "patrickMorin"],
            { city: "Joliette", supplierRadiusKm: 50 },
            (supplierId) => ["patrickMorin", "homeDepot", "ciot"].indexOf(supplierId)
        );

        expect(sortedSuppliers[0]).toBe("patrickMorin");
    });

    it("builds a local merchant coverage summary when nearby merchants exist", () => {
        const summary = buildLocalMerchantCoverageSummary(
            ["patrickMorin", "homeDepot"],
            { city: "Joliette", supplierRadiusKm: 50 },
            {
                patrickMorin: { name: "Patrick Morin" },
                homeDepot: { name: "Home Depot Canada" }
            }
        );

        expect(summary).toContain("Joliette");
        expect(summary).toContain("Patrick Morin");
    });

    it("builds a local merchant coverage summary from postal code lookups", () => {
        const summary = buildLocalMerchantCoverageSummary(
            ["patrickMorin", "homeDepot"],
            { postalCode: "J6E 4N7", supplierRadiusKm: 50 },
            {
                patrickMorin: { name: "Patrick Morin" },
                homeDepot: { name: "Home Depot Canada" }
            }
        );

        expect(summary).toContain("Joliette");
        expect(summary).toContain("Patrick Morin");
    });

    it("builds localized merchant category recommendations from postal code", () => {
        const recommendations = getLocalMerchantCategoryRecommendations(
            { postalCode: "H7N 1A1", supplierRadiusKm: 40 },
            "kitchen",
            { language: "fr", maxEntriesPerCategory: 3 }
        );

        expect(recommendations.selectedCity).toBe("Laval");
        expect(recommendations.categories[0].label).toContain("Materiaux");
        expect(recommendations.categories[0].entries.some((entry) => entry.label.includes("Patrick Morin"))).toBe(true);
        expect(recommendations.categories[0].entries.every((entry) => entry.localityLabel === "Laval" || entry.localityLabel === "Provincial")).toBe(true);
        expect(recommendations.categories[0].entries.some((entry) => Number(entry.distanceKm || 0) > 0)).toBe(true);
        expect(recommendations.categories[0].entries.some((entry) => /km/.test(entry.distanceLabel || ""))).toBe(true);
    });

    it("falls back to provincial merchant suggestions when no local city can be resolved", () => {
        const recommendations = getLocalMerchantCategoryRecommendations(
            { city: "", postalCode: "", supplierRadiusKm: 40 },
            "bathroom",
            { language: "fr", maxEntriesPerCategory: 2 }
        );

        const bathCategory = recommendations.categories.find((category) => category.key === "bath-accessories");
        expect(bathCategory).toBeTruthy();
        expect(bathCategory.hasLocalEntries).toBe(false);
        expect(bathCategory.entries[0].label).toContain("Bain Depot");
    });
});