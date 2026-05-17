import { describe, expect, it } from "vitest";

import {
    buildAutomaticRoomInspirationTransferInstruction,
    buildAugmentedInpaintNegativePrompt,
    buildExistingElementBoundaryGuard,
    buildEditPromptFromInstruction,
    buildImportedPhotoEditPrompt,
    buildInpaintPromptWithPhotoContext,
    buildLocalizedAnchorLockInstruction,
    buildProductReferenceHumanInstruction,
    buildRoomInspirationRenovationSpec,
    buildRoomInspirationSourceLockSpec,
    buildRoomInspirationStyleSpec,
    buildRoomInspirationFinishPassPrompt,
    buildRoomInspirationFixturePassPrompt,
    buildRoomInspirationTransferEditPrompt,
    buildRoomInspirationTransferNegativePrompt,
    buildRoomInspirationTransferPrompt,
    buildProductReferencePromptSupplement,
    formatRoomInspirationRenovationSpec,
    prefersInpaintMaskForTargetElement,
    requiresAutomaticTargetLocalizationForTargetElement
} from "./promptPolicy";

describe("prefersInpaintMaskForTargetElement", () => {
    it("requires a mask for robinetterie edits", () => {
        expect(prefersInpaintMaskForTargetElement("Robinetterie")).toBe(true);
    });

    it("requires a mask for douche edits", () => {
        expect(prefersInpaintMaskForTargetElement("Douche")).toBe(true);
    });

    it("requires a mask for meuble lavabo edits", () => {
        expect(prefersInpaintMaskForTargetElement("Meuble lavabo")).toBe(true);
    });

    it("keeps countertop-style installed zones on the masked inpaint path", () => {
        expect(prefersInpaintMaskForTargetElement("Comptoirs")).toBe(true);
        expect(prefersInpaintMaskForTargetElement("Comptoir lavabo")).toBe(true);
        expect(prefersInpaintMaskForTargetElement("Dosseret")).toBe(true);
    });

    it("routes floor and wall tile finish edits through the broader photo edit path", () => {
        expect(prefersInpaintMaskForTargetElement("Tuiles murales")).toBe(false);
        expect(prefersInpaintMaskForTargetElement("PLANCHER")).toBe(false);
        expect(prefersInpaintMaskForTargetElement("Tuiles de sol")).toBe(false);
    });

    it("does not require a mask for broader editable elements", () => {
        expect(prefersInpaintMaskForTargetElement("Éclairage")).toBe(false);
    });

    it("keeps automatic localization only for smaller installed targets that still use masks", () => {
        expect(requiresAutomaticTargetLocalizationForTargetElement("Plancher")).toBe(false);
        expect(requiresAutomaticTargetLocalizationForTargetElement("Tuiles de sol")).toBe(false);
        expect(requiresAutomaticTargetLocalizationForTargetElement("Tuiles murales")).toBe(false);
        expect(requiresAutomaticTargetLocalizationForTargetElement("Dosseret")).toBe(true);
        expect(requiresAutomaticTargetLocalizationForTargetElement("Robinetterie")).toBe(true);
        expect(requiresAutomaticTargetLocalizationForTargetElement("Douche")).toBe(true);
    });

    it("locks floor inpaint prompts to the localized floor field", () => {
        const prompt = buildLocalizedAnchorLockInstruction({
            targetElement: "Plancher",
            anchorPoint: { x: 0.49, y: 0.76 },
            envelope: { width: 0.72, height: 0.22 },
            originalBox: { width: 0.64, height: 0.19 }
        });

        expect(prompt).toContain("49% from the left and 76% from the top");
        expect(prompt).toContain("64% of the image width by 19% of the image height");
        expect(prompt).toContain("72% of the image width by 22% of the image height");
        expect(prompt).toContain("floor-plane perspective");
        expect(prompt).toContain("cabinet toe-kick");
        expect(prompt).toContain("walkable floor surface empty");
        expect(prompt).toContain("cables");
    });

    it("adds floor-specific negative prompts to block invented rugs and cables", () => {
        const prompt = buildAugmentedInpaintNegativePrompt("text", "Plancher");

        expect(prompt).toContain("rug");
        expect(prompt).toContain("runner rug");
        expect(prompt).toContain("extension cord");
        expect(prompt).toContain("wire coil");
        expect(prompt).toContain("loose object on floor");
    });

    it("adds faucet-specific localization guardrails", () => {
        const guard = buildExistingElementBoundaryGuard("Robinetterie", "kitchen");

        expect(guard).toContain("Do not move the faucet to another counter");
        expect(guard).toContain("Do not create a second faucet");
    });

    it("adds faucet-specific negative prompts", () => {
        const prompt = buildAugmentedInpaintNegativePrompt("text", "Robinetterie");

        expect(prompt).toContain("camera angle change");
        expect(prompt).toContain("zoomed in");
        expect(prompt).toContain("oversized faucet");
        expect(prompt).toContain("faucet on dining table");
        expect(prompt).toContain("showroom scale faucet");
        expect(prompt).toContain("floating faucet");
    });

    it("keeps faucet references anchored and scaled to the room", () => {
        const instruction = buildProductReferenceHumanInstruction({
            targetElement: "Robinetterie",
            appearanceSignature: "brushed nickel faucet with curved neck"
        });

        expect(instruction).toContain("analyzed product reference");
        expect(instruction).toContain("same mounting point");
        expect(instruction).toContain("realistic Robinetterie scale");
    });

    it("treats faucet references as style-only supplements", () => {
        const prompt = buildProductReferencePromptSupplement({
            targetElement: "Robinetterie",
            keyAttributes: ["single-handle", "brushed finish"]
        });

        expect(prompt).toContain("Product reference applies to Robinetterie");
        expect(prompt).toContain("Exact reference only");
        expect(prompt).toContain("no lookalike");
        expect(prompt).toContain("Style only; keep the same mounting point and realistic scale");
        expect(prompt).toContain("Prefer this analyzed product over a generic alternative");
    });

    it("forces full vanity cabinet finish coverage for meuble lavabo references", () => {
        const prompt = buildProductReferencePromptSupplement({
            targetElement: "Meuble lavabo",
            dominantColor: "brun",
            material: "bois imitation",
            appearanceSignature: "vanity brun effet bois"
        });

        expect(prompt).toContain("Update all visible cabinet faces inside the existing Meuble lavabo footprint");
        expect(prompt).toContain("wood-look finish");
        expect(prompt).toContain("brun tone");
        expect(prompt.length).toBeLessThan(380);
    });

    it("locks floor references to the same tile scale and layout instead of reinterpreting the format", () => {
        const prompt = buildProductReferencePromptSupplement({
            targetElement: "Plancher",
            productTitle: "Porcelaine 24 x 24 gris mat",
            keyAttributes: ["24 x 24", "gris mat"]
        });

        expect(prompt).toContain("Preserve in-room module size, grout spacing, and floor-plane perspective");
        expect(prompt).toContain("Do not reinterpret the floor format or layout");
        expect(prompt).toContain("large square tile");
        expect(prompt).toContain("straight aligned installation rhythm");
    });

    it("locks faucet inpaint prompts to the clicked base and envelope", () => {
        const prompt = buildLocalizedAnchorLockInstruction({
            targetElement: "Robinetterie",
            anchorPoint: { x: 0.64, y: 0.52 },
            envelope: { width: 0.075, height: 0.164 },
            originalBox: { width: 0.061, height: 0.142 }
        });

        expect(prompt).toContain("64% from the left and 52% from the top");
        expect(prompt).toContain("same sink or countertop hole");
        expect(prompt).toContain("6% of the image width by 14% of the image height");
        expect(prompt).toContain("8% of the image width by 16% of the image height");
        expect(prompt).toContain("same installed height, reach, body volume, and overall silhouette footprint");
        expect(prompt).toContain("about ten percent");
        expect(prompt).toContain("only copy style, finish, and details");
    });

    it("forces single-modification edits to reject global reinterpretation", () => {
        const prompt = buildEditPromptFromInstruction("kitchen", "remove only the stools", "Tabourets");

        expect(prompt).toContain("USER REQUEST (follow this instruction precisely)");
        expect(prompt).toContain("everything else is locked");
        expect(prompt).toContain("If unsure about a detail, make a reasonable interpretation rather than skipping the edit");
        expect(prompt).toContain("Pure removal only");
        expect(prompt).toContain("Do not rotate, tilt, mirror, flip, crop, widen, or reframe");
    });

    it("forces literal wall-tile finish execution for pattern, material, color, sheen, and size", () => {
        const prompt = buildEditPromptFromInstruction(
            "bathroom",
            "Change the wall tile to glossy white hexagonal porcelain 12x24 with thin grout lines.",
            "Tuiles murales"
        );

        expect(prompt).toContain("Treat the requested surface finish attributes as hard requirements");
        expect(prompt).toContain("Match the exact requested tile or surface material family");
        expect(prompt).toContain("Match the exact requested color and tone; do not drift to a nearby color");
        expect(prompt).toContain("Match the exact requested finish (glossy/matte/satin/polished); do not substitute");
        expect(prompt).toContain("Match the exact requested tile shape and laying pattern: hexagonal");
        expect(prompt).toContain("Match the requested tile format and module size");
        expect(prompt).toContain("Keep the wall-tile pattern crisp, straight, and realistically aligned");
        expect(prompt).toContain("Do not return a blurry, low-detail, or washed-out material rendering");
    });

    it("keeps imported photo edits strict and orientation-locked", () => {
        const prompt = buildImportedPhotoEditPrompt({
            instructionText: "remove only the stools",
            analysisText: "kitchen with island and two stools",
            targetElement: "Tabourets",
            roomKind: "kitchen",
            activePhoto: {
                orientationLabel: "landscape",
                width: 1600,
                height: 900
            }
        });

        expect(prompt).toContain("USER REQUEST (follow this instruction precisely)");
        expect(prompt).toContain("Only edit Tabourets");
        expect(prompt).toContain("Source photo is landscape; preserve that orientation");
        expect(prompt).toContain("Preserve aspect ratio 1600x900");
        expect(prompt.match(/USER REQUEST/g) || []).toHaveLength(1);
        expect(prompt.match(/Only edit Tabourets/g) || []).toHaveLength(1);
    });

    it("does not allow addition requests to drift into broader redesigns", () => {
        const prompt = buildImportedPhotoEditPrompt({
            instructionText: "add a slim oak vanity under the mirror",
            analysisText: "bathroom with mirror and empty wall under it",
            targetElement: "Meuble lavabo",
            roomKind: "bathroom"
        });

        expect(prompt).toContain("Add only the requested object in a realistic position");
        expect(prompt).not.toContain("Do not redesign surrounding fixtures, furniture, surfaces, or composition");
        expect(prompt).toContain("If unsure about a detail, make a reasonable interpretation rather than skipping the edit");
    });

    it("keeps countertop object additions anchored to the existing support surface", () => {
        const prompt = buildImportedPhotoEditPrompt({
            instructionText: "add a coffee machine on the existing countertop",
            analysisText: "kitchen with base cabinets, sink, backsplash and one visible countertop run",
            targetElement: "Comptoirs",
            roomKind: "kitchen"
        });

        expect(prompt).toContain("Treat the existing countertop as a support surface only");
        expect(prompt).toContain("Add only the requested movable object on top of the already visible existing countertop surface");
        expect(prompt).toContain("Keep the base cabinets, countertop slab, sink cutout, faucet location, backsplash limits, wall finish, and edge profile exactly unchanged");
        expect(prompt).toContain("Do not generate a new countertop slab, island, cabinet set, shelf, backsplash extension, or second staged vignette");
    });

    it("adds countertop-specific negative prompts to block showroom rebuilds", () => {
        const prompt = buildAugmentedInpaintNegativePrompt("text", "Comptoirs");

        expect(prompt).toContain("extra countertop");
        expect(prompt).toContain("new island");
        expect(prompt).toContain("extra base cabinets");
        expect(prompt).toContain("showroom kitchen display");
    });

    it("builds a full-room inspiration transfer prompt without allowing camera drift", () => {
        const prompt = buildRoomInspirationTransferPrompt({
            instructionText: "Renovate the current room using the inspiration photo materials and furniture.",
            roomKind: "kitchen",
            activePhoto: {
                orientationLabel: "landscape",
                width: 1600,
                height: 900
            },
            inspirationPhoto: {
                width: 1200,
                height: 1600
            }
        });

        expect(prompt).toContain("Image 1 = source kitchen");
        expect(prompt).toContain("Image 2 = style palette only");
        expect(prompt).toContain("HARD SPATIAL LOCK");
        expect(prompt).toContain("Do not add any new floor area");
        expect(prompt).toContain("Remove all old finishes");
        expect(prompt).toContain("No pre-renovation surface leftovers");
        expect(prompt).toContain("Preserve 1600x900 aspect ratio");
        expect(prompt).not.toContain("do not copy its camera or room size");
    });

    it("uses a layout-locking negative prompt for full-room inspiration transfers", () => {
        const prompt = buildRoomInspirationTransferNegativePrompt("text, watermark");

        expect(prompt).toContain("text, watermark");
        expect(prompt).toContain("different room layout");
        expect(prompt).toContain("larger room");
        expect(prompt).toContain("copied inspiration camera");
        expect(prompt).toContain("leftover old cabinets");
        expect(prompt).toContain("leftover old wall finish");
        expect(prompt).toContain("mixed old and new finishes");
        expect(prompt).toContain("partial fixture replacement");
        expect(prompt).not.toContain("global redesign");
    });

    it("builds a layout-preserving edit prompt for full-room inspiration transfers", () => {
        const prompt = buildRoomInspirationTransferEditPrompt({
            instructionText: "Renovate the bathroom with a dark spa mood.",
            sourceAnalysisText: "large vanity on the right, toilet near the tub, window above the tub",
            inspirationAnalysisText: "dark gray tile spa bathroom, integrated tub deck, warm accent lighting",
            roomKind: "bathroom",
            activePhoto: {
                orientationLabel: "portrait",
                width: 1200,
                height: 1600
            }
        });

        expect(prompt).toContain("Renovate the bathroom in this photo");
        expect(prompt).toContain("SPATIAL LOCK: Every wall, floor edge, ceiling line, door frame, window frame");
        expect(prompt).toContain("vanity cabinet, countertop, sink, faucet, mirror, toilet, shower/tub finish, wall tiles, and lighting");
        expect(prompt).toContain("Preserve exact image dimensions");
    });

    it("forces bath-to-shower conversion instead of adding a second wet zone", () => {
        const sourceLockSpec = buildRoomInspirationSourceLockSpec({
            roomKind: "bathroom",
            structuredAnalysis: {
                summary: "bathroom with bathtub on the back wall",
                visibleProgram: "bathtub on back wall, toilet near vanity",
                elements: {
                    Bain: { present: true },
                    Toilettes: { present: true },
                    "Meuble lavabo": { present: true }
                },
                editableZones: ["Bain", "Toilettes", "Meuble lavabo", "Tuiles murales"]
            }
        });
        const styleSpec = buildRoomInspirationStyleSpec({
            roomKind: "bathroom",
            structuredAnalysis: {
                summary: "walk-in shower spa bathroom",
                elements: {
                    Douche: { present: true, description: "frameless walk-in shower" },
                    "Tuiles murales": { present: true, description: "large warm limestone tile" }
                },
                editableZones: ["Douche", "Tuiles murales", "Plancher"]
            }
        });
        const renovationSpec = buildRoomInspirationRenovationSpec({
            roomKind: "bathroom",
            sourceLockSpec,
            styleSpec,
            userInstruction: "replace the bath area by a shower area"
        });
        const prompt = buildRoomInspirationTransferEditPrompt({
            instructionText: "replace the bath area by a shower area",
            roomKind: "bathroom",
            renovationSpec,
            styleSpec
        });

        expect(renovationSpec.wetZonePlan?.strategy).toBe("shower-replaces-bath");
        expect(prompt).toContain("Renovate the bathroom");
        expect(prompt).toContain("SPATIAL LOCK: Every wall, floor edge, ceiling line");
    });

    it("builds a room-transfer prompt that focuses on model finishes and fixtures without copying layout", () => {
        const prompt = buildRoomInspirationTransferEditPrompt({
            instructionText: "Renovate the bathroom with a dark spa mood.",
            sourceAnalysisText: "large vanity on the right, toilet near the tub, window above the tub",
            inspirationAnalysisText: "dark gray tile spa bathroom, integrated tub deck, warm accent lighting",
            roomKind: "bathroom",
            activePhoto: {
                orientationLabel: "portrait",
                width: 1200,
                height: 1600
            }
        });

        expect(prompt).toContain("vanity cabinet, countertop, sink, faucet, mirror, toilet, shower/tub finish, wall tiles, and lighting");
        expect(prompt).toContain("mirror");
    });

    it("builds a text-guided flux room-transfer edit prompt without referencing a missing inspiration image", () => {
        const prompt = buildRoomInspirationTransferEditPrompt({
            instructionText: "Renovate the bathroom with a dark spa mood.",
            sourceAnalysisText: "large vanity on the right, toilet near the tub, window above the tub",
            inspirationAnalysisText: "dark gray tile spa bathroom, floating walnut vanity, integrated lighting, frameless shower glass",
            roomKind: "bathroom",
            inspirationImageAttached: false,
            activePhoto: {
                orientationLabel: "portrait",
                width: 1200,
                height: 1600
            }
        });

        expect(prompt).not.toContain("Use image 2 only as the inspiration room photo");
        expect(prompt).toContain("Renovate the bathroom");
        expect(prompt).toContain("Do not just recolor");
    });

    it("builds an automatic concise strict instruction for room inspiration transfers", () => {
        const instruction = buildAutomaticRoomInspirationTransferInstruction({
            roomKind: "bathroom",
            userInstruction: "favor a darker spa mood"
        });

        expect(instruction).toContain("Apply the inspiration style onto this bathroom");
        expect(instruction).toContain("Keep exact room, camera, all doors, windows, and openings");
        expect(instruction).toContain("Do not just recolor");
        expect(instruction).toContain("User preference:");
    });

    it("builds a text-guided automatic room-transfer instruction for flux", () => {
        const instruction = buildAutomaticRoomInspirationTransferInstruction({
            roomKind: "kitchen",
            userInstruction: "favor warm oak and a more architectural look",
            inspirationImageAttached: false
        });

        expect(instruction).toContain("Apply the inspiration style onto this kitchen");
        expect(instruction).toContain("Do not just recolor");
    });

    it("builds a text-guided finish pass without missing image references when source-lock is unavailable", () => {
        const prompt = buildRoomInspirationFinishPassPrompt({
            instructionText: "Renovate the kitchen from the model photo.",
            sourceAnalysisText: "Visible source elements available for renovation: Armoires, Comptoirs, Dosseret.",
            inspirationAnalysisText: "Inspiration finish and fixture cues: Armoires: white oak; Comptoirs: honed quartz.",
            roomKind: "kitchen",
            inspirationImageAttached: false,
            sourceLockEnabled: false
        });

        expect(prompt).not.toContain("Use image 1 as the original source photo");
        expect(prompt).toContain("Continue renovating this kitchen");
    });

    it("builds a fixture-first pass prompt for bathroom inspiration transfers", () => {
        const prompt = buildRoomInspirationFixturePassPrompt({
            instructionText: "Renovate the bathroom from the model photo.",
            sourceAnalysisText: "Visible source elements available for renovation: Meuble lavabo, Lavabo, Comptoir lavabo, Bain, Toilettes, Tuiles murales.",
            inspirationAnalysisText: "Inspiration finish and fixture cues: Meuble lavabo: floating walnut vanity; Lavabo: double vessel sinks; Tuiles murales: dark wall tile.",
            roomKind: "bathroom",
            activePhoto: { orientationLabel: "portrait", width: 1200, height: 1600 }
        });

        expect(prompt).toContain("Renovate the bathroom fixtures in this photo");
        expect(prompt).toContain("Change the vanity cabinet shape and material, countertop, sink, faucet, mirror, toilet style, and shower/tub finish");
        expect(prompt).toContain("Do not just recolor");
    });

    it("builds fixture and finish passes that explicitly reuse model attributes without changing the room shell", () => {
        const fixturePrompt = buildRoomInspirationFixturePassPrompt({
            instructionText: "Renovate the kitchen from the model photo.",
            sourceAnalysisText: "Visible source elements available for renovation: Armoires, Comptoirs, Dosseret.",
            inspirationAnalysisText: "Inspiration finish and fixture cues: Armoires: white oak; Comptoirs: honed quartz.",
            roomKind: "kitchen",
        });
        const finishPrompt = buildRoomInspirationFinishPassPrompt({
            instructionText: "Renovate the kitchen from the model photo.",
            sourceAnalysisText: "Visible source elements available for renovation: Armoires, Comptoirs, Dosseret.",
            inspirationAnalysisText: "Inspiration finish and fixture cues: Armoires: white oak; Comptoirs: honed quartz.",
            roomKind: "kitchen"
        });

        expect(fixturePrompt).toContain("countertop");
        expect(fixturePrompt).toContain("SPATIAL LOCK: Every wall, floor edge, ceiling line, door frame, window frame");
        expect(finishPrompt).toContain("backsplash");
        expect(finishPrompt).toContain("one coherent renovation");
    });

    it("injects visible renovation scope and style coherence into room-transfer prompts when specs are available", () => {
        const sourceLockSpec = buildRoomInspirationSourceLockSpec({
            roomKind: "kitchen",
            structuredAnalysis: {
                elements: {
                    Armoires: { present: true },
                    Comptoirs: { present: true },
                    Dosseret: { present: true },
                    Plancher: { present: true }
                },
                editableZones: ["Armoires", "Comptoirs", "Dosseret", "Plancher"]
            }
        });
        const styleSpec = buildRoomInspirationStyleSpec({
            roomKind: "kitchen",
            structuredAnalysis: {
                summary: "warm white oak kitchen with honed quartz",
                elements: {
                    Armoires: { present: true, description: "white oak slab fronts" },
                    Comptoirs: { present: true, description: "honed pale quartz" }
                }
            }
        });
        const renovationSpec = buildRoomInspirationRenovationSpec({
            roomKind: "kitchen",
            sourceLockSpec,
            styleSpec
        });
        const prompt = buildRoomInspirationTransferEditPrompt({
            instructionText: "Renovate the kitchen from the model photo.",
            roomKind: "kitchen",
            renovationSpec,
            styleSpec
        });

        expect(prompt).toContain("Replace cabinet door style, profile, shape, and material");
        expect(prompt).toContain("white oak slab fronts");
        expect(prompt).toContain("honed pale quartz");
    });

    it("builds a compact source-lock spec for room inspiration transfers", () => {
        const spec = buildRoomInspirationSourceLockSpec({
            roomKind: "bathroom",
            structuredAnalysis: {
                summary: "salle de bain claire avec vanite a droite",
                cameraViewpoint: "vue oblique depuis l'entree",
                visibleProgram: "vanite a droite, bain au fond, toilette au centre",
                spatialLayout: {
                    placements: {
                        "Meuble lavabo": {},
                        Bain: {},
                        Toilettes: {}
                    }
                },
                editableZones: ["Meuble lavabo", "Lavabo", "Toilettes", "Tuiles murales"],
                elements: {
                    "Meuble lavabo": { present: true },
                    Lavabo: { present: true },
                    Toilettes: { present: true },
                    Bain: { present: true }
                }
            },
            roomDimensions: { widthFeet: "8", lengthFeet: "10", heightFeet: "8" }
        });

        expect(spec.layoutLock.anchors).toContain("Meuble lavabo");
        expect(spec.visibleTargets).toContain("Toilettes");
        expect(spec.roomDimensions.widthFeet).toBe("8");
    });

    it("builds a compact style-transfer spec and fused renovation spec", () => {
        const sourceLockSpec = buildRoomInspirationSourceLockSpec({
            roomKind: "bathroom",
            structuredAnalysis: {
                elements: {
                    "Meuble lavabo": { present: true },
                    Lavabo: { present: true },
                    Toilettes: { present: true },
                    Bain: { present: true },
                    "Tuiles murales": { present: true }
                },
                editableZones: ["Meuble lavabo", "Lavabo", "Toilettes", "Bain", "Tuiles murales", "Plancher"]
            }
        });
        const styleSpec = buildRoomInspirationStyleSpec({
            roomKind: "bathroom",
            structuredAnalysis: {
                summary: "salle de bain spa sombre",
                elements: {
                    "Meuble lavabo": { present: true, description: "vanite flottante en noyer" },
                    Lavabo: { present: true, description: "double vasques posees" },
                    "Tuiles murales": { present: true, description: "grandes tuiles murales anthracite" }
                }
            }
        });
        const spec = buildRoomInspirationRenovationSpec({
            roomKind: "bathroom",
            sourceLockSpec,
            styleSpec,
            userInstruction: "keep it warm and bright"
        });
        const specText = formatRoomInspirationRenovationSpec(spec);

        expect(spec.replacementPlan.mandatoryTargets).toContain("Toilettes");
        expect(spec.replacementPlan.finishTargets).toContain("Tuiles murales");
        expect(spec.hardRules).toContain("modify visible wall tiles when present");
        expect(specText).toContain("styleTransfer");
    });

    it("builds a finish-second pass prompt for bathroom inspiration transfers", () => {
        const prompt = buildRoomInspirationFinishPassPrompt({
            instructionText: "Complete the bathroom renovation from the model photo.",
            sourceAnalysisText: "Visible source elements available for renovation: Meuble lavabo, Lavabo, Comptoir lavabo, Bain, Toilettes, Tuiles murales.",
            inspirationAnalysisText: "Inspiration finish and fixture cues: Tuiles murales: dark wall tile; Plancher: warm stone floor.",
            roomKind: "bathroom",
            activePhoto: { orientationLabel: "portrait", width: 1200, height: 1600 },
            sourceLockEnabled: true
        });

        expect(prompt).toContain("Continue renovating this bathroom");
        expect(prompt).toContain("wall tiles, floor, shower wall finish");
        expect(prompt).toContain("SPATIAL LOCK: Every wall, floor edge, ceiling line, door frame, window frame");
        expect(prompt).toContain("Do not undo any fixture change from the previous pass");
    });

    it("keeps inpaint prompts constrained to the single requested change", () => {
        const prompt = buildInpaintPromptWithPhotoContext({
            basePrompt: "remove only the stools",
            analysisText: "kitchen with stools in front of the island",
            targetElement: "Tabourets",
            roomKind: "kitchen"
        });

        expect(prompt).toContain("everything else is locked");
        expect(prompt).toContain("If unsure about a detail, make a reasonable interpretation rather than skipping the edit");
    });
});