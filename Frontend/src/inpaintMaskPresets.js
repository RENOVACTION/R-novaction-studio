export function normalizeInpaintMaskTarget(targetElement = "") {
    return String(targetElement || "")
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()
        .trim();
}

const AUTOMATIC_INPAINT_MASK_TARGETS = new Set([
    "armoires",
    "bain",
    "banc",
    "comptoir lavabo",
    "comptoirs",
    "crochets et pateres",
    "dosseret",
    "douche",
    "porte de douche",
    "pommeau de douche",
    "evier",
    "fenetres",
    "foyer",
    "garde-robe",
    "hotte",
    "lavabo",
    "meuble lavabo",
    "moulures et plinthes",
    "peinture murale",
    "plancher",
    "rangement",
    "rangement integre",
    "robinetterie",
    "store ou rideaux",
    "tablette / etagere",
    "toilette",
    "tuiles murales"
]);

function normalizeAnchorPoint(anchorPoint) {
    if (!anchorPoint || typeof anchorPoint !== "object") {
        return null;
    }

    const x = Number(anchorPoint.x);
    const y = Number(anchorPoint.y);

    if (!Number.isFinite(x) || !Number.isFinite(y)) {
        return null;
    }

    return {
        x: Math.min(1, Math.max(0, x)),
        y: Math.min(1, Math.max(0, y))
    };
}

function normalizeLocalizationBox(box) {
    if (!box || typeof box !== "object") {
        return null;
    }

    const x = Number(box.x);
    const y = Number(box.y);
    const width = Number(box.width);
    const height = Number(box.height);

    if (![x, y, width, height].every(Number.isFinite) || width <= 0 || height <= 0) {
        return null;
    }

    return {
        x: Math.min(1, Math.max(0, x)),
        y: Math.min(1, Math.max(0, y)),
        width: Math.min(1, Math.max(0.001, width)),
        height: Math.min(1, Math.max(0.001, height))
    };
}

function clampCanvasValue(value, minimum, maximum) {
    return Math.min(maximum, Math.max(minimum, value));
}

function buildMaskShape(kind, x, y, width, height, radius = 0) {
    return {
        kind,
        x,
        y,
        width,
        height,
        radius
    };
}

const GENERIC_AUTOMATIC_INPAINT_TARGET_PROFILES = {
    armoires: {
        widthRatio: 0.48,
        heightRatio: 0.3,
        focusZoom: 1.95,
        defaultAnchor: { kitchen: { x: 0.5, y: 0.42 }, bathroom: { x: 0.5, y: 0.54 } }
    },
    bain: {
        widthRatio: 0.52,
        heightRatio: 0.24,
        focusZoom: 1.78,
        defaultAnchor: { default: { x: 0.5, y: 0.73 } }
    },
    "comptoir lavabo": {
        widthRatio: 0.36,
        heightRatio: 0.14,
        focusZoom: 2.25,
        defaultAnchor: { bathroom: { x: 0.5, y: 0.58 } }
    },
    comptoirs: {
        widthRatio: 0.68,
        heightRatio: 0.18,
        focusZoom: 2.1,
        localizedWidthExpansion: 1.32,
        localizedHeightExpansion: 1.22,
        localizedMinWidthRatio: 0.44,
        localizedMaxWidthRatio: 0.88,
        localizedMinHeightRatio: 0.10,
        localizedMaxHeightRatio: 0.26,
        defaultAnchor: { kitchen: { x: 0.5, y: 0.56 } }
    },
    dosseret: {
        widthRatio: 0.52,
        heightRatio: 0.16,
        focusZoom: 2.2,
        localizedWidthExpansion: 1.34,
        localizedHeightExpansion: 1.18,
        compactLocalizedWidthExpansion: 1.12,
        compactLocalizedHeightExpansion: 1.08,
        localizedMinWidthRatio: 0.34,
        localizedMaxWidthRatio: 0.78,
        localizedMinHeightRatio: 0.08,
        localizedMaxHeightRatio: 0.22,
        compactLocalizedMinWidthRatioPortrait: 0.18,
        compactLocalizedMaxWidthRatioPortrait: 0.42,
        compactLocalizedMinWidthRatioLandscape: 0.22,
        compactLocalizedMaxWidthRatioLandscape: 0.56,
        compactLocalizedMinHeightRatio: 0.06,
        compactLocalizedMaxHeightRatio: 0.16,
        defaultAnchor: { kitchen: { x: 0.5, y: 0.46 }, bathroom: { x: 0.5, y: 0.43 } }
    },
    douche: {
        widthRatio: 0.34,
        heightRatio: 0.44,
        focusZoom: 1.82,
        defaultAnchor: { bathroom: { x: 0.68, y: 0.52 } }
    },
    "porte de douche": {
        // Tall, narrow envelope that hugs the opening between two walls.
        // No pre-existing door is required; the user drops an anchor where
        // the door should sit and the mask carves a vertical glass slot.
        widthRatio: 0.32,
        heightRatio: 0.78,
        focusZoom: 1.6,
        localizedWidthExpansion: 1.05,
        localizedHeightExpansion: 1.05,
        localizedMinWidthRatio: 0.18,
        localizedMaxWidthRatio: 0.55,
        localizedMinHeightRatio: 0.55,
        localizedMaxHeightRatio: 0.95,
        defaultAnchor: { bathroom: { x: 0.5, y: 0.5 } }
    },
    "pommeau de douche": {
        // Tight rectangle on the wall — the user-clicked anchor marks the EXACT
        // shower-head position (top of the assembly). The mask is shrunk and
        // shifted DOWN from the anchor so the click lands at the head, with the
        // wall arm + valve trim extending below toward the floor.
        widthRatio: 0.13,
        heightRatio: 0.32,
        anchorVerticalAlignment: "top",
        anchorTopBleedRatio: 0.06, // small upward bleed so the head outline fits
        focusZoom: 2.4,
        localizedWidthExpansion: 1.05,
        localizedHeightExpansion: 1.05,
        localizedMinWidthRatio: 0.08,
        localizedMaxWidthRatio: 0.22,
        localizedMinHeightRatio: 0.18,
        localizedMaxHeightRatio: 0.45,
        defaultAnchor: { bathroom: { x: 0.5, y: 0.32 } }
    },
    evier: {
        widthRatio: 0.18,
        heightRatio: 0.14,
        focusZoom: 2.45,
        defaultAnchor: { kitchen: { x: 0.5, y: 0.58 } }
    },
    hotte: {
        widthRatio: 0.24,
        heightRatio: 0.18,
        focusZoom: 2.35,
        defaultAnchor: { kitchen: { x: 0.5, y: 0.24 } }
    },
    lavabo: {
        widthRatio: 0.18,
        heightRatio: 0.16,
        focusZoom: 2.35,
        defaultAnchor: { bathroom: { x: 0.5, y: 0.6 } }
    },
    "meuble lavabo": {
        widthRatio: 0.4,
        heightRatio: 0.26,
        focusZoom: 2.1,
        defaultAnchor: { bathroom: { x: 0.5, y: 0.64 } }
    },
    plancher: {
        widthRatio: 0.78,
        heightRatio: 0.3,
        focusZoom: 1.74,
        localizedWidthExpansion: 1.08,
        localizedHeightExpansion: 1.12,
        localizedMinWidthRatio: 0.46,
        localizedMaxWidthRatio: 0.92,
        localizedMinHeightRatio: 0.16,
        localizedMaxHeightRatio: 0.36,
        defaultAnchor: { default: { x: 0.5, y: 0.82 } }
    },
    "tuiles murales": {
        widthRatio: 0.44,
        heightRatio: 0.34,
        focusZoom: 1.95,
        defaultAnchor: { bathroom: { x: 0.58, y: 0.46 }, kitchen: { x: 0.5, y: 0.42 } }
    },
    // ─── New room targets ────────────────────────────────────────────
    banc: {
        widthRatio: 0.36,
        heightRatio: 0.2,
        focusZoom: 2.1,
        defaultAnchor: { default: { x: 0.5, y: 0.7 } }
    },
    "crochets et pateres": {
        widthRatio: 0.3,
        heightRatio: 0.16,
        focusZoom: 2.3,
        defaultAnchor: { default: { x: 0.5, y: 0.36 } }
    },
    fenetres: {
        widthRatio: 0.32,
        heightRatio: 0.3,
        focusZoom: 2.0,
        defaultAnchor: { default: { x: 0.5, y: 0.38 } }
    },
    foyer: {
        widthRatio: 0.38,
        heightRatio: 0.32,
        focusZoom: 1.9,
        defaultAnchor: { "living-room": { x: 0.5, y: 0.55 } }
    },
    "garde-robe": {
        widthRatio: 0.3,
        heightRatio: 0.5,
        focusZoom: 1.7,
        defaultAnchor: { bedroom: { x: 0.82, y: 0.5 } }
    },
    "moulures et plinthes": {
        widthRatio: 0.72,
        heightRatio: 0.1,
        focusZoom: 2.4,
        defaultAnchor: { default: { x: 0.5, y: 0.88 } }
    },
    "peinture murale": {
        widthRatio: 0.7,
        heightRatio: 0.5,
        focusZoom: 1.6,
        defaultAnchor: { default: { x: 0.5, y: 0.4 } }
    },
    rangement: {
        widthRatio: 0.3,
        heightRatio: 0.35,
        focusZoom: 2.0,
        defaultAnchor: { laundry: { x: 0.7, y: 0.45 }, mudroom: { x: 0.5, y: 0.45 } }
    },
    "rangement integre": {
        widthRatio: 0.34,
        heightRatio: 0.4,
        focusZoom: 1.9,
        defaultAnchor: { "living-room": { x: 0.78, y: 0.5 } }
    },
    "store ou rideaux": {
        widthRatio: 0.28,
        heightRatio: 0.36,
        focusZoom: 2.0,
        defaultAnchor: { default: { x: 0.5, y: 0.35 } }
    },
    toilette: {
        widthRatio: 0.2,
        heightRatio: 0.22,
        focusZoom: 2.3,
        defaultAnchor: { bathroom: { x: 0.24, y: 0.68 }, "powder-room": { x: 0.35, y: 0.65 } }
    }
};

function resolveAutomaticTargetProfile(targetElement = "") {
    return GENERIC_AUTOMATIC_INPAINT_TARGET_PROFILES[normalizeInpaintMaskTarget(targetElement)] || null;
}

function resolveAutomaticTargetDefaultAnchor(profile, roomKind = "kitchen") {
    if (!profile || typeof profile !== "object") {
        return null;
    }

    return normalizeAnchorPoint(profile.defaultAnchor?.[roomKind] || profile.defaultAnchor?.default || profile.defaultAnchor || null);
}

function buildFloorAutomaticInpaintMaskShapes({ x = 0, y = 0, shapeWidth = 0, shapeHeight = 0, width = 0, height = 0 } = {}) {
    const lowerHeight = clampCanvasValue(shapeHeight * 0.62, Math.max(12, shapeHeight * 0.45), shapeHeight);
    const upperHeight = clampCanvasValue(shapeHeight * 0.42, Math.max(10, shapeHeight * 0.26), shapeHeight * 0.7);
    const upperWidth = clampCanvasValue(shapeWidth * 0.72, width * 0.28, shapeWidth * 0.88);
    const lowerY = y + shapeHeight - lowerHeight;
    const upperX = clampCanvasValue(x + ((shapeWidth - upperWidth) / 2), 0, Math.max(0, width - upperWidth));

    return [
        buildMaskShape("roundRect", upperX, y, upperWidth, upperHeight, Math.min(upperWidth, upperHeight) * 0.18),
        buildMaskShape("roundRect", x, lowerY, shapeWidth, lowerHeight, Math.min(shapeWidth, lowerHeight) * 0.16)
    ];
}

function resolveLocalizationBoxFallbackAnchorPoint(normalizedTarget = "", localizationBox = null) {
    if (!localizationBox) {
        return null;
    }

    const centerX = localizationBox.x + (localizationBox.width / 2);

    if (normalizedTarget === "robinetterie") {
        return {
            x: centerX,
            y: localizationBox.y + localizationBox.height
        };
    }

    return {
        x: centerX,
        y: localizationBox.y + (localizationBox.height / 2)
    };
}

function buildGenericAutomaticInpaintMaskPreset({ normalizedTarget = "", roomKind = "kitchen", width = 0, height = 0, orientationLabel = "", anchorPoint = null, localizationBox = null } = {}) {
    const profile = resolveAutomaticTargetProfile(normalizedTarget);
    const normalizedOrientation = String(orientationLabel || (height > width ? "portrait" : "paysage"))
        .toLowerCase()
        .trim();
    const isPortrait = normalizedOrientation === "portrait" || normalizedOrientation === "portraite" || (normalizedOrientation !== "paysage" && height > width);

    if (!profile || !width || !height) {
        return null;
    }

    const portraitFloorFallbackAnchor = normalizedTarget === "plancher" && !localizationBox && isPortrait
        ? normalizeAnchorPoint(roomKind === "kitchen"
            ? { x: 0.52, y: 0.84 }
            : { x: 0.5, y: 0.83 })
        : null;
    const resolvedAnchorPoint = normalizeAnchorPoint(anchorPoint)
        || (localizationBox
            ? {
                x: localizationBox.x + (localizationBox.width / 2),
                y: localizationBox.y + (localizationBox.height / 2)
            }
            : null)
        || portraitFloorFallbackAnchor
        || resolveAutomaticTargetDefaultAnchor(profile, roomKind);

    if (!resolvedAnchorPoint) {
        return null;
    }

    const boxWidth = localizationBox ? localizationBox.width * width : 0;
    const boxHeight = localizationBox ? localizationBox.height * height : 0;
    const isCompactLocalizedBacksplash = normalizedTarget === "dosseret"
        && localizationBox
        && (isPortrait || localizationBox.width <= 0.28);
    const localizedWidthExpansion = Number(isCompactLocalizedBacksplash
        ? (profile.compactLocalizedWidthExpansion || profile.localizedWidthExpansion || 1.2)
        : (profile.localizedWidthExpansion || 1.2));
    const localizedHeightExpansion = Number(isCompactLocalizedBacksplash
        ? (profile.compactLocalizedHeightExpansion || profile.localizedHeightExpansion || 1.2)
        : (profile.localizedHeightExpansion || 1.2));
    const localizedMinWidthRatio = Number(isCompactLocalizedBacksplash
        ? (isPortrait
            ? (profile.compactLocalizedMinWidthRatioPortrait || profile.localizedMinWidthRatio || (profile.widthRatio * 0.55))
            : (profile.compactLocalizedMinWidthRatioLandscape || profile.localizedMinWidthRatio || (profile.widthRatio * 0.55)))
        : (profile.localizedMinWidthRatio || (profile.widthRatio * 0.55)));
    const localizedMaxWidthRatio = Number(isCompactLocalizedBacksplash
        ? (isPortrait
            ? (profile.compactLocalizedMaxWidthRatioPortrait || profile.localizedMaxWidthRatio || (profile.widthRatio * 1.18))
            : (profile.compactLocalizedMaxWidthRatioLandscape || profile.localizedMaxWidthRatio || (profile.widthRatio * 1.18)))
        : (profile.localizedMaxWidthRatio || (profile.widthRatio * 1.18)));
    const localizedMinHeightRatio = Number(isCompactLocalizedBacksplash
        ? (profile.compactLocalizedMinHeightRatio || profile.localizedMinHeightRatio || (profile.heightRatio * 0.55))
        : (profile.localizedMinHeightRatio || (profile.heightRatio * 0.55)));
    const localizedMaxHeightRatio = Number(isCompactLocalizedBacksplash
        ? (profile.compactLocalizedMaxHeightRatio || profile.localizedMaxHeightRatio || (profile.heightRatio * 1.18))
        : (profile.localizedMaxHeightRatio || (profile.heightRatio * 1.18)));
    const defaultWidthRatio = normalizedTarget === "plancher" && !localizationBox && isPortrait
        ? (roomKind === "kitchen" ? 0.6 : 0.64)
        : profile.widthRatio;
    const defaultHeightRatio = normalizedTarget === "plancher" && !localizationBox && isPortrait
        ? (roomKind === "kitchen" ? 0.24 : 0.26)
        : profile.heightRatio;
    const shapeWidth = localizationBox
        ? clampCanvasValue(boxWidth * localizedWidthExpansion, width * localizedMinWidthRatio, width * localizedMaxWidthRatio)
        : width * defaultWidthRatio;
    const shapeHeight = localizationBox
        ? clampCanvasValue(boxHeight * localizedHeightExpansion, height * localizedMinHeightRatio, height * localizedMaxHeightRatio)
        : height * defaultHeightRatio;
    const centerX = width * resolvedAnchorPoint.x;
    const centerY = height * resolvedAnchorPoint.y;
    const x = clampCanvasValue(centerX - (shapeWidth / 2), 0, Math.max(0, width - shapeWidth));
    // Some targets (e.g. "pommeau de douche") want the user's anchor to mark the
    // TOP of the assembly rather than its center, so the click corresponds to
    // the actual head position with the valve/arm extending below.
    const verticalAlignment = profile.anchorVerticalAlignment === "top" ? "top" : "center";
    const topBleed = verticalAlignment === "top"
        ? Math.max(0, Number(profile.anchorTopBleedRatio || 0)) * shapeHeight
        : 0;
    const rawY = verticalAlignment === "top"
        ? centerY - topBleed
        : centerY - (shapeHeight / 2);
    const y = clampCanvasValue(rawY, 0, Math.max(0, height - shapeHeight));
    const shapes = normalizedTarget === "plancher"
        ? buildFloorAutomaticInpaintMaskShapes({ x, y, shapeWidth, shapeHeight, width, height })
        : [buildMaskShape("roundRect", x, y, shapeWidth, shapeHeight, Math.min(shapeWidth, shapeHeight) * 0.18)];

    return {
        targetElement: normalizedTarget,
        focusZoom: profile.focusZoom,
        anchorPoint: resolvedAnchorPoint,
        localizationBox,
        shapes
    };
}

export function supportsAutomaticInpaintMaskForTargetElement(targetElement = "") {
    return AUTOMATIC_INPAINT_MASK_TARGETS.has(normalizeInpaintMaskTarget(targetElement));
}

export function getAutomaticInpaintMaskPreset({ targetElement = "", roomKind = "kitchen", width = 0, height = 0, orientationLabel = "", anchorPoint = null, localizationBox = null } = {}) {
    const normalizedTarget = normalizeInpaintMaskTarget(targetElement);
    const resolvedWidth = Math.max(0, Number(width || 0));
    const resolvedHeight = Math.max(0, Number(height || 0));
    const normalizedLocalizationBox = normalizeLocalizationBox(localizationBox);
    const normalizedAnchorPoint = normalizeAnchorPoint(anchorPoint)
        || resolveLocalizationBoxFallbackAnchorPoint(normalizedTarget, normalizedLocalizationBox);

    if (!resolvedWidth || !resolvedHeight) {
        return null;
    }

    if (normalizedTarget !== "robinetterie") {
        return buildGenericAutomaticInpaintMaskPreset({
            normalizedTarget,
            roomKind,
            width: resolvedWidth,
            height: resolvedHeight,
            orientationLabel,
            anchorPoint: normalizedAnchorPoint,
            localizationBox: normalizedLocalizationBox
        });
    }

    if (!normalizedAnchorPoint) {
        return null;
    }

    const normalizedOrientation = String(orientationLabel || "").toLowerCase().trim();
    const isPortrait = normalizedOrientation === "portrait"
        || normalizedOrientation === "portraite"
        || normalizedOrientation === "portrait"
        || (normalizedOrientation !== "paysage" && resolvedHeight > resolvedWidth);
    const isBathroom = roomKind === "bathroom";
    const baseX = resolvedWidth * normalizedAnchorPoint.x;
    const baseY = resolvedHeight * normalizedAnchorPoint.y;
    const boxWidth = normalizedLocalizationBox ? normalizedLocalizationBox.width * resolvedWidth : 0;
    const boxHeight = normalizedLocalizationBox ? normalizedLocalizationBox.height * resolvedHeight : 0;
    const ovalWidth = normalizedLocalizationBox
        ? clampCanvasValue(boxWidth * (isBathroom ? 0.84 : 0.76), resolvedWidth * 0.026, resolvedWidth * 0.075)
        : resolvedWidth * (isBathroom ? (isPortrait ? 0.16 : 0.12) : (isPortrait ? 0.095 : 0.075));
    const ovalHeight = normalizedLocalizationBox
        ? clampCanvasValue(boxHeight * (isBathroom ? 0.84 : 0.74), resolvedHeight * 0.04, resolvedHeight * 0.11)
        : resolvedHeight * (isBathroom ? (isPortrait ? 0.14 : 0.12) : (isPortrait ? 0.16 : 0.14));
    const stemWidth = normalizedLocalizationBox
        ? clampCanvasValue(boxWidth * 0.14, resolvedWidth * 0.006, resolvedWidth * 0.018)
        : resolvedWidth * (isBathroom ? 0.038 : 0.02);
    const stemHeight = normalizedLocalizationBox
        ? clampCanvasValue(boxHeight * 0.36, resolvedHeight * 0.03, resolvedHeight * 0.09)
        : resolvedHeight * (isBathroom ? (isPortrait ? 0.1 : 0.09) : (isPortrait ? 0.12 : 0.11));
    const baseWidth = normalizedLocalizationBox
        ? clampCanvasValue(boxWidth * 0.24, resolvedWidth * 0.01, resolvedWidth * 0.026)
        : resolvedWidth * (isBathroom ? 0.05 : 0.032);
    const baseHeight = normalizedLocalizationBox
        ? clampCanvasValue(boxHeight * 0.1, resolvedHeight * 0.008, resolvedHeight * 0.02)
        : resolvedHeight * (isBathroom ? 0.03 : 0.024);
    const stemTop = baseY - baseHeight - stemHeight;
    const spoutWidth = normalizedLocalizationBox
        ? clampCanvasValue(boxWidth * (isBathroom ? 0.42 : 0.34), resolvedWidth * 0.012, resolvedWidth * 0.03)
        : ovalWidth * (isBathroom ? 0.7 : 0.46);
    const spoutHeight = normalizedLocalizationBox
        ? clampCanvasValue(boxHeight * (isBathroom ? 0.14 : 0.1), resolvedHeight * 0.006, resolvedHeight * 0.016)
        : ovalHeight * (isBathroom ? 0.28 : 0.18);
    const ovalCenterY = stemTop + (ovalHeight * 0.4);
    const spoutCenterY = stemTop + (ovalHeight * 0.48);
    const boxLeft = normalizedLocalizationBox ? (normalizedLocalizationBox.x * resolvedWidth) - (boxWidth * 0.04) : 0;
    const boxRight = normalizedLocalizationBox ? ((normalizedLocalizationBox.x + normalizedLocalizationBox.width) * resolvedWidth) + (boxWidth * 0.04) : resolvedWidth;
    const boxTop = normalizedLocalizationBox ? (normalizedLocalizationBox.y * resolvedHeight) - (boxHeight * 0.06) : 0;
    const boxBottom = normalizedLocalizationBox ? ((normalizedLocalizationBox.y + normalizedLocalizationBox.height) * resolvedHeight) + (boxHeight * 0.03) : resolvedHeight;
    const baseRect = {
        x: clampCanvasValue(baseX - (baseWidth / 2), boxLeft, boxRight - baseWidth),
        y: clampCanvasValue(baseY - baseHeight, boxTop, boxBottom - baseHeight),
        width: baseWidth,
        height: baseHeight,
        radius: baseWidth * 0.3
    };
    const stemRect = {
        x: clampCanvasValue(baseX - (stemWidth / 2), boxLeft, boxRight - stemWidth),
        y: clampCanvasValue(stemTop, boxTop, boxBottom - stemHeight),
        width: stemWidth,
        height: stemHeight,
        radius: stemWidth * 0.45
    };
    const ovalRect = {
        x: clampCanvasValue(baseX - (ovalWidth / 2), boxLeft, boxRight - ovalWidth),
        y: clampCanvasValue(ovalCenterY - (ovalHeight / 2), boxTop, boxBottom - ovalHeight),
        width: ovalWidth,
        height: ovalHeight
    };
    const spoutRect = {
        x: clampCanvasValue(baseX - (spoutWidth / 2), boxLeft, boxRight - spoutWidth),
        y: clampCanvasValue(spoutCenterY - (spoutHeight / 2), boxTop, boxBottom - spoutHeight),
        width: spoutWidth,
        height: spoutHeight,
        radius: spoutHeight * 0.5
    };

    return {
        targetElement: normalizedTarget,
        focusZoom: isBathroom ? (isPortrait ? 2.7 : 2.45) : (isPortrait ? 3 : 2.85),
        anchorPoint: normalizedAnchorPoint,
        localizationBox: normalizedLocalizationBox,
        base: baseRect,
        oval: ovalRect,
        stem: stemRect,
        spout: spoutRect
    };
}

export function getAutomaticInpaintMaskBounds(preset) {
    if (!preset) {
        return null;
    }

    if (Array.isArray(preset.shapes) && preset.shapes.length > 0) {
        const minX = Math.min(...preset.shapes.map((shape) => shape.x));
        const minY = Math.min(...preset.shapes.map((shape) => shape.y));
        const maxX = Math.max(...preset.shapes.map((shape) => shape.x + shape.width));
        const maxY = Math.max(...preset.shapes.map((shape) => shape.y + shape.height));

        return {
            x: minX,
            y: minY,
            width: Math.max(0, maxX - minX),
            height: Math.max(0, maxY - minY)
        };
    }

    const minX = Math.min(preset.base.x, preset.stem.x, preset.spout.x, preset.oval.x);
    const minY = Math.min(preset.base.y, preset.stem.y, preset.spout.y, preset.oval.y);
    const maxX = Math.max(
        preset.base.x + preset.base.width,
        preset.stem.x + preset.stem.width,
        preset.spout.x + preset.spout.width,
        preset.oval.x + preset.oval.width
    );
    const maxY = Math.max(
        preset.base.y + preset.base.height,
        preset.stem.y + preset.stem.height,
        preset.spout.y + preset.spout.height,
        preset.oval.y + preset.oval.height
    );

    return {
        x: minX,
        y: minY,
        width: Math.max(0, maxX - minX),
        height: Math.max(0, maxY - minY)
    };
}
function fillRoundedRect(ctx, rect) {
    if (!ctx || !rect) {
        return;
    }

    if (typeof ctx.roundRect === "function") {
        ctx.beginPath();
        ctx.roundRect(rect.x, rect.y, rect.width, rect.height, rect.radius || 0);
        ctx.fill();
        return;
    }

    ctx.fillRect(rect.x, rect.y, rect.width, rect.height);
}

export function paintAutomaticInpaintMask(ctx, canvas, options = {}) {
    if (!ctx || !canvas) {
        return false;
    }

    const preset = getAutomaticInpaintMaskPreset({
        ...options,
        width: canvas.width,
        height: canvas.height
    });

    if (!preset) {
        return false;
    }

    ctx.save();
    ctx.fillStyle = "rgba(255, 255, 255, 0.9)";

    if (Array.isArray(preset.shapes) && preset.shapes.length > 0) {
        preset.shapes.forEach((shape) => {
            if (shape.kind === "ellipse") {
                ctx.beginPath();
                ctx.ellipse(
                    shape.x + (shape.width / 2),
                    shape.y + (shape.height / 2),
                    shape.width / 2,
                    shape.height / 2,
                    0,
                    0,
                    Math.PI * 2
                );
                ctx.fill();
                return;
            }

            fillRoundedRect(ctx, shape);
        });
        ctx.restore();
        return true;
    }

    fillRoundedRect(ctx, preset.base);
    fillRoundedRect(ctx, preset.stem);
    fillRoundedRect(ctx, preset.spout);
    ctx.beginPath();
    ctx.ellipse(
        preset.oval.x + (preset.oval.width / 2),
        preset.oval.y + (preset.oval.height / 2),
        preset.oval.width / 2,
        preset.oval.height / 2,
        0,
        0,
        Math.PI * 2
    );
    ctx.fill();
    ctx.restore();
    return true;
}

export function buildAutomaticInpaintMaskName(targetElement = "") {
    const normalizedTarget = normalizeInpaintMaskTarget(targetElement) || "zone";
    return `mask-auto-${normalizedTarget}.png`;
}