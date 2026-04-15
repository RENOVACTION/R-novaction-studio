import { describe, expect, it } from "vitest";

import { estimateKitchenBacksplashProject } from "./tileRules.js";

function createHelpers() {
    return {
        createCostRange: (low, high) => ({ low, high }),
        getPlanMetrics: () => ({ areaSqFt: 140, widthFeet: 10, depthFeet: 14 }),
        normalizeTileMeasurementRoomState: (roomState = {}) => ({
            useManual: Boolean(roomState.useManual),
            backsplashAreaSqFt: String(roomState.backsplashAreaSqFt || ""),
            floorAreaSqFt: String(roomState.floorAreaSqFt || ""),
            wallAreaSqFt: String(roomState.wallAreaSqFt || ""),
            showerWallAreaSqFt: String(roomState.showerWallAreaSqFt || ""),
            wallTilePricePerSqFt: String(roomState.wallTilePricePerSqFt || ""),
            floorTilePricePerSqFt: String(roomState.floorTilePricePerSqFt || ""),
            nicheCount: String(roomState.nicheCount || ""),
            complexCutCount: String(roomState.complexCutCount || ""),
            thresholdCount: String(roomState.thresholdCount || ""),
            antiFractureEnabled: Boolean(roomState.antiFractureEnabled),
            floorLevelingEnabled: Boolean(roomState.floorLevelingEnabled),
            heatedFloorEnabled: Boolean(roomState.heatedFloorEnabled),
            heatedFloorAreaSqFt: String(roomState.heatedFloorAreaSqFt || "")
        }),
        hasManualTileMeasurements: (roomState = {}) => Boolean(roomState.useManual),
        parsePositiveFeetField: (value) => {
            const parsed = Number.parseFloat(String(value || "").replace(",", "."));
            return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
        },
        parseNonNegativeIntegerField: (value) => {
            const parsed = Number.parseInt(String(value || ""), 10);
            return Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
        },
        sumCostRanges: (ranges) => ranges.reduce((total, range) => ({
            low: total.low + (range?.low || 0),
            high: total.high + (range?.high || 0)
        }), { low: 0, high: 0 }),
        scaleCostRange: (range, factor) => ({
            low: (range?.low || 0) * factor,
            high: (range?.high || 0) * factor
        })
    };
}

describe("tileRules", () => {
    it("uses manual kitchen tile area multiplied by the entered unit price", () => {
        const project = estimateKitchenBacksplashProject({
            plan: {},
            roomSelections: { Dosserets: "Céramique" },
            countertopProject: { perimeterLinearFeet: 12 },
            manualMeasurements: {
                useManual: true,
                backsplashAreaSqFt: "16",
                floorAreaSqFt: "10",
                wallTilePricePerSqFt: "21",
                floorTilePricePerSqFt: "14",
                complexCutCount: "2",
                thresholdCount: "1"
            },
            helpers: createHelpers()
        });

        expect(project.backsplashAreaSqFt).toBe(16);
        expect(project.floorAreaSqFt).toBe(10);
        expect(project.wallTilePricePerSqFt).toBe(21);
        expect(project.floorTilePricePerSqFt).toBe(14);
        expect(project.wallMaterialRange).toEqual({ low: 336, high: 336 });
        expect(project.floorMaterialRange).toEqual({ low: 140, high: 140 });
    });

    it("uses manual bathroom tile area multiplied by the entered unit price", async () => {
        const { estimateBathroomTileProject } = await import("./tileRules.js");

        const project = estimateBathroomTileProject({
            plan: {},
            roomSelections: {
                "Tuiles murales - format": "Céramique",
                "Tuiles murales - style": "Lustré",
                "Tuiles de sol - format": "Porcelaine",
                "Tuiles de sol - style": "Mat"
            },
            manualMeasurements: {
                useManual: true,
                wallAreaSqFt: "48",
                showerWallAreaSqFt: "30",
                floorAreaSqFt: "18",
                wallTilePricePerSqFt: "19",
                floorTilePricePerSqFt: "11",
                nicheCount: "1",
                complexCutCount: "3",
                thresholdCount: "1"
            },
            helpers: {
                ...createHelpers(),
                getBathroomNicheCount: () => 0
            }
        });

        expect(project.wallAreaSqFt).toBe(48);
        expect(project.floorAreaSqFt).toBe(18);
        expect(project.wallTilePricePerSqFt).toBe(19);
        expect(project.floorTilePricePerSqFt).toBe(11);
        expect(project.wallMaterialRange).toEqual({ low: 912, high: 912 });
        expect(project.floorMaterialRange).toEqual({ low: 198, high: 198 });
    });
});