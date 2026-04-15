import { describe, expect, it } from "vitest";

import {
    getKitchenCabinetFallbackLinearFeet,
    shouldIgnoreKitchenManualCabinetMeasurements,
    shouldPreferPlanRoomEnvelope
} from "./estimateMeasurementSanity.js";

describe("estimateMeasurementSanity", () => {
    it("prefers the active plan when manual room dimensions drift far above a small closed room", () => {
        expect(shouldPreferPlanRoomEnvelope({
            planAreaSqFt: 40,
            planWallLinearFeet: 26,
            wallCount: 4,
            closedRoom: true,
            manualWidthFeet: 11,
            manualLengthFeet: 14
        })).toBe(true);
    });

    it("keeps manual room dimensions when they stay close to the active envelope", () => {
        expect(shouldPreferPlanRoomEnvelope({
            planAreaSqFt: 40,
            planWallLinearFeet: 26,
            wallCount: 4,
            closedRoom: true,
            manualWidthFeet: 5,
            manualLengthFeet: 8
        })).toBe(false);
    });

    it("ignores oversized manual kitchen cabinet measurements in a compact room", () => {
        expect(shouldIgnoreKitchenManualCabinetMeasurements({
            roomAreaSqFt: 40,
            wallLinearFeet: 26,
            lowerLinearFeet: 14,
            upperLinearFeet: 10,
            islandLinearFeet: 7
        })).toBe(true);
    });

    it("derives compact fallback cabinet lengths for a kitchenette envelope", () => {
        expect(getKitchenCabinetFallbackLinearFeet({
            roomAreaSqFt: 40,
            wallLinearFeet: 26,
            perimeterLinearFeet: 6,
            explicitCompactLayout: false
        })).toEqual({
            compactEnvelope: true,
            lowerLinearFeet: 5.9,
            upperLinearFeet: 3.3
        });
    });
});