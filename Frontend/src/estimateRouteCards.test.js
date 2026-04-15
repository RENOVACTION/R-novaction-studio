import { describe, expect, it } from "vitest";

import { buildBudgetRouteCards } from "./estimateRouteCards.js";

describe("estimateRouteCards", () => {
    it("derives lower-cost, balanced, and premium cards from the estimate range", () => {
        const cards = buildBudgetRouteCards({
            estimate: {
                clientFacingRange: { low: 18000, high: 31000 },
                clientFacingMid: 24500
            },
            formatCurrency: (value) => `${value} CAD`,
            language: "en"
        });

        expect(cards).toEqual([
            {
                id: "budget-friendly",
                label: "Lower-cost route",
                value: "18000 CAD",
                detail: "Hold more of the current shell, standardize finish choices, and trim optional upgrades before they widen the scope.",
                badge: ""
            },
            {
                id: "balanced",
                label: "Balanced route",
                value: "24500 CAD",
                detail: "Use the middle of the range to keep the finish direction coherent while protecting durability and normal chantier coordination.",
                badge: "Recommended base"
            },
            {
                id: "premium",
                label: "Premium route",
                value: "31000 CAD",
                detail: "Leave room for richer finishes, more prep, and less compromise on detailing if the project wants a stronger upgrade.",
                badge: ""
            }
        ]);
    });

    it("marks the active concept direction when one is selected", () => {
        const cards = buildBudgetRouteCards({
            estimate: {
                low: 4200,
                mid: 5600,
                high: 7400
            },
            activeConceptDirectionId: "premium",
            formatCurrency: (value) => `${value} $`,
            language: "fr",
            variant: "modification"
        });

        expect(cards[2]).toEqual({
            id: "premium",
            label: "Route premium",
            value: "7400 $",
            detail: "Garder de la marge pour les raffinements adjacents, une préparation plus poussée et des reprises plus lourdes si le chantier l'exige.",
            badge: "Direction active"
        });
    });
});