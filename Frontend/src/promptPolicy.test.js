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

        expect(prompt).toContain("Execute exactly");
        expect(prompt).toContain("everything else is locked");
        expect(prompt).toContain("Literal execution only");
        expect(prompt).toContain("Pure removal only");
        expect(prompt).toContain("Do not rotate, tilt, mirror, flip, crop, widen, or reframe");
        expect(prompt).toContain("If ambiguous, keep image unchanged");
    });

    it("forces literal wall-tile finish execution for pattern, material, color, sheen, and size", () => {
        const prompt = buildEditPromptFromInstruction(
            "bathroom",
            "Change the wall tile to glossy white hexagonal porcelain 12x24 with thin grout lines.",
            "Tuiles murales"
        );

        expect(prompt).toContain("Treat the requested surface finish attributes as hard requirements");
        expect(prompt).toContain("Match the exact requested tile or surface material family");
        expect(prompt).toContain("Match the exact requested color and tone family");
        expect(prompt).toContain("Match the exact requested finish and reflectance");
        expect(prompt).toContain("Match the exact requested tile shape and laying pattern: hexagonal");
        expect(prompt).toContain("Match the requested tile format and module size");
        expect(prompt).toContain("Keep the wall-tile pattern crisp, straight, and realistically aligned");
        expect(prompt).toContain("Do not add shelves, niches, ledges, soap dishes, hooks, rails");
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

        expect(prompt).toContain("Execute exactly");
        expect(prompt).toContain("Only edit Tabourets");
        expect(prompt).toContain("Source photo is landscape; preserve that orientation");
        expect(prompt).toContain("Preserve aspect ratio 1600x900");
        expect(prompt.match(/Execute exactly/g) || []).toHaveLength(1);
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
        expect(prompt).toContain("If ambiguous, keep image unchanged");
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

        expect(prompt).toContain("Image 1 = real source kitchen (geometry base)");
        expect(prompt).toContain("Image 2 = inspiration (style only)");
        expect(prompt).toContain("Keep exact room shell, walls, openings, ceiling");
        expect(prompt).toContain("Do not enlarge or reshape the room");
        expect(prompt).toContain("Remove all old finishes and fixtures that conflict");
        expect(prompt).toContain("No pre-renovation leftovers");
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

        expect(prompt).toContain("Edit this bathroom photo using source as geometry/camera base.");
        expect(prompt).toContain("Do not copy inspiration camera or room size");
        expect(prompt).toContain("changing only tile color is not enough and counts as a failed result");
        expect(prompt).toContain("replace the vanity cabinet, sink or basin, vanity countertop, faucet, mirror, lighting, toilet, tub or shower finish language");
        expect(prompt).toContain("Treat the entire visible bathroom as one coordinated renovation project");
        expect(prompt).toContain("Do not leave a mixed before-and-after room");
        expect(prompt).toContain("Source geometry always wins");
        expect(prompt).toContain("Preserve 1200x1600");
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
        expect(prompt).toContain("Wet-zone conversion rule: convert the existing bathtub area into the shower area inside the same wet-zone footprint.");
        expect(prompt).toContain("Remove the bathtub completely instead of keeping it beside a newly added shower.");
        expect(prompt).toContain("Do not add a separate extra shower elsewhere in the room.");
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

        expect(prompt).toContain("Image 2 = inspiration for materials, fixtures, lighting, and finishes only.");
        expect(prompt).toContain("wall tiles, floor, toilet, vanity material/shape");
        expect(prompt).toContain("mirror");
        expect(prompt).toContain("Transfer inspiration's wall tiles, floor, toilet");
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
        expect(prompt).toContain("Use analyzed inspiration direction");
        expect(prompt).toContain("The inspiration photo is not attached to this model call");
        expect(prompt).toContain("Do not reduce this request to a minor relighting, recolor, shadow tweak");
        expect(prompt).toContain("changing only tile color is not enough and counts as a failed result");
    });

    it("builds an automatic concise strict instruction for room inspiration transfers", () => {
        const instruction = buildAutomaticRoomInspirationTransferInstruction({
            roomKind: "bathroom",
            userInstruction: "favor a darker spa mood"
        });

        expect(instruction).toContain("Fully renovate this existing bathroom.");
        expect(instruction).toContain("Keep the exact same room layout");
        expect(instruction).toContain("Do not move the tub, shower, toilet, vanity, window, or door positions.");
        expect(instruction).toContain("Do not copy the inspiration photo composition or room geometry.");
        expect(instruction).toContain("Treat the entire visible bathroom as one coordinated renovation project");
        expect(instruction).toContain("Every updated element must share a compatible material palette");
        expect(instruction).toContain("changing only tile color is not enough and counts as a failed result");
        expect(instruction).toContain("Additional preference to honor only if it fits the real room");
    });

    it("builds a text-guided automatic room-transfer instruction for flux", () => {
        const instruction = buildAutomaticRoomInspirationTransferInstruction({
            roomKind: "kitchen",
            userInstruction: "favor warm oak and a more architectural look",
            inspirationImageAttached: false
        });

        expect(instruction).toContain("Use only the analyzed model-room direction for style transfer");
        expect(instruction).toContain("The inspiration photo is not attached to this model call");
        expect(instruction).toContain("Do not reduce this request to a minor relighting, recolor, shadow tweak");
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
        expect(prompt).not.toContain("Keep using image 2 only as the inspiration photo");
        expect(prompt).toContain("Keep using the analyzed inspiration direction below");
        expect(prompt).toContain("The inspiration photo is not attached to this model call");
    });

    it("builds a fixture-first pass prompt for bathroom inspiration transfers", () => {
        const prompt = buildRoomInspirationFixturePassPrompt({
            instructionText: "Renovate the bathroom from the model photo.",
            sourceAnalysisText: "Visible source elements available for renovation: Meuble lavabo, Lavabo, Comptoir lavabo, Bain, Toilettes, Tuiles murales.",
            inspirationAnalysisText: "Inspiration finish and fixture cues: Meuble lavabo: floating walnut vanity; Lavabo: double vessel sinks; Tuiles murales: dark wall tile.",
            roomKind: "bathroom",
            activePhoto: { orientationLabel: "portrait", width: 1200, height: 1600 }
        });

        expect(prompt).toContain("Pass 1 of 2");
        expect(prompt).toContain("replace the vanity cabinet, vanity countertop, sink or basin, faucet, mirror, toilet, tub appearance");
        expect(prompt).toContain("Do not leave the old toilet, old tub, old vanity, old sink, or old shower treatment unchanged");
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

        expect(fixturePrompt).toContain("Use image 2 only as the inspiration photo");
        expect(fixturePrompt).toContain("countertop material");
        expect(fixturePrompt).toContain("same source-room positions");
        expect(finishPrompt).toContain("backsplash palette and pattern");
        expect(finishPrompt).toContain("overall kitchen ambiance");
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

        expect(prompt).toContain("Mandatory visible renovation scope: replace or redesign these source-room elements in place when they are visible: Armoires, Comptoirs, Dosseret, Plancher.");
        expect(prompt).toContain("Coherent inspiration direction: unify the renovated room around this style summary: warm white oak kitchen with honed quartz.");
        expect(prompt).toContain("Carry these inspiration cues across the room instead of applying them to only one corner: Armoires: white oak slab fronts; Comptoirs: honed pale quartz.");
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

        expect(prompt).toContain("Pass 2 of 2");
        expect(prompt).toContain("Use image 1 as the original source photo and treat it as the absolute truth for camera angle, zoom, crop, framing, room dimensions, wall positions, entry door, windows, and all visible openings");
        expect(prompt).toContain("Use image 2 as the intermediate renovation image that already contains the fixture replacements to preserve");
        expect(prompt).toContain("Use image 3 only as the inspiration photo");
        expect(prompt).toContain("image 1 wins for geometry, openings, door visibility, window positions, camera angle, zoom level, crop, and room size");
        expect(prompt).toContain("wall tiles, shower wall finish, tub surround finish, floor");
        expect(prompt).toContain("Do not leave the old wall tiles, old tub surround, old shower wall finish, or old floor visible");
        expect(prompt).toContain("Do not let any visible door, entry door, window, wall edge, ceiling edge, or opening disappear");
        expect(prompt).toContain("do not undo any replaced fixture from pass 1");
    });

    it("keeps inpaint prompts constrained to the single requested change", () => {
        const prompt = buildInpaintPromptWithPhotoContext({
            basePrompt: "remove only the stools",
            analysisText: "kitchen with stools in front of the island",
            targetElement: "Tabourets",
            roomKind: "kitchen"
        });

        expect(prompt).toContain("Execute exactly");
        expect(prompt).toContain("If ambiguous, keep image unchanged");
    });
});