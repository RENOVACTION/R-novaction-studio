import { describe, expect, it } from "vitest";

import { buildTrackedProductPriceOverrideLineItems, formatCostRange, scaleLineItem } from "./App.jsx";

describe("tracked material pricing", () => {
    it("collapses exact ranges to a single formatted amount", () => {
        const formattedValue = formatCostRange({ low: 219, high: 219 });

        expect(formattedValue).toContain("219");
        expect(formattedValue).not.toContain("à");
    });

    it("applies linked fixture pricing immediately even before manual analysis reruns", () => {
        const overrides = buildTrackedProductPriceOverrideLineItems({
            roomKind: "kitchen",
            trackedProducts: [
                {
                    categoryName: "Robinetterie",
                    status: "pending",
                    price: "179",
                    exactPrice: 179,
                    priceCurrency: "CAD",
                    productTitle: "Robinet noir mat",
                    merchantName: "Home Depot",
                    sourceUrl: "https://example.com/faucet"
                }
            ],
            roomSelections: {}
        });

        expect(overrides).toHaveLength(1);
        expect(overrides[0]).toMatchObject({
            label: "Robinetterie",
            low: 179,
            high: 179
        });
        expect(overrides[0].skipPricingTierScaling).toBe(true);
    });

    it("recalculates linked floor tile totals from package pricing and coverage", () => {
        const overrides = buildTrackedProductPriceOverrideLineItems({
            roomKind: "kitchen",
            trackedProducts: [
                {
                    categoryName: "Plancher",
                    status: "pending",
                    packagePrice: 79,
                    coverageSqFtPerUnit: 20,
                    priceCurrency: "CAD",
                    pricingUnit: "box",
                    productTitle: "Tuile grand format",
                    merchantName: "Home Depot",
                    sourceUrl: "https://example.com/floor-tile"
                }
            ],
            tileProject: {
                floorAreaSqFt: 42
            },
            roomSelections: {}
        });

        const floorOverride = overrides.find((item) => item.label === "Plancher");

        expect(floorOverride).toMatchObject({
            low: 237,
            high: 237
        });
        expect(floorOverride.note).toContain("3 boîtes");
    });

    it("prioritizes direct price-per-square-foot for linked tile surfaces", () => {
        const overrides = buildTrackedProductPriceOverrideLineItems({
            roomKind: "kitchen",
            trackedProducts: [
                {
                    categoryName: "Dosseret",
                    status: "pending",
                    price: "41 $/pi²",
                    packagePrice: 32,
                    coverageSqFtPerUnit: 16,
                    priceCurrency: "CAD",
                    pricingSourceText: "41 $/pi² • boîte de 16 pi²",
                    productTitle: "Tuile porcelaine grand format",
                    merchantName: "Home Depot",
                    sourceUrl: "https://example.com/wall-tile"
                }
            ],
            tileProject: {
                backsplashAreaSqFt: 16
            },
            roomSelections: {}
        });

        const backsplashOverride = overrides.find((item) => item.label === "Dosseret");

        expect(backsplashOverride).toMatchObject({
            low: 656,
            high: 656
        });
        expect(backsplashOverride.note).toContain("41");
    });

    it("does not scale exact linked prices with the pricing tier multiplier", () => {
        const scaledItem = scaleLineItem({
            label: "Évier",
            low: 599,
            high: 599,
            skipPricingTierScaling: true
        }, 1.1);

        expect(scaledItem).toMatchObject({
            low: 599,
            high: 599
        });
    });
});