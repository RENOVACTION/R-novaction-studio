import { describe, expect, it } from "vitest";

import { buildCompactKitchenetteEstimateProfile } from "./compactKitchenetteRules.js";

describe("compactKitchenetteRules", () => {
    it("builds a compact kitchenette profile for a small kitchenette conversion", () => {
        const profile = buildCompactKitchenetteEstimateProfile({
            roomKind: "kitchen",
            sourceLabel: "Repère chantier compact",
            metrics: { areaSqFt: 55 },
            cabinetEstimate: {
                wallMountedLowerLinearFeet: 5,
                upperLinearFeet: 3,
                islandLinearFeet: 0
            },
            countertopProject: {
                totalInstalledAreaSqFt: 10.6
            },
            tileProject: {
                backsplashAreaSqFt: 16,
                floorAreaSqFt: 44
            }
        });

        expect(profile).not.toBeNull();
        expect(profile.profileLabel).toContain("Cuisinette compacte");
        expect(profile.materialTotals.low).toBeGreaterThan(3400);
        expect(profile.materialTotals.high).toBeLessThan(5200);
        expect(profile.laborTotals.low).toBeGreaterThan(5800);
        expect(profile.laborTotals.high).toBeLessThan(8400);
    });

    it("returns null for a standard larger kitchen", () => {
        const profile = buildCompactKitchenetteEstimateProfile({
            roomKind: "kitchen",
            metrics: { areaSqFt: 145 },
            cabinetEstimate: {
                wallMountedLowerLinearFeet: 12,
                upperLinearFeet: 10,
                islandLinearFeet: 4
            },
            countertopProject: {
                totalInstalledAreaSqFt: 41
            },
            tileProject: {
                backsplashAreaSqFt: 28,
                floorAreaSqFt: 90
            }
        });

        expect(profile).toBeNull();
    });

    it("accepts compact rooms when the floor quantity falls back to the room envelope", () => {
        const profile = buildCompactKitchenetteEstimateProfile({
            roomKind: "kitchen",
            metrics: { areaSqFt: 40 },
            cabinetEstimate: {
                wallMountedLowerLinearFeet: 5.9,
                upperLinearFeet: 3.3,
                islandLinearFeet: 0
            },
            countertopProject: {
                totalInstalledAreaSqFt: 19.1
            },
            tileProject: {
                backsplashAreaSqFt: 18,
                floorAreaSqFt: 0
            }
        });

        expect(profile).not.toBeNull();
        expect(profile.summaryLines).toContain("40.0 pi² plancher");
    });
});