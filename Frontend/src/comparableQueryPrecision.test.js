import { describe, expect, it } from "vitest";

import {
    buildBathroomComparableQuery,
    buildComparableSelectionOverrides,
    buildKitchenComparableQuery,
    filterComparableCatalogEntriesBySelection,
    resolvePhotoLockedImageSize
} from "./App.jsx";

describe("comparable query precision", () => {
    it("locks photo-based modify requests to the imported source dimensions", () => {
        expect(resolvePhotoLockedImageSize({ width: 627, height: 859 }, "3840x2160")).toBe("627x859");
    });

    it("falls back to the UI image size when no source dimensions are available", () => {
        expect(resolvePhotoLockedImageSize(null, "3840x2160")).toBe("3840x2160");
    });

    it("keeps structured cabinet signals when generating kitchen comparable queries", () => {
        const roomSelections = buildComparableSelectionOverrides({
            roomKind: "kitchen",
            selections: {
                kitchen: {
                    Armoires: "MDF laqué"
                }
            },
            materialBoard: [
                {
                    categoryName: "Armoires",
                    value: "Armoires hautes et basses",
                    material: "mélamine",
                    color: "gris",
                    finish: "mat",
                    style: "shaker",
                    searchKeywords: ["armoires hautes", "armoires basses"]
                }
            ]
        });

        expect(roomSelections.Armoires).toContain("mélamine");
        expect(roomSelections.Armoires).toContain("gris");
        expect(roomSelections.Armoires).toContain("mat");
        expect(roomSelections.Armoires).toContain("shaker");

        const query = buildKitchenComparableQuery("Armoires", roomSelections);

        expect(query).toContain("mélamine");
        expect(query).toContain("gris");
        expect(query).toContain("mat");
        expect(query).toContain("shaker");
    });

    it("keeps tile format and finish from the material board in bathroom comparable queries", () => {
        const roomSelections = buildComparableSelectionOverrides({
            roomKind: "bathroom",
            selections: {
                bathroom: {}
            },
            materialBoard: [
                {
                    categoryName: "Tuiles murales",
                    value: "Tuile murale porcelaine greige mate 12x24",
                    material: "porcelaine",
                    color: "greige",
                    finish: "mat",
                    pattern: "grand format",
                    format: "12x24",
                    searchKeywords: ["12x24", "grand format", "greige"]
                }
            ]
        });

        const query = buildBathroomComparableQuery("Tuiles murales", roomSelections);

        expect(query).toContain("12x24");
        expect(query).toContain("greige");
        expect(query).toContain("mat");
    });

    it("keeps countertop material plus fine appearance cues in kitchen comparable queries", () => {
        const roomSelections = buildComparableSelectionOverrides({
            roomKind: "kitchen",
            selections: {
                kitchen: {
                    Comptoirs: "Quartz blanc"
                }
            },
            materialBoard: [
                {
                    categoryName: "Comptoirs",
                    value: "Quartz blanc veiné",
                    material: "quartz",
                    color: "blanc",
                    finish: "brillant",
                    pattern: "veine",
                    edgeProfile: "arête droite",
                    searchKeywords: ["calacatta", "veiné"]
                }
            ]
        });

        const query = buildKitchenComparableQuery("Comptoirs", roomSelections);

        expect(query).toContain("Quartz");
        expect(query).toMatch(/vein/i);
        expect(query).toContain("brillant");
        expect(query).not.toMatch(/Quartz blanc veiné\s+Quartz blanc veiné/i);
    });

    it("keeps only the strongest catalog matches when multiple entries share generic cues", () => {
        const filteredEntries = filterComparableCatalogEntriesBySelection({
            targetElement: "Tuiles murales",
            selections: {
                "Couleur tuiles murales": "porcelaine greige mat grand format 12x24",
                "Tuiles murales - format": "12x24",
                "Tuiles murales - style": "grand format"
            },
            entries: [
                {
                    title: "Tuile blanche lisse",
                    note: "Murale standard",
                    supplierName: "Marchand A",
                    href: "https://example.com/tuile-generic"
                },
                {
                    title: "Tuile porcelaine greige mate 12x24 grand format",
                    note: "Murale rectifiée",
                    supplierName: "Marchand B",
                    href: "https://example.com/tuile-precise"
                },
                {
                    title: "Mosaïque greige brillante",
                    note: "Murale décorative",
                    supplierName: "Marchand C",
                    href: "https://example.com/tuile-other"
                }
            ]
        });

        expect(filteredEntries.map((entry) => entry.href)).toEqual(["https://example.com/tuile-precise"]);
    });

    it("filters sink faucet selections away from shower panel systems", () => {
        const filteredEntries = filterComparableCatalogEntriesBySelection({
            targetElement: "Robinetterie",
            selections: {
                Robinetterie: "robinet lavabo monotrou noir mat"
            },
            entries: [
                {
                    title: "Robinet de lavabo monotrou noir mat",
                    note: "Vanité salle de bain",
                    supplierName: "Marchand A",
                    href: "https://example.com/faucet-sink"
                },
                {
                    title: "Shower wall panel system matte black",
                    note: "Rain shower and handheld",
                    supplierName: "Marchand B",
                    href: "https://example.com/shower-panel"
                },
                {
                    title: "Tub shower combo faucet in matte black",
                    note: "Bathtub wall mount",
                    supplierName: "Marchand C",
                    href: "https://example.com/tub-shower-faucet"
                }
            ]
        });

        expect(filteredEntries.map((entry) => entry.href)).toEqual(["https://example.com/faucet-sink"]);
    });

    it("filters freestanding bath selections away from shower kits and faucet bundles", () => {
        const filteredEntries = filterComparableCatalogEntriesBySelection({
            targetElement: "Bain",
            selections: {
                Bains: "bain autoportant blanc mat style spa"
            },
            entries: [
                {
                    title: "Bain autoportant ovale blanc mat",
                    note: "Style spa contemporain",
                    supplierName: "Marchand A",
                    href: "https://example.com/freestanding-bath"
                },
                {
                    title: "Tub shower kit with wall surround",
                    note: "Bath and shower combo",
                    supplierName: "Marchand B",
                    href: "https://example.com/tub-shower-kit"
                },
                {
                    title: "Bathtub shower faucet set",
                    note: "Rain shower system",
                    supplierName: "Marchand C",
                    href: "https://example.com/bath-faucet-set"
                }
            ]
        });

        expect(filteredEntries.map((entry) => entry.href)).toEqual(["https://example.com/freestanding-bath"]);
    });
});