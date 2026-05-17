import { beforeAll, describe, expect, it } from "vitest";

import { getComparableCatalogEntries } from "./comparableCatalog.js";
import { preloadMerchantImageBank } from "./recommendedMerchantImageBank.js";
import { preloadProductImageBank } from "./productImageBank.js";

describe("comparableCatalog", () => {
    beforeAll(async () => {
        await Promise.all([preloadProductImageBank(), preloadMerchantImageBank()]);
    });
    it("returns real Home Depot product pages for kitchen backsplash metro selections", () => {
        const entries = getComparableCatalogEntries({
            roomKind: "kitchen",
            targetElement: "Dosseret",
            selections: {
                Dosserets: "Céramique métro blanc brillante"
            }
        });

        expect(entries.length).toBeGreaterThan(0);
        expect(entries.every((entry) => entry.href.includes("/product/"))).toBe(true);
        expect(entries.some((entry) => /metro|subway/i.test(entry.title))).toBe(true);
    });

    it("switches backsplash catalog families when the selection calls for hexagon tile", () => {
        const entries = getComparableCatalogEntries({
            roomKind: "kitchen",
            targetElement: "Dosseret",
            selections: {
                Dosserets: "Mosaïque hexagonale blanche mate"
            }
        });

        expect(entries.length).toBeGreaterThan(0);
        expect(entries.every((entry) => entry.href.includes("/product/"))).toBe(true);
        expect(entries.some((entry) => /hexagon/i.test(entry.title))).toBe(true);
    });

    it("returns real product pages for kitchen floor large-format porcelain cues", () => {
        const entries = getComparableCatalogEntries({
            roomKind: "kitchen",
            targetElement: "Plancher",
            selections: {
                Plancher: "Porcelaine grand format gris mat"
            }
        });

        expect(entries.length).toBeGreaterThan(0);
        expect(entries.every((entry) => entry.href.includes("/product/"))).toBe(true);
        expect(entries.some((entry) => /24-inch x 48-inch|24-in x 48-in/i.test(entry.title))).toBe(true);
    });

    it("includes banked image-backed kitchen cabinet options alongside curated references", () => {
        const entries = getComparableCatalogEntries({
            roomKind: "kitchen",
            targetElement: "Armoires",
            selections: {
                Armoires: "mélamine gris mat shaker"
            }
        });

        expect(entries.length).toBeGreaterThan(0);
        expect(entries.some((entry) => entry.imageUrl?.includes("images.homedepot.ca/productimages/"))).toBe(true);
        expect(entries.some((entry) => /cabinet|armoire/i.test(entry.title))).toBe(true);
    });

    it("includes banked image-backed vanity cabinet options for bathroom selections", () => {
        const entries = getComparableCatalogEntries({
            roomKind: "bathroom",
            targetElement: "Meuble lavabo",
            selections: {
                "Type de base": "Meuble vanité avec comptoir",
                "Installation vanité": "Flottante",
                "Configuration lavabo": "Double lavabo"
            }
        });

        expect(entries.length).toBeGreaterThan(0);
        expect(entries.some((entry) => entry.imageUrl?.includes("images.homedepot.ca/productimages/"))).toBe(true);
        expect(entries.some((entry) => /vanity|meuble|sink/i.test(entry.title))).toBe(true);
    });

    it("balances bathroom faucet comparables across multiple merchants for matte black selections", () => {
        const entries = getComparableCatalogEntries({
            roomKind: "bathroom",
            targetElement: "Robinetterie",
            selections: {
                Robinetterie: "noir mat monotrou contemporain"
            }
        });

        expect(entries.length).toBeGreaterThan(0);
        expect(entries.some((entry) => entry.supplierName === "RONA")).toBe(true);
        expect(entries.some((entry) => entry.supplierName === "Canac")).toBe(true);
        expect(entries.some((entry) => entry.supplierName === "RONA" && /cdn\.rona\.ca/i.test(entry.imageUrl || ""))).toBe(true);
        expect(entries.some((entry) => entry.supplierName === "Canac" && /res\.cloudinary\.com\/canac-prod/i.test(entry.imageUrl || ""))).toBe(true);
        expect(new Set(entries.map((entry) => entry.supplierName)).size).toBeGreaterThanOrEqual(3);
    });

    it("returns real bathroom mirror product pages with non-Home-Depot options", () => {
        const entries = getComparableCatalogEntries({
            roomKind: "bathroom",
            targetElement: "Miroir",
            selections: {
                Miroir: "miroir ovale noir mat DEL"
            }
        });

        expect(entries.length).toBeGreaterThan(0);
        expect(entries.some((entry) => /rona\.ca\/fr\/produit|canac\.ca/i.test(entry.href))).toBe(true);
        expect(entries.some((entry) => /cdn\.rona\.ca|res\.cloudinary\.com\/canac-prod/i.test(entry.imageUrl || ""))).toBe(true);
        expect(entries.some((entry) => /miroir|mirror/i.test(entry.title))).toBe(true);
    });

    it("returns freestanding tub product pages from several merchants for spa-style bath cues", () => {
        const entries = getComparableCatalogEntries({
            roomKind: "bathroom",
            targetElement: "Bain",
            selections: {
                Bains: "bain autoportant blanc mat style spa"
            }
        });

        expect(entries.length).toBeGreaterThan(0);
        expect(entries.some((entry) => entry.supplierName === "RONA")).toBe(true);
        expect(entries.some((entry) => entry.supplierName === "Canac")).toBe(true);
        expect(entries.some((entry) => entry.supplierName === "Bain Dépôt")).toBe(true);
        expect(entries.some((entry) => entry.supplierName === "RONA" && /cdn\.rona\.ca/i.test(entry.imageUrl || ""))).toBe(true);
        expect(entries.some((entry) => entry.supplierName === "Canac" && /res\.cloudinary\.com\/canac-prod/i.test(entry.imageUrl || ""))).toBe(true);
        expect(entries.some((entry) => entry.supplierName === "Bain Dépôt" && /baindepot\.com\/media\/catalog\/product/i.test(entry.imageUrl || ""))).toBe(true);
    });

    it("returns generated recommended-merchant toilets with direct merchant images", () => {
        const entries = getComparableCatalogEntries({
            roomKind: "bathroom",
            targetElement: "Toilettes",
            selections: {
                Toilettes: "toilette blanche double chasse allongée"
            }
        });

        expect(entries.length).toBeGreaterThan(0);
        expect(entries.some((entry) => entry.supplierName === "RONA" && /cdn\.rona\.ca/i.test(entry.imageUrl || ""))).toBe(true);
        expect(entries.some((entry) => entry.supplierName === "Canac" && /res\.cloudinary\.com\/canac-prod/i.test(entry.imageUrl || ""))).toBe(true);
        expect(entries.some((entry) => entry.supplierName === "Bain Dépôt" && /baindepot\.com\/media\/catalog\/product/i.test(entry.imageUrl || ""))).toBe(true);
        expect(entries.some((entry) => /toilette|toilet/i.test(entry.title))).toBe(true);
    });

    it("returns generated recommended-merchant bathroom sinks with merchant product pages", () => {
        const entries = getComparableCatalogEntries({
            roomKind: "bathroom",
            targetElement: "Lavabo",
            selections: {
                Lavabo: "lavabo blanc rectangulaire encastré"
            }
        });

        expect(entries.length).toBeGreaterThan(0);
        expect(entries.some((entry) => entry.supplierName === "RONA" && /rona\.ca\/fr\/produit/i.test(entry.href))).toBe(true);
        expect(entries.some((entry) => entry.supplierName === "Canac" && /canac\.ca/i.test(entry.href) && /res\.cloudinary\.com\/canac-prod/i.test(entry.imageUrl || ""))).toBe(true);
        expect(entries.some((entry) => entry.supplierName === "Bain Dépôt" && /baindepot\.com/i.test(entry.href) && /baindepot\.com\/media\/catalog\/product/i.test(entry.imageUrl || ""))).toBe(true);
        expect(entries.some((entry) => /lavabo|vanit|sink/i.test(entry.title))).toBe(true);
    });

    it("returns generated recommended-merchant vanity lighting with merchant images", () => {
        const entries = getComparableCatalogEntries({
            roomKind: "bathroom",
            targetElement: "Éclairage",
            selections: {
                Éclairage: "luminaire vanité noir DEL"
            }
        });

        expect(entries.length).toBeGreaterThan(0);
        expect(entries.some((entry) => entry.supplierName === "RONA" && /cdn\.rona\.ca/i.test(entry.imageUrl || ""))).toBe(true);
        expect(entries.some((entry) => entry.supplierName === "Canac" && /res\.cloudinary\.com\/canac-prod/i.test(entry.imageUrl || ""))).toBe(true);
        expect(entries.some((entry) => entry.supplierName === "Bain Dépôt" && /baindepot\.com\/media\/catalog\/product/i.test(entry.imageUrl || ""))).toBe(true);
        expect(new Set(entries.map((entry) => entry.supplierName)).size).toBeGreaterThanOrEqual(4);
    });
});