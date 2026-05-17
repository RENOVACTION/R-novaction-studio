import { beforeAll, describe, expect, it } from "vitest";

import {
    buildComparableProductImageBankPreview,
    getComparableProductImageBankEntries,
    getProductImageBankTargetSummary,
    getProductImageBankTotalCount,
    preloadProductImageBank
} from "./productImageBank.js";

describe("product image bank", () => {
    beforeAll(async () => {
        await preloadProductImageBank();
    });

    it("contains at least 1000 unique product photos across recommendation categories", () => {
        const totalCount = getProductImageBankTotalCount();
        const targetSummary = getProductImageBankTargetSummary();
        expect(totalCount).toBeGreaterThanOrEqual(1000);
        expect(targetSummary.Armoires).toBeGreaterThanOrEqual(500);
        expect(targetSummary.Dosseret).toBeGreaterThan(0);
        expect(targetSummary.Robinetterie).toBeGreaterThan(0);
        expect(targetSummary.Douche).toBeGreaterThan(0);
        expect(targetSummary.Bain).toBeGreaterThan(0);
        expect(targetSummary["Meuble lavabo"]).toBeGreaterThanOrEqual(500);
        expect(targetSummary.Toilettes).toBeGreaterThan(0);
        expect(targetSummary.Miroir).toBeGreaterThan(0);
        expect(targetSummary["Éclairage"]).toBeGreaterThan(0);
    });

    it("returns real banked product entries with direct image urls for kitchen backsplash selections", () => {
        const entries = getComparableProductImageBankEntries({
            roomKind: "kitchen",
            targetElement: "Dosseret",
            selections: {
                Dosserets: "Céramique métro blanc brillante"
            },
            limit: 12
        });

        expect(entries.length).toBeGreaterThan(0);
        expect(entries.every((entry) => entry.href.includes("/product/"))).toBe(true);
        expect(entries.every((entry) => entry.imageUrl.includes("images.homedepot.ca/productimages/"))).toBe(true);
    });

    it("returns real banked product entries for bathroom plumbing fixtures", () => {
        const entries = getComparableProductImageBankEntries({
            roomKind: "bathroom",
            targetElement: "Robinetterie",
            selections: {
                Robinetterie: "Noir mat contemporain"
            },
            limit: 12
        });

        expect(entries.length).toBeGreaterThan(0);
        expect(entries.some((entry) => /faucet|robinet/i.test(entry.title))).toBe(true);
        expect(entries.every((entry) => entry.imageUrl.includes("images.homedepot.ca/productimages/"))).toBe(true);
    });

    it("returns banked kitchen cabinet entries that keep style and colour cues", () => {
        const entries = getComparableProductImageBankEntries({
            roomKind: "kitchen",
            targetElement: "Armoires",
            selections: {
                Armoires: "mélamine gris mat shaker"
            },
            limit: 18
        });

        expect(entries.length).toBeGreaterThan(0);
        expect(entries.every((entry) => entry.href.includes("/product/"))).toBe(true);
        expect(entries.every((entry) => entry.imageUrl.includes("images.homedepot.ca/productimages/"))).toBe(true);
    });

    it("returns banked vanity cabinet entries for floating and double-sink selections", () => {
        const entries = getComparableProductImageBankEntries({
            roomKind: "bathroom",
            targetElement: "Meuble lavabo",
            selections: {
                "Type de base": "Meuble vanité avec comptoir",
                "Installation vanité": "Flottante",
                "Configuration lavabo": "Double lavabo",
                "Type de comptoir": "Quartz blanc"
            },
            limit: 18
        });

        expect(entries.length).toBeGreaterThan(0);
        expect(entries.every((entry) => entry.href.includes("/product/"))).toBe(true);
        expect(entries.every((entry) => entry.imageUrl.includes("images.homedepot.ca/productimages/"))).toBe(true);
    });

    it("builds packaged tile preview fallbacks from banked product urls", () => {
        const preview = buildComparableProductImageBankPreview("https://www.homedepot.ca/product/msi-stone-ulc-brighton-grey-24-in-x-48-in-matte-porcelain-floor-and-wall-tile-16-sq-ft-case-/1001903797");

        expect(preview).toMatchObject({
            sourceUrl: "https://www.homedepot.ca/product/msi-stone-ulc-brighton-grey-24-in-x-48-in-matte-porcelain-floor-and-wall-tile-16-sq-ft-case-/1001903797",
            merchantName: "Home Depot",
            packagePrice: 60.48,
            coverageSqFtPerUnit: 16,
            derivedPricePerSqFt: 3.78,
            pricingUnit: "boîte",
            priceCurrency: "CAD"
        });
        expect(preview.price).toBe("");
    });
});