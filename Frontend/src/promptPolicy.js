export const DEFAULT_IMAGE_EDIT_GUARDRAIL = "Preserve 100% of the original except the one requested change: same angle, zoom, framing, proportions, perspective, lighting, colors, textures, background, objects, and details. Add, remove, move, or redraw nothing else. If impossible, keep the image unchanged.";

const DEFAULT_IMAGE_EDIT_NEGATIVE_GUARDRAIL = [
    "camera angle change",
    "different viewpoint",
    "zoomed in",
    "zoomed out",
    "crop",
    "reframed composition",
    "changed perspective",
    "different lens",
    "new furniture",
    "new decor",
    "extra accessories",
    "extra objects",
    "unrequested removal",
    "unrequested addition",
    "global redesign",
    "restyled room",
    "approximate alternative edit",
    "wrong object changed",
    "replacement when removal requested",
    "removal when addition requested",
    "changed lighting",
    "changed shadows",
    "changed background"
].join(", ");

function normalizeForMatching(value) {
    return String(value || "")
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()
        .trim();
}

function isFloorTargetElement(targetElement = "") {
    const normalizedTargetElement = normalizeForMatching(targetElement);
    return normalizedTargetElement === "plancher" || normalizedTargetElement === "tuiles de sol";
}

function getRoomLabel(roomKind) {
    return roomKind === "bathroom" ? "bathroom" : "kitchen";
}

function buildFullRoomFixtureReplacementDirective(roomKind = "kitchen") {
    if (roomKind === "bathroom") {
        return [
            "For a bathroom full renovation, changing only tile color is not enough and counts as a failed result.",
            "When visible in the source photo, replace the vanity cabinet, sink or basin, vanity countertop, faucet, mirror, lighting, toilet, tub or shower finish language, wall finishes, and floor finishes so the room reads as truly renovated.",
            "Do not leave the old vanity, old sink, old countertop, old toilet, old tub surround, or old faucet unchanged if the inspiration implies a new equivalent.",
            "If the renovation direction calls for a shower instead of a tub, convert the existing bathtub area into the shower area in the same wet-zone footprint and remove the tub completely.",
            "If the renovation direction calls for a tub instead of a shower, convert the existing shower footprint into the bath area and remove the shower completely.",
            "Do not keep the old wet fixture and add a second new wet fixture unless the request explicitly requires both a tub and a shower.",
            "Keep each fixture in the same physical location, but update its design, material, silhouette, and finish to match the inspiration direction."
        ].join(" ");
    }

    return [
        "For a kitchen full renovation, changing only tile color is not enough and counts as a failed result.",
        "When visible in the source photo, replace the cabinet fronts, countertop, backsplash, sink, faucet, lighting, hardware, and floor finish so the room reads as truly renovated.",
        "Do not leave the old cabinets, old countertop, old sink, or old faucet unchanged if the inspiration implies a new equivalent.",
        "Keep each major element in the same physical location, but update its design, material, silhouette, and finish to match the inspiration direction."
    ].join(" ");
}

function toCompactString(value) {
    return String(value || "")
        .replace(/\s+/g, " ")
        .trim();
}

function normalizeSpecStringArray(values, limit = 10) {
    return Array.from(new Set((Array.isArray(values) ? values : [])
        .map((value) => toCompactString(value))
        .filter(Boolean)))
        .slice(0, limit);
}

function normalizeRoomDimensionSpec(roomDimensions = null) {
    if (!roomDimensions || typeof roomDimensions !== "object") {
        return null;
    }

    const widthFeet = toCompactString(roomDimensions.widthFeet);
    const lengthFeet = toCompactString(roomDimensions.lengthFeet);
    const heightFeet = toCompactString(roomDimensions.heightFeet);

    if (!widthFeet && !lengthFeet && !heightFeet) {
        return null;
    }

    return {
        widthFeet: widthFeet || undefined,
        lengthFeet: lengthFeet || undefined,
        heightFeet: heightFeet || undefined
    };
}

function getMandatoryRoomRenovationTargets(roomKind = "kitchen") {
    return roomKind === "bathroom"
        ? ["Meuble lavabo", "Lavabo", "Comptoir lavabo", "Toilettes", "Bain", "Douche", "Robinetterie", "Éclairage", "Tuiles murales", "Plancher"]
        : ["Armoires", "Comptoirs", "Dosseret", "Évier", "Robinetterie", "Éclairage", "Plancher"];
}

function getFinishFocusedTargets(roomKind = "kitchen") {
    return roomKind === "bathroom"
        ? ["Tuiles murales", "Douche", "Bain", "Plancher", "Éclairage"]
        : ["Dosseret", "Plancher", "Éclairage", "Armoires", "Comptoirs"];
}

export function buildRoomInspirationSourceLockSpec({
    roomKind = "kitchen",
    structuredAnalysis = null,
    fallbackText = "",
    roomDimensions = null
} = {}) {
    const placements = structuredAnalysis?.spatialLayout?.placements && typeof structuredAnalysis.spatialLayout.placements === "object"
        ? Object.keys(structuredAnalysis.spatialLayout.placements).slice(0, 8)
        : [];
    const visibleTargets = structuredAnalysis?.elements && typeof structuredAnalysis.elements === "object"
        ? Object.entries(structuredAnalysis.elements)
            .filter(([, value]) => value?.present)
            .map(([key]) => key)
        : [];

    return {
        roomKind,
        summary: toCompactString(structuredAnalysis?.summary || fallbackText),
        cameraLock: {
            viewpoint: toCompactString(structuredAnalysis?.cameraViewpoint || "keep exact source viewpoint"),
            framing: "keep exact source framing",
            orientation: "keep exact source orientation"
        },
        layoutLock: {
            visibleProgram: toCompactString(structuredAnalysis?.visibleProgram || "keep exact visible source program"),
            anchors: normalizeSpecStringArray(placements),
            roomShell: "keep exact source shell and fixture positions"
        },
        visibleTargets: normalizeSpecStringArray(visibleTargets),
        editableZones: normalizeSpecStringArray(structuredAnalysis?.editableZones),
        roomDimensions: normalizeRoomDimensionSpec(roomDimensions)
    };
}

export function buildRoomInspirationStyleSpec({
    roomKind = "kitchen",
    structuredAnalysis = null,
    fallbackText = ""
} = {}) {
    const styleElements = structuredAnalysis?.elements && typeof structuredAnalysis.elements === "object"
        ? Object.entries(structuredAnalysis.elements)
            .filter(([, value]) => value?.present && typeof value?.description === "string" && value.description.trim())
            .slice(0, 10)
            .reduce((entries, [key, value]) => {
                entries[key] = toCompactString(value.description);
                return entries;
            }, {})
        : {};

    return {
        roomKind,
        styleSummary: toCompactString(structuredAnalysis?.summary || fallbackText),
        visibleProgram: toCompactString(structuredAnalysis?.visibleProgram || "style only, never geometry"),
        styleElements,
        translationTargets: normalizeSpecStringArray(structuredAnalysis?.editableZones)
    };
}

export function buildRoomInspirationRenovationSpec({
    roomKind = "kitchen",
    sourceLockSpec = null,
    styleSpec = null,
    userInstruction = ""
} = {}) {
    const visibleTargets = normalizeSpecStringArray([
        ...(sourceLockSpec?.visibleTargets || []),
        ...(sourceLockSpec?.editableZones || [])
    ], 12);
    const mandatoryTargets = getMandatoryRoomRenovationTargets(roomKind)
        .filter((target) => visibleTargets.includes(target));
    const finishTargets = getFinishFocusedTargets(roomKind)
        .filter((target) => visibleTargets.includes(target) || mandatoryTargets.includes(target));
    const wetZoneStrategy = roomKind === "bathroom"
        ? inferBathroomWetZoneStrategy({
            sourceLockSpec,
            styleSpec,
            userInstruction
        })
        : "";

    return {
        roomKind,
        sourceLocks: sourceLockSpec || {},
        styleTransfer: styleSpec || {},
        replacementPlan: {
            mandatoryTargets,
            finishTargets,
            prioritySequence: ["fixtures-first", "finishes-second"]
        },
        wetZonePlan: wetZoneStrategy
            ? {
                strategy: wetZoneStrategy
            }
            : null,
        hardRules: roomKind === "bathroom"
            ? [
                "keep exact camera and room geometry",
                "keep the bathroom wet-zone location, toilet, vanity, and window positions anchored to the source room",
                "replace visible outdated bathroom fixtures in place",
                wetZoneStrategy === "shower-replaces-bath"
                    ? "convert the existing bathtub footprint into the shower area instead of adding a second wet zone"
                    : wetZoneStrategy === "bath-replaces-shower"
                        ? "convert the existing shower footprint into the bath area instead of adding a second wet zone"
                        : "if the design direction changes tub versus shower, perform that conversion inside the same wet-zone footprint instead of adding a second wet zone",
                "modify visible wall tiles when present",
                "do not copy inspiration composition"
            ]
            : [
                "keep exact camera and room geometry",
                "keep cabinet runs, sink, appliances, and window positions",
                "replace visible outdated kitchen fixtures in place",
                "modify visible backsplash or floor finishes when present",
                "do not copy inspiration composition"
            ],
        userPreference: toCompactString(userInstruction)
    };
}

function buildBathroomWetZoneConversionDirective(renovationSpec = null) {
    const strategy = String(renovationSpec?.wetZonePlan?.strategy || "").trim();

    if (strategy === "shower-replaces-bath") {
        return [
            "Wet-zone conversion rule: convert the existing bathtub area into the shower area inside the same wet-zone footprint.",
            "Remove the bathtub completely instead of keeping it beside a newly added shower.",
            "Reuse the same bath alcove, deck, apron zone, or plumbing wall as the new shower zone whenever possible.",
            "Do not add a separate extra shower elsewhere in the room. The result must read as one converted wet area, not two competing wet zones."
        ].join(" ");
    }

    if (strategy === "bath-replaces-shower") {
        return [
            "Wet-zone conversion rule: convert the existing shower footprint into the bath area inside the same wet-zone footprint.",
            "Remove the shower completely instead of keeping it beside a newly added tub.",
            "Reuse the same shower wall zone or plumbing wall as the new bath area whenever possible.",
            "Do not add a separate extra tub elsewhere in the room. The result must read as one converted wet area, not two competing wet zones."
        ].join(" ");
    }

    return [
        "If the renovation direction changes the wet zone from tub to shower or from shower to tub, perform that conversion inside the existing wet-zone footprint.",
        "Do not keep the old wet fixture and add a second new wet fixture unless both are explicitly required."
    ].join(" ");
}

function inferBathroomWetZoneStrategy({ sourceLockSpec = null, styleSpec = null, userInstruction = "" } = {}) {
    const sourceText = normalizeForMatching([
        sourceLockSpec?.summary,
        sourceLockSpec?.layoutLock?.visibleProgram,
        ...(sourceLockSpec?.visibleTargets || []),
        ...(sourceLockSpec?.editableZones || [])
    ].filter(Boolean).join(" "));
    const styleText = normalizeForMatching([
        styleSpec?.styleSummary,
        styleSpec?.visibleProgram,
        ...(styleSpec?.translationTargets || []),
        ...Object.keys(styleSpec?.styleElements || {}),
        ...Object.values(styleSpec?.styleElements || {})
    ].filter(Boolean).join(" "));
    const preferenceText = normalizeForMatching(userInstruction);
    const sourceHasBath = /(bain|baignoire|bathtub|tub)/.test(sourceText);
    const sourceHasShower = /(douche|shower)/.test(sourceText);
    const inspirationHasBath = /(bain|baignoire|bathtub|tub)/.test(styleText);
    const inspirationHasShower = /(douche|shower|walk in shower|walk-in shower)/.test(styleText);
    const prefersShowerOverBath = /(replace|remplace|remplacer|convert|convertir|transform|transformer).{0,80}(bain|baignoire|bathtub|tub).{0,80}(with|for|par|en|to).{0,80}(douche|shower)|(douche|shower).{0,50}(instead of|au lieu|a la place).{0,50}(bain|baignoire|bathtub|tub)|\b(shower only|douche seulement|sans bain|without tub|no tub)\b/.test(preferenceText);
    const prefersBathOverShower = /(replace|remplace|remplacer|convert|convertir|transform|transformer).{0,80}(douche|shower).{0,80}(with|for|par|en|to).{0,80}(bain|baignoire|bathtub|tub)|(bain|baignoire|bathtub|tub).{0,50}(instead of|au lieu|a la place).{0,50}(douche|shower)|\b(tub only|bath only|bain seulement|sans douche|without shower|no shower)\b/.test(preferenceText);

    if (prefersShowerOverBath || (sourceHasBath && inspirationHasShower && !inspirationHasBath)) {
        return "shower-replaces-bath";
    }

    if (prefersBathOverShower || (sourceHasShower && inspirationHasBath && !inspirationHasShower)) {
        return "bath-replaces-shower";
    }

    return "";
}

function buildCompactRenovationActionList(roomKind = "kitchen", styleSpec = null) {
    const styleElements = styleSpec?.styleElements && typeof styleSpec.styleElements === "object"
        ? styleSpec.styleElements
        : {};
    const styleSummary = toCompactString(styleSpec?.styleSummary || "");
    const actions = [];

    if (roomKind === "bathroom") {
        const elementMap = {
            "Meuble lavabo": "vanity cabinet",
            "Comptoir lavabo": "vanity countertop",
            "Lavabo": "sink",
            "Robinetterie": "faucet",
            "Miroir": "mirror",
            "Pharmacie": "medicine cabinet",
            "Toilettes": "toilet",
            "Douche": "shower area",
            "Porte de douche": "shower glass door / enclosure",
            "Pommeau de douche": "shower head / shower trim and valve",
            "Bain": "bathtub area",
            "Tuiles murales": "wall tiles",
            "Plancher": "floor",
            "Éclairage": "lighting"
        };

        for (const [key, label] of Object.entries(elementMap)) {
            const desc = toCompactString(styleElements[key] || "");
            if (desc) {
                actions.push(`Replace ${label} → ${desc}.`);
            }
        }
    } else {
        const elementMap = {
            "Armoires": "cabinet door style, profile, shape, and material",
            "Comptoirs": "countertop material and edge profile",
            "Dosseret": "backsplash",
            "Évier": "sink",
            "Robinetterie": "faucet",
            "Éclairage": "lighting"
        };

        for (const [key, label] of Object.entries(elementMap)) {
            const desc = toCompactString(styleElements[key] || "");
            if (desc) {
                actions.push(`Replace ${label} → ${desc}.`);
            }
        }
    }

    if (actions.length === 0 && styleSummary) {
        const roomLabel = getRoomLabel(roomKind);
        actions.push(`Renovate the entire ${roomLabel} to match this style: ${styleSummary.slice(0, 400)}.`);
    }

    return actions;
}

function buildRoomInspirationWholeRoomDirective({
    roomKind = "kitchen",
    renovationSpec = null,
    styleSpec = null
} = {}) {
    const roomLabel = getRoomLabel(roomKind);
    const mandatoryTargets = normalizeSpecStringArray(renovationSpec?.replacementPlan?.mandatoryTargets, 12);
    const finishTargets = normalizeSpecStringArray(renovationSpec?.replacementPlan?.finishTargets, 10);
    const styleSummary = toCompactString(styleSpec?.styleSummary || "");
    const styleElementEntries = styleSpec?.styleElements && typeof styleSpec.styleElements === "object"
        ? Object.entries(styleSpec.styleElements)
            .map(([key, value]) => {
                const normalizedValue = toCompactString(value);
                return normalizedValue ? `${key}: ${normalizedValue}` : "";
            })
            .filter(Boolean)
            .slice(0, 6)
        : [];

    return [
        `Treat the entire visible ${roomLabel} as one coordinated renovation project, not as a single-surface tweak.`,
        mandatoryTargets.length > 0
            ? `Mandatory visible renovation scope: replace or redesign these source-room elements in place when they are visible: ${mandatoryTargets.join(", ")}.`
            : "",
        finishTargets.length > 0
            ? `Finish coherence scope: make these visible finishes read as one coherent renovation family: ${finishTargets.join(", ")}.`
            : "",
        styleSummary
            ? `Coherent inspiration direction: unify the renovated room around this style summary: ${styleSummary}.`
            : "",
        styleElementEntries.length > 0
            ? `Carry these inspiration cues across the room instead of applying them to only one corner: ${styleElementEntries.join("; ")}.`
            : "",
        roomKind === "bathroom"
            ? "Make the vanity zone, plumbing fixtures, wall finishes, floor, lighting, and accessories feel intentionally redesigned together as one coherent bathroom."
            : "Make the cabinetry, countertop, backsplash, sink zone, floor, lighting, and accessories feel intentionally redesigned together as one coherent kitchen.",
        roomKind === "bathroom"
            ? buildBathroomWetZoneConversionDirective(renovationSpec)
            : "",
        "Every updated element must share a compatible material palette, finish temperature, fixture language, hardware language, and lighting mood.",
        "Do not leave a mixed before-and-after room where one new surface sits beside obviously old finishes, old fixtures, or mismatched old details."
    ].filter(Boolean).join(" ");
}

function buildTextOnlyRoomInspirationDirective(roomKind = "kitchen") {
    return [
        "The inspiration photo is not attached to this model call. Use only the analyzed inspiration description below as the renovation target.",
        "Do not reduce this request to a minor relighting, recolor, shadow tweak, exposure adjustment, or floor-only material swap.",
        roomKind === "bathroom"
            ? "A failed result is one that mostly keeps the old vanity, sink, mirror, toilet, tub or shower treatment while changing only ambiance, shadows, tile tint, or the floor."
            : "A failed result is one that mostly keeps the old cabinets, countertop, backsplash, sink, faucet, and lighting while changing only ambiance, shadows, tint, or the floor.",
        "Produce multiple clear visible renovations across major fixed fixtures and finish families so the room reads as truly renovated, not cosmetically restyled."
    ].join(" ");
}

export function formatRoomInspirationRenovationSpec(spec) {
    return JSON.stringify(spec || {}, null, 2);
}

function buildSingleModificationContract(instruction = "", targetElement = "") {
    const trimmedInstruction = String(instruction || "").trim();
    const trimmedTargetElement = String(targetElement || "").trim();
    const normalizedInstruction = normalizeForMatching(trimmedInstruction);
    const isRemovalRequest = /\b(remove|retire|retirer|supprime|supprimer|enleve|enlever|delete|hide)\b/.test(normalizedInstruction);
    const isAdditionRequest = /\b(add|ajoute|ajouter|install|installer|insert|place|placer|include)\b/.test(normalizedInstruction);
    const isColorOrFinishRequest = /\b(color|couleur|finish|fini|material|materiau|texture|paint|peinture|wood|bois|metal|tile|tuile)\b/.test(normalizedInstruction);

    return [
        trimmedTargetElement ? `Only edit ${trimmedTargetElement}; everything else is locked.` : "Only the requested target may change.",
        isRemovalRequest ? "Pure removal only — do not replace with another object." : "",
        isAdditionRequest ? "Add only the requested object in a realistic position; do not redesign surroundings." : "",
        isColorOrFinishRequest ? "Change only color/finish/material; keep exact shape, size, and placement." : "",
        "If unsure about a detail, make a reasonable interpretation rather than skipping the edit."
    ].filter(Boolean).join(" ");
}

function buildExactnessReinforcement(instruction = "", targetElement = "") {
    const trimmedInstruction = String(instruction || "").trim();
    const trimmedTargetElement = String(targetElement || "").trim();

    return [
        trimmedTargetElement ? `Target lock: only ${trimmedTargetElement} may change.` : "Only the requested target may change.",
        trimmedInstruction ? `Literal execution: ${trimmedInstruction}.` : "Follow the request literally.",
        "Exactness over creativity. If impossible, preserve the source image."
    ].filter(Boolean).join(" ");
}

function resolveRequestedSurfacePatternDescriptor(instruction = "") {
    const normalizedInstruction = normalizeForMatching(instruction);

    if (!normalizedInstruction) {
        return "";
    }

    if (/\b(hexagon|hexagonal|hexagone|hexagonale|honeycomb)\b/.test(normalizedInstruction)) {
        return "hexagonal (six-sided honeycomb-shaped tiles arranged in a tessellated honeycomb grid, NOT rectangular, NOT square, NOT subway)";
    }

    if (/\b(subway|metro|metraux|metra|metreaux|metreau|metro tile|tuile metro|tuile met[ro])\b/.test(normalizedInstruction)) {
        return "subway";
    }

    if (/\b(herringbone|chevron)\b/.test(normalizedInstruction)) {
        return "herringbone or chevron";
    }

    if (/\b(penny round|round mosaic|mosaic round|mosaique ronde|mosaique rond)\b/.test(normalizedInstruction)) {
        return "penny-round";
    }

    if (/\b(picket)\b/.test(normalizedInstruction)) {
        return "picket";
    }

    if (/\b(zellige)\b/.test(normalizedInstruction)) {
        return "zellige";
    }

    return "";
}

function buildSurfaceFinishLiteralExecutionGuard(instruction = "", targetElement = "") {
    const normalizedTargetElement = normalizeForMatching(targetElement);

    if (!["dosseret", "tuiles murales", "plancher", "tuiles de sol"].includes(normalizedTargetElement)) {
        return "";
    }

    const normalizedInstruction = normalizeForMatching(instruction);

    if (!normalizedInstruction) {
        return "";
    }

    const mentionsMaterialFamily = /\b(tile|tuile|ceramic|ceramique|porcelain|porcelaine|marble|mosaic|mosaique|stone|pierre|travertine|travertin|zellige|subway)\b/.test(normalizedInstruction);
    const mentionsColorCue = /\b(white|blanc|off white|ivoire|ivory|beige|cream|creme|greige|taupe|gray|grey|gris|charcoal|anthracite|black|noir|green|vert|blue|bleu|terracotta|terre cuite|sage)\b/.test(normalizedInstruction);
    const mentionsFinishCue = /\b(glossy|gloss|luster|lustre|lustr[eé]|matte|mat|satin|polished|poli|polie|honed|adouci|textured|texture|brushed|brosse)\b/.test(normalizedInstruction);
    const mentionsFormatCue = /\b\d{1,3}\s*(?:x|×)\s*\d{1,3}\b/.test(normalizedInstruction);
    const requestedPatternDescriptor = resolveRequestedSurfacePatternDescriptor(normalizedInstruction);

    return [
        "Treat the requested surface finish attributes as hard requirements.",
        mentionsMaterialFamily
            ? "Match the exact requested tile or surface material family."
            : "",
        mentionsColorCue
            ? "Match the exact requested color and tone; do not drift to a nearby color."
            : "",
        mentionsFinishCue
            ? "Match the exact requested finish (glossy/matte/satin/polished); do not substitute."
            : "",
        requestedPatternDescriptor
            ? `Match the exact requested tile shape and laying pattern: ${requestedPatternDescriptor}. Do not reinterpret it as a different tile pattern. Every single tile must have the requested shape.`
            : "",
        mentionsFormatCue
            ? "Match the requested tile format and module size."
            : "",
        ["tuiles murales", "dosseret"].includes(normalizedTargetElement)
            ? "Keep the wall-tile pattern crisp, straight, and realistically aligned with believable grout joints."
            : "Keep the surface pattern crisp and realistically aligned with believable grout joints.",
        "Do not return a blurry, low-detail, or washed-out material rendering."
    ].filter(Boolean).join(" ");
}

function isSurfaceAnchoredObjectAdditionRequest(instruction = "", targetElement = "") {
    const normalizedInstruction = normalizeForMatching(instruction);
    const normalizedTargetElement = normalizeForMatching(targetElement);

    if (!normalizedInstruction) {
        return false;
    }

    const isAdditionRequest = /\b(add|ajoute|ajouter|install|installer|place|placer|pose|poser|put|set|include|display)\b/.test(normalizedInstruction);

    if (!isAdditionRequest) {
        return false;
    }

    const hasExplicitCounterSupportCue = /(sur (le|la|l') (comptoir|plan de travail|comptoir lavabo|comptoir existant|plan de travail existant|vanite|vanite existante)|on (the|top of the) (counter|countertop|existing counter|existing countertop|vanity counter|vanity countertop))/.test(normalizedInstruction);
    const targetsExistingCountertop = normalizedTargetElement === "comptoirs" || normalizedTargetElement === "comptoir lavabo";
    const mentionsStructuralSurfaceChange = /\b(quartz|granite|marble|stratifie|laminate|material|materiau|finish|fini|edge|waterfall|dosseret|backsplash|sink|evier|faucet|robinetterie|cabinet|armoire|island|ilot|peninsula|peninsule|shelf|etagere)\b/.test(normalizedInstruction);

    return hasExplicitCounterSupportCue || (targetsExistingCountertop && !mentionsStructuralSurfaceChange);
}

function buildSurfaceAnchoredObjectPlacementGuard(instruction = "", targetElement = "") {
    if (!isSurfaceAnchoredObjectAdditionRequest(instruction, targetElement)) {
        return "";
    }

    const normalizedInstruction = normalizeForMatching(instruction);
    const normalizedTargetElement = normalizeForMatching(targetElement);
    const isVanityCountertop = normalizedTargetElement === "comptoir lavabo"
        || /\b(vanity|vanite)\b/.test(normalizedInstruction);
    const supportLabel = isVanityCountertop ? "existing vanity countertop" : "existing countertop";
    const fixedSupportRule = isVanityCountertop
        ? "Keep the vanity cabinet, sink basin, faucet, mirror, backsplash or side splash, and wall finish exactly unchanged."
        : "Keep the base cabinets, countertop slab, sink cutout, faucet location, backsplash limits, wall finish, and edge profile exactly unchanged.";

    return [
        `Treat the ${supportLabel} as a support surface only, not as a fixture to redesign.`,
        `Add only the requested movable object on top of the already visible ${supportLabel} surface.`,
        fixedSupportRule,
        "Do not generate a new countertop slab, island, cabinet set, shelf, backsplash extension, or second staged vignette to support the added object.",
        "Place the added object at realistic in-room scale, resting naturally on a visible free area of the current countertop.",
        "If the placement area is ambiguous or too small, leave the scene unchanged instead of inventing new cabinetry or a new counter run."
    ].join(" ");
}

function formatAnchorPercent(value) {
    const numericValue = Number(value);

    if (!Number.isFinite(numericValue)) {
        return "";
    }

    return `${Math.round(numericValue * 100)}%`;
}

export function buildExistingElementBoundaryGuard(targetElement = "", roomKind = "kitchen") {
    const normalizedTargetElement = normalizeForMatching(targetElement);

    if (!normalizedTargetElement) {
        return "";
    }

    if (normalizedTargetElement === "dosseret") {
        return [
            "Confine the edit to the exact footprint of the existing backsplash visible in the source photo.",
            "Do not extend tile onto adjacent walls, ceiling, trim, cabinets, windows, or range hood surfaces.",
            "Preserve the same top, bottom, left, and right edges of the existing backsplash coverage.",
            "Do not add new wall-mounted objects (shelves, hooks, rails, sconces) unless explicitly requested.",
            "If no existing backsplash is visible, make no change."
        ].join(" ");
    }

    if (normalizedTargetElement === "tuiles murales") {
        return [
            "Confine the edit to the exact footprint of the existing wall tile area visible in the source photo.",
            "Do not spread the new finish onto adjacent painted wall, drywall, ceiling, trim, mirrors, or untiled surfaces.",
            "Preserve the same termination lines of the existing tiled area.",
            "Do not add new wall-mounted objects unless explicitly requested.",
            "If no existing wall tile area is visible, make no change."
        ].join(" ");
    }

    if (isFloorTargetElement(normalizedTargetElement)) {
        return [
            "STRICT FLOOR-ONLY EDIT: Confine the edit exclusively to the horizontal floor surface visible in the source photo.",
            "Do NOT let the new floor finish climb onto any vertical surface: baseboards, cabinet faces, vanity faces, bathtub apron, tub surround, shower walls, walls, door frames, or furniture.",
            "The bathtub, shower base, shower walls, vanity cabinet, toilet, and all fixtures must remain exactly unchanged in material, color, and shape.",
            "Preserve the same open walkable floor state. Do not add rugs, mats, or loose objects on the floor.",
            "If the visible floor edges are ambiguous near the tub, vanity, or shower, preserve those edge zones unchanged rather than extending the new material."
        ].join(" ");
    }

    if (normalizedTargetElement === "robinetterie") {
        return [
            `Confine the edit to the exact visible faucet fixture already installed in the source ${getRoomLabel(roomKind)} photo.`,
            "Do not move the faucet to another counter, table, island, wall, or foreground surface.",
            "Do not create a second faucet and do not enlarge the faucet beyond realistic scale.",
            "Keep the faucet anchored to the existing sink or plumbing point already visible in the image.",
            "If the existing faucet is hard to isolate, preserve the rest of the room unchanged instead of inventing a new faucet elsewhere."
        ].join(" ");
    }

    if (normalizedTargetElement === "tablette / etagere") {
        return [
            "Confine the edit to the exact visible footprint of the existing wall shelf, ledge, or étagère already installed in the source photo.",
            "Replace only the shelf material, color, finish, or style within the current shelf footprint.",
            "Keep the mirror, wall tiles, vanity, faucet, and surrounding elements unchanged unless the request explicitly includes them.",
            "Do not create additional shelves or move the shelf to a different wall.",
            "If no existing shelf or ledge is visible, make no change."
        ].join(" ");
    }

    if (normalizedTargetElement === "meuble lavabo") {
        return [
            "Confine the edit to the exact visible footprint of the existing vanity cabinet already installed in the source bathroom photo.",
            "Replace the vanity cabinet faces, drawer fronts, side panels, and toe-kick only inside that current vanity footprint.",
            "Keep the sink position, countertop span, plumbing location, mirror, walls, and floor unchanged unless the request explicitly includes them.",
            "Do not create a second vanity and do not move the vanity to another wall or enlarge it beyond the original in-room footprint.",
            "If the existing vanity cabinet is not clearly visible, make no change instead of inventing a new vanity."
        ].join(" ");
    }

    if (normalizedTargetElement === "comptoirs") {
        return [
            "Confine the edit to the exact visible footprint of the existing countertop slab already installed in the source kitchen photo.",
            "Replace only the countertop surface material, color, edge profile, and texture — nothing else.",
            "The cabinet color, cabinet door style, backsplash, sink basin, faucet, appliances, walls, and floor must remain exactly as they are in the source photo.",
            "Do not create a second countertop, island, shelf, or cabinet run, and do not extend the countertop onto a new surface.",
            "If the existing countertop is not clearly visible, make no change instead of inventing a new installation."
        ].join(" ");
    }

    if (normalizedTargetElement === "comptoir lavabo") {
        return [
            "Confine the edit to the exact visible footprint of the existing vanity countertop already installed in the source bathroom photo.",
            "Keep the vanity cabinet, sink basin, faucet hole, backsplash or side splash, mirror zone, and surrounding walls unchanged unless the request explicitly names them.",
            "Do not create a second vanity top, extra shelf, or enlarged vanity installation.",
            "If the existing vanity countertop is not clearly visible, make no change instead of inventing a new installation."
        ].join(" ");
    }

    if (normalizedTargetElement === "porte de douche") {
        return [
            "Install a NEW shower glass door / enclosure between the two shower walls visible inside the masked region of the source bathroom photo.",
            "The door frame, glass panels, and bottom track MUST be perfectly plumb and level — vertical edges strictly vertical, horizontal edges strictly horizontal, ALIGNED with the existing tile grout lines and the floor edge.",
            "The bottom track must rest flush on the existing shower curb or floor edge already visible in the photo, sitting straight (no tilt, no rotation, no skew, no perspective distortion beyond the source photo's natural camera perspective).",
            "The door must span the full width between the two side walls of the shower at a uniform height; the top header must be horizontal and parallel to the ceiling/wall tile lines.",
            "Keep both shower side walls, ceiling, floor tiles, plumbing fixtures (showerhead, valve, grab bar), wall tile pattern, and the rest of the bathroom EXACTLY unchanged outside the door footprint.",
            "Do not move, resize, or remove the shower walls. Do not invent a curb, step, or threshold that is not visible in the source photo.",
            "If the wall geometry inside the mask is unclear, render a simple straight rectangular framed glass enclosure aligned with the visible wall corners rather than an angled or pivoting door."
        ].join(" ");
    }

    if (normalizedTargetElement === "pommeau de douche") {
        return [
            "Install a NEW shower head with its trim plate, valve handle, and vertical wall arm or slide bar inside the masked region on the shower wall visible in the source bathroom photo.",
            "The shower head, trim plate, and valve must be mounted FLUSH against the existing wall surface, perfectly centered horizontally inside the masked region with the wall arm strictly vertical.",
            "Align the trim plate edges with the existing wall tile grout lines visible in the source photo. The shower head should aim downward at a natural realistic angle.",
            "Keep the shower walls, tile pattern, floor, ceiling, shower door / curtain, and every other bathroom element EXACTLY unchanged outside the masked fixture footprint.",
            "Do not invent a second showerhead, do not relocate the existing one if any, and do not modify wall tiles or grout outside the trim footprint.",
            "If the wall geometry is ambiguous, render a simple round wall-mount shower head with a compact trim plate rather than a complex multi-jet panel."
        ].join(" ");
    }

    const roomLabel = getRoomLabel(roomKind);

    return [
        `Confine the edit to the exact visible footprint of the existing ${targetElement} already present in the source ${roomLabel} photo.`,
        `Do not expand the ${targetElement} onto adjacent surfaces or create a new ${targetElement} where none exists.`,
        `If the existing ${targetElement} is not visible, make no change instead of inventing a new installation.`
    ].join(" ");
}

export function buildStrictLocalizedInpaintGuard(targetElement = "", roomKind = "kitchen") {
    const normalizedTargetElement = normalizeForMatching(targetElement);
    const roomLabel = getRoomLabel(roomKind);

    if (normalizedTargetElement === "dosseret") {
        return [
            "This is a strictly localized inpainting request, not a full wall redesign.",
            "Modify only the existing installed backsplash and absolutely nothing else.",
            "Every painted wall, drywall area, empty wall section, side wall, return wall, ceiling line, cabinet side, trim edge, window edge, and hood surround must remain exactly unchanged.",
            "Do not create a new stone feature wall, accent wall, full-height cladding, partial side-wall continuation, or any extra tile zone anywhere else in the image.",
            "Do not add shelves, rails, framed art, hooks, sconces, soap ledges, decor accents, or any other new wall-mounted object near the backsplash.",
            "If the exact backsplash footprint is ambiguous, preserve all walls unchanged rather than extending the material."
        ].join(" ");
    }

    if (normalizedTargetElement === "tuiles murales") {
        return [
            "This is a strictly localized inpainting request, not a full wall redesign.",
            "Modify only the existing wall tile area already installed in the source photo.",
            "All non-tiled wall areas must remain exactly as they are with no new tile, stone, cladding, or surface spread.",
            "Do not continue the finish onto adjacent painted walls, upper wall sections, side walls, ceiling lines, trim, mirrors, glass, or fixtures.",
            "Do not add shelves, niches, ledges, soap dishes, hooks, rails, framed art, mirrors, sconces, accent strips, or any other new wall-mounted item.",
            "If the existing tiled area cannot be isolated with confidence, leave the surrounding walls unchanged."
        ].join(" ");
    }

    if (isFloorTargetElement(normalizedTargetElement)) {
        return [
            "This is a strictly localized inpainting request focused only on the existing floor area.",
            "Preserve the existing floor-plane perspective, visible tile or plank module size, grout spacing, and layout direction while swapping only the requested finish.",
            "Do NOT alter walls, baseboards, cabinets, vanity faces, bathtub apron, tub surround, shower walls, furniture faces, or any vertical surface.",
            "The bathtub, shower, vanity, toilet, and all fixtures must remain exactly unchanged in material, color, shape, and position.",
            "Keep the walkable floor surface empty except for the original fixed room elements, existing furniture legs, and their shadows. Do not invent rugs, mats, runners, cables, cords, hoses, clutter, or staging props.",
            "Do not reinterpret the floor as a smaller mosaic, larger slab, diagonal layout, herringbone, chevron, or mixed pattern unless the reference explicitly proves that exact format.",
            "If the exact floor footprint is unclear near edges, preserve those edges unchanged rather than letting the new material climb onto nearby surfaces."
        ].join(" ");
    }

    if (normalizedTargetElement === "robinetterie") {
        return [
            `This is a strictly localized ${getRoomLabel(roomKind)} inpainting request for the existing faucet only.`,
            "Replace only the faucet already present near the sink or existing plumbing point.",
            "Do not add a faucet on a dining table, island, empty countertop, wall, or any foreground surface.",
            "Do not create an oversized commercial faucet if the original fixture is compact.",
            "Do not alter the sink, counter, backsplash, furniture, or room layout outside the faucet footprint."
        ].join(" ");
    }

    if (normalizedTargetElement === "meuble lavabo") {
        return [
            "This is a strictly localized bathroom inpainting request for the existing vanity cabinet only.",
            "Replace the visible vanity cabinet finish, drawer fronts, doors, side panels, and toe-kick inside the current vanity footprint.",
            "Do not leave the old cabinet color visible on any remaining vanity face that belongs to the existing meuble lavabo.",
            "Do not alter the sink basin, countertop alignment, mirror, walls, floor, or room layout outside the vanity footprint."
        ].join(" ");
    }

    if (normalizedTargetElement === "comptoirs") {
        return [
            "This is a strictly localized kitchen inpainting request for the existing countertop slab only.",
            "Replace only the countertop surface material, color, edge profile, and veining/texture while keeping the slab dimensions and position exactly the same.",
            "Do NOT change the cabinet color, cabinet door style, cabinet hardware, or any part of the cabinetry above or below the countertop.",
            "Do NOT change the backsplash material, color, or pattern.",
            "Do NOT change the sink basin shape, faucet finish, appliances, hood, walls, floor, lighting, or any other room element.",
            "Do not create a second counter, island, extra shelf, or extend the countertop beyond its existing run."
        ].join(" ");
    }

    if (normalizedTargetElement === "comptoir lavabo") {
        return [
            "This is a strictly localized bathroom inpainting request for the existing vanity countertop only.",
            "Modify only the current vanity countertop footprint and the explicitly requested object resting on it.",
            "Do not rebuild the vanity cabinet, do not create a second vanity top, and do not alter the mirror, wall finish, or room layout outside the countertop footprint.",
            "Keep the sink basin and faucet anchored to their existing positions unless the request explicitly asks to change them."
        ].join(" ");
    }

    if (normalizedTargetElement === "porte de douche") {
        return [
            "This is a strictly localized bathroom inpainting request to ADD a shower glass door / enclosure inside the masked region.",
            "PLUMB AND LEVEL RULE: every vertical edge of the new door (frame stiles, glass panel edges, handle stem) must be strictly vertical and parallel to the existing wall corners and tile grout lines visible in the source photo. Every horizontal edge (top header, bottom track, hinge bar) must be strictly horizontal and parallel to the floor and ceiling tile lines.",
            "NO TILT, NO ROTATION, NO ANGLED INSTALLATION. The door must look professionally installed straight between the two existing shower walls, not leaning, twisted, falling, or pivoted open.",
            "UNIFORM DIMENSIONS: the door height must be constant from left to right (do not taper). The bottom track must touch the visible shower curb or floor edge along its full width.",
            "Use the source photo's natural camera perspective only — do not invent a separate vanishing point for the door.",
            "Do not alter the side walls, back wall, floor, ceiling, plumbing fixtures, or any element outside the masked door footprint.",
            "Do not render a curtain, half-wall, glass block, sliding curtain rod, or open empty gap. Always render a real glass shower door / fixed glass panel enclosure standing straight."
        ].join(" ");
    }

    if (normalizedTargetElement === "pommeau de douche") {
        return [
            "This is a strictly localized bathroom inpainting request to ADD a shower head, valve trim, and vertical wall arm or slide bar inside the masked region on the shower wall.",
            "FLUSH WALL MOUNT RULE: the trim plate and valve handle must sit perfectly flush against the existing wall surface, perfectly horizontal/vertical and parallel to the existing tile grout lines.",
            "NO TILT, NO ROTATION, NO FLOATING FIXTURE. The wall arm must be strictly vertical (or a strictly vertical slide bar). The shower head should aim slightly downward at a realistic spray angle.",
            "Keep the shower walls, tile pattern, floor, ceiling, shower door, glass panel, bathtub, and every other bathroom element EXACTLY unchanged outside the masked fixture footprint.",
            "Do not duplicate the showerhead. Do not invent a rainhead ceiling drop unless explicitly requested. Do not modify wall tiles or grout outside the trim footprint."
        ].join(" ");
    }

    return [
        `This is a strictly localized ${roomLabel} inpainting request for ${targetElement || "the requested element"}.`,
        "Do not redesign the room globally and do not alter any adjacent surface outside the existing target footprint.",
        "If the target boundaries are unclear, preserve surrounding surfaces unchanged."
    ].join(" ");
}

export function buildTargetedInpaintNegativePrompt(targetElement = "") {
    const normalizedTargetElement = normalizeForMatching(targetElement);

    if (normalizedTargetElement === "dosseret") {
        return [
            "full wall stone",
            "stone accent wall",
            "extra backsplash coverage",
            "tile extension onto painted wall",
            "stone on side wall",
            "stone on upper wall",
            "new wall cladding",
            "changed adjacent wall",
            "changed ceiling line",
            "wall art",
            "picture frame",
            "floating shelf",
            "accent decor",
            "wall sconce",
            "hook rail"
        ].join(", ");
    }

    if (normalizedTargetElement === "tuiles murales") {
        return [
            "extra wall tile area",
            "tile spread",
            "tile on painted wall",
            "new accent wall",
            "wall cladding beyond existing footprint",
            "changed adjacent wall",
            "changed untiled wall"
        ].join(", ");
    }

    if (isFloorTargetElement(normalizedTargetElement)) {
        return [
            "material climbing wall",
            "warped floor perspective",
            "wrong tile scale",
            "wrong grout spacing",
            "mosaic reinterpretation",
            "herringbone floor",
            "chevron floor",
            "diagonal floor tile",
            "rug",
            "runner rug",
            "bath mat",
            "door mat",
            "floor cable",
            "extension cord",
            "wire coil",
            "hose on floor",
            "loose object on floor",
            "staging prop",
            "tile on vanity face",
            "tile on cabinet face",
            "tile on tub apron",
            "tile on shower wall",
            "changed cabinet finish",
            "changed countertop",
            "changed baseboards",
            "changed wall finish",
            "vertical surface modification"
        ].join(", ");
    }

    if (normalizedTargetElement === "robinetterie") {
        return [
            "extra faucet",
            "second faucet",
            "oversized faucet",
            "giant faucet",
            "showroom scale faucet",
            "faucet on dining table",
            "faucet on island",
            "faucet in foreground",
            "floating faucet",
            "moved faucet location",
            "changed sink position",
            "changed counter layout"
        ].join(", ");
    }

    if (normalizedTargetElement === "comptoirs") {
        return [
            "extra countertop",
            "second countertop",
            "new island",
            "extra base cabinets",
            "changed cabinet color",
            "changed cabinet finish",
            "changed cabinet door style",
            "changed backsplash",
            "changed wall finish",
            "changed sink basin",
            "changed faucet",
            "changed appliances",
            "changed hood",
            "changed floor",
            "global kitchen redesign",
            "showroom kitchen display",
            "countertop expansion"
        ].join(", ");
    }

    if (normalizedTargetElement === "comptoir lavabo") {
        return [
            "extra vanity countertop",
            "second vanity top",
            "changed cabinet color",
            "changed cabinet finish",
            "changed vanity doors",
            "changed sink basin",
            "changed faucet",
            "changed mirror",
            "changed wall finish",
            "changed floor",
            "global bathroom redesign",
            "showroom vanity display"
        ].join(", ");
    }

    if (normalizedTargetElement === "porte de douche") {
        return [
            "tilted door",
            "angled door",
            "crooked door",
            "leaning door",
            "rotated door",
            "twisted glass panel",
            "skewed frame",
            "warped door geometry",
            "tapered door height",
            "non-vertical edges",
            "non-horizontal track",
            "floating door",
            "door not touching floor",
            "gap under door",
            "open ajar door",
            "door swung open",
            "shower curtain",
            "curtain rod",
            "glass blocks",
            "changed shower walls",
            "changed wall tiles",
            "changed floor tiles",
            "moved showerhead",
            "new curb",
            "new step",
            "global bathroom redesign"
        ].join(", ");
    }

    if (normalizedTargetElement === "pommeau de douche") {
        return [
            "tilted showerhead",
            "crooked trim plate",
            "floating fixture",
            "fixture detached from wall",
            "second showerhead",
            "duplicate trim",
            "changed wall tiles",
            "changed grout",
            "new shelf",
            "new niche",
            "changed shower door",
            "changed bathtub",
            "global bathroom redesign"
        ].join(", ");
    }

    return "global redesign, changed adjacent surfaces, extra material spread";
}

export function buildAugmentedInpaintNegativePrompt(baseNegativePrompt = "", targetElement = "") {
    return [
        String(baseNegativePrompt || "").trim(),
        DEFAULT_IMAGE_EDIT_NEGATIVE_GUARDRAIL,
        buildTargetedInpaintNegativePrompt(targetElement)
    ].filter(Boolean).join(", ");
}

export function prefersInpaintMaskForTargetElement(targetElement = "") {
    const normalizedTargetElement = normalizeForMatching(targetElement);
    return ["comptoir lavabo", "comptoirs", "douche", "porte de douche", "pommeau de douche", "dosseret", "robinetterie", "meuble lavabo"].includes(normalizedTargetElement);
}

export function requiresAutomaticTargetLocalizationForTargetElement(targetElement = "") {
    const normalizedTargetElement = normalizeForMatching(targetElement);
    return ["comptoir lavabo", "comptoirs", "douche", "porte de douche", "pommeau de douche", "dosseret", "robinetterie", "meuble lavabo"].includes(normalizedTargetElement);
}

export function buildEditPromptFromInstruction(roomKind, instruction, targetElement = "") {
    const trimmedInstruction = String(instruction || "").trim();
    const boundaryGuard = buildExistingElementBoundaryGuard(targetElement, roomKind);
    const singleModificationContract = buildSingleModificationContract(instruction, targetElement);
    const surfaceFinishLiteralExecutionGuard = buildSurfaceFinishLiteralExecutionGuard(instruction, targetElement);
    const surfaceAnchoredObjectPlacementGuard = buildSurfaceAnchoredObjectPlacementGuard(instruction, targetElement);
    const tileFormatGuard = buildTileFormatExecutionGuard(trimmedInstruction);

    /* The user's instruction is in French. Place it first so the model sees the intent
       immediately, then add a concise English interpretation so the model cannot
       misunderstand the request even if it handles French poorly. */
    const frenchBridge = buildFrenchToEnglishBridge(trimmedInstruction);

    return [
        /* ── Primary directive: user instruction first ── */
        `USER REQUEST (follow this instruction precisely): ${trimmedInstruction}.`,
        frenchBridge ? `English interpretation: ${frenchBridge}.` : "",
        /* ── Scene context ── */
        `Edit this ${getRoomLabel(roomKind)} render.`,
        singleModificationContract,
        /* ── Targeted guards (only when relevant) ── */
        tileFormatGuard,
        surfaceFinishLiteralExecutionGuard,
        surfaceAnchoredObjectPlacementGuard,
        boundaryGuard,
        /* ── Preservation rules (compact) ── */
        "Preserve exact layout, camera angle, proportions, lighting, focal length, zoom, and field of view for all unchanged elements.",
        "Do not rotate, tilt, mirror, flip, crop, widen, or reframe.",
        "Keep the result photorealistic and consistent with the original image."
    ].filter(Boolean).join(" ");
}

/**
 * Detects explicit tile-format mentions in the user's instruction (e.g.
 * "tuiles 24x24", "12 x 24", "6x6 mosaic", "24po x 24po") and emits a strong
 * directive so the image model reproduces the requested format instead of
 * defaulting to subway / hex / small ceramic tiles. Tile size is one of the
 * most ignored parameters across image models, so we restate it 3 ways:
 * exact dimensions, approximate physical size, and what NOT to substitute.
 */
function buildTileFormatExecutionGuard(instruction = "") {
    const text = String(instruction || "");
    if (!text) return "";

    // Match formats like 24x24, 24 x 24, 12x24, 6x6, 24"x24", 24po x 24po.
    const formatRegex = /\b(\d{1,3})\s*(?:po|"|in|inch(?:es)?|pouces?|cm)?\s*[x×]\s*(\d{1,3})\s*(?:po|"|in|inch(?:es)?|pouces?|cm)?\b/i;
    const match = text.match(formatRegex);
    if (!match) return "";

    const w = Number(match[1]);
    const h = Number(match[2]);
    if (!w || !h || w > 200 || h > 200) return "";

    // Heuristic: cm vs inches. Default to inches unless "cm" is explicit.
    const isCm = /\bcm\b/i.test(match[0]);
    const widthIn = isCm ? Math.round(w / 2.54) : w;
    const heightIn = isCm ? Math.round(h / 2.54) : h;
    const formatLabel = `${widthIn}\"x${heightIn}\" (about ${Math.round(widthIn * 2.54)}cm x ${Math.round(heightIn * 2.54)}cm)`;
    const ratio = widthIn === heightIn
        ? "square"
        : (widthIn / heightIn > 1.5 || heightIn / widthIn > 1.5 ? "rectangular plank" : "rectangular");
    const sizeBucket = (() => {
        const maxEdge = Math.max(widthIn, heightIn);
        if (maxEdge >= 24) return "large-format";
        if (maxEdge >= 12) return "standard medium-format";
        if (maxEdge >= 6) return "small-format";
        return "mosaic-scale";
    })();
    const minTilesAcrossWall = Math.max(2, Math.round(96 / widthIn));

    // Detect tile/ceramic intent — used to forbid wood/plank substitutions.
    const normalized = text.toLowerCase();
    const isTileIntent = /\b(tuile|tuiles|tile|tiles|ceramique|c[ée]ramique|porcelaine|porcelain|carreau|carreaux|carrelage)\b/i.test(normalized);
    const woodForbid = isTileIntent
        ? "MATERIAL LOCK: Render the surface as ceramic/porcelain TILE, not wood, not engineered hardwood, not laminate, not vinyl plank, not luxury vinyl tile (LVT), not wood-look tile. The user explicitly requested ceramic/porcelain tile. Any wood-look texture is a failure. Visible grout lines must separate every tile."
        : "";

    return [
        `TILE FORMAT LOCK: The user explicitly requested ${formatLabel} ${ratio} tiles (${sizeBucket}).`,
        `Render the tiles at exactly that physical size — each individual tile must occupy the visual space corresponding to a ${widthIn} inch by ${heightIn} inch piece in the room.`,
        `Approximately ${minTilesAcrossWall} tiles should span an 8 ft / 96 inch wall or floor section.`,
        `Do NOT substitute with subway tile, metro tile, hexagons, mosaic, herringbone, chevron, or any tile size other than ${widthIn}x${heightIn}.`,
        `Grout lines must be straight, regular, and consistent with ${widthIn}x${heightIn} ${ratio} format.`,
        woodForbid
    ].filter(Boolean).join(" ");
}

/**
 * Build a concise English interpretation of common French renovation instructions
 * so the image model always understands the user's intent.
 */
function buildFrenchToEnglishBridge(instruction = "") {
    const normalized = normalizeForMatching(instruction);

    if (!normalized) {
        return "";
    }

    /* If the instruction looks predominantly English already, skip the bridge */
    const frenchMarkers = /\b(les|des|une?|sur|pour|avec|dans|vers|entre|par|vert|gris|blanc|noir|bleu|bois|tuile|armoire|comptoir|dosseret|evier|robinet|plancher|miroir|douche|bain|mur|plafond|couleur|changer?|remplace|ajout|retir|supprim|enlev|mettre?|faire)\b/;
    if (!frenchMarkers.test(normalized)) {
        return "";
    }

    const parts = [];

    /* Action verbs */
    if (/\b(change|changer|remplace|remplacer)\b/.test(normalized)) parts.push("replace/change");
    if (/\b(ajout|ajouter|ajoute)\b/.test(normalized)) parts.push("add");
    if (/\b(retir|retirer|retire|enlev|enlever|enleve|supprim|supprimer|supprime)\b/.test(normalized)) parts.push("remove");

    /* Target elements */
    if (/\b(armoire|armoires|cabinet|cabinets)\b/.test(normalized)) parts.push("the cabinets");
    if (/\b(comptoir|comptoirs|countertop)\b/.test(normalized)) parts.push("the countertop");
    if (/\b(dosseret|backsplash)\b/.test(normalized)) parts.push("the backsplash");
    if (/\b(plancher|sol|floor)\b/.test(normalized)) parts.push("the floor");
    if (/\b(robinet|robinetterie|faucet)\b/.test(normalized)) parts.push("the faucet");
    if (/\b(pomme de douche|pomme|pommeau|showerhead|shower head|rain shower)\b/.test(normalized)) parts.push("the showerhead");
    if (/\b(evier|lavabo|sink)\b/.test(normalized)) parts.push("the sink");
    if (/\b(miroir|mirror)\b/.test(normalized)) parts.push("the mirror");
    if (/\b(tablette|etagere|shelf|ledge)\b/.test(normalized)) parts.push("the wall shelf/ledge");
    if (/\b(douche|shower)\b/.test(normalized)) parts.push("the shower");
    if (/\b(bain|baignoire|bathtub)\b/.test(normalized)) parts.push("the bathtub");
    if (/\b(toilette|toilet)\b/.test(normalized)) parts.push("the toilet");
    if (/\b(meuble lavabo|vanite|vanity)\b/.test(normalized)) parts.push("the vanity");
    if (/\b(eclairage|lumiere|luminaire|lighting|light)\b/.test(normalized)) parts.push("the lighting");
    if (/\b(mur|murs|wall)\b/.test(normalized)) parts.push("the wall(s)");
    if (/\b(tuile|tuiles|tile|tiles|carreaux?)\b/.test(normalized)) parts.push("tiles");

    /* Colors */
    if (/\b(blanc|blanche)\b/.test(normalized)) parts.push("white");
    if (/\b(noir|noire)\b/.test(normalized)) parts.push("black");
    if (/\b(gris|grise)\b/.test(normalized)) parts.push("gray");
    if (/\b(vert|verte|sauge)\b/.test(normalized)) parts.push("green/sage");
    if (/\b(bleu|bleue|marine)\b/.test(normalized)) parts.push("blue/navy");
    if (/\b(beige|creme|ivoire)\b/.test(normalized)) parts.push("beige/cream");
    if (/\b(bois|wood)\b/.test(normalized)) parts.push("wood");
    if (/\b(chene|oak)\b/.test(normalized)) parts.push("oak");
    if (/\b(noyer|walnut)\b/.test(normalized)) parts.push("walnut");
    if (/\b(marbre|marble)\b/.test(normalized)) parts.push("marble");
    if (/\b(quartz)\b/.test(normalized)) parts.push("quartz");
    if (/\b(dore|or|gold|laiton|brass)\b/.test(normalized)) parts.push("gold/brass");

    /* Finishes */
    if (/\b(mat|matte)\b/.test(normalized)) parts.push("matte finish");
    if (/\b(lustre|lustr[eé]|glossy|gloss|brillant)\b/.test(normalized)) parts.push("glossy finish");
    if (/\b(satin|satine)\b/.test(normalized)) parts.push("satin finish");

    /* Patterns */
    if (/\b(hexagon|hexagone|hexagonale?)\b/.test(normalized)) parts.push("hexagonal pattern");
    if (/\b(subway|metro)\b/.test(normalized)) parts.push("subway pattern");
    if (/\b(chevron|herringbone)\b/.test(normalized)) parts.push("herringbone pattern");

    if (parts.length === 0) {
        return "";
    }

    return parts.join(" — ");
}

export function buildStructuredEditInstruction(elementName, detailText) {
    const trimmedDetailText = String(detailText || "").trim();

    if (!elementName && !trimmedDetailText) {
        return "";
    }

    if (elementName && trimmedDetailText) {
        return `Change only ${elementName.toLowerCase()}: ${trimmedDetailText}`;
    }

    if (elementName) {
        return `Change only ${elementName.toLowerCase()}.`;
    }

    return trimmedDetailText;
}

export function mergeDistinctInstructionText(existingValue, additionValue) {
    const baseValue = String(existingValue || "").trim();
    const nextValue = String(additionValue || "").trim();

    if (!nextValue) {
        return baseValue;
    }

    if (!baseValue) {
        return nextValue;
    }

    if (normalizeForMatching(baseValue).includes(normalizeForMatching(nextValue))) {
        return baseValue;
    }

    return `${baseValue} ${nextValue}`.trim();
}

function buildCompactProductReferenceDescriptor(productReference = null) {
    if (!productReference || typeof productReference !== "object") {
        return "";
    }

    const values = [];
    const seen = new Set();

    const pushValue = (value, maximumLength = 96) => {
        const compactValue = String(value || "").replace(/\s+/g, " ").trim();

        if (!compactValue) {
            return;
        }

        const normalizedValue = normalizeForMatching(compactValue);

        if (!normalizedValue || seen.has(normalizedValue)) {
            return;
        }

        seen.add(normalizedValue);
        values.push(compactValue.length > maximumLength
            ? `${compactValue.slice(0, maximumLength - 1).trim()}…`
            : compactValue);
    };

    pushValue(productReference.appearanceSignature, 84);
    pushValue([
        productReference.dominantColor,
        productReference.material,
        productReference.finish
    ].filter(Boolean).join(" "), 60);
    pushValue(productReference.style, 36);
    pushValue(productReference.pattern, 36);
    pushValue(productReference.summary, 80);
    pushValue(productReference.productTitle, 80);

    return values.slice(0, 3).join(", ");
}

function buildCompactProductReferenceTraits(values = [], limit = 3) {
    return Array.from(new Set((Array.isArray(values) ? values : [])
        .map((value) => String(value || "").replace(/\s+/g, " ").trim())
        .filter(Boolean)))
        .slice(0, limit)
        .join(", ");
}

export function buildProductReferenceHumanInstruction(productReference, fallbackTargetElement = "") {
    if (!productReference) {
        return "";
    }

    const targetElement = String(productReference.targetElement || fallbackTargetElement || "cet élément").trim();
    const normalizedTargetElement = normalizeForMatching(targetElement);
    const requiresInstalledSurface = ["dosseret", "tuiles murales", "plancher", "tuiles de sol", "comptoirs", "comptoir lavabo"].includes(normalizedTargetElement);
    const requiresFloorScaleLock = isFloorTargetElement(normalizedTargetElement);
    const requiresFixtureScaleLock = normalizedTargetElement === "robinetterie";
    const requiresCabinetFaceCoverage = ["meuble lavabo", "armoires"].includes(normalizedTargetElement);
    const woodLookCue = /\b(wood|bois|oak|chene|walnut|noyer|maple|erable|birch|bouleau|grain)\b/i.test([
        productReference.appearanceSignature,
        productReference.summary,
        productReference.material,
        productReference.finish,
        productReference.productTitle,
        productReference.pattern,
        productReference.style
    ].filter(Boolean).join(" "));
    const descriptor = buildCompactProductReferenceDescriptor(productReference) || "the analyzed product reference";

    return [
        `Match the ${targetElement} to the analyzed product reference exactly: ${descriptor}.`,
        "Use the exact reference product, not a lookalike.",
        requiresFixtureScaleLock
            ? `Keep the same mounting point and realistic ${targetElement} scale.`
            : "",
        requiresCabinetFaceCoverage
            ? `Replace all visible cabinet faces inside the existing ${targetElement} footprint.`
            : "",
        requiresCabinetFaceCoverage && productReference.dominantColor
            ? `Keep the ${productReference.dominantColor} tone consistent across the visible ${targetElement}.`
            : "",
        requiresCabinetFaceCoverage && woodLookCue
            ? `Keep a believable wood-look finish.`
            : "",
        requiresFloorScaleLock
            ? `Keep the exact in-room tile or plank scale, grout spacing, and floor-plane perspective realistic to the source room.`
            : "",
        requiresInstalledSurface
            ? `Stay inside the existing ${targetElement} footprint.`
            : "",
        "Do not change the rest of the room."
    ].filter(Boolean).join(" ");
}

export function buildProductReferencePromptSupplement(productReference, fallbackTargetElement = "") {
    if (!productReference) {
        return "";
    }

    const targetElement = String(fallbackTargetElement || productReference.targetElement || "").trim();
    const normalizedTargetElement = normalizeForMatching(targetElement);
    const requiresInstalledSurface = ["dosseret", "tuiles murales", "plancher", "tuiles de sol", "comptoirs", "comptoir lavabo"].includes(normalizedTargetElement);
    const requiresFloorScaleLock = isFloorTargetElement(normalizedTargetElement);
    const requiresFixtureScaleLock = normalizedTargetElement === "robinetterie";
    const requiresCabinetFaceCoverage = ["meuble lavabo", "armoires"].includes(normalizedTargetElement);
    const keyAttributes = Array.isArray(productReference.keyAttributes) ? productReference.keyAttributes.filter(Boolean) : [];
    const avoidTraits = Array.isArray(productReference.avoidTraits) ? productReference.avoidTraits.filter(Boolean) : [];
    const woodLookCue = /\b(wood|bois|oak|chene|walnut|noyer|maple|erable|birch|bouleau|grain)\b/i.test([
        productReference.productTitle,
        productReference.summary,
        productReference.appearanceSignature,
        productReference.material,
        productReference.finish,
        productReference.pattern,
        productReference.style,
        ...keyAttributes
    ].filter(Boolean).join(" "));
    const largeSquareTileCue = /\b(18|20|24|30|36)\s*[x×]\s*\1\b/i.test([
        productReference.productTitle,
        productReference.summary,
        productReference.appearanceSignature,
        productReference.pattern,
        productReference.silhouette,
        ...keyAttributes
    ].filter(Boolean).join(" "));
    const descriptor = buildCompactProductReferenceDescriptor(productReference);
    const avoidTraitsDescriptor = buildCompactProductReferenceTraits(avoidTraits, 2);

    const patternKeywords = productReference.pattern || productReference.appearanceSignature || productReference.style || "";
    const hasDecorativePattern = /\b(motif|pattern|design|dessin|encaustique|ciment|carreaux de ciment|cement|moroccan|marocain|geometric|geometrique|floral|arabesque|damask|chevron|herringbone|zellige|patchwork|mandala|medallion|mosaic|mosaique|ornament|decorat|vintage|retro|printed|imprime|encaustic)\b/i.test(
        [patternKeywords, productReference.summary, productReference.productTitle, ...keyAttributes].filter(Boolean).join(" ")
    );

    return [
        descriptor
            ? `Product reference for ${targetElement || "the target"}: ${descriptor}.`
            : targetElement ? `Product reference applies to ${targetElement}.` : "Product reference attached.",
        "Exact reference only; no lookalike.",
        hasDecorativePattern
            ? "CRITICAL PATTERN FIDELITY: The reference product has a specific decorative pattern or motif. You MUST reproduce the exact visual design, motif shapes, line work, and pattern repeat from the reference image. Do not simplify, abstract, or replace the pattern with a plain or generic tile. Every tile must show the same decorative design as the reference."
            : "",
        hasDecorativePattern
            ? `Copy the exact color distribution, motif geometry, and ornamental detail of the reference onto each ${targetElement || "tile"} unit. The pattern inside every single tile must be a faithful reproduction of the reference, not a reinterpretation.`
            : "",
        requiresFixtureScaleLock
            ? `Style only; keep the same mounting point and realistic scale.`
            : "",
        requiresCabinetFaceCoverage
            ? `Update all visible cabinet faces inside the existing ${targetElement} footprint.`
            : "",
        requiresCabinetFaceCoverage && productReference.dominantColor
            ? `Keep the ${productReference.dominantColor} tone consistent across the visible cabinetry.`
            : "",
        requiresCabinetFaceCoverage && woodLookCue
            ? `Preserve the wood-look finish instead of a flat painted surface.`
            : "",
        requiresFloorScaleLock
            ? "Preserve in-room module size, grout spacing, and floor-plane perspective."
            : "",
        requiresFloorScaleLock
            ? "Do not reinterpret the floor format or layout."
            : "",
        largeSquareTileCue ? "This reference is a large square tile. Do not reinterpret it as herringbone, chevron, diagonal, mosaic, subway, or any decorative laying pattern." : "",
        largeSquareTileCue ? "Keep a straight aligned installation rhythm consistent with large-format square tile unless the reference explicitly proves another layout." : "",
        requiresInstalledSurface
            ? `Stay within the existing ${targetElement} footprint.`
            : "",
        avoidTraitsDescriptor
            ? `Avoid: ${avoidTraitsDescriptor}.`
            : "",
        "Prefer this analyzed product over a generic alternative."
    ].filter(Boolean).join(" ");
}

function formatAnchorPixels(normalizedValue, totalPixels) {
    const numericValue = Number(normalizedValue);
    const numericTotal = Number(totalPixels);

    if (!Number.isFinite(numericValue) || !Number.isFinite(numericTotal) || numericTotal <= 0) {
        return 0;
    }

    return Math.round(numericValue * numericTotal);
}

export function buildLocalizedAnchorLockInstruction({ targetElement = "", anchorPoint = null, envelope = null, originalBox = null, imageWidth = 0, imageHeight = 0 } = {}) {
    const normalizedTargetElement = normalizeForMatching(targetElement);
    const numericImageWidth = Number(imageWidth) > 0 ? Math.round(Number(imageWidth)) : 0;
    const numericImageHeight = Number(imageHeight) > 0 ? Math.round(Number(imageHeight)) : 0;
    const hasImageDimensions = numericImageWidth > 0 && numericImageHeight > 0;

    if (isFloorTargetElement(normalizedTargetElement)) {
        const anchorX = formatAnchorPercent(anchorPoint?.x);
        const anchorY = formatAnchorPercent(anchorPoint?.y);
        const envelopeWidth = formatAnchorPercent(envelope?.width);
        const envelopeHeight = formatAnchorPercent(envelope?.height);
        const originalBoxWidth = formatAnchorPercent(originalBox?.width);
        const originalBoxHeight = formatAnchorPercent(originalBox?.height);

        return [
            anchorX && anchorY
                ? `Floor anchor lock: keep the replacement floor finish centered on the same visible floor field near ${anchorX} from the left and ${anchorY} from the top of the source photo.`
                : "Floor anchor lock: keep the replacement finish centered on the same visible floor field as the source photo.",
            originalBoxWidth && originalBoxHeight
                ? `Keep the core editable floor field close to the detected source floor box, approximately ${originalBoxWidth} of the image width by ${originalBoxHeight} of the image height.`
                : "Keep the core editable floor field close to the detected source floor footprint.",
            envelopeWidth && envelopeHeight
                ? `Keep all replacement tile inside the localized floor envelope, approximately ${envelopeWidth} of the image width by ${envelopeHeight} of the image height.`
                : "Keep all replacement tile inside the localized floor envelope.",
            "Preserve the same floor-plane perspective, vanishing direction, tile rhythm, and edge terminations where the floor meets cabinets, vanity faces, tub aprons, shower glass, thresholds, or walls.",
            "Do not let the new finish climb onto any vertical surface, rug, bath mat, baseboard, cabinet toe-kick, vanity face, or wall.",
            "Keep the walkable floor surface empty. Do not invent rugs, runners, bath mats, cables, cords, hoses, baskets, tools, or any new loose object on the floor."
        ].filter(Boolean).join(" ");
    }

    if (normalizedTargetElement === "pommeau de douche" && anchorPoint && typeof anchorPoint === "object") {
        const anchorX = formatAnchorPercent(anchorPoint.x);
        const anchorY = formatAnchorPercent(anchorPoint.y);
        const envelopeWidth = formatAnchorPercent(envelope?.width);
        const envelopeHeight = formatAnchorPercent(envelope?.height);
        const anchorPixelX = hasImageDimensions ? formatAnchorPixels(anchorPoint.x, numericImageWidth) : 0;
        const anchorPixelY = hasImageDimensions ? formatAnchorPixels(anchorPoint.y, numericImageHeight) : 0;
        const envelopePixelWidth = hasImageDimensions ? formatAnchorPixels(envelope?.width, numericImageWidth) : 0;
        const envelopePixelHeight = hasImageDimensions ? formatAnchorPixels(envelope?.height, numericImageHeight) : 0;
        const pixelToleranceX = hasImageDimensions ? Math.max(8, Math.round(numericImageWidth * 0.015)) : 0;
        const pixelToleranceY = hasImageDimensions ? Math.max(8, Math.round(numericImageHeight * 0.015)) : 0;

        // Derive a semantic wall side from the anchor X. Flux/Nano vision models
        // follow words like "RIGHT WALL" far more reliably than raw pixel coordinates,
        // so we put this front-and-center to stop the model from defaulting the
        // showerhead onto the left wall.
        const anchorXValue = Number(anchorPoint.x);
        const anchorYValue = Number(anchorPoint.y);
        let wallSideLabel = "";
        let oppositeWallLabel = "";
        if (Number.isFinite(anchorXValue)) {
            if (anchorXValue >= 0.62) {
                wallSideLabel = "RIGHT wall (the wall on the right-hand side of the photo)";
                oppositeWallLabel = "left wall";
            } else if (anchorXValue <= 0.38) {
                wallSideLabel = "LEFT wall (the wall on the left-hand side of the photo)";
                oppositeWallLabel = "right wall";
            } else {
                wallSideLabel = "BACK wall (the wall in the centre/far of the photo)";
                oppositeWallLabel = "side walls";
            }
        }
        const verticalLabel = Number.isFinite(anchorYValue)
            ? (anchorYValue <= 0.4 ? "upper" : anchorYValue >= 0.65 ? "lower" : "middle")
            : "";

        return [
            wallSideLabel
                ? `SHOWERHEAD WALL LOCK — install the new shower head, valve trim, and vertical wall arm on the ${wallSideLabel} of the bathroom, in the ${verticalLabel || "upper"} portion of that wall. Under no circumstance place it on the ${oppositeWallLabel}, on the ceiling, or on any other surface. The blue dot the user placed is on the ${wallSideLabel}; honour that wall and only that wall.`
                : "",
            hasImageDimensions
                ? `BLUE-DOT MEANING: the blue dot at pixel coordinates X=${anchorPixelX}px, Y=${anchorPixelY}px (image size ${numericImageWidth}x${numericImageHeight}px, ≈ ${anchorX} from the left and ${anchorY} from the top) marks the EXACT centre of the SHOWER HEAD itself — the round/square spray face that water comes out of, NOT the valve, NOT the bottom of the assembly. Place the centre of that spray face within ±${pixelToleranceX}px horizontally and ±${pixelToleranceY}px vertically of that pixel. The wall arm extends BELOW the dot, then the trim plate and valve handle sit further below on the same wall.`
                : (anchorX && anchorY
                    ? `Anchor point: the blue dot near ${anchorX} from the left and ${anchorY} from the top marks the EXACT centre of the shower head spray face. The wall arm and valve trim extend below the dot on the same wall.`
                    : "Install the new shower head exactly at the masked location of the source photo."),
            wallSideLabel
                ? `Mirroring or relocating the showerhead onto the ${oppositeWallLabel} is FORBIDDEN even if the bathroom layout would normally place a showerhead there. Trust the user-placed blue dot.`
                : "Do NOT place the shower head, valve, or wall arm anywhere else in the bathroom — not on the opposite shower wall, not on the back wall, not on a different wall.",
            hasImageDimensions && envelopePixelWidth > 0 && envelopePixelHeight > 0
                ? `The complete shower head assembly (head + arm + valve trim) must fit inside a ${envelopePixelWidth}px wide by ${envelopePixelHeight}px tall envelope (≈ ${envelopeWidth} × ${envelopeHeight} of the image). The TOP of that envelope (the head itself) sits exactly at pixel X=${anchorPixelX}, Y=${anchorPixelY} on the ${wallSideLabel || "anchored wall"}; the rest of the envelope extends downward.`
                : (envelopeWidth && envelopeHeight
                    ? `The complete shower head assembly (head + arm + valve trim) must fit inside the masked envelope of approximately ${envelopeWidth} of the image width by ${envelopeHeight} of the image height, with the head itself at the anchor point and the arm/valve extending below.`
                    : "Keep the complete shower head assembly inside the masked envelope, with the head at the anchor point."),
            "The wall arm must be strictly vertical and the trim plate flush against the wall surface visible at that exact anchor pixel.",
            "If the source photo already shows an existing shower head on a different wall, leave it untouched and add the new one ONLY at the user-tagged blue-dot location."
        ].filter(Boolean).join(" ");
    }

    if (normalizedTargetElement === "porte de douche" && anchorPoint && typeof anchorPoint === "object") {
        const anchorX = formatAnchorPercent(anchorPoint.x);
        const anchorY = formatAnchorPercent(anchorPoint.y);
        const envelopeWidth = formatAnchorPercent(envelope?.width);
        const envelopeHeight = formatAnchorPercent(envelope?.height);

        return [
            anchorX && anchorY
                ? `Shower door anchor lock: install the NEW shower glass door / enclosure centered on the source-photo point near ${anchorX} from the left and ${anchorY} from the top.`
                : "Install the new shower door exactly at the masked location of the source photo.",
            envelopeWidth && envelopeHeight
                ? `The complete door assembly must fit inside the masked envelope of approximately ${envelopeWidth} of the image width by ${envelopeHeight} of the image height.`
                : "Keep the complete door assembly inside the masked envelope.",
            "Do not move the door to a different opening or wall."
        ].filter(Boolean).join(" ");
    }

    if (normalizedTargetElement !== "robinetterie" || !anchorPoint || typeof anchorPoint !== "object") {
        return "";
    }

    const anchorX = formatAnchorPercent(anchorPoint.x);
    const anchorY = formatAnchorPercent(anchorPoint.y);
    const envelopeWidth = formatAnchorPercent(envelope?.width);
    const envelopeHeight = formatAnchorPercent(envelope?.height);
    const originalBoxWidth = formatAnchorPercent(originalBox?.width);
    const originalBoxHeight = formatAnchorPercent(originalBox?.height);

    return [
        anchorX && anchorY
            ? `Anchor lock: the exact faucet base must remain mounted at the original source-photo point near ${anchorX} from the left and ${anchorY} from the top.`
            : "Keep the faucet base locked to the exact original mounting point visible in the source photo.",
        "The bottom of the faucet body must stay attached to the same sink or countertop hole and must not move onto a nearby table, island, wall, or foreground surface.",
        originalBoxWidth && originalBoxHeight
            ? `Match the replacement faucet to the original visible faucet footprint, approximately ${originalBoxWidth} of the image width by ${originalBoxHeight} of the image height.`
            : "Match the replacement faucet to the original visible faucet footprint.",
        envelopeWidth && envelopeHeight
            ? `Keep the full replacement faucet inside the original fixture envelope, approximately ${envelopeWidth} of the image width by ${envelopeHeight} of the image height.`
            : "Keep the full replacement faucet inside the original fixture envelope.",
        "Preserve the same installed height, reach, body volume, and overall silhouette footprint as the original faucet.",
        "Do not exceed the original faucet height, arch span, forward reach, or body thickness by more than about ten percent.",
        "If the product reference looks taller or bulkier than the original, keep the original in-room size and only copy style, finish, and details.",
        "Do not upscale the faucet into a larger commercial or showroom-sized object."
    ].filter(Boolean).join(" ");
}

export function appendProductReferenceToInstruction(instructionText, productReference, fallbackTargetElement = "") {
    const trimmedInstruction = String(instructionText || "").trim();
    const referenceSupplement = buildProductReferencePromptSupplement(productReference, fallbackTargetElement);

    if (!referenceSupplement) {
        return trimmedInstruction;
    }

    return [trimmedInstruction, referenceSupplement].filter(Boolean).join(" ");
}

export function buildInpaintPromptWithPhotoContext({ basePrompt, analysisText, targetElement = "", roomKind = "kitchen" }) {
    const trimmedPrompt = String(basePrompt || "").trim();
    const trimmedAnalysis = String(analysisText || "").trim();
    const normalizedTargetElement = normalizeForMatching(targetElement);
    const boundaryGuard = buildExistingElementBoundaryGuard(targetElement, roomKind);
    const strictLocalizedGuard = buildStrictLocalizedInpaintGuard(targetElement, roomKind);
    const singleModificationContract = buildSingleModificationContract(trimmedPrompt, targetElement);
    const surfaceFinishLiteralExecutionGuard = buildSurfaceFinishLiteralExecutionGuard(trimmedPrompt, targetElement);
    const surfaceAnchoredObjectPlacementGuard = buildSurfaceAnchoredObjectPlacementGuard(trimmedPrompt, targetElement);
    const showerDoorMandatoryDirective = normalizedTargetElement === "porte de douche"
        ? "Installation plein cadre du sol au plafond, parfaitement droite et alignée avec les joints des carreaux. Full-frame floor-to-ceiling installation, perfectly straight and aligned with the existing tile grout lines."
        : normalizedTargetElement === "pommeau de douche"
            ? "Installation murale plaquée contre le mur, bras vertical droit, plaque de finition alignée avec les joints des carreaux, fixation à l'endroit exact du masque. Wall-flush installation: vertical arm, trim plate aligned with tile grout lines, mounted at the exact masked location."
            : "";

    return [
        trimmedAnalysis ? `Source photo context: ${trimmedAnalysis}` : "",
        singleModificationContract,
        surfaceFinishLiteralExecutionGuard,
        surfaceAnchoredObjectPlacementGuard,
        boundaryGuard,
        strictLocalizedGuard,
        showerDoorMandatoryDirective,
        trimmedPrompt
    ].filter(Boolean).join("\n\n");
}

export function buildImportedPhotoEditPrompt({ instructionText, analysisText, targetElement = "", roomKind = "kitchen", activePhoto = null }) {
    const trimmedInstruction = String(instructionText || "").trim();
    const trimmedAnalysis = String(analysisText || "").trim();
    const resolvedTargetElement = String(targetElement || "").trim();
    const strictLocalizedGuard = buildStrictLocalizedInpaintGuard(resolvedTargetElement, roomKind);

    return [
        "Source photo is the absolute base. Camera, composition, geometry, lighting, and unchanged areas are locked.",
        buildEditPromptFromInstruction(roomKind, trimmedInstruction, resolvedTargetElement),
        trimmedAnalysis ? `Visible source elements: ${trimmedAnalysis}` : "",
        strictLocalizedGuard,
        activePhoto?.orientationLabel ? `Source photo is ${activePhoto.orientationLabel}; preserve that orientation.` : "",
        activePhoto?.width && activePhoto?.height ? `Preserve aspect ratio ${activePhoto.width}x${activePhoto.height}.` : ""
    ].filter(Boolean).join(" ");
}

export function buildRoomInspirationTransferPrompt({
    instructionText,
    sourceAnalysisText = "",
    inspirationAnalysisText = "",
    roomKind = "kitchen",
    activePhoto = null,
    inspirationPhoto = null,
    renovationSpec = null,
    styleSpec = null
}) {
    const trimmedInstruction = String(instructionText || "").trim();
    const trimmedSourceAnalysis = String(sourceAnalysisText || "").trim();
    const trimmedInspirationAnalysis = String(inspirationAnalysisText || "").trim();
    const roomLabel = getRoomLabel(roomKind);
    const wholeRoomDirective = buildRoomInspirationWholeRoomDirective({
        roomKind,
        renovationSpec,
        styleSpec
    });
    const defaultInstruction = `Renovate this ${roomLabel} by applying the visual style from the inspiration photo onto the source room's exact layout. The source room is the truth — only its finishes and fixture appearances change.`;

    return [
        `Image 1 = source ${roomLabel} — THIS IS THE ONLY LAYOUT REFERENCE. Every fixture position, room dimension, wall, door, window, camera angle, and spatial relationship comes exclusively from Image 1.`,
        `Image 2 = style palette only — extract ONLY the material language, color palette, finish quality, fixture aesthetic profile, and lighting mood. Do NOT copy any object placement, room size, fixture count, camera angle, or spatial arrangement from Image 2.`,
        trimmedSourceAnalysis ? `Source room elements (from Image 1, all positions locked): ${trimmedSourceAnalysis}` : "",
        trimmedInspirationAnalysis ? `Style to extract from inspiration (aesthetic only, not layout): ${trimmedInspirationAnalysis}` : "",
        trimmedInstruction || defaultInstruction,
        wholeRoomDirective,
        roomKind === "bathroom"
            ? "Apply inspiration's material language (tile colors, vanity finish style, fixture profile, lighting mood) onto each existing source-room element in its original position. Do not move any fixture from its source location."
            : "Apply inspiration's material language (cabinet door profile, countertop material, backsplash pattern, hardware finish, lighting mood) onto each existing source-room element in its original position. Do not move any element from its source location.",
        "HARD SPATIAL LOCK: Every wall corner, ceiling line, floor edge, door frame, window frame, baseboard, and structural boundary must remain at the exact same pixel position as in Image 1. Do not add any new floor area, push any wall back, raise the ceiling, or invent architectural depth that does not exist in Image 1. The room volume is frozen — only surface finishes and fixture appearances may change.",
        "STYLE TRANSFER RULE: Image 2 is a mood and material reference only. Never copy Image 2's fixture arrangement, room layout, number of objects, spatial depth, or camera framing. Adapt inspiration aesthetics to fit Image 1's exact configuration.",
        "Remove all old finishes visible in Image 1 that conflict with the new style direction. No pre-renovation surface leftovers.",
        "If style cues from Image 2 conflict with Image 1's geometry, Image 1 geometry always wins — bend the style to fit the space, never bend the space to fit the style.",
        activePhoto?.orientationLabel ? `Source is ${activePhoto.orientationLabel}; preserve.` : "",
        activePhoto?.width && activePhoto?.height ? `Preserve ${activePhoto.width}x${activePhoto.height} aspect ratio.` : "",
        "Photorealistic, buildable, and dimensionally credible."
    ].filter(Boolean).join(" ");
}

export function buildRoomInspirationTransferEditPrompt({
    instructionText,
    sourceAnalysisText = "",
    inspirationAnalysisText = "",
    roomKind = "kitchen",
    activePhoto = null,
    inspirationImageAttached = true,
    renovationSpec = null,
    styleSpec = null
}) {
    const roomLabel = getRoomLabel(roomKind);
    const actions = buildCompactRenovationActionList(roomKind, styleSpec);
    const fixtureActions = actions.length > 0 ? actions.join(" ") : "";
    const trimmedInspiration = toCompactString(inspirationAnalysisText || "").slice(0, 500);

    return [
        `Renovate the ${roomLabel} in this photo. The source photo layout is the only configuration reference — every fixture stays at its exact original position. Apply the inspiration's visual style (materials, finishes, fixture aesthetic profiles) onto each existing source-room element in place.`,
        fixtureActions || (trimmedInspiration ? `Style direction to apply in-place: ${trimmedInspiration}` : `Completely restyle all visible ${roomLabel} fixtures in place with a coherent modern design.`),
        roomKind === "bathroom"
            ? "Update the visual style of the vanity cabinet, countertop, sink, faucet, mirror, toilet, shower/tub finish, wall tiles, and lighting — all in their current source positions. Do not move any fixture."
            : "Update the visual style of ALL visible cabinets (door profile, material), countertop, backsplash, sink, faucet, and hardware — all in their current source positions. Do not move any element.",
        roomKind === "bathroom"
            ? ""
            : "Do NOT change the floor. Only renovate the kitchen/kitchenette fixtures and surfaces.",
        "Do not just recolor — physically change the door panel shape, frame profile, and handle style while keeping each cabinet in its exact original position.",
        "SPATIAL LOCK: Every wall, floor edge, ceiling line, door frame, window frame, and architectural boundary is frozen at its exact source position. Do not add new floor area, push walls back, raise ceilings, or invent depth that is not visible in the original photo. Preserve exact image dimensions.",
        activePhoto?.orientationLabel ? `Keep ${activePhoto.orientationLabel} orientation.` : ""
    ].filter(Boolean).join(" ");
}

export function buildRoomInspirationFixturePassPrompt({
    instructionText,
    sourceAnalysisText = "",
    inspirationAnalysisText = "",
    roomKind = "kitchen",
    activePhoto = null,
    inspirationImageAttached = true,
    renovationSpec = null,
    styleSpec = null
}) {
    const roomLabel = getRoomLabel(roomKind);
    const actions = buildCompactRenovationActionList(roomKind, styleSpec);
    const fixtureActions = actions.length > 0
        ? actions.join(" ")
        : "";
    const trimmedInspiration = toCompactString(inspirationAnalysisText || "").slice(0, 500);
    const fallbackInspirationDirective = !fixtureActions && trimmedInspiration
        ? `Renovation target: ${trimmedInspiration}`
        : "";

    return [
        `Renovate the ${roomLabel} fixtures in this photo. Keep the exact same room dimensions, camera angle, zoom, all doors, windows, and openings visible.`,
        fixtureActions || fallbackInspirationDirective || `Completely renovate all visible ${roomLabel} fixtures with a modern coordinated design.`,
        roomKind === "bathroom"
            ? "Change the vanity cabinet shape and material, countertop, sink, faucet, mirror, toilet style, and shower/tub finish. Do not just recolor — replace the actual fixture shapes and silhouettes."
            : "Transform ALL visible cabinets without exception — every upper and lower cabinet door must get the new style, shape, profile, and material. Change the countertop material, backsplash design, sink, faucet, and hardware.",
        roomKind === "bathroom"
            ? ""
            : "Do NOT change the floor — only renovate the kitchen/kitchenette area.",
        "Do not just recolor — physically change every cabinet door panel shape, frame profile, and handle style.",
        "SPATIAL LOCK: Every wall, floor edge, ceiling line, door frame, window frame, and architectural boundary is frozen at its exact source position. Do not add new floor area, push walls back, raise ceilings, or invent depth that is not visible in the original photo. Keep exact image dimensions. Do not crop or hide any architectural element.",
        activePhoto?.orientationLabel ? `Keep ${activePhoto.orientationLabel} orientation.` : ""
    ].filter(Boolean).join(" ");
}

export function buildRoomInspirationFinishPassPrompt({
    instructionText,
    sourceAnalysisText = "",
    inspirationAnalysisText = "",
    roomKind = "kitchen",
    activePhoto = null,
    sourceLockEnabled = false,
    inspirationImageAttached = true,
    renovationSpec = null,
    styleSpec = null
}) {
    const roomLabel = getRoomLabel(roomKind);
    const actions = buildCompactRenovationActionList(roomKind, styleSpec);
    const finishActions = actions.filter(a => roomKind === "bathroom"
        ? /floor|backsplash|wall|lighting|tile/i.test(a)
        : /backsplash|wall|lighting|tile/i.test(a));
    const finishDirective = finishActions.length > 0
        ? finishActions.join(" ")
        : "";
    const trimmedInspiration = toCompactString(inspirationAnalysisText || "").slice(0, 400);

    return [
        `Continue renovating this ${roomLabel}. The major fixtures were already replaced in the previous pass. Now finish the remaining surfaces.`,
        finishDirective || (trimmedInspiration ? `Finish direction: ${trimmedInspiration}` : ""),
        roomKind === "bathroom"
            ? "Update wall tiles, floor, shower wall finish, paint, and lighting mood to complete the renovation."
            : "Update backsplash pattern, wall finish, and lighting mood to complete the kitchen area renovation. Do NOT change the floor.",
        "Do not undo any fixture change from the previous pass. Keep the new cabinets/vanity/countertop.",
        "SPATIAL LOCK: Every wall, floor edge, ceiling line, door frame, window frame, and structural boundary is frozen at its exact source position. Do not add new floor area, push walls back, or raise ceilings.",
        "Make all kitchen/kitchenette surfaces feel like one coherent renovation — no leftover old finishes next to new ones.",
        activePhoto?.orientationLabel ? `Keep ${activePhoto.orientationLabel} orientation.` : ""
    ].filter(Boolean).join(" ");
}

export function buildAutomaticRoomInspirationTransferInstruction({
    roomKind = "kitchen",
    userInstruction = "",
    inspirationImageAttached = true,
    renovationSpec = null,
    styleSpec = null
} = {}) {
    const roomLabel = getRoomLabel(roomKind);
    const trimmedUserInstruction = String(userInstruction || "").trim();
    const actions = buildCompactRenovationActionList(roomKind, styleSpec);
    const actionSummary = actions.length > 0 ? actions.join(" ") : "";

    return [
        `Apply the inspiration style onto this ${roomLabel}'s exact layout. Every fixture stays in its original position — only visual appearances change. Keep exact room, camera, all doors, windows, and openings.`,
        actionSummary || (roomKind === "bathroom"
            ? "Update the aesthetic style of the vanity, countertop, sink, faucet, mirror, toilet, shower/tub, wall tiles, floor, and lighting in their current positions."
            : "Apply the inspiration cabinet door STYLE, SHAPE, PROFILE, and MATERIAL to all existing cabinets in place. Apply the new countertop material, backsplash, sink, faucet, and hardware in place. Do NOT change the floor."),
        "Do not just recolor — actually change fixture shapes, silhouettes, materials, and profiles — all in place, never relocated.",
        "STYLE-ONLY TRANSFER: Use the inspiration as a material and aesthetic palette only. The source room's fixture positions, fixture count, spatial layout, and room dimensions are the sole configuration reference. Never reposition, add, or remove a fixture to match the inspiration layout.",
        "SPATIAL LOCK: Every wall corner, floor edge, ceiling line, door frame, and window frame is frozen at its exact source position. Do not add new floor area, push walls back, raise ceilings, or invent any space not visible in the original photo.",
        trimmedUserInstruction ? `User preference: ${trimmedUserInstruction.slice(0, 200)}.` : ""
    ].filter(Boolean).join(" ");
}

export function buildRoomInspirationTransferNegativePrompt(baseNegativePrompt = "") {
    return [
        String(baseNegativePrompt || "").trim(),
        "different room layout",
        "larger room",
        "wider room",
        "deeper room",
        "higher ceiling",
        "moved walls",
        "moved openings",
        "moved window",
        "moved door",
        "added floor area",
        "extended floor",
        "extended wall",
        "new ceiling height",
        "added architectural space",
        "room expansion",
        "spatial hallucination",
        "invented room depth",
        "fake room extension",
        "new floor space",
        "pushed back wall",
        "wider angle",
        "extra square footage",
        "new viewpoint",
        "different camera angle",
        "zoomed in",
        "zoomed out",
        "crop",
        "reframed composition",
        "changed perspective",
        "copied inspiration camera",
        "copied inspiration layout",
        "copied inspiration fixture positions",
        "copied inspiration room size",
        "moved fixtures to match inspiration",
        "inspiration fixture arrangement",
        "inspiration room configuration",
        "fisheye lens",
        "warped geometry",
        "floating furniture",
        "oversized island",
        "oversized vanity",
        "leftover old cabinets",
        "leftover old countertop",
        "leftover old backsplash",
        "leftover old wall finish",
        "leftover old vanity",
        "leftover old fixtures",
        "leftover old decor",
        "mixed old and new finishes",
        "partial fixture replacement",
        "incoherent style language",
        "mismatched renovation",
        "partial renovation",
        "before-and-after split",
        "unfinished demolition"
    ].filter(Boolean).join(", ");
}
