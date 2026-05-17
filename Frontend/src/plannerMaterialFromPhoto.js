/* Maps an analyzed-photo material board (from Gemini avant/après) onto
 * planner surfaceOverrides (plannerSurfaceColors).
 *
 * Inputs are the raw entries produced by
 * Backend/services/visionAnalysis.js → buildMaterialBoardFromStructuredAnalysis,
 * each looking like:
 *   { categoryName, value, details, material, color, finish, format, pattern,
 *     style, appearanceSignature, finishReflectance, ... }
 *
 * Output is a partial of the shape consumed by PlannerRoomScene3D's
 * surfaceOverrides (see Frontend/src/RoomEditor.jsx plannerSurfaceColors).
 */

const COLOR_NAME_TO_HEX = Object.freeze({
    // Neutrals
    blanc: "#f5f1ea", "blanc cassé": "#f1ebe0", "blanc casse": "#f1ebe0",
    ivoire: "#efe7d4", crème: "#efe4cf", creme: "#efe4cf",
    coquille: "#ede2cf", écru: "#e4d8c1", ecru: "#e4d8c1",
    sable: "#d8c5a4", beige: "#d6c2a3", lin: "#dccfb6",
    taupe: "#a89784", grège: "#b9ab97", grege: "#b9ab97",
    // Greys
    "gris clair": "#cdcdcd", gris: "#9aa1a8", "gris pâle": "#cfd2d6",
    "gris pale": "#cfd2d6", "gris moyen": "#8a8e95", "gris foncé": "#5a5e64",
    "gris foncé anthracite": "#3b3f45", anthracite: "#3a3f45",
    charbon: "#2c2f33", graphite: "#404448",
    // Blacks
    noir: "#1c1d1f", "noir mat": "#161718", "noir profond": "#0f1011",
    // Browns / wood tones
    chêne: "#c9a877", chene: "#c9a877", "chêne clair": "#d6b88c", "chene clair": "#d6b88c",
    "chêne foncé": "#8a6a45", "chene fonce": "#8a6a45",
    "bois gris": "#8d8a82", "chene gris": "#9a958a", "chêne gris": "#9a958a",
    "bois grise": "#8d8a82", "bois patiné": "#8d8a82", "bois patine": "#8d8a82",
    "gris bois": "#8d8a82",
    noyer: "#6e4a2a", "noyer foncé": "#553625", "noyer fonce": "#553625",
    érable: "#d8b88a", erable: "#d8b88a", merisier: "#a26a3f",
    teck: "#a47148", acajou: "#76382d", brun: "#6a4b32", chocolat: "#4a2f20",
    // Whites/woods/marbles
    marbre: "#ebe6dc", "marbre blanc": "#ece6d9", quartz: "#ecead9",
    "quartz blanc": "#eee8d9", granite: "#5a5b58", granit: "#5a5b58",
    // Warm
    "or rosé": "#cfa182", "or rose": "#cfa182", or: "#c8a04c", laiton: "#b9904b",
    // Cool
    bleu: "#5d7a93", "bleu pâle": "#a7bccf", "bleu pale": "#a7bccf",
    "bleu marine": "#2a3f55", "bleu nuit": "#22324a", indigo: "#34425e",
    vert: "#5d7a5e", "vert sauge": "#9aa687", sauge: "#9aa687",
    "vert forêt": "#3a4f3c", "vert foret": "#3a4f3c",
    // Pinks / terracotta
    rose: "#d7a89a", terracotta: "#b8593c", terracota: "#b8593c", brique: "#8e3f2c"
});

const FINISH_KEYWORDS = Object.freeze({
    mat: "mat", matt: "mat", matte: "mat",
    "satiné": "satiné", satine: "satiné", satin: "satiné", "demi-lustré": "satiné", "demi lustre": "satiné",
    lustré: "lustré", lustre: "lustré", brillant: "lustré", poli: "lustré",
    "haute brillance": "lustré"
});

const POSE_KEYWORDS = Object.freeze({
    chevron: "chevron",
    "à chevron": "chevron",
    "chevron français": "chevron",
    chevroné: "chevron",
    "chevron herringbone": "chevron",
    herringbone: "chevron",
    arête: "chevron",
    "subway": "subway_offset",
    métro: "subway_offset",
    metro: "subway_offset",
    "à joints décalés": "subway_offset",
    "joints décalés": "subway_offset",
    "joints decales": "subway_offset",
    décalé: "subway_offset",
    decale: "subway_offset",
    "joints alignés": "straight",
    "joints alignes": "straight",
    aligné: "straight",
    aligne: "straight",
    droit: "straight",
    "ligne droite": "straight",
    marbre: "marble",
    veiné: "marble",
    veine: "marble",
    veinage: "marble",
    "veines": "marble",
    "bois": "wood_plank",
    planches: "wood_plank",
    planche: "wood_plank",
    "lames de bois": "wood_plank",
    parquet: "wood_plank",
    "parquet bois": "wood_plank",
    vinyle: "wood_plank",
    vinyl: "wood_plank",
    lvp: "wood_plank",
    "lvt": "wood_plank",
    "lame vinyle": "wood_plank",
    "lames vinyle": "wood_plank",
    "vinyle imitation bois": "wood_plank",
    "imitation bois": "wood_plank",
    stratifie: "wood_plank",
    "stratifié": "wood_plank",
    lamine: "wood_plank",
    "laminé": "wood_plank",
    ingenierie: "wood_plank",
    "ingénierie": "wood_plank",
    "bois ingenierie": "wood_plank",
    "bois d ingenierie": "wood_plank"
});

function normalizeText(value) {
    return String(value || "")
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .trim();
}

function looksLikeHex(value) {
    return /^#?[0-9a-f]{3,8}$/i.test(String(value || "").trim());
}

function asHexColor(value) {
    const cleaned = String(value || "").trim();
    if (!cleaned) {
        return "";
    }
    if (cleaned.startsWith("#")) {
        return looksLikeHex(cleaned) ? cleaned : "";
    }
    return looksLikeHex(`#${cleaned}`) ? `#${cleaned}` : "";
}

function inferHexFromColorString(colorText, materialText = "") {
    if (!colorText) {
        return "";
    }
    const direct = asHexColor(colorText);
    if (direct) {
        return direct;
    }
    const normalized = normalizeText(colorText);
    if (!normalized) {
        return "";
    }
    // Direct dictionary hit
    for (const [name, hex] of Object.entries(COLOR_NAME_TO_HEX)) {
        if (normalized === normalizeText(name)) {
            return hex;
        }
    }
    // Substring match (e.g. "blanc cassé satiné" → "blanc cassé")
    const tokens = Object.keys(COLOR_NAME_TO_HEX)
        .sort((a, b) => b.length - a.length); // longest first
    for (const name of tokens) {
        const normalizedName = normalizeText(name);
        if (normalizedName && normalized.includes(normalizedName)) {
            return COLOR_NAME_TO_HEX[name];
        }
    }
    // Material-based fallback (e.g. quartz / marbre)
    const materialNormalized = normalizeText(materialText);
    if (materialNormalized.includes("quartz")) return COLOR_NAME_TO_HEX.quartz;
    if (materialNormalized.includes("marbre")) return COLOR_NAME_TO_HEX.marbre;
    if (materialNormalized.includes("noyer")) return COLOR_NAME_TO_HEX.noyer;
    if (materialNormalized.includes("chene") || materialNormalized.includes("chêne")) return COLOR_NAME_TO_HEX.chêne;
    if (materialNormalized.includes("granit")) return COLOR_NAME_TO_HEX.granit;
    return "";
}

function inferFinish(...candidates) {
    for (const candidate of candidates) {
        const normalized = normalizeText(candidate);
        if (!normalized) {
            continue;
        }
        for (const [keyword, value] of Object.entries(FINISH_KEYWORDS)) {
            if (normalized.includes(normalizeText(keyword))) {
                return value;
            }
        }
    }
    return "";
}

function inferPose(...candidates) {
    for (const candidate of candidates) {
        const normalized = normalizeText(candidate);
        if (!normalized) {
            continue;
        }
        for (const [keyword, value] of Object.entries(POSE_KEYWORDS)) {
            if (normalized.includes(normalizeText(keyword))) {
                return value;
            }
        }
    }
    return "";
}

/* Parse strings like "30x60", "12 x 24 po", "60 x 60 cm", "subway 3x6". */
function parseTileFormat(formatText) {
    const normalized = normalizeText(formatText);
    if (!normalized) {
        return null;
    }
    const match = normalized.match(/(\d+(?:[.,]\d+)?)\s*x\s*(\d+(?:[.,]\d+)?)/);
    if (!match) {
        return null;
    }
    const width = Number(String(match[1]).replace(",", "."));
    const height = Number(String(match[2]).replace(",", "."));
    if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
        return null;
    }
    const isMetric = /\bcm\b|\bmm\b/.test(normalized) || (width > 8 && height > 8);
    if (isMetric) {
        // assume cm; convert to feet (1 ft = 30.48 cm)
        return {
            widthFeet: Math.max(0.05, Math.round((width / 30.48) * 100) / 100),
            heightFeet: Math.max(0.05, Math.round((height / 30.48) * 100) / 100)
        };
    }
    // assume inches
    return {
        widthFeet: Math.max(0.05, Math.round((width / 12) * 100) / 100),
        heightFeet: Math.max(0.05, Math.round((height / 12) * 100) / 100)
    };
}

function extractMaterialBoardEntries(photoGuidance) {
    if (!photoGuidance || typeof photoGuidance !== "object") {
        return [];
    }
    // Prefer the raw analyzed board (direct Gemini output of the after-photo)
    // over the displayed materialBoard, which can be a hybrid filled with the
    // user's catalog selections (often white defaults). When both exist, the
    // analyzed entry wins for any given categoryName.
    const analyzed = Array.isArray(photoGuidance.analyzedMaterialBoard) ? photoGuidance.analyzedMaterialBoard : [];
    const displayed = Array.isArray(photoGuidance.materialBoard) ? photoGuidance.materialBoard : [];
    const seen = new Set();
    const combined = [];
    for (const entry of analyzed) {
        if (!entry || typeof entry !== "object" || !entry.categoryName) continue;
        const key = String(entry.categoryName).trim().toLowerCase();
        if (seen.has(key)) continue;
        seen.add(key);
        combined.push(entry);
    }
    for (const entry of displayed) {
        if (!entry || typeof entry !== "object" || !entry.categoryName) continue;
        const key = String(entry.categoryName).trim().toLowerCase();
        if (seen.has(key)) continue;
        seen.add(key);
        combined.push(entry);
    }
    return combined;
}

function findEntry(entries, categoryNames) {
    const targets = categoryNames.map((name) => normalizeText(name));
    return entries.find((entry) => targets.includes(normalizeText(entry.categoryName))) || null;
}

/* Identify the wall index most likely to be the "back wall" (longest wall
 * roughly perpendicular to the entry direction). For V1, fall back to the
 * single longest wall if no door is set. */
function inferBackWallIndex(walls = [], doors = []) {
    if (!Array.isArray(walls) || walls.length === 0) {
        return null;
    }
    const wallsWithMetrics = walls.map((wall, index) => {
        const dx = Number(wall.x2) - Number(wall.x1);
        const dy = Number(wall.y2) - Number(wall.y1);
        return {
            index,
            wall,
            length: Math.hypot(dx, dy),
            isHorizontal: Math.abs(dx) > Math.abs(dy)
        };
    }).filter((entry) => Number.isFinite(entry.length) && entry.length > 0);

    if (wallsWithMetrics.length === 0) {
        return null;
    }

    if (Array.isArray(doors) && doors.length > 0) {
        const door = doors[0];
        const doorDx = Number(door.x2) - Number(door.x1);
        const doorDy = Number(door.y2) - Number(door.y1);
        const doorIsHorizontal = Math.abs(doorDx) > Math.abs(doorDy);
        // Back wall is the longest wall parallel to the door wall but on the
        // opposite side of the room. Approximation: longest wall sharing the
        // door's orientation.
        const candidates = wallsWithMetrics.filter((entry) => entry.isHorizontal === doorIsHorizontal);
        if (candidates.length > 0) {
            const sorted = [...candidates].sort((a, b) => b.length - a.length);
            // Pick the longest one that isn't the wall holding the door.
            return sorted[0].index;
        }
    }

    return [...wallsWithMetrics].sort((a, b) => b.length - a.length)[0].index;
}

const TILE_FORMAT_PRESETS = Object.freeze({
    subway: { id: "subway", widthFeet: 0.5, heightFeet: 0.25, widthPx: 26, heightPx: 13 },
    medium: { id: "medium", widthFeet: 1.0, heightFeet: 1.0, widthPx: 52, heightPx: 52 },
    large: { id: "large", widthFeet: 2.0, heightFeet: 2.0, widthPx: 104, heightPx: 104 },
    plank: { id: "plank", widthFeet: 4.0, heightFeet: 0.5, widthPx: 208, heightPx: 26 },
    mosaic: { id: "mosaic", widthFeet: 0.16, heightFeet: 0.16, widthPx: 9, heightPx: 9 }
});

function buildTilePixelDimensions(tileFormat) {
    if (!tileFormat) {
        return null;
    }
    // Approximate scale: 52 px per foot (matches existing presets).
    const widthPx = Math.max(6, Math.round(tileFormat.widthFeet * 52));
    const heightPx = Math.max(6, Math.round(tileFormat.heightFeet * 52));
    return { widthPx, heightPx };
}

function pickTilePreset(tileFormat, fallbackId) {
    if (!tileFormat) {
        return TILE_FORMAT_PRESETS[fallbackId] || TILE_FORMAT_PRESETS.medium;
    }
    const ratio = tileFormat.widthFeet / tileFormat.heightFeet;
    if (Math.abs(ratio - 1) < 0.15 && tileFormat.widthFeet < 0.3) {
        return TILE_FORMAT_PRESETS.mosaic;
    }
    if (Math.abs(ratio - 1) < 0.15 && tileFormat.widthFeet >= 1.5) {
        return TILE_FORMAT_PRESETS.large;
    }
    if (Math.abs(ratio - 1) < 0.15) {
        return TILE_FORMAT_PRESETS.medium;
    }
    if (ratio > 3) {
        return TILE_FORMAT_PRESETS.plank;
    }
    if (ratio > 1.6) {
        return TILE_FORMAT_PRESETS.subway;
    }
    return TILE_FORMAT_PRESETS.medium;
}

function inferGroutHex(baseHex) {
    if (!baseHex) {
        return "#bcb6a8";
    }
    // Slightly darker version of the tile color to read as joint.
    const cleaned = baseHex.replace("#", "");
    if (cleaned.length !== 6) {
        return "#bcb6a8";
    }
    const r = Math.max(0, parseInt(cleaned.slice(0, 2), 16) - 38);
    const g = Math.max(0, parseInt(cleaned.slice(2, 4), 16) - 38);
    const b = Math.max(0, parseInt(cleaned.slice(4, 6), 16) - 38);
    return `#${r.toString(16).padStart(2, "0")}${g.toString(16).padStart(2, "0")}${b.toString(16).padStart(2, "0")}`;
}

/* ---- Per-category mappers ---------------------------------------------- */

function mapFloorEntry(entry) {
    if (!entry) {
        return null;
    }
    const blob = `${entry.value || ""} ${entry.details || ""} ${entry.material || ""} ${entry.color || ""} ${entry.style || ""} ${entry.pattern || ""} ${entry.appearanceSignature || ""}`;
    const colorHex = inferHexFromColorString(entry.color, entry.material)
        || inferHexFromColorString(blob, entry.material)
        || "#d6c2a3"; // safe non-default fallback so the floor visibly changes
    const finish = inferFinish(entry.finish, entry.finishReflectance, entry.appearanceSignature, blob) || "satiné";    const tileFormat = parseTileFormat(entry.format) || parseTileFormat(entry.patternScale) || parseTileFormat(blob);
    const isWoodLike = /bois|wood|parquet|plank|lame|noyer|chene|chêne|erable|érable|merisier|teck|vinyl|vinyle|lvp|lvt|stratifi|lamin[eé]|ingenierie|ingénierie/i.test(blob);
    const isMarbleLike = /marbre|marble|veine|veinage/i.test(blob);
    let pose = inferPose(entry.pattern, entry.style, entry.appearanceSignature, entry.material);
    if (!pose) {
        if (isWoodLike) pose = "wood_plank";
        else if (isMarbleLike) pose = "marble";
        else pose = "straight";
    }
    const preset = isWoodLike
        ? TILE_FORMAT_PRESETS.plank
        : pickTilePreset(tileFormat, "medium");
    const px = tileFormat ? buildTilePixelDimensions(tileFormat) : null;
    const widthFeet = tileFormat?.widthFeet || preset.widthFeet;
    const heightFeet = tileFormat?.heightFeet || preset.heightFeet;
    const widthPx = px?.widthPx || preset.widthPx;
    const heightPx = px?.heightPx || preset.heightPx;
    return {
        floorMaterialMode: "carrelage",
        ...(colorHex ? { floorColor: colorHex } : {}),
        floorGrout: inferGroutHex(colorHex),
        floorFinish: finish,
        floorPose: pose,
        floorFormatId: preset.id,
        floorTileWFt: widthFeet,
        floorTileHFt: heightFeet,
        floorTileWPx: widthPx,
        floorTileHPx: heightPx,
        floorGroutPx: 1
    };
}

function mapWallEntry(entry, { wallTargets = "all" } = {}) {
    if (!entry) {
        return null;
    }
    const blob = `${entry.value || ""} ${entry.details || ""} ${entry.material || ""} ${entry.color || ""} ${entry.style || ""} ${entry.pattern || ""} ${entry.appearanceSignature || ""}`;
    const colorHex = inferHexFromColorString(entry.color, entry.material)
        || inferHexFromColorString(blob, entry.material);
    const finish = inferFinish(entry.finish, entry.finishReflectance, entry.appearanceSignature, blob) || "satiné";
    const tileFormat = parseTileFormat(entry.format) || parseTileFormat(entry.patternScale) || parseTileFormat(blob);
    const materialNormalized = normalizeText(`${entry.material || ""} ${blob}`);
    const isPaintLike = /peinture|paint|gypse|drywall|enduit|plaster/.test(materialNormalized);
    const isWallpaperLike = /papier peint|wallpaper|tapisserie/.test(materialNormalized);
    let pose = inferPose(entry.pattern, entry.style, entry.appearanceSignature, entry.material);
    if (!pose) {
        if (isPaintLike || isWallpaperLike) pose = "paint";
        else pose = "subway_offset";
    }
    const preset = pose === "paint"
        ? TILE_FORMAT_PRESETS.medium
        : pickTilePreset(tileFormat, "subway");
    const px = tileFormat ? buildTilePixelDimensions(tileFormat) : null;
    const widthFeet = tileFormat?.widthFeet || preset.widthFeet;
    const heightFeet = tileFormat?.heightFeet || preset.heightFeet;
    const widthPx = px?.widthPx || preset.widthPx;
    const heightPx = px?.heightPx || preset.heightPx;
    return {
        wallMaterialMode: isPaintLike || isWallpaperLike ? "peinture" : "carrelage",
        ...(colorHex ? { wallColor: colorHex } : {}),
        ...(colorHex && (isPaintLike || isWallpaperLike) ? { wallPaintColor: colorHex } : {}),
        wallGrout: inferGroutHex(colorHex),
        wallFinish: finish,
        wallPose: pose,
        wallFormatId: preset.id,
        wallTileWFt: widthFeet,
        wallTileHFt: heightFeet,
        wallTileWPx: widthPx,
        wallTileHPx: heightPx,
        wallGroutPx: 1,
        wallTargets
    };
}

function mapCabinetEntry(entry) {
    if (!entry) {
        return null;
    }
    const blob = `${entry.value || ""} ${entry.details || ""} ${entry.material || ""} ${entry.color || ""} ${entry.style || ""} ${entry.pattern || ""}`;
    const colorHex = inferHexFromColorString(entry.color, entry.material)
        || inferHexFromColorString(blob, entry.material);
    const styleNormalized = normalizeText(blob);
    let cabinetDoorStyle = "standard";
    if (/shaker/.test(styleNormalized)) cabinetDoorStyle = "shaker";
    else if (/lisse|flat|slab|plat/.test(styleNormalized)) cabinetDoorStyle = "slab";
    else if (/cannelé|cannele|reeded|fluted/.test(styleNormalized)) cabinetDoorStyle = "reeded";
    let cabinetHandleStyle = "bar";
    if (/bouton|knob/.test(styleNormalized)) cabinetHandleStyle = "knob";
    else if (/sans poignée|sans poignee|handleless|push|tip-on/.test(styleNormalized)) cabinetHandleStyle = "none";
    return {
        ...(colorHex ? { cabinetColor: colorHex } : {}),
        cabinetDoorStyle,
        cabinetHandleStyle
    };
}

/* ---- Public API -------------------------------------------------------- */

export function extractSurfaceOverridesFromPhoto(photoGuidance, { walls = [], doors = [] } = {}) {
    const entries = extractMaterialBoardEntries(photoGuidance);
    if (entries.length === 0) {
        return { patch: {}, applied: [] };
    }

    const patch = {};
    const applied = [];

    // Floor
    const floorEntry = findEntry(entries, ["Plancher", "Plancher salle de bain"]);
    const floorPatch = mapFloorEntry(floorEntry);
    if (floorPatch && Object.keys(floorPatch).length > 0) {
        Object.assign(patch, floorPatch);
        applied.push({
            surface: "floor",
            categoryName: floorEntry.categoryName,
            color: floorPatch.floorColor || "",
            value: floorEntry.value || "",
            details: floorEntry.details || ""
        });
    }

    // Walls — bathroom-style "Tuiles murales" applies to all walls;
    // kitchen "Dosseret" applies to back wall only.
    const wallTilesEntry = findEntry(entries, ["Tuiles murales", "Carrelage mural", "Murs"]);
    const backsplashEntry = findEntry(entries, ["Dosseret", "Backsplash"]);
    const backWallIndex = inferBackWallIndex(walls, doors);

    if (wallTilesEntry) {
        const wallPatch = mapWallEntry(wallTilesEntry, { wallTargets: "all" });
        if (wallPatch) {
            Object.assign(patch, wallPatch);
            applied.push({
                surface: "wall",
                categoryName: wallTilesEntry.categoryName,
                color: wallPatch.wallColor || "",
                value: wallTilesEntry.value || "",
                details: wallTilesEntry.details || ""
            });
        }
    } else if (backsplashEntry) {
        const wallPatch = mapWallEntry(backsplashEntry, {
            wallTargets: backWallIndex !== null ? [backWallIndex] : "all"
        });
        if (wallPatch) {
            Object.assign(patch, wallPatch);
            applied.push({
                surface: "wall",
                categoryName: backsplashEntry.categoryName,
                color: wallPatch.wallColor || "",
                value: backsplashEntry.value || "",
                details: backsplashEntry.details || "",
                wallIndex: backWallIndex
            });
        }
    }

    // Cabinets
    const cabinetEntry = findEntry(entries, ["Armoires", "Meuble lavabo"]);
    const cabinetPatch = mapCabinetEntry(cabinetEntry);
    if (cabinetPatch && Object.keys(cabinetPatch).length > 0) {
        Object.assign(patch, cabinetPatch);
        applied.push({
            surface: "cabinet",
            categoryName: cabinetEntry.categoryName,
            color: cabinetPatch.cabinetColor || "",
            value: cabinetEntry.value || "",
            details: cabinetEntry.details || ""
        });
    }

    return { patch, applied };
}

export function hasMaterialBoardForPhoto(photoGuidance) {
    return extractMaterialBoardEntries(photoGuidance).length > 0;
}

export const __testables = {
    inferHexFromColorString,
    inferFinish,
    inferPose,
    parseTileFormat,
    inferBackWallIndex,
    mapFloorEntry,
    mapWallEntry,
    mapCabinetEntry
};
