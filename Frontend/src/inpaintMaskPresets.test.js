import { describe, expect, it } from "vitest";

import {
    getAutomaticInpaintMaskPreset,
    getAutomaticInpaintMaskBounds,
    supportsAutomaticInpaintMaskForTargetElement
} from "./inpaintMaskPresets";

describe("inpaint mask presets", () => {
    it("supports automatic masks for localized fixture and surface targets", () => {
        expect(supportsAutomaticInpaintMaskForTargetElement("Robinetterie")).toBe(true);
        expect(supportsAutomaticInpaintMaskForTargetElement("Dosseret")).toBe(true);
        expect(supportsAutomaticInpaintMaskForTargetElement("Plancher")).toBe(true);
        expect(supportsAutomaticInpaintMaskForTargetElement("Armoires")).toBe(true);
        expect(supportsAutomaticInpaintMaskForTargetElement("Éclairage")).toBe(false);
    });

    it("builds a localized preset for robinetterie", () => {
        const preset = getAutomaticInpaintMaskPreset({
            targetElement: "Robinetterie",
            roomKind: "kitchen",
            width: 1024,
            height: 1024,
            orientationLabel: "paysage",
            anchorPoint: { x: 0.64, y: 0.52 }
        });

        expect(preset).not.toBeNull();
        expect(preset.base.height).toBeGreaterThan(0);
        expect(preset.oval.width).toBeGreaterThan(0);
        expect(preset.oval.height).toBeGreaterThan(0);
        expect(preset.focusZoom).toBeGreaterThan(1);
        expect(preset.oval.width).toBeLessThan(120);
        expect(preset.base.y + preset.base.height).toBeCloseTo(1024 * 0.52, 1);
        expect(preset.oval.y + preset.oval.height).toBeLessThan(preset.base.y + preset.base.height);
        expect(preset.anchorPoint.x).toBeCloseTo(0.64, 2);
    });

    it("returns no preset for unrelated targets", () => {
        expect(getAutomaticInpaintMaskPreset({
            targetElement: "Éclairage",
            roomKind: "bathroom",
            width: 1200,
            height: 1600
        })).toBeNull();
    });

    it("requires an explicit anchor point for faucet presets", () => {
        expect(getAutomaticInpaintMaskPreset({
            targetElement: "Robinetterie",
            roomKind: "kitchen",
            width: 1024,
            height: 1024,
            orientationLabel: "paysage"
        })).toBeNull();
    });

    it("builds a generic preset for kitchen backsplash targets without an explicit anchor", () => {
        const preset = getAutomaticInpaintMaskPreset({
            targetElement: "Dosseret",
            roomKind: "kitchen",
            width: 1600,
            height: 900,
            orientationLabel: "paysage"
        });
        const bounds = getAutomaticInpaintMaskBounds(preset);

        expect(preset).not.toBeNull();
        expect(Array.isArray(preset.shapes)).toBe(true);
        expect(bounds.width).toBeGreaterThan(500);
        expect(bounds.height).toBeLessThan(220);
        expect(preset.focusZoom).toBeGreaterThan(1);
    });

    it("keeps a localized faucet preset close to the detected box", () => {
        const preset = getAutomaticInpaintMaskPreset({
            targetElement: "Robinetterie",
            roomKind: "kitchen",
            width: 1024,
            height: 1024,
            orientationLabel: "paysage",
            anchorPoint: { x: 0.62, y: 0.53 },
            localizationBox: {
                x: 0.585,
                y: 0.395,
                width: 0.07,
                height: 0.15
            }
        });

        const bounds = getAutomaticInpaintMaskBounds(preset);

        expect(preset).not.toBeNull();
        expect(bounds.x).toBeGreaterThan(1024 * 0.54);
        expect(bounds.x + bounds.width).toBeLessThan(1024 * 0.69);
        expect(bounds.y).toBeGreaterThan(1024 * 0.34);
        expect(bounds.y + bounds.height).toBeLessThan(1024 * 0.58);
    });

    it("centers a localized backsplash preset on the detected wall band and widens it for under-cabinet edits", () => {
        const preset = getAutomaticInpaintMaskPreset({
            targetElement: "Dosseret",
            roomKind: "kitchen",
            width: 1200,
            height: 900,
            orientationLabel: "paysage",
            localizationBox: {
                x: 0.18,
                y: 0.26,
                width: 0.44,
                height: 0.12
            }
        });

        const bounds = getAutomaticInpaintMaskBounds(preset);
        const detectedCenterY = 900 * (0.26 + (0.12 / 2));
        const maskCenterY = bounds.y + (bounds.height / 2);

        expect(preset).not.toBeNull();
        expect(maskCenterY).toBeCloseTo(detectedCenterY, 0);
        expect(bounds.width).toBeGreaterThan(650);
        expect(bounds.height).toBeLessThan(180);
        expect(bounds.y).toBeLessThan(900 * 0.35);
        expect(bounds.y + bounds.height).toBeLessThan(900 * 0.43);
    });

    it("keeps a localized compact portrait backsplash mask tight enough to avoid the adjacent blank wall", () => {
        const preset = getAutomaticInpaintMaskPreset({
            targetElement: "Dosseret",
            roomKind: "kitchen",
            width: 627,
            height: 859,
            orientationLabel: "portrait",
            localizationBox: {
                x: 0.19,
                y: 0.39,
                width: 0.18,
                height: 0.11
            }
        });

        const bounds = getAutomaticInpaintMaskBounds(preset);

        expect(preset).not.toBeNull();
        expect(bounds.width).toBeGreaterThan(90);
        expect(bounds.width).toBeLessThan(627 * 0.34);
        expect(bounds.height).toBeGreaterThan(40);
        expect(bounds.height).toBeLessThan(859 * 0.15);
        expect(bounds.x).toBeLessThan(627 * 0.2);
        expect(bounds.x + bounds.width).toBeLessThan(627 * 0.43);
    });

    it("builds a tapered floor preset so floor masks follow room perspective instead of a flat block", () => {
        const preset = getAutomaticInpaintMaskPreset({
            targetElement: "Plancher",
            roomKind: "bathroom",
            width: 1200,
            height: 900,
            orientationLabel: "paysage"
        });
        const bounds = getAutomaticInpaintMaskBounds(preset);

        expect(preset).not.toBeNull();
        expect(Array.isArray(preset.shapes)).toBe(true);
        expect(preset.shapes).toHaveLength(2);
        expect(preset.shapes[0].width).toBeLessThan(preset.shapes[1].width);
        expect(bounds.y).toBeGreaterThan(900 * 0.52);
        expect(bounds.y + bounds.height).toBeGreaterThan(900 * 0.86);
        expect(bounds.width).toBeGreaterThan(800);
    });

    it("keeps portrait kitchen floor presets centered so fallback masks stay on the walkable floor field", () => {
        const preset = getAutomaticInpaintMaskPreset({
            targetElement: "Plancher",
            roomKind: "kitchen",
            width: 627,
            height: 859,
            orientationLabel: "portrait"
        });
        const bounds = getAutomaticInpaintMaskBounds(preset);

        expect(preset).not.toBeNull();
        expect(bounds.width).toBeLessThan(627 * 0.68);
        expect(bounds.x).toBeGreaterThanOrEqual(627 * 0.16);
        expect(bounds.x + bounds.width).toBeLessThanOrEqual(627 * 0.84);
        expect(bounds.y).toBeGreaterThan(859 * 0.62);
        expect(bounds.y + bounds.height).toBeGreaterThan(859 * 0.9);
    });
});