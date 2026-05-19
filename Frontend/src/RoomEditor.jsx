import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AideButton } from "./components/WorkspaceAide.jsx";
import WorkspaceAide from "./components/WorkspaceAide.jsx";
import { translateUiLabel } from "./i18n.js";
import PhotoPointCloudViewer from "./PhotoPointCloudViewer.jsx";
import PlannerRoomScene3D, { buildPlannerSceneLayout } from "./PlannerRoomScene3D.jsx";
import {
    extractSurfaceOverridesFromPhoto,
    hasMaterialBoardForPhoto
} from "./plannerMaterialFromPhoto.js";
import {
    buildPlannerStarterPresetSeed,
    isPlannerStarterDemoPreset
} from "./plannerDemoPresets.js";
import {
    buildPlannerFixturePack,
    buildPlannerLayoutRecommendations,
    optimizePlannerAdditionalFixtures,
    resolvePlannerFixturePlacement
} from "./plannerLayoutIntelligence.js";
import {
    buildFootprintRoomPlan,
    buildRectangularRoomPlan,
    computeBasementWindowIds,
    describeWallLoopClosure,
    getClosedRoomFootprint,
    getDrawnWallsBoundingBox,
    getPlannerElementKey,
    getPlannerRoomHeightFeet,
    getRoomFloorFaces,
    getSurfaceRoleMeta,
    normalizePlanState,
    parseRoomDimensionsInput,
    PLANNER_SURFACE_ROLE_OPTIONS
} from "./plannerModel.js";
import BomPanel from "./bom/BomPanel.jsx";
import { computeBom, isDiscreteUnit } from "./bom/bomEngine.js";
import { BOM_PHASES } from "./bom/bomKits.js";
import BomCustomizerModal from "./bom/BomCustomizerModal.jsx";
import {
    computePlannerCanvasViewport,
    projectPlannerCanvasPoint,
    projectPlannerCanvasPolygon,
    projectPlannerCanvasSegment,
    unprojectPlannerCanvasPoint
} from "./plannerCanvasViewport.js";
import {
    findNearestWallPlacement,
    repositionOpeningAlongWall,
    resolveWallConstrainedOpeningSegment
} from "./plannerOpeningPlacement.js";
import {
    getDefaultPlannerPreviewOrbit,
    normalizePlannerVisualMode,
    PLANNER_VISUAL_MODE_OPTIONS,
    resolveDefaultFixedPresetId
} from "./plannerVisualMode.js";
import { buildPlannerFixturePromptLabel } from "./plannerFixtureLabel.js";

const SCALE = 20;
const DEFAULT_LENGTH_FEET = 10;
const GRID_SIZE = 10;
const FEET_TO_METERS = 0.3048;
const HIT_TOLERANCE = 8;
// Anchor tolerance is generous on purpose: when chaining walls, the user must
// be able to land near an existing endpoint (especially the chain start, to
// close a loop) without pixel-perfect aim. ~1 ft at default 20 px/ft scale.
const ANCHOR_TOLERANCE = 20;
const PREVIEW_3D_VIEWBOX_WIDTH = 640;
const PREVIEW_3D_VIEWBOX_HEIGHT = 420;
const MAX_PLANNER_PHOTO_DIMENSION = 1600;
const PLANNER_PHOTO_EXPORT_QUALITY = 0.86;
const DEFAULT_PREVIEW_ORBIT = getDefaultPlannerPreviewOrbit("presentation");
const MIN_PREVIEW_PITCH = -0.45;
const MAX_PREVIEW_PITCH = 1.40;
const DEFAULT_DOOR_HINGE_SIDE = "left";
const DEFAULT_DOOR_SWING_DIRECTION = "inward";
const DEFAULT_DOOR_STYLE = "swing";
const DOOR_STYLE_VALUES = new Set(["swing", "bifold", "sliding", "pocket"]);
const DOOR_STYLE_OPTIONS = [
    { id: "swing",   labelFr: "Battante",   labelEn: "Swing" },
    { id: "bifold",  labelFr: "Accordéon",  labelEn: "Bifold" },
    { id: "sliding", labelFr: "Coulissante", labelEn: "Sliding" },
    { id: "pocket",  labelFr: "Galandage",  labelEn: "Pocket" }
];
const DEFAULT_TEXTURE_SCALE = 1.48;
const DEFAULT_TEXTURE_OPACITY = 0.42;
const DEFAULT_TEXTURE_FOCUS_Y = 0.36;
const PREVIEW_ORBIT_PRESETS = [
    { id: "hero", labelFr: "Hero", labelEn: "Hero", orbit: getDefaultPlannerPreviewOrbit("presentation") },
    { id: "iso", labelFr: "Iso", labelEn: "Iso", orbit: { yaw: -0.62, pitch: 0.46, zoom: 1.08 } },
    { id: "front", labelFr: "Face", labelEn: "Front", orbit: { yaw: 0, pitch: 0.26, zoom: 1.12 } },
    { id: "right", labelFr: "Droite", labelEn: "Right", orbit: { yaw: -Math.PI / 2, pitch: 0.26, zoom: 1.12 } },
    { id: "back", labelFr: "Dos", labelEn: "Back", orbit: { yaw: Math.PI, pitch: 0.26, zoom: 1.12 } },
    { id: "left", labelFr: "Gauche", labelEn: "Left", orbit: { yaw: Math.PI / 2, pitch: 0.26, zoom: 1.12 } },
    { id: "top", labelFr: "Dessus", labelEn: "Top", orbit: { yaw: 0, pitch: 1.22, zoom: 1.18 } },
    { id: "bottom", labelFr: "Dessous", labelEn: "Bottom", orbit: { yaw: 0, pitch: -1.14, zoom: 1.08 } }
];
const FIXED_PREVIEW_PRESET_IDS = ["hero", "front", "right", "back", "left", "top"];
const DEFAULT_FIXED_PRESET = PREVIEW_ORBIT_PRESETS.find((preset) => preset.id === "hero") || PREVIEW_ORBIT_PRESETS[0];
const TOP_PREVIEW_PRESET = PREVIEW_ORBIT_PRESETS.find((preset) => preset.id === "top") || PREVIEW_ORBIT_PRESETS[0];

/* ─────────────────────────────────────────────────────────────────────────
   SURFACE PANEL — colour / material constants
───────────────────────────────────────────────────────────────────────── */
const WALL_PAINT_COLORS = [
    { c: "#fafaf8", n: "Blanc neige" },
    { c: "#f5f0e8", n: "Blanc cassé" },
    { c: "#f2ead4", n: "Crème douce" },
    { c: "#ede5d5", n: "Lin" },
    { c: "#e6dbc8", n: "Sable fin" },
    { c: "#d4c8b4", n: "Greige" },
    { c: "#c0b09a", n: "Taupe" },
    { c: "#b09070", n: "Cappuccino" },
    { c: "#c4925a", n: "Caramel" },
    { c: "#c87a55", n: "Terracotta" },
    { c: "#b84838", n: "Brique" },
    { c: "#e89070", n: "Corail" },
    { c: "#d0c8e0", n: "Lavande" },
    { c: "#c4d8e8", n: "Bleu ciel" },
    { c: "#8aa0bc", n: "Ardoise" },
    { c: "#3a5070", n: "Marine" },
    { c: "#2a3848", n: "Nuit" },
    { c: "#c0ccb4", n: "Sauge" },
    { c: "#92b090", n: "Eucalyptus" },
    { c: "#4a7050", n: "Forêt" },
    { c: "#3a5840", n: "Bouteille" },
    { c: "#484440", n: "Anthracite" },
    { c: "#30302c", n: "Charbon" },
    { c: "#1e1e1a", n: "Noir studio" }
];
const FLOOR_WOOD_COLORS = [
    { c: "#f0ddb8", n: "Érable clair" },
    { c: "#dcd0c0", n: "Chêne blanchi" },
    { c: "#d8c09a", n: "Chêne blanc" },
    { c: "#c8a870", n: "Chêne naturel" },
    { c: "#a09488", n: "Chêne gris" },
    { c: "#a08860", n: "Chêne fumé" },
    { c: "#e8c07a", n: "Pin naturel" },
    { c: "#c4bc70", n: "Bambou" },
    { c: "#986040", n: "Teck" },
    { c: "#7a5840", n: "Noyer" },
    { c: "#5a3828", n: "Noyer foncé" },
    { c: "#6a3c28", n: "Acajou" },
    { c: "#3c2818", n: "Wengé" },
    { c: "#2a1e14", n: "Ébène" },
    { c: "#483830", n: "Charcoal" },
    { c: "#808080", n: "Gris cendré" }
];
const SURFACE_STYLE_PRESETS = [
    {
        id: "nordic",
        name: "Nordique",
        emoji: "❄️",
        surface: {
            wallMaterialMode: "peinture", wallPose: "paint", wallColor: "#f5f0e8", wallPaintColor: "#f5f0e8", wallFinish: "mat",
            floorMaterialMode: "bois", floorPose: "wood_plank", floorColor: "#d8c09a", floorFinish: "mat",
            floorTileWFt: 4, floorTileHFt: 0.25, floorTileWPx: 208, floorTileHPx: 13
        }
    },
    {
        id: "spa",
        name: "Spa & Zen",
        emoji: "🌿",
        surface: {
            wallMaterialMode: "carrelage", wallPose: "marble", wallColor: "#e8ede8", wallFinish: "lustré",
            floorMaterialMode: "carrelage", floorPose: "marble", floorColor: "#d4d0c8", floorFinish: "lustré",
            floorTileWFt: 1, floorTileHFt: 1, floorTileWPx: 52, floorTileHPx: 52
        }
    },
    {
        id: "loft",
        name: "Loft urbain",
        emoji: "🏙️",
        surface: {
            wallMaterialMode: "peinture", wallPose: "paint", wallColor: "#3a3830", wallPaintColor: "#3a3830", wallFinish: "mat",
            floorMaterialMode: "bois", floorPose: "wood_plank", floorColor: "#7a5840", floorFinish: "satiné",
            floorTileWFt: 4, floorTileHFt: 0.25, floorTileWPx: 208, floorTileHPx: 13
        }
    },
    {
        id: "luxe",
        name: "Luxe Blanc",
        emoji: "✨",
        surface: {
            wallMaterialMode: "carrelage", wallPose: "marble", wallColor: "#f2eee8", wallFinish: "porcelaine",
            floorMaterialMode: "carrelage", floorPose: "straight", floorColor: "#f0ece4", floorFinish: "porcelaine",
            floorTileWFt: 2, floorTileHFt: 2, floorTileWPx: 104, floorTileHPx: 104, floorGroutPx: 1
        }
    },
    {
        id: "terracotta",
        name: "Méditerranée",
        emoji: "🪴",
        surface: {
            wallMaterialMode: "peinture", wallPose: "paint", wallColor: "#f2ead4", wallPaintColor: "#f2ead4", wallFinish: "mat",
            floorMaterialMode: "carrelage", floorPose: "herringbone", floorColor: "#c87858", floorFinish: "mat",
            floorTileWFt: 1, floorTileHFt: 1, floorTileWPx: 52, floorTileHPx: 52, floorGroutPx: 2
        }
    },
    {
        id: "residentiel",
        name: "Résidentiel",
        emoji: "🏠",
        surface: {
            wallMaterialMode: "peinture", wallPose: "paint", wallColor: "#f0ece0", wallPaintColor: "#f0ece0", wallFinish: "satiné",
            floorMaterialMode: "bois", floorPose: "wood_plank", floorColor: "#c8a870", floorFinish: "satiné",
            floorTileWFt: 4, floorTileHFt: 0.25, floorTileWPx: 208, floorTileHPx: 13
        }
    }
];
const TEXTURE_PERSPECTIVE_PRESETS = [
    { id: "auto", labelFr: "Auto", labelEn: "Auto" },
    { id: "left", labelFr: "Focus gauche", labelEn: "Left focus" },
    { id: "center", labelFr: "Centre", labelEn: "Center" },
    { id: "right", labelFr: "Focus droite", labelEn: "Right focus" },
    { id: "hero", labelFr: "Hero", labelEn: "Hero" },
    { id: "top", labelFr: "Haut", labelEn: "Top" },
    { id: "bottom", labelFr: "Bas", labelEn: "Bottom" }
];
const PLANNER_ROOM_STARTER_PRESETS = [
    {
        id: "bath-demo",
        seedProfileId: "bath-demo",
        shapeType: "rect",
        badge: "DX",
        dimensions: "8x10x8",
        labelFr: "Démo salle de bain",
        labelEn: "Demo bathroom",
        noteFr: "8 x 10 pi • prête à visiter",
        noteEn: "8 x 10 ft • ready to tour"
    },
    {
        id: "kitchen-demo",
        seedProfileId: "kitchen-demo",
        shapeType: "rect",
        badge: "DX",
        dimensions: "11x14x9",
        labelFr: "Démo cuisine",
        labelEn: "Demo kitchen",
        noteFr: "11 x 14 x 9 pi • mise en scène",
        noteEn: "11 x 14 x 9 ft • staged"
    },
    {
        id: "bath-powder",
        shapeType: "rect",
        badge: "WC",
        dimensions: "4x6x8",
        labelFr: "Salle d'eau",
        labelEn: "Powder room",
        noteFr: "4 x 6 pi",
        noteEn: "4 x 6 ft"
    },
    {
        id: "bath-compact",
        shapeType: "rect",
        badge: "SB",
        dimensions: "5x8x8",
        labelFr: "Sdb compacte",
        labelEn: "Compact bath",
        noteFr: "5 x 8 pi",
        noteEn: "5 x 8 ft"
    },
    {
        id: "kitchen-compact",
        shapeType: "rect",
        badge: "KT",
        dimensions: "8x10x8",
        labelFr: "Cuisine compacte",
        labelEn: "Compact kitchen",
        noteFr: "8 x 10 pi",
        noteEn: "8 x 10 ft"
    },
    {
        id: "kitchen-family",
        shapeType: "rect",
        badge: "KF",
        dimensions: "10x14x9",
        labelFr: "Cuisine familiale",
        labelEn: "Family kitchen",
        noteFr: "10 x 14 x 9 pi",
        noteEn: "10 x 14 x 9 ft"
    },
    {
        id: "kitchen-l-shape",
        shapeType: "footprint",
        badge: "L",
        dimensions: "12x12x9",
        heightFeet: 9,
        footprint: [
            { x: 0, y: 0 },
            { x: 12, y: 0 },
            { x: 12, y: 5 },
            { x: 7, y: 5 },
            { x: 7, y: 12 },
            { x: 0, y: 12 }
        ],
        labelFr: "Cuisine en L",
        labelEn: "L-shaped kitchen",
        noteFr: "forme guidée 12 x 12 pi",
        noteEn: "guided 12 x 12 ft shape"
    },
    {
        id: "bath-alcove",
        shapeType: "footprint",
        badge: "AL",
        dimensions: "8x9x8",
        heightFeet: 8,
        footprint: [
            { x: 0, y: 0 },
            { x: 8, y: 0 },
            { x: 8, y: 4 },
            { x: 5, y: 4 },
            { x: 5, y: 9 },
            { x: 0, y: 9 }
        ],
        labelFr: "Sdb alcôve",
        labelEn: "Alcove bath",
        noteFr: "forme guidée 8 x 9 pi",
        noteEn: "guided 8 x 9 ft shape"
    }
];

function normalizeRoomStarterDimensions(value = "") {
    return String(value || "")
        .trim()
        .toLowerCase()
        .replace(/\s+/g, "");
}

function findRoomStarterPresetByDimensions(value = "") {
    const normalizedValue = normalizeRoomStarterDimensions(value);

    if (!normalizedValue) {
        return null;
    }

    return PLANNER_ROOM_STARTER_PRESETS.find((preset) => preset.shapeType === "rect" && normalizeRoomStarterDimensions(preset.dimensions) === normalizedValue) || null;
}

function getRecommendedRoomStarterPreset(roomKind = "kitchen") {
    const targetPresetId = roomKind === "bathroom" ? "bath-demo" : "kitchen-demo";
    return PLANNER_ROOM_STARTER_PRESETS.find((preset) => preset.id === targetPresetId) || PLANNER_ROOM_STARTER_PRESETS[0];
}

function inferRoomKindFromStarterPresetId(starterPresetId = "") {
    const normalizedId = String(starterPresetId || "").trim().toLowerCase();

    if (normalizedId.startsWith("bath")) {
        return "bathroom";
    }

    if (normalizedId.startsWith("kitchen")) {
        return "kitchen";
    }

    return "";
}
/* ---------------------------------------------------------------------------
   Style variant definitions — keyed by fixture kind.
   Each variant has an id, labels, and optional dimension/baseY overrides.
   The first variant in each array is the default style.
--------------------------------------------------------------------------- */
const FIXTURE_STYLE_VARIANTS = {
    toilet: [
        { id: "standard",  labelFr: "Standard",       labelEn: "Standard",     width: 1.5, depth: 2.1, height: 2.25, baseY: 0 },
        { id: "elongated", labelFr: "Allongée",       labelEn: "Elongated",    width: 1.5, depth: 2.6, height: 2.25, baseY: 0 },
        { id: "compact",   labelFr: "Compacte",       labelEn: "Compact",      width: 1.3, depth: 1.6, height: 2.0,  baseY: 0 },
        { id: "wallHung",  labelFr: "Murale",         labelEn: "Wall-hung",    width: 1.5, depth: 2.0, height: 1.8,  baseY: 1.2 }
    ],
    bath: [
        { id: "standard",    labelFr: "Encastrée",       labelEn: "Alcove" },
        { id: "freestanding", labelFr: "Autoportante",    labelEn: "Freestanding", width: 5.2, depth: 2.8, height: 2.3 },
        { id: "clawfoot",    labelFr: "Sur pattes",      labelEn: "Clawfoot",     width: 5.2, depth: 2.6, height: 2.3 },
        { id: "corner",      labelFr: "De coin",         labelEn: "Corner",       width: 4.2, depth: 4.2, height: 2.15 },
        { id: "walkIn",      labelFr: "À porte",         labelEn: "Walk-in",      width: 5, depth: 2.6, height: 3.2 }
    ],
    vanity: [
        { id: "standard",    labelFr: "Meuble standard", labelEn: "Standard vanity" },
        { id: "pedestal",    labelFr: "Piédestal",       labelEn: "Pedestal sink",  width: 1.8, depth: 1.6, height: 2.8 },
        { id: "vessel",      labelFr: "Vasque posée",    labelEn: "Vessel sink",    width: 3.6, depth: 1.9, height: 2.8 },
        { id: "wallMount",   labelFr: "Mural",           labelEn: "Wall-mount",     width: 2.4, depth: 1.4, height: 0.6, baseY: 2.6 },
        { id: "undermount",  labelFr: "Sous-plan",       labelEn: "Undermount",     width: 3.6, depth: 1.9, height: 2.8 },
        { id: "integrated",  labelFr: "Intégré",         labelEn: "Integrated",     width: 3.6, depth: 1.9, height: 2.8 },
        { id: "trough",      labelFr: "Auge",            labelEn: "Trough",         width: 4.2, depth: 1.4, height: 0.6, baseY: 2.6 }
    ],
    sink: [
        { id: "standard",    labelFr: "Encastré simple",  labelEn: "Drop-in single" },
        { id: "doubleBowl",  labelFr: "Double cuve",      labelEn: "Double bowl" },
        { id: "farmhouse",   labelFr: "Tablier",          labelEn: "Farmhouse",      width: 2.5, depth: 1.8, height: 0.35 },
        { id: "undermount",  labelFr: "Sous-plan",        labelEn: "Undermount" }
    ],
    countertop: [
        { id: "standard", labelFr: "Standard",   labelEn: "Standard" },
        { id: "waterfall", labelFr: "Cascade",    labelEn: "Waterfall",  height: 0.16 },
        { id: "butcher",   labelFr: "Boucher",    labelEn: "Butcher block", materialVariant: "default" }
    ],
    table: [
        { id: "standard",   labelFr: "Rectangulaire",  labelEn: "Rectangular" },
        { id: "round",      labelFr: "Ronde",          labelEn: "Round" },
        { id: "oval",       labelFr: "Ovale",          labelEn: "Oval" },
        { id: "pedestal",   labelFr: "Piédestal",      labelEn: "Pedestal" },
        { id: "trestle",    labelFr: "Tréteau",        labelEn: "Trestle" }
    ],
    chair: [
        { id: "standard",   labelFr: "Classique",      labelEn: "Classic" },
        { id: "modern",     labelFr: "Moderne",        labelEn: "Modern" },
        { id: "stool",      labelFr: "Tabouret",       labelEn: "Stool",       height: 2.2 },
        { id: "barStool",   labelFr: "Tabouret bar",   labelEn: "Bar stool",   height: 3.4 }
    ],
    armchair: [
        { id: "standard",   labelFr: "Classique",      labelEn: "Classic" },
        { id: "club",       labelFr: "Club",           labelEn: "Club" },
        { id: "wingback",   labelFr: "Bergère",        labelEn: "Wingback" },
        { id: "accent",     labelFr: "Accent",         labelEn: "Accent" }
    ],
    sofa: [
        { id: "standard",   labelFr: "Classique",      labelEn: "Classic" },
        { id: "modern",     labelFr: "Moderne",        labelEn: "Modern" },
        { id: "sectionalRight", labelFr: "Sectionnel ⌐", labelEn: "Sectional ⌐", width: 9, depth: 5.5 },
        { id: "sectionalLeft",  labelFr: "Sectionnel ¬", labelEn: "Sectional ¬", width: 9, depth: 5.5 },
        { id: "chesterfield", labelFr: "Chesterfield", labelEn: "Chesterfield" }
    ],
    fridge: [
        { id: "standard",   labelFr: "Standard",       labelEn: "Standard" },
        { id: "frenchDoor", labelFr: "Portes françaises", labelEn: "French door" },
        { id: "sideBySide", labelFr: "Côte à côte",    labelEn: "Side by side",  width: 3.6 },
        { id: "mini",       labelFr: "Mini-frigo",     labelEn: "Mini fridge",   width: 1.8, depth: 1.8, height: 2.8 }
    ],
    desk: [
        { id: "standard",   labelFr: "Bureau classique", labelEn: "Standard desk" },
        { id: "lShaped",    labelFr: "En L",            labelEn: "L-shaped",     width: 5, depth: 4 },
        { id: "standing",   labelFr: "Debout",          labelEn: "Standing",     height: 3.5 }
    ],
    shelf: [
        { id: "standard",   labelFr: "Bibliothèque",    labelEn: "Bookcase" },
        { id: "floating",   labelFr: "Flottante",       labelEn: "Floating",     depth: 0.6, height: 0.12, baseY: 4.5 },
        { id: "ladder",     labelFr: "Échelle",          labelEn: "Ladder" }
    ],
    fireplace: [
        { id: "standard",   labelFr: "Classique",       labelEn: "Classic" },
        { id: "modern",     labelFr: "Moderne",         labelEn: "Modern" },
        { id: "linear",     labelFr: "Linéaire",        labelEn: "Linear",       width: 5, height: 2.4 }
    ],
    coffeeTable: [
        { id: "standard",   labelFr: "Rectangulaire",   labelEn: "Rectangular" },
        { id: "round",      labelFr: "Ronde",           labelEn: "Round" },
        { id: "oval",       labelFr: "Ovale",           labelEn: "Oval" }
    ],
    bed: [
        { id: "standard",   labelFr: "Classique",       labelEn: "Classic" },
        { id: "platform",   labelFr: "Plateforme",      labelEn: "Platform" },
        { id: "canopy",     labelFr: "Baldaquin",       labelEn: "Canopy" }
    ],
    lightWall: [
        { id: "sconce",   labelFr: "Applique",       labelEn: "Sconce" },
        { id: "vanityBar", labelFr: "Barre vanité",   labelEn: "Vanity bar",   width: 2.4 }
    ],
    lightRecessed: [
        { id: "standard", labelFr: "Standard",       labelEn: "Standard" },
        { id: "slim",     labelFr: "Mince",          labelEn: "Slim",     height: 0.15 }
    ],
    lightPendant: [
        { id: "drum",     labelFr: "Tambour",        labelEn: "Drum" },
        { id: "globe",    labelFr: "Globe",          labelEn: "Globe" },
        { id: "linear",   labelFr: "Linéaire",       labelEn: "Linear",   width: 3.6 }
    ],
    convector: [
        { id: "standard", labelFr: "Standard",       labelEn: "Standard" },
        { id: "tall",     labelFr: "Haut",           labelEn: "Tall",     height: 2.5 },
        { id: "low",      labelFr: "Bas",            labelEn: "Low profile", height: 0.8 }
    ],
    mirror: [
        { id: "rectangle", labelFr: "Rectangle",     labelEn: "Rectangle" },
        { id: "round",     labelFr: "Rond",          labelEn: "Round" },
        { id: "oval",      labelFr: "Ovale",         labelEn: "Oval" },
        { id: "square",    labelFr: "Carré",         labelEn: "Square" }
    ],
    shower: [
        { id: "standard",   labelFr: "Cabine classique",    labelEn: "Standard cabin",   width: 3.2, depth: 3, height: 7 },
        { id: "italienne",  labelFr: "À l'italienne",       labelEn: "Walk-in Italian",  width: 3.6, depth: 3.6, height: 7 },
        { id: "walk-in",    labelFr: "Walk-in ouverte",     labelEn: "Open walk-in",     width: 4.0, depth: 3.8, height: 7 },
        { id: "alcove",     labelFr: "Alcôve (encastrée)",  labelEn: "Alcove",            width: 3.0, depth: 2.0, height: 7 }
    ],
    cabinet: [
        { id: "standard",   labelFr: "Panneaux plats",    labelEn: "Flat panel" },
        { id: "shaker",     labelFr: "Shaker",            labelEn: "Shaker" },
        { id: "glass",      labelFr: "Vitrée",            labelEn: "Glass front" }
    ],
    cabinetUpper: [
        { id: "standard",   labelFr: "Panneaux plats",    labelEn: "Flat panel" },
        { id: "shaker",     labelFr: "Shaker",            labelEn: "Shaker" },
        { id: "glass",      labelFr: "Vitrée",            labelEn: "Glass front" }
    ]
};

const FIXTURE_COLOR_PRESETS = [
    { hex: "#f5f5f0", labelFr: "Blanc",        labelEn: "White" },
    { hex: "#e8e0d8", labelFr: "Ivoire",       labelEn: "Ivory" },
    { hex: "#d4c4b0", labelFr: "Beige",        labelEn: "Beige" },
    { hex: "#c5b9a8", labelFr: "Sable",        labelEn: "Sand" },
    { hex: "#a89080", labelFr: "Taupe",        labelEn: "Taupe" },
    { hex: "#8b7355", labelFr: "Noyer",        labelEn: "Walnut" },
    { hex: "#5c4033", labelFr: "Brun foncé",   labelEn: "Dark brown" },
    { hex: "#2c2c2c", labelFr: "Noir",         labelEn: "Black" },
    { hex: "#4a5568", labelFr: "Gris charbon", labelEn: "Charcoal" },
    { hex: "#94a3b8", labelFr: "Gris pâle",   labelEn: "Light grey" },
    { hex: "#3b6e8f", labelFr: "Bleu acier",   labelEn: "Steel blue" },
    { hex: "#2d5a3d", labelFr: "Vert forêt",  labelEn: "Forest green" },
    { hex: "#8b2252", labelFr: "Bourgogne",    labelEn: "Burgundy" },
    { hex: "#c4a35a", labelFr: "Doré",        labelEn: "Gold" }
];

function getFixtureStyleVariants(kind) {
    const normalizedKind = String(kind || "").replace(/-manual-\d+$/i, "").replace(/-\d+$/i, "").trim();
    return FIXTURE_STYLE_VARIANTS[normalizedKind] || null;
}

const CATALOG_ROOM_TABS = [
    { id: "salon", labelFr: "Salon", labelEn: "Living", icon: "🛋️" },
    { id: "chambre", labelFr: "Chambre", labelEn: "Bedroom", icon: "🛏️" },
    { id: "cuisine", labelFr: "Cuisine", labelEn: "Kitchen", icon: "🍳" },
    { id: "sdb", labelFr: "Salle de bain", labelEn: "Bath", icon: "🚿" },
    { id: "bureau", labelFr: "Bureau", labelEn: "Office", icon: "📐" },
    { id: "buanderie", labelFr: "Buanderie", labelEn: "Laundry", icon: "🧺" },
    { id: "fenetres", labelFr: "Fenêtres", labelEn: "Windows", icon: "🪟" },
    { id: "eclairage", labelFr: "Éclairage", labelEn: "Lighting", icon: "💡" },
    { id: "chauffage", labelFr: "Chauffage", labelEn: "Heating", icon: "🔥" },
    { id: "escalier", labelFr: "Escaliers", labelEn: "Stairs", icon: "🪜" },
    { id: "general", labelFr: "Général", labelEn: "General", icon: "📦" },
];

const PLANNER_PROMPT_OBJECT_LIBRARY = [
    /* ── Salon / Living Room ── */
    { kind: "sofa", room: "salon", keywords: ["canape", "canapé", "sofa", "couch", "sectionnel", "loveseat", "causeuse", "futon"], width: 7, depth: 3.2, height: 2.6, baseY: 0, materialVariant: "default", labelFr: "Canapé", labelEn: "Sofa" },
    { kind: "armchair", room: "salon", keywords: ["fauteuil", "armchair", "bergere", "bergère"], width: 2.8, depth: 2.8, height: 2.8, baseY: 0, materialVariant: "default", labelFr: "Fauteuil", labelEn: "Armchair" },
    { kind: "ottoman", room: "salon", keywords: ["pouf", "ottoman", "repose-pied", "footrest"], width: 2, depth: 2, height: 1.3, baseY: 0, materialVariant: "default", labelFr: "Pouf", labelEn: "Ottoman" },
    { kind: "coffeeTable", room: "salon", keywords: ["table basse", "coffee table", "table de salon", "table gigogne"], width: 3.4, depth: 2, height: 1.4, baseY: 0, materialVariant: "bright", labelFr: "Table basse", labelEn: "Coffee table" },
    { kind: "sideTable", room: "salon", keywords: ["table d'appoint", "side table", "bout de canape", "bout de canapé", "accent table"], width: 1.4, depth: 1.4, height: 1.9, baseY: 0, materialVariant: "bright", labelFr: "Table d'appoint", labelEn: "Side table" },
    { kind: "consoleTable", room: "salon", keywords: ["console", "console table", "table console", "table entree", "table entrée"], width: 4, depth: 1.2, height: 2.5, baseY: 0, materialVariant: "default", labelFr: "Console", labelEn: "Console table" },
    { kind: "tvStand", room: "salon", keywords: ["meuble tv", "meuble tele", "meuble télé", "media console", "console media", "meuble medias"], width: 5, depth: 1.6, height: 1.8, baseY: 0, materialVariant: "default", labelFr: "Meuble TV", labelEn: "TV Stand" },
    { kind: "tv", room: "salon", keywords: ["television", "télévision", "tv", "ecran", "écran", "tele", "télé"], width: 4.2, depth: 0.12, height: 2.4, baseY: 3.2, materialVariant: "default", labelFr: "Télévision", labelEn: "TV" },
    { kind: "fireplace", room: "salon", keywords: ["foyer", "fireplace", "cheminee", "cheminée", "poele", "poêle"], width: 4, depth: 1.4, height: 4.2, baseY: 0, materialVariant: "default", labelFr: "Foyer", labelEn: "Fireplace" },
    { kind: "rug", room: "salon", keywords: ["tapis", "rug", "carpette", "carpet", "moquette"], width: 5, depth: 3.6, height: 0.04, baseY: 0, materialVariant: "default", labelFr: "Tapis", labelEn: "Rug" },
    /* ── Chambre / Bedroom ── */
    { kind: "bed", room: "chambre", keywords: ["lit", "bed", "lit queen", "lit king", "lit double", "lit simple"], width: 5.2, depth: 6.8, height: 3.4, baseY: 0, materialVariant: "default", labelFr: "Lit", labelEn: "Bed" },
    { kind: "nightstand", room: "chambre", keywords: ["table de chevet", "nightstand", "chevet", "bedside"], width: 1.6, depth: 1.4, height: 2, baseY: 0, materialVariant: "default", labelFr: "Table de chevet", labelEn: "Nightstand" },
    { kind: "dresser", room: "chambre", keywords: ["commode", "dresser", "bureau chambre", "chest of drawers"], width: 4, depth: 1.6, height: 2.8, baseY: 0, materialVariant: "default", labelFr: "Commode", labelEn: "Dresser" },
    { kind: "wardrobe", room: "chambre", keywords: ["garde-robe", "garde robe", "penderie", "wardrobe", "closet", "placard chambre"], width: 4.8, depth: 2, height: 7.2, baseY: 0, materialVariant: "default", labelFr: "Garde-robe", labelEn: "Wardrobe" },
    { kind: "curtain", room: "chambre", keywords: ["rideau", "rideaux", "curtain", "curtains", "voilage", "draperie"], width: 4, depth: 0.18, height: 7, baseY: 0.5, materialVariant: "default", labelFr: "Rideaux", labelEn: "Curtains" },
    { kind: "mirror", room: "chambre", keywords: ["miroir", "mirror", "miroir plein pied"], width: 2.6, depth: 0.08, height: 2.4, baseY: 3.3, materialVariant: "glass", labelFr: "Miroir", labelEn: "Mirror" },
    /* ── Cuisine / Kitchen ── */
    { kind: "cabinet", room: "cuisine", keywords: ["armoire", "cabinet", "placard", "rangement"], width: 3, depth: 2, height: 2.9, baseY: 0, materialVariant: "default", labelFr: "Armoire", labelEn: "Cabinet" },
    { kind: "cabinetUpper", room: "cuisine", keywords: ["armoire haute", "wall cabinet", "cabinet haut", "etagere haute"], width: 2.8, depth: 1.1, height: 2.4, baseY: 4.5, materialVariant: "default", labelFr: "Armoire haute", labelEn: "Upper cabinet" },
    { kind: "cabinetPantry", room: "cuisine", keywords: ["garde-manger", "garde manger", "pantry", "armoire pantry", "colonne armoire", "full height cabinet"], width: 2.4, depth: 2, height: 7.5, baseY: 0, materialVariant: "default", labelFr: "Garde-manger", labelEn: "Pantry cabinet" },
    { kind: "cabinetOverRange", room: "cuisine", keywords: ["caisson dessus four", "caisson four", "over range cabinet", "armoire dessus cuisiniere", "caisson microondes"], width: 2.5, depth: 1.1, height: 1.5, baseY: 5.5, materialVariant: "default", labelFr: "Caisson dessus de four", labelEn: "Over-range cabinet" },
    { kind: "countertop", room: "cuisine", keywords: ["comptoir", "countertop", "plan de travail"], width: 4, depth: 2.1, height: 0.16, baseY: 2.9, materialVariant: "bright", labelFr: "Comptoir", labelEn: "Countertop" },
    { kind: "island", room: "cuisine", keywords: ["ilot", "îlot", "island"], width: 4.8, depth: 2.6, height: 2.94, baseY: 0, materialVariant: "default", labelFr: "Îlot", labelEn: "Island" },
    { kind: "stove", room: "cuisine", keywords: ["cuisiniere", "cuisinière", "stove", "four", "oven", "poele cuisson", "range"], width: 2.5, depth: 2.4, height: 2.9, baseY: 0, materialVariant: "metal", labelFr: "Cuisinière", labelEn: "Stove" },
    { kind: "hood", room: "cuisine", keywords: ["hotte", "hood", "range hood", "hotte aspirante", "ventilation"], width: 2.5, depth: 1.6, height: 1.4, baseY: 5.2, materialVariant: "metal", labelFr: "Hotte", labelEn: "Range hood" },
    { kind: "microwave", room: "cuisine", keywords: ["micro-ondes", "microwave", "micro ondes"], width: 1.8, depth: 1.4, height: 1.1, baseY: 3.2, materialVariant: "metal", labelFr: "Micro-ondes", labelEn: "Microwave" },
    { kind: "fridge", room: "cuisine", keywords: ["frigo", "refrigerateur", "réfrigérateur", "refrigerator", "fridge"], width: 3, depth: 2.8, height: 6.8, baseY: 0, materialVariant: "metal", labelFr: "Frigo", labelEn: "Fridge" },
    { kind: "dishwasher", room: "cuisine", keywords: ["lave-vaisselle", "dishwasher"], width: 2, depth: 2.2, height: 2.9, baseY: 0, materialVariant: "metal", labelFr: "Lave-vaisselle", labelEn: "Dishwasher" },
    { kind: "sink", room: "cuisine", keywords: ["évier", "evier", "kitchen sink", "évier de cuisine", "sink"], width: 2.2, depth: 1.6, height: 0.28, baseY: 2.9, materialVariant: "metal", labelFr: "Évier", labelEn: "Kitchen sink" },
    { kind: "kitchenSinkUnder", room: "cuisine", keywords: ["évier sous-comptoir", "undermount sink", "évier encastré", "sink undermount"], width: 2.4, depth: 1.6, height: 0.26, baseY: 2.9, materialVariant: "metal", labelFr: "Évier sous-comptoir", labelEn: "Undermount sink" },
    { kind: "kitchenSinkFarm", room: "cuisine", keywords: ["évier farmhouse", "farmhouse sink", "évier de ferme", "tablier", "apron sink"], width: 2.6, depth: 1.8, height: 0.32, baseY: 2.9, materialVariant: "bright", labelFr: "Évier farmhouse", labelEn: "Farmhouse sink" },
    { kind: "kitchenFaucet", room: "cuisine", keywords: ["robinet cuisine", "kitchen faucet", "mitigeur cuisine", "robinetterie cuisine"], width: 0.3, depth: 0.5, height: 1.2, baseY: 3.18, materialVariant: "metal", labelFr: "Robinet cuisine", labelEn: "Kitchen faucet" },
    /* ── Salle de bain / Bathroom ── */
    { kind: "vanity", room: "sdb", keywords: ["vanity", "meuble lavabo", "vanite", "vanité", "lavabo", "sink"], width: 3.6, depth: 1.9, height: 2.8, baseY: 0, materialVariant: "default", labelFr: "Meuble lavabo", labelEn: "Vanity" },
    { kind: "shower", room: "sdb", keywords: ["douche", "shower", "paroi"], width: 3.2, depth: 3, height: 7, baseY: 0, materialVariant: "glass", labelFr: "Douche", labelEn: "Shower" },
    { kind: "bath", room: "sdb", keywords: ["bain", "baignoire", "bathtub", "bath"], width: 5, depth: 2.6, height: 2.15, baseY: 0, materialVariant: "bright", labelFr: "Bain", labelEn: "Bathtub" },
    { kind: "toilet", room: "sdb", keywords: ["toilette", "toilet", "wc"], width: 1.5, depth: 2.1, height: 2.25, baseY: 0, materialVariant: "bright", labelFr: "Toilette", labelEn: "Toilet" },
    { kind: "bathFaucet", room: "sdb", keywords: ["robinet bain", "bath faucet", "robinet baignoire", "robinetterie bain"], width: 0.4, depth: 0.4, height: 0.6, baseY: 2.15, materialVariant: "metal", labelFr: "Robinet de bain", labelEn: "Bath faucet" },
    { kind: "bathFaucetWall", room: "sdb", keywords: ["robinet mural bain", "wall mount bath faucet", "robinet mural baignoire"], width: 0.5, depth: 0.6, height: 0.5, baseY: 2.8, materialVariant: "metal", labelFr: "Robinet mural bain", labelEn: "Wall-mount bath faucet" },
    { kind: "bathFaucetFreestand", room: "sdb", keywords: ["robinet autoportant", "freestanding faucet", "robinet sur pied", "colonne bain"], width: 0.3, depth: 0.3, height: 3, baseY: 0, materialVariant: "metal", labelFr: "Robinet autoportant", labelEn: "Freestanding faucet" },
    { kind: "sinkVessel", room: "sdb", keywords: ["lavabo vasque", "vessel sink", "vasque à poser", "vasque", "bol"], width: 1.6, depth: 1.4, height: 0.5, baseY: 2.8, materialVariant: "bright", labelFr: "Vasque à poser", labelEn: "Vessel sink" },
    { kind: "sinkPedestal", room: "sdb", keywords: ["lavabo piédestal", "pedestal sink", "lavabo sur colonne", "lavabo colonne"], width: 1.8, depth: 1.5, height: 2.8, baseY: 0, materialVariant: "bright", labelFr: "Lavabo piédestal", labelEn: "Pedestal sink" },
    { kind: "sinkWallHung", room: "sdb", keywords: ["lavabo mural", "wall hung sink", "lavabo suspendu"], width: 1.8, depth: 1.4, height: 0.3, baseY: 2.6, materialVariant: "bright", labelFr: "Lavabo mural", labelEn: "Wall-hung sink" },
    { kind: "sinkUnder", room: "sdb", keywords: ["lavabo sous-comptoir", "undermount bathroom sink", "lavabo encastré sdb"], width: 1.6, depth: 1.3, height: 0.25, baseY: 2.55, materialVariant: "bright", labelFr: "Lavabo sous-comptoir", labelEn: "Undermount sink" },
    { kind: "showerHeadRain", room: "sdb", keywords: ["pommeau pluie", "rain shower head", "douche pluie", "pomme de douche pluie", "ciel de pluie"], width: 1, depth: 1, height: 0.15, baseY: 7, materialVariant: "metal", labelFr: "Pommeau pluie", labelEn: "Rain shower head", placement: "ceiling" },
    { kind: "showerHeadHand", room: "sdb", keywords: ["douchette", "hand shower", "pommeau main", "douchette à main", "flexible"], width: 0.3, depth: 0.3, height: 0.8, baseY: 5.5, materialVariant: "metal", labelFr: "Douchette à main", labelEn: "Hand shower" },
    { kind: "showerHeadFixed", room: "sdb", keywords: ["pommeau fixe", "fixed shower head", "pomme fixe", "pommeau mural"], width: 0.35, depth: 0.35, height: 0.35, baseY: 6.5, materialVariant: "metal", labelFr: "Pommeau fixe", labelEn: "Fixed shower head" },
    { kind: "showerPanel", room: "sdb", keywords: ["colonne douche", "shower panel", "panneau douche", "colonne de douche"], width: 0.6, depth: 0.3, height: 4.5, baseY: 2.5, materialVariant: "metal", labelFr: "Colonne de douche", labelEn: "Shower panel" },
    { kind: "linearDrain", room: "sdb", keywords: ["drain linéaire", "linear drain", "drain de douche", "caniveau douche"], width: 2.4, depth: 0.16, height: 0.06, baseY: 0, materialVariant: "metal", labelFr: "Drain linéaire", labelEn: "Linear drain" },
    { kind: "exhaustFan", room: "sdb", keywords: ["ventilation", "ventilateur", "exhaust fan", "extracteur", "fan plafond", "ventilation plafond", "ventilateur salle de bain", "bathroom fan", "aération"], width: 0.9, depth: 0.9, height: 0.2, baseY: 7.8, materialVariant: "metal", labelFr: "Ventilation plafond", labelEn: "Ceiling exhaust fan", placement: "ceiling" },
    /* ── Bureau / Office ── */
    { kind: "desk", room: "bureau", keywords: ["bureau", "desk", "pupitre", "table de travail"], width: 4.2, depth: 2, height: 2.5, baseY: 0, materialVariant: "bright", labelFr: "Bureau", labelEn: "Desk" },
    { kind: "chair", room: "bureau", keywords: ["chaise", "chair", "tabouret", "stool"], width: 1.5, depth: 1.5, height: 2.8, baseY: 0, materialVariant: "default", labelFr: "Chaise", labelEn: "Chair" },
    { kind: "shelf", room: "bureau", keywords: ["etagere", "étagère", "shelf", "bookcase", "bibliotheque", "bibliothèque"], width: 3, depth: 1.1, height: 6.2, baseY: 0, materialVariant: "default", labelFr: "Étagère", labelEn: "Shelf" },
    /* ── Buanderie / Laundry ── */
    { kind: "washer", room: "buanderie", keywords: ["laveuse", "washer", "washing machine"], width: 2.3, depth: 2.4, height: 3.2, baseY: 0, materialVariant: "metal", labelFr: "Laveuse", labelEn: "Washer" },
    { kind: "dryer", room: "buanderie", keywords: ["secheuse", "sécheuse", "dryer"], width: 2.3, depth: 2.4, height: 3.2, baseY: 0, materialVariant: "metal", labelFr: "Sécheuse", labelEn: "Dryer" },
    /* ── Éclairage / Lighting ── */
    { kind: "floorLamp", room: "eclairage", keywords: ["lampadaire", "floor lamp", "lampe sur pied", "lampe de plancher"], width: 1, depth: 1, height: 5.5, baseY: 0, materialVariant: "bright", labelFr: "Lampadaire", labelEn: "Floor lamp" },
    { kind: "tableLamp", room: "eclairage", keywords: ["lampe de table", "table lamp", "lampe de chevet", "lampe"], width: 0.8, depth: 0.8, height: 1.8, baseY: 2, materialVariant: "bright", labelFr: "Lampe de table", labelEn: "Table lamp" },
    { kind: "lightWall", room: "eclairage", keywords: ["applique", "lumiere murale", "lumière murale", "wall light", "sconce", "wall lamp"], width: 0.8, depth: 0.5, height: 0.9, baseY: 5.5, materialVariant: "bright", labelFr: "Applique murale", labelEn: "Wall light" },
    { kind: "lightRecessed", room: "eclairage", keywords: ["encastre", "encastré", "spot", "recessed", "pot light", "potlight", "downlight"], width: 0.5, depth: 0.5, height: 0.25, baseY: 7.5, materialVariant: "bright", labelFr: "Luminaire encastré", labelEn: "Recessed light", placement: "ceiling" },
    { kind: "lightPendant", room: "eclairage", keywords: ["suspendu", "pendant", "suspension", "lustre", "chandelier", "hanging light"], width: 1.2, depth: 1.2, height: 1.4, baseY: 5.5, materialVariant: "bright", labelFr: "Luminaire suspendu", labelEn: "Pendant light", placement: "ceiling" },
    /* ── Chauffage / Heating ── */
    { kind: "convector", room: "chauffage", keywords: ["convectair", "convecteur", "convector", "convectair mural"], width: 2.5, depth: 0.4, height: 1.5, baseY: 0.25, materialVariant: "metal", labelFr: "Convectair", labelEn: "Convector" },
    { kind: "baseboardHeater", room: "chauffage", keywords: ["plinthe chauffante", "plinthe electrique", "plinthe", "baseboard heater", "baseboard"], width: 4, depth: 0.25, height: 0.7, baseY: 0, materialVariant: "metal", labelFr: "Plinthe chauffante", labelEn: "Baseboard heater" },
    { kind: "radiator", room: "chauffage", keywords: ["radiateur", "radiator", "calorifere", "calorifère"], width: 2.2, depth: 0.5, height: 2, baseY: 0.2, materialVariant: "metal", labelFr: "Radiateur", labelEn: "Radiator" },
    /* ── Fenêtres / Windows & habillage ── */
    { kind: "windowStandard", room: "fenetres", keywords: ["fenêtre", "fenetre", "window", "fenêtre standard", "fenêtre simple"], width: 3, depth: 0.25, height: 3.5, baseY: 2.5, materialVariant: "glass", labelFr: "Fenêtre standard", labelEn: "Standard window" },
    { kind: "windowBay", room: "fenetres", keywords: ["fenêtre bow", "bay window", "bow window", "fenêtre en saillie", "fenêtre baie"], width: 5, depth: 1.5, height: 4, baseY: 2, materialVariant: "glass", labelFr: "Fenêtre en baie", labelEn: "Bay window" },
    { kind: "windowCasement", room: "fenetres", keywords: ["fenêtre battant", "casement window", "fenêtre à battant", "battant"], width: 2.5, depth: 0.25, height: 3.8, baseY: 2.5, materialVariant: "glass", labelFr: "Fenêtre à battant", labelEn: "Casement window" },
    { kind: "windowSliding", room: "fenetres", keywords: ["fenêtre coulissante", "sliding window", "coulissante"], width: 4, depth: 0.25, height: 3.5, baseY: 2.5, materialVariant: "glass", labelFr: "Fenêtre coulissante", labelEn: "Sliding window" },
    { kind: "windowAwning", room: "fenetres", keywords: ["fenêtre auvent", "awning window", "auvent", "fenetre auvent"], width: 2.5, depth: 0.25, height: 1.8, baseY: 4.5, materialVariant: "glass", labelFr: "Fenêtre auvent", labelEn: "Awning window" },
    { kind: "windowFixed", room: "fenetres", keywords: ["fenêtre fixe", "fixed window", "panoramique", "picture window"], width: 4, depth: 0.2, height: 4.5, baseY: 2, materialVariant: "glass", labelFr: "Fenêtre fixe", labelEn: "Fixed window" },
    /* ── Fenêtres de sous-sol / Basement windows (placement haute, sous la solive) ── */
    { kind: "windowBasement", room: "fenetres", keywords: ["fenêtre sous-sol", "fenetre sous sol", "basement window", "fenêtre soubassement", "sous-sol", "soubassement"], width: 3, depth: 0.25, height: 1.4, baseY: 5.8, materialVariant: "glass", labelFr: "Fenêtre de sous-sol", labelEn: "Basement window" },
    { kind: "windowHopper", room: "fenetres", keywords: ["fenêtre à bascule", "hopper window", "fenêtre basculante", "fenêtre soupirail", "soupirail"], width: 2.4, depth: 0.25, height: 1.1, baseY: 6.1, materialVariant: "glass", labelFr: "Soupirail / Fenêtre basculante", labelEn: "Hopper window" },
    { kind: "windowEgress", room: "fenetres", keywords: ["fenêtre égress", "egress window", "fenêtre de sortie", "sortie de secours", "fenêtre sous-sol grande"], width: 4, depth: 0.3, height: 2.4, baseY: 4.6, materialVariant: "glass", labelFr: "Fenêtre d'égress (sous-sol)", labelEn: "Egress window" },
    { kind: "curtainSheer", room: "fenetres", keywords: ["voilage", "sheer curtain", "rideau voile", "voile"], width: 4, depth: 0.12, height: 7, baseY: 0.5, materialVariant: "default", labelFr: "Voilage", labelEn: "Sheer curtain" },
    { kind: "curtainBlackout", room: "fenetres", keywords: ["rideau opaque", "blackout curtain", "rideau occultant", "occultant"], width: 4, depth: 0.18, height: 7, baseY: 0.5, materialVariant: "default", labelFr: "Rideau occultant", labelEn: "Blackout curtain" },
    { kind: "curtainLinen", room: "fenetres", keywords: ["rideau lin", "linen curtain", "rideau naturel", "lin"], width: 4, depth: 0.16, height: 7, baseY: 0.5, materialVariant: "default", labelFr: "Rideau en lin", labelEn: "Linen curtain" },
    { kind: "curtainVelvet", room: "fenetres", keywords: ["rideau velours", "velvet curtain", "velours", "draperie velours"], width: 4, depth: 0.2, height: 7, baseY: 0.5, materialVariant: "default", labelFr: "Rideau velours", labelEn: "Velvet curtain" },
    { kind: "curtainGrommet", room: "fenetres", keywords: ["rideau oeillets", "grommet curtain", "rideau à œillets", "oeillets"], width: 4, depth: 0.16, height: 7, baseY: 0.5, materialVariant: "default", labelFr: "Rideau à œillets", labelEn: "Grommet curtain" },
    { kind: "blindsRoller", room: "fenetres", keywords: ["store enrouleur", "roller blind", "store roulant", "enrouleur"], width: 3, depth: 0.12, height: 3.5, baseY: 4, materialVariant: "default", labelFr: "Store enrouleur", labelEn: "Roller blind" },
    { kind: "blindsVenetian", room: "fenetres", keywords: ["store vénitien", "venetian blind", "store à lamelles", "vénitien"], width: 3, depth: 0.15, height: 3.5, baseY: 4, materialVariant: "metal", labelFr: "Store vénitien", labelEn: "Venetian blind" },
    { kind: "blindsRoman", room: "fenetres", keywords: ["store romain", "roman blind", "store bateau", "romain"], width: 3, depth: 0.14, height: 3.5, baseY: 4, materialVariant: "default", labelFr: "Store romain", labelEn: "Roman blind" },
    { kind: "blindsVertical", room: "fenetres", keywords: ["store vertical", "vertical blind", "store à bandes verticales", "lamelles verticales"], width: 4, depth: 0.12, height: 6.5, baseY: 1, materialVariant: "default", labelFr: "Store vertical", labelEn: "Vertical blind" },
    { kind: "blindsCellular", room: "fenetres", keywords: ["store alvéolaire", "cellular shade", "store cellulaire", "honeycomb"], width: 3, depth: 0.1, height: 3.5, baseY: 4, materialVariant: "default", labelFr: "Store alvéolaire", labelEn: "Cellular shade" },
    { kind: "shutters", room: "fenetres", keywords: ["volets", "shutters", "persiennes", "volets intérieurs", "plantation shutters"], width: 3, depth: 0.2, height: 4, baseY: 2.5, materialVariant: "bright", labelFr: "Volets intérieurs", labelEn: "Shutters" },
    /* ── Escaliers / Stairs (rendus en 3D avec marches) ── */
    { kind: "stairStraight", room: "escalier", keywords: ["escalier", "stair", "staircase", "escalier droit", "straight stair", "steps", "marches"], width: 3, depth: 10, height: 9, baseY: 0, materialVariant: "oakLight", labelFr: "Escalier droit", labelEn: "Straight stair" },
    { kind: "stairStraightOpen", room: "escalier", keywords: ["escalier ouvert", "open stair", "escalier flottant", "floating stair", "escalier moderne"], width: 3.2, depth: 10, height: 9, baseY: 0, materialVariant: "walnut", labelFr: "Escalier flottant", labelEn: "Floating stair" },
    { kind: "stairLanding", room: "escalier", keywords: ["escalier palier", "escalier en l", "l-shape stair", "landing stair", "escalier avec palier"], width: 6, depth: 6, height: 9, baseY: 0, materialVariant: "oakLight", labelFr: "Escalier en L (avec palier)", labelEn: "L-shape stair (landing)" },
    { kind: "stairSpiral", room: "escalier", keywords: ["escalier colimaçon", "spiral stair", "colimaçon", "escalier hélicoïdal"], width: 5, depth: 5, height: 9, baseY: 0, materialVariant: "metal", labelFr: "Escalier en colimaçon", labelEn: "Spiral stair" },
    /* ── Général / General ── */
    { kind: "table", room: "general", keywords: ["table", "table a manger", "table a diner", "dining table"], width: 4.2, depth: 2.4, height: 2.45, baseY: 0, materialVariant: "bright", labelFr: "Table", labelEn: "Table" },
    { kind: "bench", room: "general", keywords: ["banquette", "bench", "banc"], width: 4, depth: 1.8, height: 1.7, baseY: 0, materialVariant: "default", labelFr: "Banquette", labelEn: "Bench" },
    { kind: "plant", room: "general", keywords: ["plante", "plant", "pot"], width: 1.2, depth: 1.2, height: 3.8, baseY: 0, materialVariant: "default", labelFr: "Plante", labelEn: "Plant" },
    { kind: "wallArt", room: "general", keywords: ["tableau", "cadre", "wall art", "picture", "toile", "affiche", "poster"], width: 2.4, depth: 0.08, height: 1.8, baseY: 4, materialVariant: "default", labelFr: "Tableau", labelEn: "Wall art" },
];

function normalizeGuidanceText(value = "") {
    return String(value || "")
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase();
}

function parsePlannerPromptDimensions(prompt = "") {
    const match = String(prompt || "").match(/(\d+(?:[\.,]\d+)?)\s*(?:x|×)\s*(\d+(?:[\.,]\d+)?)(?:\s*(?:x|×)\s*(\d+(?:[\.,]\d+)?))?/i);

    if (!match) {
        return null;
    }

    const width = Number(match[1].replace(",", "."));
    const depth = Number(match[2].replace(",", "."));
    const height = match[3] ? Number(match[3].replace(",", ".")) : null;

    return {
        width: Number.isFinite(width) ? width : null,
        depth: Number.isFinite(depth) ? depth : null,
        height: Number.isFinite(height) ? height : null
    };
}

function inferPlannerPromptMaterialVariant(normalizedPrompt = "") {
    if (/(verre|glass|vitre)/.test(normalizedPrompt)) {
        return "glass";
    }

    if (/(inox|stainless|metal|acier|chrome|alu|aluminium)/.test(normalizedPrompt)) {
        return "metal";
    }

    if (/(blanc|white|marbre|marble|quartz|bright|clair|oak|chene|chêne)/.test(normalizedPrompt)) {
        return "bright";
    }

    return "default";
}

function getNextPlacementFixtureId(fixtures = []) {
    return fixtures.reduce((highestId, fixture) => {
        const match = String(fixture?.id || "").match(/-manual-(\d+)$/);
        const nextValue = match ? Number(match[1]) : 0;

        return Number.isFinite(nextValue) ? Math.max(highestId, nextValue) : highestId;
    }, 0) + 1;
}

function resolvePromptFixtureInitialYaw(sceneLayout, center) {
    const walls = Array.isArray(sceneLayout?.walls) ? sceneLayout.walls : [];

    if (!walls.length || !center) {
        return 0;
    }

    let closestWall = null;
    let closestDistance = Number.POSITIVE_INFINITY;

    walls.forEach((wall) => {
        const midX = (wall.start.x + wall.end.x) / 2;
        const midZ = (wall.start.z + wall.end.z) / 2;
        const distance = Math.hypot(center.x - midX, center.z - midZ);

        if (distance < closestDistance) {
            closestDistance = distance;
            closestWall = wall;
        }
    });

    return closestWall ? closestWall.angle : 0;
}

/* ---------------------------------------------------------------------------
   Spatial placement AI — resolves natural-language cues such as
   "convectair entre la toilette et la fenêtre" into an (x, z, yaw) position
   snapped to the correct wall.
--------------------------------------------------------------------------- */
const SPATIAL_ANCHOR_ALIASES = [
    /* fixtures */
    { token: "toilette",      matchKind: "toilet",      matchOpening: null },
    { token: "toilet",        matchKind: "toilet",      matchOpening: null },
    { token: "cuvette",       matchKind: "toilet",      matchOpening: null },
    { token: "wc",            matchKind: "toilet",      matchOpening: null },
    { token: "bain",          matchKind: "bath",        matchOpening: null },
    { token: "baignoire",     matchKind: "bath",        matchOpening: null },
    { token: "douche",        matchKind: "shower",      matchOpening: null },
    { token: "lavabo",        matchKind: "vanity",      matchOpening: null },
    { token: "vanite",        matchKind: "vanity",      matchOpening: null },
    { token: "meuble lavabo", matchKind: "vanity",      matchOpening: null },
    { token: "armoire",       matchKind: "cabinet",     matchOpening: null },
    { token: "comptoir",      matchKind: "countertop",  matchOpening: null },
    { token: "ilot",          matchKind: "island",      matchOpening: null },
    { token: "frigo",         matchKind: "fridge",      matchOpening: null },
    { token: "evier",         matchKind: "sink",        matchOpening: null },
    { token: "sink",          matchKind: "sink",        matchOpening: null },
    { token: "laveuse",       matchKind: "washer",      matchOpening: null },
    { token: "secheuse",      matchKind: "dryer",       matchOpening: null },
    { token: "table",         matchKind: "table",       matchOpening: null },
    { token: "miroir",        matchKind: "mirror",      matchOpening: null },
    { token: "etagere",       matchKind: "shelf",       matchOpening: null },
    { token: "lit",            matchKind: "bed",         matchOpening: null },
    { token: "bed",            matchKind: "bed",         matchOpening: null },
    { token: "canape",         matchKind: "sofa",        matchOpening: null },
    { token: "sofa",           matchKind: "sofa",        matchOpening: null },
    { token: "television",     matchKind: "tv",          matchOpening: null },
    { token: "tv",             matchKind: "tv",          matchOpening: null },
    { token: "tele",           matchKind: "tv",          matchOpening: null },
    { token: "meuble tv",      matchKind: "tvStand",     matchOpening: null },
    { token: "commode",        matchKind: "dresser",     matchOpening: null },
    { token: "chevet",         matchKind: "nightstand",  matchOpening: null },
    { token: "table basse",    matchKind: "coffeeTable", matchOpening: null },
    { token: "bureau",         matchKind: "desk",        matchOpening: null },
    { token: "tapis",          matchKind: "rug",         matchOpening: null },
    { token: "rideau",         matchKind: "curtain",     matchOpening: null },
    { token: "foyer",          matchKind: "fireplace",   matchOpening: null },
    { token: "cheminee",       matchKind: "fireplace",   matchOpening: null },
    { token: "cuisiniere",     matchKind: "stove",       matchOpening: null },
    { token: "stove",          matchKind: "stove",       matchOpening: null },
    { token: "four",           matchKind: "stove",       matchOpening: null },
    { token: "hotte",          matchKind: "hood",        matchOpening: null },
    { token: "micro-ondes",    matchKind: "microwave",   matchOpening: null },
    { token: "chaise",         matchKind: "chair",       matchOpening: null },
    { token: "fauteuil",       matchKind: "armchair",    matchOpening: null },
    { token: "garde-robe",     matchKind: "wardrobe",    matchOpening: null },
    { token: "penderie",       matchKind: "wardrobe",    matchOpening: null },
    { token: "applique",       matchKind: "lightWall",   matchOpening: null },
    { token: "sconce",         matchKind: "lightWall",   matchOpening: null },
    { token: "spot",           matchKind: "lightRecessed", matchOpening: null },
    { token: "encastre",       matchKind: "lightRecessed", matchOpening: null },
    { token: "suspendu",       matchKind: "lightPendant",  matchOpening: null },
    { token: "lustre",         matchKind: "lightPendant",  matchOpening: null },
    { token: "convecteur",     matchKind: "convector",   matchOpening: null },
    { token: "convectair",     matchKind: "convector",   matchOpening: null },
    /* openings */
    { token: "fenetre",       matchKind: null,          matchOpening: "window" },
    { token: "fenêtre",       matchKind: null,          matchOpening: "window" },
    { token: "window",        matchKind: null,          matchOpening: "window" },
    { token: "porte",         matchKind: null,          matchOpening: "door" },
    { token: "door",          matchKind: null,          matchOpening: "door" },
    /* structural */
    { token: "coin",          matchKind: null,          matchOpening: null, isCorner: true },
    { token: "corner",        matchKind: null,          matchOpening: null, isCorner: true },
    { token: "mur",           matchKind: null,          matchOpening: null, isWall: true }
];

function resolvePromptSpatialPlacement(normalizedPrompt, sceneLayout, fixtureWidth, fixtureDepth) {
    if (!sceneLayout?.walls?.length) {
        return null;
    }

    const walls = sceneLayout.walls;
    const fixtures = sceneLayout.fixtures || [];
    const openings = sceneLayout.wallOpenings || [];

    /* ---- 1. Parse spatial pattern ---- */
    const entreMatch = normalizedPrompt.match(/entre\s+(?:la |le |l'|les |l |du |de la |un |une )?(.+?)\s+et\s+(?:la |le |l'|les |l |du |de la |un |une )?(.+?)(?:\s|$)/);
    const aCoterMatch = !entreMatch && normalizedPrompt.match(/(?:a cote|a coté|pres|proche|next to|beside)\s+(?:de la |du |de l'|de |d')?(.+?)(?:\s|$)/);
    const surMurMatch = !entreMatch && !aCoterMatch && normalizedPrompt.match(/(?:sur le mur|on the wall|au mur)\s+(?:de la |du |de l'|de |d')?\s*(.+?)(?:\s|$)/);

    if (!entreMatch && !aCoterMatch && !surMurMatch) {
        return null;
    }

    /* ---- 2. Resolve anchors ---- */
    function findAnchor(rawToken) {
        const token = normalizeGuidanceText(rawToken);
        const alias = SPATIAL_ANCHOR_ALIASES.find((entry) => token.includes(normalizeGuidanceText(entry.token)));

        if (!alias) {
            return null;
        }

        if (alias.isCorner) {
            /* Return closest corner to room center as a generic anchor */
            const worldPoints = sceneLayout.worldPoints || [];
            return worldPoints.length > 0 ? { center: worldPoints[0], wallIndex: 0, type: "corner" } : null;
        }

        if (alias.isWall) {
            return null; /* handled by surMurMatch separately */
        }

        if (alias.matchOpening) {
            const opening = openings.find((o) => o.kind === alias.matchOpening);
            return opening ? { center: opening.center, wallIndex: opening.wallIndex, type: "opening" } : null;
        }

        const normalizedKind = alias.matchKind;
        const fixture = fixtures.find((f) => {
            const fKind = String(f.kind || "").replace(/-manual-\d+$/i, "").replace(/-\d+$/i, "");
            return fKind === normalizedKind;
        });
        return fixture ? { center: fixture.center, wallIndex: null, type: "fixture" } : null;
    }

    /* ---- 3. Compute target position based on pattern ---- */
    let targetX, targetZ, targetWallIndex;

    if (entreMatch) {
        const anchorA = findAnchor(entreMatch[1]);
        const anchorB = findAnchor(entreMatch[2]);

        if (!anchorA && !anchorB) {
            return null;
        }

        if (anchorA && anchorB) {
            targetX = (anchorA.center.x + anchorB.center.x) / 2;
            targetZ = (anchorA.center.z + anchorB.center.z) / 2;
            targetWallIndex = anchorA.wallIndex ?? anchorB.wallIndex;
        } else {
            const anchor = anchorA || anchorB;
            targetX = anchor.center.x;
            targetZ = anchor.center.z;
            targetWallIndex = anchor.wallIndex;
        }
    } else if (aCoterMatch) {
        const anchor = findAnchor(aCoterMatch[1]);

        if (!anchor) {
            return null;
        }

        /* Place beside the anchor — offset along the wall tangent */
        targetX = anchor.center.x;
        targetZ = anchor.center.z;
        targetWallIndex = anchor.wallIndex;
    } else if (surMurMatch) {
        /* "sur le mur de la fenêtre" — find the opening and place on its wall */
        const anchor = findAnchor(surMurMatch[1]);

        if (!anchor || anchor.wallIndex == null) {
            return null;
        }

        targetWallIndex = anchor.wallIndex;
        const wall = walls[targetWallIndex];
        const wallMid = {
            x: (wall.start.x + wall.end.x) / 2,
            z: (wall.start.z + wall.end.z) / 2
        };
        targetX = wallMid.x;
        targetZ = wallMid.z;
    }

    if (!Number.isFinite(targetX) || !Number.isFinite(targetZ)) {
        return null;
    }

    /* ---- 4. Snap to nearest wall ---- */
    let bestWall = targetWallIndex != null ? walls[targetWallIndex] : null;

    if (!bestWall) {
        let bestDist = Number.POSITIVE_INFINITY;
        walls.forEach((wall) => {
            const midX = (wall.start.x + wall.end.x) / 2;
            const midZ = (wall.start.z + wall.end.z) / 2;
            const d = Math.hypot(targetX - midX, targetZ - midZ);
            if (d < bestDist) { bestDist = d; bestWall = wall; }
        });
    }

    if (!bestWall) {
        return null;
    }

    /* ---- 5. Project target onto wall and offset inward ---- */
    const wallDx = bestWall.end.x - bestWall.start.x;
    const wallDz = bestWall.end.z - bestWall.start.z;
    const wallLenSq = wallDx * wallDx + wallDz * wallDz;

    if (wallLenSq < 0.001) {
        return null;
    }

    const t = clampNumber(
        ((targetX - bestWall.start.x) * wallDx + (targetZ - bestWall.start.z) * wallDz) / wallLenSq,
        0.02, 0.98
    );
    const projX = bestWall.start.x + wallDx * t;
    const projZ = bestWall.start.z + wallDz * t;
    const halfDepth = (fixtureDepth || 0.4) / 2;
    const wallOffset = 0.12;

    return {
        x: projX + bestWall.inwardNormal.x * (halfDepth + wallOffset),
        z: projZ + bestWall.inwardNormal.z * (halfDepth + wallOffset),
        yaw: bestWall.angle
    };
}

function buildPlannerPromptFixture(prompt, sceneLayout, fixtureNumber, language = "fr") {
    const trimmedPrompt = String(prompt || "").trim();
    const normalizedPrompt = normalizeGuidanceText(trimmedPrompt);

    if (!trimmedPrompt || !sceneLayout?.worldPoints?.length) {
        return null;
    }

    const preset = PLANNER_PROMPT_OBJECT_LIBRARY.find((entry) => entry.keywords.some((keyword) => normalizedPrompt.includes(normalizeGuidanceText(keyword)))) || {
        kind: "customObject",
        width: 2.6,
        depth: 2.2,
        height: 2.6,
        baseY: 0,
        materialVariant: "default",
        labelFr: "Objet IA",
        labelEn: "AI object"
    };
    const inferredDimensions = parsePlannerPromptDimensions(trimmedPrompt);
    const xValues = sceneLayout.worldPoints.map((point) => point.x);
    const zValues = sceneLayout.worldPoints.map((point) => point.z);
    const roomCenter = {
        x: (Math.min(...xValues) + Math.max(...xValues)) / 2,
        z: (Math.min(...zValues) + Math.max(...zValues)) / 2
    };
    const orbitAngle = ((fixtureNumber - 1) % 8) * (Math.PI / 4);
    const radialOffset = Math.min(Math.max(sceneLayout.maxSpan * 0.12, 0.6), 1.8) * Math.floor((fixtureNumber - 1) / 2);
    const promptLabel = buildPlannerFixturePromptLabel(
        trimmedPrompt,
        language === "en" ? (preset.labelEn || "AI object") : (preset.labelFr || "Objet IA")
    );
    const resolvedWidth = clampNumber(inferredDimensions?.width || preset.width, 0.25, 14);
    const resolvedDepth = clampNumber(inferredDimensions?.depth || preset.depth, 0.25, 14);

    /* Try spatial AI placement from prompt cues */
    const spatialPlacement = resolvePromptSpatialPlacement(normalizedPrompt, sceneLayout, resolvedWidth, resolvedDepth);
    const fallbackCenter = {
        x: roomCenter.x + (Math.cos(orbitAngle) * radialOffset),
        z: roomCenter.z + (Math.sin(orbitAngle) * radialOffset)
    };
    const fixtureCenter = spatialPlacement
        ? { x: spatialPlacement.x, z: spatialPlacement.z }
        : fallbackCenter;
    const fixtureYaw = spatialPlacement
        ? spatialPlacement.yaw
        : resolvePromptFixtureInitialYaw(sceneLayout, fallbackCenter);
    const spatialFeedback = spatialPlacement
        ? (language === "en"
            ? `${preset.labelEn || "AI object"} placed automatically based on your spatial cue. Fine-tune by dragging if needed.`
            : `${preset.labelFr || "Objet IA"} placé automatiquement selon ton indication spatiale. Ajuste en glissant si nécessaire.`)
        : (language === "en"
            ? `${preset.labelEn || "AI object"} generated from your prompt. Drag it in Placement mode and refine its size if needed.`
            : `${preset.labelFr || "Objet IA"} généré depuis ta demande. Glisse-le en mode Placement puis affine sa taille si besoin.`);

    const resolvedHeight = clampNumber(inferredDimensions?.height || preset.height, 0.2, 12);
    const roomHeightFeet = sceneLayout?.heightFeet || 8;
    const resolvedBaseY = preset.placement === "ceiling"
        ? Math.max(0, roomHeightFeet - resolvedHeight)
        : (preset.baseY || 0);

    return {
        fixture: {
            id: `${preset.kind}-manual-${fixtureNumber}`,
            kind: preset.kind,
            width: resolvedWidth,
            depth: resolvedDepth,
            height: resolvedHeight,
            center: fixtureCenter,
            baseY: resolvedBaseY,
            yaw: fixtureYaw,
            materialVariant: inferPlannerPromptMaterialVariant(normalizedPrompt) || preset.materialVariant || "default",
            promptLabel,
            sourcePrompt: trimmedPrompt,
            isUserAdded: true,
            placement: preset.placement || null
        },
        feedback: spatialFeedback
    };
}

function inferPhotoGuidanceRoomKind(guidance = null) {
    const explicitRoomKind = normalizeGuidanceText(guidance?.roomKind || guidance?.structuredAnalysis?.roomType || "");

    if (/(bathroom|salle de bain)/.test(explicitRoomKind)) {
        return "bathroom";
    }

    if (/(kitchen|cuisine|kitchenette|cuisinette)/.test(explicitRoomKind)) {
        return "kitchen";
    }

    const combinedNarrative = normalizeGuidanceText([
        guidance?.analysis,
        guidance?.note,
        guidance?.structuredAnalysis?.summary,
        guidance?.structuredAnalysis?.visibleProgram,
        guidance?.structuredAnalysis?.cameraViewpoint
    ].filter(Boolean).join(" "));

    if (/(lavabo|douche|bain|baignoire|toilette|toilet|wc|meuble lavabo|vasque|salle de bain)/.test(combinedNarrative)) {
        return "bathroom";
    }

    return "kitchen";
}

function loadImageElement(source) {
    return new Promise((resolve, reject) => {
        const image = new Image();
        image.onload = () => resolve(image);
        image.onerror = () => reject(new Error("Image introuvable"));
        image.src = source;
    });
}

function readImageFileAsDataUrl(file) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = () => reject(new Error("Lecture du fichier impossible."));
        reader.readAsDataURL(file);
    });
}

async function resizePlannerPhotoDataUrl(file) {
    const dataUrl = await readImageFileAsDataUrl(file);

    if (typeof document === "undefined") {
        return {
            dataUrl,
            width: null,
            height: null
        };
    }

    const image = await loadImageElement(dataUrl);
    const sourceWidth = image.naturalWidth || image.width || 0;
    const sourceHeight = image.naturalHeight || image.height || 0;

    if (!sourceWidth || !sourceHeight) {
        return {
            dataUrl,
            width: sourceWidth || null,
            height: sourceHeight || null
        };
    }

    const largestSide = Math.max(sourceWidth, sourceHeight);

    if (largestSide <= MAX_PLANNER_PHOTO_DIMENSION) {
        return {
            dataUrl,
            width: sourceWidth,
            height: sourceHeight
        };
    }

    const scale = MAX_PLANNER_PHOTO_DIMENSION / largestSide;
    const targetWidth = Math.max(1, Math.round(sourceWidth * scale));
    const targetHeight = Math.max(1, Math.round(sourceHeight * scale));
    const canvas = document.createElement("canvas");
    canvas.width = targetWidth;
    canvas.height = targetHeight;

    const ctx = canvas.getContext("2d");

    if (!ctx) {
        return {
            dataUrl,
            width: sourceWidth,
            height: sourceHeight
        };
    }

    ctx.drawImage(image, 0, 0, targetWidth, targetHeight);

    return {
        dataUrl: canvas.toDataURL("image/jpeg", PLANNER_PHOTO_EXPORT_QUALITY),
        width: targetWidth,
        height: targetHeight
    };
}

async function normalizePlannerPhotoFile(file, guidanceSeed = null) {
    const normalizedImage = await resizePlannerPhotoDataUrl(file);

    return {
        imageUrl: normalizedImage.dataUrl,
        name: file?.name || "Photo importée",
        note: String(guidanceSeed?.note || "").trim(),
        analysis: "",
        structuredAnalysis: null,
        roomKind: String(guidanceSeed?.roomKind || "").trim(),
        materialBoard: [],
        analyzedMaterialBoard: [],
        width: normalizedImage.width,
        height: normalizedImage.height
    };
}

function normalizeTextureFaceSettings(settings = {}) {
    const perspectivePreset = typeof settings.perspectivePreset === "string" ? settings.perspectivePreset : "auto";

    return {
        perspectivePreset,
        scale: clampNumber(Number(settings.scale) || DEFAULT_TEXTURE_SCALE, 1, 2.4),
        opacity: clampNumber(Number(settings.opacity) || DEFAULT_TEXTURE_OPACITY, 0.18, 0.82),
        offsetX: clampNumber(Number(settings.offsetX) || 0, -0.45, 0.45),
        offsetY: clampNumber(Number(settings.offsetY) || 0, -0.35, 0.35)
    };
}

function resolveTextureFocus(presetId, centroidX, centroidY) {
    const normalizedX = clampNumber(centroidX / PREVIEW_3D_VIEWBOX_WIDTH, 0, 1);
    const normalizedY = clampNumber(centroidY / PREVIEW_3D_VIEWBOX_HEIGHT, 0, 1);

    if (presetId === "left") {
        return { focusX: 0.28, focusY: DEFAULT_TEXTURE_FOCUS_Y };
    }

    if (presetId === "center") {
        return { focusX: 0.5, focusY: DEFAULT_TEXTURE_FOCUS_Y };
    }

    if (presetId === "right") {
        return { focusX: 0.72, focusY: DEFAULT_TEXTURE_FOCUS_Y };
    }

    if (presetId === "top") {
        return { focusX: 0.5, focusY: 0.18 };
    }

    if (presetId === "bottom") {
        return { focusX: 0.5, focusY: 0.56 };
    }

    if (presetId === "hero") {
        return {
            focusX: clampNumber(0.5 + ((normalizedX - 0.5) * -0.2), 0.3, 0.7),
            focusY: 0.28
        };
    }

    return {
        focusX: clampNumber(0.5 + ((normalizedX - 0.5) * -0.6), 0.24, 0.76),
        focusY: clampNumber(0.32 + ((normalizedY - 0.5) * 0.12), 0.2, 0.56)
    };
}

function getDoorHingeSide(door = {}) {
    return door.hingeSide === "right" ? "right" : DEFAULT_DOOR_HINGE_SIDE;
}

function getDoorSwingDirection(door = {}) {
    return door.swingDirection === "outward" ? "outward" : DEFAULT_DOOR_SWING_DIRECTION;
}

function getDoorStyle(door = {}) {
    return DOOR_STYLE_VALUES.has(door.doorStyle) ? door.doorStyle : DEFAULT_DOOR_STYLE;
}

function snapToGrid(value, gridSize = GRID_SIZE) {
    return Math.round(value / gridSize) * gridSize;
}

function clampNumber(value, min, max) {
    return Math.min(max, Math.max(min, value));
}

function formatRoomDimensionInput(roomMeta = {}) {
    const widthFeet = Number(roomMeta.widthFeet);
    const depthFeet = Number(roomMeta.depthFeet);
    const heightFeet = Number(roomMeta.heightFeet);

    if (!(Number.isFinite(widthFeet) && widthFeet > 0) || !(Number.isFinite(depthFeet) && depthFeet > 0)) {
        return "5x8x8";
    }

    return Number.isFinite(heightFeet) && heightFeet > 0
        ? `${widthFeet}x${depthFeet}x${heightFeet}`
        : `${widthFeet}x${depthFeet}`;
}

function rotatePoint3D(point, yaw, pitch) {
    const yawCos = Math.cos(yaw);
    const yawSin = Math.sin(yaw);
    const pitchCos = Math.cos(pitch);
    const pitchSin = Math.sin(pitch);
    const xAfterYaw = (point.x * yawCos) - (point.z * yawSin);
    const zAfterYaw = (point.x * yawSin) + (point.z * yawCos);
    const yAfterPitch = (point.y * pitchCos) - (zAfterYaw * pitchSin);
    const zAfterPitch = (point.y * pitchSin) + (zAfterYaw * pitchCos);

    return {
        x: xAfterYaw,
        y: yAfterPitch,
        z: zAfterPitch
    };
}

function projectPoint3D(point, cameraDistance, viewportScale) {
    const depth = Math.max(1, cameraDistance + point.z);
    const perspective = cameraDistance / depth;

    return {
        x: (PREVIEW_3D_VIEWBOX_WIDTH / 2) + (point.x * viewportScale * perspective),
        y: (PREVIEW_3D_VIEWBOX_HEIGHT / 2) - (point.y * viewportScale * perspective),
        depth: point.z
    };
}

function buildPreviewPolygon(points) {
    return points.map((point) => `${point.x.toFixed(1)},${point.y.toFixed(1)}`).join(" ");
}

function translateProjectedPoint(point, offsetX, offsetY) {
    return {
        ...point,
        x: point.x + offsetX,
        y: point.y + offsetY
    };
}

function getProjectedBounds(pointCollections = []) {
    const flattenedPoints = pointCollections.flatMap((points) => points || []);

    if (flattenedPoints.length === 0) {
        return null;
    }

    return {
        minX: Math.min(...flattenedPoints.map((point) => point.x)),
        maxX: Math.max(...flattenedPoints.map((point) => point.x)),
        minY: Math.min(...flattenedPoints.map((point) => point.y)),
        maxY: Math.max(...flattenedPoints.map((point) => point.y))
    };
}

function getPointBounds(points = []) {
    if (!Array.isArray(points) || points.length === 0) {
        return null;
    }

    return {
        minX: Math.min(...points.map((point) => point.x)),
        maxX: Math.max(...points.map((point) => point.x)),
        minY: Math.min(...points.map((point) => point.y)),
        maxY: Math.max(...points.map((point) => point.y))
    };
}

function normalizeAngleDelta(delta) {
    let nextDelta = delta;

    while (nextDelta <= -Math.PI) {
        nextDelta += Math.PI * 2;
    }

    while (nextDelta > Math.PI) {
        nextDelta -= Math.PI * 2;
    }

    return nextDelta;
}

function normalizeSceneText(value = "") {
    return String(value || "")
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase();
}

function normalizePhotoGuidanceRoomKind(photoGuidance = {}) {
    const directRoomKind = normalizeSceneText(photoGuidance?.roomKind || "");

    if (directRoomKind.includes("bathroom") || directRoomKind.includes("salle de bain")) {
        return "bathroom";
    }

    if (directRoomKind.includes("kitchen") || directRoomKind.includes("cuisine") || directRoomKind.includes("kitchenette") || directRoomKind.includes("cuisinette")) {
        return "kitchen";
    }

    const guidanceEntries = [
        ...(Array.isArray(photoGuidance?.materialBoard) ? photoGuidance.materialBoard : []),
        ...(Array.isArray(photoGuidance?.analyzedMaterialBoard) ? photoGuidance.analyzedMaterialBoard : [])
    ];
    const guidanceLabels = guidanceEntries
        .map((entry) => normalizeSceneText(entry?.categoryName || entry?.label || ""))
        .filter(Boolean);

    if (guidanceLabels.some((label) => /meuble lavabo|lavabo|douche|bain|toilettes|toilet/.test(label))) {
        return "bathroom";
    }

    return "kitchen";
}

function hasPhotoGuidanceCategory(photoGuidance = {}, categoryLabels = []) {
    const normalizedTargets = categoryLabels.map((label) => normalizeSceneText(label)).filter(Boolean);

    if (normalizedTargets.length === 0) {
        return false;
    }

    const entries = [
        ...(Array.isArray(photoGuidance?.materialBoard) ? photoGuidance.materialBoard : []),
        ...(Array.isArray(photoGuidance?.analyzedMaterialBoard) ? photoGuidance.analyzedMaterialBoard : [])
    ];

    return entries.some((entry) => {
        const normalizedLabel = normalizeSceneText(entry?.categoryName || entry?.label || "");
        return normalizedTargets.includes(normalizedLabel);
    });
}

function buildPhotoGuidanceSceneDescriptor(photoGuidance = {}) {
    const roomKind = normalizePhotoGuidanceRoomKind(photoGuidance);
    const combinedText = normalizeSceneText(`${photoGuidance?.analysis || ""} ${photoGuidance?.note || ""}`);
    const hasCategory = (labels) => hasPhotoGuidanceCategory(photoGuidance, labels);
    const hasKeyword = (expression) => expression.test(combinedText);
    const hasCabinets = hasCategory(["Armoires"]) || hasKeyword(/armoire|cabinet|cabinetry/);
    const hasCountertops = hasCategory(["Comptoirs", "Comptoir lavabo"]) || hasKeyword(/comptoir|countertop|plan de travail|vanity top/);
    const hasSink = hasCategory(["Évier", "Lavabo"]) || hasKeyword(/evier|sink|lavabo|vanity sink|vasque/);
    const hasFaucet = hasCategory(["Robinetterie"]) || hasKeyword(/robinet|faucet|fixture|mitigeur/);
    const hasBacksplash = hasCategory(["Dosseret", "Tuiles murales", "Murs"]) || hasKeyword(/dosseret|backsplash|wall tile|tuile murale/);
    const hasIsland = hasKeyword(/\bilot\b|\bisland\b/);
    const hasTable = hasKeyword(/\btable\b|dining|manger|stool|tabouret|chair|chaise/);
    const hasShower = hasCategory(["Douche"]) || hasKeyword(/douche|shower/);
    const hasBath = hasCategory(["Bain"]) || hasKeyword(/bain|baignoire|bath|tub/);
    const hasToilet = hasCategory(["Toilettes"]) || hasKeyword(/toilettes|toilet|wc/);

    return {
        roomKind,
        hasBaseCabinets: roomKind === "kitchen" && (hasCabinets || hasCountertops),
        hasUpperCabinets: roomKind === "kitchen" && (hasCabinets || hasBacksplash),
        hasCountertops,
        hasBacksplash,
        hasSink,
        hasFaucet,
        hasIsland,
        hasTable: hasTable && !hasIsland,
        hasVanity: roomKind === "bathroom" && (hasCategory(["Meuble lavabo", "Comptoir lavabo", "Lavabo"]) || hasKeyword(/vanity|meuble lavabo/)),
        hasShower,
        hasBath,
        hasToilet
    };
}

function addPoint3D(point, vector) {
    return {
        x: point.x + (vector.x || 0),
        y: point.y + (vector.y || 0),
        z: point.z + (vector.z || 0)
    };
}

function scaleVector3D(vector, amount) {
    return {
        x: (vector.x || 0) * amount,
        y: (vector.y || 0) * amount,
        z: (vector.z || 0) * amount
    };
}

function normalizeVector3D(vector) {
    const length = Math.hypot(vector.x || 0, vector.y || 0, vector.z || 0);

    if (length < 0.0001) {
        return null;
    }

    return {
        x: (vector.x || 0) / length,
        y: (vector.y || 0) / length,
        z: (vector.z || 0) / length
    };
}

function getWallAxes(face) {
    if (!face?.floorStart || !face?.floorEnd) {
        return null;
    }

    const tangent = normalizeVector3D({
        x: face.floorEnd.x - face.floorStart.x,
        y: 0,
        z: face.floorEnd.z - face.floorStart.z
    });

    if (!tangent) {
        return null;
    }

    const midpoint = {
        x: (face.floorStart.x + face.floorEnd.x) / 2,
        z: (face.floorStart.z + face.floorEnd.z) / 2
    };
    const normalA = normalizeVector3D({ x: -tangent.z, y: 0, z: tangent.x });
    const normalB = normalA ? { x: -normalA.x, y: 0, z: -normalA.z } : null;

    if (!normalA || !normalB) {
        return null;
    }

    const inwardNormal = ((midpoint.x + (normalA.x * 0.8)) ** 2) + ((midpoint.z + (normalA.z * 0.8)) ** 2)
        <= ((midpoint.x + (normalB.x * 0.8)) ** 2) + ((midpoint.z + (normalB.z * 0.8)) ** 2)
        ? normalA
        : normalB;

    return {
        tangent,
        inwardNormal
    };
}

function buildWallOpeningCoverage(plan, orderedSegments) {
    const coverage = orderedSegments.map(() => 0);

    [...(plan?.doors || []), ...(plan?.windows || [])].forEach((opening) => {
        orderedSegments.forEach((segment, index) => {
            const startDistance = distanceToSegment({ x: opening.x1, y: opening.y1 }, segment);
            const endDistance = distanceToSegment({ x: opening.x2, y: opening.y2 }, segment);

            if (startDistance > 4 || endDistance > 4) {
                return;
            }

            const startRatio = clampNumber(getProjectionRatioOnSegment({ x: opening.x1, y: opening.y1 }, segment), 0, 1);
            const endRatio = clampNumber(getProjectionRatioOnSegment({ x: opening.x2, y: opening.y2 }, segment), 0, 1);
            coverage[index] += Math.abs(endRatio - startRatio);
        });
    });

    return coverage.map((value) => clampNumber(value, 0, 1));
}

function getWallSemanticRoleId(plan, orderedSegment) {
    const matchingWall = (plan?.walls || []).find((wall) => (
        (wall.x1 === orderedSegment.x1 && wall.y1 === orderedSegment.y1 && wall.x2 === orderedSegment.x2 && wall.y2 === orderedSegment.y2)
        || (wall.x1 === orderedSegment.x2 && wall.y1 === orderedSegment.y2 && wall.x2 === orderedSegment.x1 && wall.y2 === orderedSegment.y1)
    ));

    if (!matchingWall) {
        return "";
    }

    return String(plan?.elementSemantics?.[getPlannerElementKey("wall", matchingWall.id)]?.roleId || "");
}

function buildWallCandidates(plan, wallFacesByIndex, orderedSegments) {
    const openingCoverage = buildWallOpeningCoverage(plan, orderedSegments);

    return wallFacesByIndex.map((face, index) => {
        const wallLengthFeet = Math.hypot(face.floorEnd.x - face.floorStart.x, face.floorEnd.z - face.floorStart.z);
        const roleId = getWallSemanticRoleId(plan, orderedSegments[index] || {});
        let score = wallLengthFeet * 10;

        if (roleId === "primary-wall" || roleId === "feature-wall" || roleId === "backsplash") {
            score += 18;
        }

        if (roleId === "circulation") {
            score -= 14;
        }

        score -= openingCoverage[index] * 24;

        return {
            index,
            face,
            roleId,
            openingCoverage: openingCoverage[index],
            lengthFeet: wallLengthFeet,
            score
        };
    }).sort((candidateA, candidateB) => candidateB.score - candidateA.score);
}

function resolveWallPlacement(candidate, lengthFeet, align = "center", insetFeet = 0.65) {
    if (!candidate?.lengthFeet || candidate.lengthFeet < 1.2) {
        return null;
    }

    const safeInsetFeet = clampNumber(insetFeet, 0.2, Math.max(0.2, candidate.lengthFeet * 0.2));
    const maxLengthFeet = Math.max(1.1, candidate.lengthFeet - (safeInsetFeet * 2));
    const safeLengthFeet = clampNumber(lengthFeet, 1, maxLengthFeet);
    const ratioLength = clampNumber(safeLengthFeet / candidate.lengthFeet, 0.12, 0.96);
    const insetRatio = clampNumber(safeInsetFeet / candidate.lengthFeet, 0.02, 0.24);
    let startRatio = insetRatio;

    if (align === "end") {
        startRatio = 1 - insetRatio - ratioLength;
    } else if (align === "center") {
        startRatio = (1 - ratioLength) / 2;
    }

    startRatio = clampNumber(startRatio, insetRatio, 1 - insetRatio - ratioLength);

    return {
        startRatio,
        endRatio: clampNumber(startRatio + ratioLength, 0.04, 0.98),
        lengthFeet: safeLengthFeet
    };
}

function buildPrismFaces({ key, kind, tone = "base", backStart, backEnd, depthFeet, baseY, heightFeet, axes }) {
    if (!backStart || !backEnd || !axes?.inwardNormal) {
        return [];
    }

    const frontOffset = scaleVector3D(axes.inwardNormal, depthFeet);
    const backStartBottom = { ...backStart, y: baseY };
    const backEndBottom = { ...backEnd, y: baseY };
    const backStartTop = { ...backStart, y: baseY + heightFeet };
    const backEndTop = { ...backEnd, y: baseY + heightFeet };
    const frontStartBottom = addPoint3D(backStartBottom, frontOffset);
    const frontEndBottom = addPoint3D(backEndBottom, frontOffset);
    const frontStartTop = addPoint3D(backStartTop, frontOffset);
    const frontEndTop = addPoint3D(backEndTop, frontOffset);

    return [
        { key: `${key}-front`, kind, tone: tone === "accent" ? "accent" : "base", points: [frontStartBottom, frontEndBottom, frontEndTop, frontStartTop] },
        { key: `${key}-top`, kind, tone: "highlight", points: [backStartTop, backEndTop, frontEndTop, frontStartTop] },
        { key: `${key}-left`, kind, tone: "shadow", points: [backStartBottom, frontStartBottom, frontStartTop, backStartTop] },
        { key: `${key}-right`, kind, tone: "shadow", points: [backEndBottom, frontEndBottom, frontEndTop, backEndTop] }
    ];
}

function buildWallPrismFaces(candidate, options) {
    const placement = resolveWallPlacement(candidate, options.lengthFeet, options.align, options.insetFeet);
    const axes = getWallAxes(candidate?.face);

    if (!placement || !axes) {
        return [];
    }

    const backStart = lerpPoint3D(candidate.face.floorStart, candidate.face.floorEnd, placement.startRatio);
    const backEnd = lerpPoint3D(candidate.face.floorStart, candidate.face.floorEnd, placement.endRatio);

    return buildPrismFaces({
        key: options.key,
        kind: options.kind,
        tone: options.tone,
        backStart,
        backEnd,
        depthFeet: options.depthFeet,
        baseY: options.baseY,
        heightFeet: options.heightFeet,
        axes
    });
}

function buildFreePrismFaces({ key, kind, tone = "base", center, widthFeet, depthFeet, heightFeet, baseY = 0, yaw = 0 }) {
    const tangent = { x: Math.cos(yaw), y: 0, z: Math.sin(yaw) };
    const normal = { x: -Math.sin(yaw), y: 0, z: Math.cos(yaw) };
    const halfWidth = widthFeet / 2;
    const halfDepth = depthFeet / 2;
    const backLeft = addPoint3D(addPoint3D(center, scaleVector3D(tangent, -halfWidth)), scaleVector3D(normal, -halfDepth));
    const backRight = addPoint3D(addPoint3D(center, scaleVector3D(tangent, halfWidth)), scaleVector3D(normal, -halfDepth));

    return buildPrismFaces({
        key,
        kind,
        tone,
        backStart: backLeft,
        backEnd: backRight,
        depthFeet,
        baseY,
        heightFeet,
        axes: { inwardNormal: normal }
    });
}

function buildPlannerSceneFaces(plan, wallFacesByIndex, orderedSegments, photoGuidance = null) {
    if (!photoGuidance?.imageUrl) {
        return [];
    }

    const scene = buildPhotoGuidanceSceneDescriptor(photoGuidance);
    const wallCandidates = buildWallCandidates(plan, wallFacesByIndex, orderedSegments);
    const primaryWall = wallCandidates[0] || null;
    const secondaryWall = wallCandidates.find((candidate) => candidate.index !== primaryWall?.index) || primaryWall;

    if (!primaryWall?.face) {
        return [];
    }

    const primaryAxes = getWallAxes(primaryWall.face);
    const primaryYaw = primaryAxes ? Math.atan2(primaryAxes.tangent.z, primaryAxes.tangent.x) : 0;
    const primaryMidpoint = lerpPoint3D(primaryWall.face.floorStart, primaryWall.face.floorEnd, 0.5);
    const interiorOffset = primaryAxes ? scaleVector3D(primaryAxes.inwardNormal, 3.1) : { x: 0, y: 0, z: 0 };
    const centerFeaturePoint = addPoint3D(primaryMidpoint, interiorOffset);
    const sceneFaces = [];

    if (scene.roomKind === "kitchen") {
        if (scene.hasBaseCabinets) {
            const baseRunLength = clampNumber(primaryWall.lengthFeet - 1.8, 4.2, 10.2);
            sceneFaces.push(...buildWallPrismFaces(primaryWall, {
                key: "kitchen-base-cabinets",
                kind: "cabinet",
                lengthFeet: baseRunLength,
                depthFeet: 2,
                heightFeet: 2.85,
                baseY: 0,
                align: "center",
                insetFeet: 0.9
            }));

            if (scene.hasCountertops) {
                sceneFaces.push(...buildWallPrismFaces(primaryWall, {
                    key: "kitchen-countertop",
                    kind: "countertop",
                    tone: "accent",
                    lengthFeet: baseRunLength,
                    depthFeet: 2.08,
                    heightFeet: 0.16,
                    baseY: 2.85,
                    align: "center",
                    insetFeet: 0.9
                }));
            }

            if (scene.hasBacksplash) {
                sceneFaces.push(...buildWallPrismFaces(primaryWall, {
                    key: "kitchen-backsplash",
                    kind: "backsplash",
                    lengthFeet: Math.max(3.2, baseRunLength - 0.4),
                    depthFeet: 0.08,
                    heightFeet: 1.85,
                    baseY: 3.01,
                    align: "center",
                    insetFeet: 1
                }));
            }

            if (scene.hasUpperCabinets) {
                sceneFaces.push(...buildWallPrismFaces(primaryWall, {
                    key: "kitchen-upper-cabinets",
                    kind: "cabinet-upper",
                    lengthFeet: Math.max(3, baseRunLength - 0.4),
                    depthFeet: 1.08,
                    heightFeet: 2.45,
                    baseY: 4.55,
                    align: "center",
                    insetFeet: 1.05
                }));
            }
        }

        if (scene.hasSink) {
            sceneFaces.push(...buildWallPrismFaces(primaryWall, {
                key: "kitchen-sink",
                kind: "sink",
                lengthFeet: 2.2,
                depthFeet: 1.5,
                heightFeet: 0.24,
                baseY: 2.92,
                align: "center",
                insetFeet: Math.max(1.5, primaryWall.lengthFeet * 0.24)
            }));
        }

        if (scene.hasFaucet) {
            sceneFaces.push(...buildWallPrismFaces(primaryWall, {
                key: "kitchen-faucet",
                kind: "metal",
                lengthFeet: 0.36,
                depthFeet: 0.24,
                heightFeet: 0.88,
                baseY: 3.01,
                align: "center",
                insetFeet: Math.max(1.6, primaryWall.lengthFeet * 0.24)
            }));
        }

        if (scene.hasIsland) {
            sceneFaces.push(...buildFreePrismFaces({
                key: "kitchen-island-base",
                kind: "island",
                center: centerFeaturePoint,
                widthFeet: clampNumber(primaryWall.lengthFeet * 0.36, 3.4, 5.8),
                depthFeet: 2.55,
                heightFeet: 2.92,
                yaw: primaryYaw
            }));
            sceneFaces.push(...buildFreePrismFaces({
                key: "kitchen-island-top",
                kind: "countertop",
                tone: "accent",
                center: centerFeaturePoint,
                widthFeet: clampNumber(primaryWall.lengthFeet * 0.4, 3.8, 6.2),
                depthFeet: 2.7,
                heightFeet: 0.16,
                baseY: 2.92,
                yaw: primaryYaw
            }));
        } else if (scene.hasTable) {
            const tableCenter = addPoint3D(centerFeaturePoint, primaryAxes ? scaleVector3D(primaryAxes.inwardNormal, 1.2) : { x: 0, y: 0, z: 0 });
            sceneFaces.push(...buildFreePrismFaces({
                key: "kitchen-table-top",
                kind: "table",
                center: tableCenter,
                widthFeet: 4.1,
                depthFeet: 2.45,
                heightFeet: 0.14,
                baseY: 2.46,
                yaw: primaryYaw + (Math.PI / 2)
            }));
        }
    } else {
        if (scene.hasVanity) {
            const vanityLength = clampNumber(primaryWall.lengthFeet - 2.2, 2.8, 6.2);
            sceneFaces.push(...buildWallPrismFaces(primaryWall, {
                key: "bathroom-vanity-base",
                kind: "vanity",
                lengthFeet: vanityLength,
                depthFeet: 1.9,
                heightFeet: 2.78,
                baseY: 0,
                align: "center",
                insetFeet: 0.9
            }));
            sceneFaces.push(...buildWallPrismFaces(primaryWall, {
                key: "bathroom-vanity-top",
                kind: "countertop",
                tone: "accent",
                lengthFeet: vanityLength,
                depthFeet: 1.96,
                heightFeet: 0.16,
                baseY: 2.78,
                align: "center",
                insetFeet: 0.9
            }));
            sceneFaces.push(...buildWallPrismFaces(primaryWall, {
                key: "bathroom-mirror",
                kind: "mirror",
                lengthFeet: Math.max(2.1, vanityLength - 0.4),
                depthFeet: 0.05,
                heightFeet: 2.4,
                baseY: 3.3,
                align: "center",
                insetFeet: 1.05
            }));
        }

        if (scene.hasSink) {
            sceneFaces.push(...buildWallPrismFaces(primaryWall, {
                key: "bathroom-sink",
                kind: "sink",
                lengthFeet: 1.8,
                depthFeet: 1.18,
                heightFeet: 0.24,
                baseY: 2.85,
                align: "center",
                insetFeet: Math.max(1.1, primaryWall.lengthFeet * 0.25)
            }));
        }

        if (scene.hasFaucet) {
            sceneFaces.push(...buildWallPrismFaces(primaryWall, {
                key: "bathroom-faucet",
                kind: "metal",
                lengthFeet: 0.26,
                depthFeet: 0.2,
                heightFeet: 0.72,
                baseY: 2.92,
                align: "center",
                insetFeet: Math.max(1.1, primaryWall.lengthFeet * 0.25)
            }));
        }

        if (scene.hasShower && secondaryWall?.face) {
            sceneFaces.push(...buildWallPrismFaces(secondaryWall, {
                key: "bathroom-shower",
                kind: "glass",
                lengthFeet: clampNumber(secondaryWall.lengthFeet * 0.34, 2.8, 4.2),
                depthFeet: 3.1,
                heightFeet: 7,
                baseY: 0,
                align: "end",
                insetFeet: 0.45
            }));
        }

        if (scene.hasBath && secondaryWall?.face) {
            sceneFaces.push(...buildWallPrismFaces(secondaryWall, {
                key: "bathroom-tub",
                kind: "bath",
                lengthFeet: clampNumber(secondaryWall.lengthFeet * 0.5, 4.2, 5.8),
                depthFeet: 2.55,
                heightFeet: 2.18,
                baseY: 0,
                align: "start",
                insetFeet: 0.55
            }));
        }

        if (scene.hasToilet && secondaryWall?.face) {
            sceneFaces.push(...buildWallPrismFaces(secondaryWall, {
                key: "bathroom-toilet",
                kind: "toilet",
                lengthFeet: 1.45,
                depthFeet: 2.18,
                heightFeet: 2.28,
                baseY: 0,
                align: scene.hasShower ? "center" : "end",
                insetFeet: 0.7
            }));
        }
    }

    return sceneFaces;
}

function lerpPoint3D(pointA, pointB, ratio) {
    return {
        x: pointA.x + ((pointB.x - pointA.x) * ratio),
        y: pointA.y + ((pointB.y - pointA.y) * ratio),
        z: pointA.z + ((pointB.z - pointA.z) * ratio)
    };
}

/**
 * Test if a point is inside a polygon (ray-casting). Works for non-convex shapes.
 */
function isPointInPolygon(point, polygon) {
    if (!Array.isArray(polygon) || polygon.length < 3) return false;
    let inside = false;
    for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i, i += 1) {
        const xi = polygon[i].x, yi = polygon[i].y;
        const xj = polygon[j].x, yj = polygon[j].y;
        const intersect = ((yi > point.y) !== (yj > point.y))
            && (point.x < (xj - xi) * (point.y - yi) / ((yj - yi) || 1e-12) + xi);
        if (intersect) inside = !inside;
    }
    return inside;
}

/**
 * Find a point guaranteed to lie INSIDE the polygon — the mathematical
 * centroid of an L/U/T shape can land outside, which puts room number badges
 * over the wrong room. Uses a coarse grid sweep + refinement to find the
 * point furthest from any edge (a "pole of inaccessibility" approximation).
 */
function getPolygonInteriorAnchor(polygon) {
    if (!Array.isArray(polygon) || polygon.length < 3) return { x: 0, y: 0 };
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    polygon.forEach((p) => {
        if (p.x < minX) minX = p.x;
        if (p.x > maxX) maxX = p.x;
        if (p.y < minY) minY = p.y;
        if (p.y > maxY) maxY = p.y;
    });
    const width = maxX - minX;
    const height = maxY - minY;
    if (width <= 0 || height <= 0) return { x: minX, y: minY };

    const segDistSq = (px, py, ax, ay, bx, by) => {
        const dx = bx - ax, dy = by - ay;
        let t = ((px - ax) * dx + (py - ay) * dy) / ((dx * dx + dy * dy) || 1e-12);
        t = Math.max(0, Math.min(1, t));
        const qx = ax + t * dx, qy = ay + t * dy;
        const ex = px - qx, ey = py - qy;
        return ex * ex + ey * ey;
    };
    const signedDist = (x, y) => {
        let minSq = Infinity;
        for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i, i += 1) {
            const d = segDistSq(x, y, polygon[j].x, polygon[j].y, polygon[i].x, polygon[i].y);
            if (d < minSq) minSq = d;
        }
        const inside = isPointInPolygon({ x, y }, polygon);
        return (inside ? 1 : -1) * Math.sqrt(minSq);
    };

    let best = { x: (minX + maxX) / 2, y: (minY + maxY) / 2, d: -Infinity };
    const sweep = (cx, cy, halfW, halfH, steps) => {
        const stepX = (halfW * 2) / steps;
        const stepY = (halfH * 2) / steps;
        for (let ix = 0; ix <= steps; ix += 1) {
            for (let iy = 0; iy <= steps; iy += 1) {
                const x = cx - halfW + ix * stepX;
                const y = cy - halfH + iy * stepY;
                const d = signedDist(x, y);
                if (d > best.d) best = { x, y, d };
            }
        }
    };
    sweep((minX + maxX) / 2, (minY + maxY) / 2, width / 2, height / 2, 20);
    let refineRange = Math.max(width, height) / 20;
    for (let pass = 0; pass < 3; pass += 1) {
        sweep(best.x, best.y, refineRange, refineRange, 10);
        refineRange /= 4;
    }
    return { x: best.x, y: best.y };
}

function buildPolygonCentroid(points = []) {
    if (!Array.isArray(points) || points.length === 0) {
        return { x: 0, y: 0 };
    }

    let signedArea = 0;
    let centroidX = 0;
    let centroidY = 0;

    for (let index = 0; index < points.length; index += 1) {
        const point = points[index];
        const nextPoint = points[(index + 1) % points.length];
        const cross = (point.x * nextPoint.y) - (nextPoint.x * point.y);

        signedArea += cross;
        centroidX += (point.x + nextPoint.x) * cross;
        centroidY += (point.y + nextPoint.y) * cross;
    }

    if (Math.abs(signedArea) < 0.0001) {
        const total = points.reduce((accumulator, point) => ({ x: accumulator.x + point.x, y: accumulator.y + point.y }), { x: 0, y: 0 });
        return {
            x: total.x / points.length,
            y: total.y / points.length
        };
    }

    return {
        x: centroidX / (3 * signedArea),
        y: centroidY / (3 * signedArea)
    };
}

function buildDoorSwingGeometry(door, footprint = []) {
    if (!door) {
        return null;
    }

    const deltaX = door.x2 - door.x1;
    const deltaY = door.y2 - door.y1;
    const doorLength = Math.hypot(deltaX, deltaY);

    if (doorLength < 1) {
        return null;
    }

    const unit = {
        x: deltaX / doorLength,
        y: deltaY / doorLength
    };
    const midpoint = {
        x: (door.x1 + door.x2) / 2,
        y: (door.y1 + door.y2) / 2
    };
    const centroid = footprint.length >= 3 ? buildPolygonCentroid(footprint) : null;
    const normalA = { x: -unit.y, y: unit.x };
    const normalB = { x: unit.y, y: -unit.x };
    const inwardNormal = centroid
        ? (distanceBetweenPoints({ x: midpoint.x + (normalA.x * 24), y: midpoint.y + (normalA.y * 24) }, centroid)
            <= distanceBetweenPoints({ x: midpoint.x + (normalB.x * 24), y: midpoint.y + (normalB.y * 24) }, centroid)
            ? normalA
            : normalB)
        : normalA;
    const swingNormal = getDoorSwingDirection(door) === "outward"
        ? { x: -inwardNormal.x, y: -inwardNormal.y }
        : inwardNormal;
    const hingePoint = getDoorHingeSide(door) === "right"
        ? { x: door.x2, y: door.y2 }
        : { x: door.x1, y: door.y1 };
    const closedVector = getDoorHingeSide(door) === "right"
        ? { x: door.x1 - door.x2, y: door.y1 - door.y2 }
        : { x: door.x2 - door.x1, y: door.y2 - door.y1 };
    const openVector = {
        x: swingNormal.x * doorLength,
        y: swingNormal.y * doorLength
    };
    const openPoint = {
        x: hingePoint.x + openVector.x,
        y: hingePoint.y + openVector.y
    };

    return {
        hingePoint,
        openPoint,
        radius: doorLength,
        closedAngle: Math.atan2(closedVector.y, closedVector.x),
        openAngle: Math.atan2(openVector.y, openVector.x)
    };
}

function getProjectionRatioOnSegment(point, segment) {
    const segmentLengthSquared = ((segment.x2 - segment.x1) ** 2) + ((segment.y2 - segment.y1) ** 2);

    if (segmentLengthSquared === 0) {
        return 0;
    }

    return (((point.x - segment.x1) * (segment.x2 - segment.x1)) + ((point.y - segment.y1) * (segment.y2 - segment.y1))) / segmentLengthSquared;
}

function buildOrbitFromPlannerCamera(camera, plan, fallbackOrbit = DEFAULT_PREVIEW_ORBIT) {
    const footprint = getClosedRoomFootprint(plan);

    if (!camera || footprint.length < 3) {
        return fallbackOrbit;
    }

    const xValues = footprint.map((point) => point.x);
    const yValues = footprint.map((point) => point.y);
    const centerX = (Math.min(...xValues) + Math.max(...xValues)) / 2;
    const centerY = (Math.min(...yValues) + Math.max(...yValues)) / 2;
    const pixelsPerFoot = plan?.scale?.pixelsPerFoot || SCALE;
    const viewVectorX = (camera.lookAtX || camera.x) - camera.x;
    const viewVectorY = (camera.lookAtY || camera.y) - camera.y;
    const radialDistanceFeet = Math.hypot(camera.x - centerX, camera.y - centerY) / pixelsPerFoot;

    return {
        yaw: -Math.atan2(viewVectorX || (centerX - camera.x), viewVectorY || (centerY - camera.y)),
        pitch: clampNumber(0.3 + (radialDistanceFeet * 0.026), -0.16, 0.84),
        zoom: clampNumber(1.38 - (radialDistanceFeet * 0.042), 0.78, 1.55)
    };
}

function buildPlanner3DPreview(plan, orbit, textureSettingsByFace = {}, photoGuidance = null) {
    const footprint = getClosedRoomFootprint(plan);

    if (footprint.length < 3) {
        return null;
    }

    const pixelsPerFoot = plan?.scale?.pixelsPerFoot || SCALE;
    const heightFeet = getPlannerRoomHeightFeet(plan, 8);
    const xValues = footprint.map((point) => point.x);
    const yValues = footprint.map((point) => point.y);
    const centerX = (Math.min(...xValues) + Math.max(...xValues)) / 2;
    const centerY = (Math.min(...yValues) + Math.max(...yValues)) / 2;
    const widthFeet = (Math.max(...xValues) - Math.min(...xValues)) / pixelsPerFoot;
    const depthFeet = (Math.max(...yValues) - Math.min(...yValues)) / pixelsPerFoot;
    const maxSpanFeet = Math.max(widthFeet, depthFeet, heightFeet, 1);
    const viewportScale = clampNumber((290 / maxSpanFeet) * (orbit.zoom || 1), 14, 90);
    const cameraDistance = Math.max(18, maxSpanFeet * 4.2);
    const orderedSegments = footprint.map((point, index) => ({
        x1: point.x,
        y1: point.y,
        x2: footprint[(index + 1) % footprint.length].x,
        y2: footprint[(index + 1) % footprint.length].y
    }));
    const floorPoints3D = footprint.map((point) => ({
        x: (point.x - centerX) / pixelsPerFoot,
        y: 0,
        z: (centerY - point.y) / pixelsPerFoot
    }));
    const ceilingPoints3D = floorPoints3D.map((point) => ({
        x: point.x,
        y: heightFeet,
        z: point.z
    }));
    const projectedFloor = floorPoints3D.map((point) => projectPoint3D(rotatePoint3D(point, orbit.yaw, orbit.pitch), cameraDistance, viewportScale));
    const projectedCeiling = ceilingPoints3D.map((point) => projectPoint3D(rotatePoint3D(point, orbit.yaw, orbit.pitch), cameraDistance, viewportScale));
    const wallFacesByIndex = floorPoints3D.map((startPoint, index) => {
        const nextIndex = (index + 1) % floorPoints3D.length;
        const endPoint = floorPoints3D[nextIndex];
        const startProjected = projectPoint3D(rotatePoint3D(startPoint, orbit.yaw, orbit.pitch), cameraDistance, viewportScale);
        const endProjected = projectPoint3D(rotatePoint3D(endPoint, orbit.yaw, orbit.pitch), cameraDistance, viewportScale);
        const topEndProjected = projectPoint3D(rotatePoint3D(ceilingPoints3D[nextIndex], orbit.yaw, orbit.pitch), cameraDistance, viewportScale);
        const topStartProjected = projectPoint3D(rotatePoint3D(ceilingPoints3D[index], orbit.yaw, orbit.pitch), cameraDistance, viewportScale);

        return {
            key: `wall-face-${index}`,
            index,
            depth: (startProjected.depth + endProjected.depth + topEndProjected.depth + topStartProjected.depth) / 4,
            floorStart: startPoint,
            floorEnd: endPoint,
            ceilingStart: ceilingPoints3D[index],
            ceilingEnd: ceilingPoints3D[nextIndex],
            projectedPoints: [startProjected, endProjected, topEndProjected, topStartProjected]
        };
    });
    const wallFaces = [...wallFacesByIndex].sort((faceA, faceB) => faceB.depth - faceA.depth);

    const wallOpenings = [...(plan.doors || []).map((opening) => ({ ...opening, previewType: "door" })), ...(plan.windows || []).map((opening) => ({ ...opening, previewType: "window" }))]
        .flatMap((opening) => orderedSegments.flatMap((segment, wallIndex) => {
            const startDistance = distanceToSegment({ x: opening.x1, y: opening.y1 }, segment);
            const endDistance = distanceToSegment({ x: opening.x2, y: opening.y2 }, segment);

            if (startDistance > 4 || endDistance > 4) {
                return [];
            }

            const matchingFace = wallFaces.find((face) => face.index === wallIndex);

            if (!matchingFace) {
                return [];
            }

            const startRatio = clampNumber(getProjectionRatioOnSegment({ x: opening.x1, y: opening.y1 }, segment), 0, 1);
            const endRatio = clampNumber(getProjectionRatioOnSegment({ x: opening.x2, y: opening.y2 }, segment), 0, 1);
            const ratioMin = Math.min(startRatio, endRatio);
            const ratioMax = Math.max(startRatio, endRatio);
            const openingBottomFeet = opening.previewType === "door" ? 0 : Math.min(3, Math.max(heightFeet - 4, 2.4));
            const openingTopFeet = opening.previewType === "door"
                ? Math.min(heightFeet - 0.2, 7)
                : Math.min(heightFeet - 0.6, openingBottomFeet + 3.1);
            const baseStart = lerpPoint3D(matchingFace.floorStart, matchingFace.floorEnd, ratioMin);
            const baseEnd = lerpPoint3D(matchingFace.floorStart, matchingFace.floorEnd, ratioMax);
            const topEnd = { ...baseEnd, y: openingTopFeet };
            const topStart = { ...baseStart, y: openingTopFeet };
            const projectedPoints = [baseStart, baseEnd, topEnd, topStart].map((point) => (
                projectPoint3D(rotatePoint3D(point, orbit.yaw, orbit.pitch), cameraDistance, viewportScale)
            ));

            return [{
                key: `${opening.previewType}-${opening.id}`,
                type: opening.previewType,
                depth: matchingFace.depth + 0.01,
                projectedPoints
            }];
        }))
        .sort((openingA, openingB) => openingB.depth - openingA.depth);

    const doorLeaves = (plan.doors || [])
        .flatMap((door) => orderedSegments.flatMap((segment, wallIndex) => {
            const startDistance = distanceToSegment({ x: door.x1, y: door.y1 }, segment);
            const endDistance = distanceToSegment({ x: door.x2, y: door.y2 }, segment);

            if (startDistance > 4 || endDistance > 4) {
                return [];
            }

            // Les portes accordéon / coulissantes / galandage n'ont pas
            // de vantail battant à projeter en 3D — on garde l'ouverture
            // creusée dans le mur sans dessiner d'angle de débattement.
            if (getDoorStyle(door) !== "swing") {
                return [];
            }

            const matchingFace = wallFaces.find((face) => face.index === wallIndex);

            if (!matchingFace) {
                return [];
            }

            const startRatio = clampNumber(getProjectionRatioOnSegment({ x: door.x1, y: door.y1 }, segment), 0, 1);
            const endRatio = clampNumber(getProjectionRatioOnSegment({ x: door.x2, y: door.y2 }, segment), 0, 1);
            const ratioMin = Math.min(startRatio, endRatio);
            const ratioMax = Math.max(startRatio, endRatio);
            const doorTopFeet = Math.min(heightFeet - 0.2, 7);
            const baseStart = lerpPoint3D(matchingFace.floorStart, matchingFace.floorEnd, ratioMin);
            const baseEnd = lerpPoint3D(matchingFace.floorStart, matchingFace.floorEnd, ratioMax);
            const hingeBase = getDoorHingeSide(door) === "right" ? baseEnd : baseStart;
            const hingeTop = { ...hingeBase, y: doorTopFeet };
            const tangent = {
                x: baseEnd.x - baseStart.x,
                z: baseEnd.z - baseStart.z
            };
            const tangentLength = Math.hypot(tangent.x, tangent.z);

            if (tangentLength < 0.001) {
                return [];
            }

            const midpoint = {
                x: (baseStart.x + baseEnd.x) / 2,
                z: (baseStart.z + baseEnd.z) / 2
            };
            const normalA = { x: -tangent.z / tangentLength, z: tangent.x / tangentLength };
            const normalB = { x: tangent.z / tangentLength, z: -tangent.x / tangentLength };
            const inwardNormal = ((midpoint.x + (normalA.x * 0.6)) ** 2) + ((midpoint.z + (normalA.z * 0.6)) ** 2)
                <= ((midpoint.x + (normalB.x * 0.6)) ** 2) + ((midpoint.z + (normalB.z * 0.6)) ** 2)
                ? normalA
                : normalB;
            const swingNormal = getDoorSwingDirection(door) === "outward"
                ? { x: -inwardNormal.x, z: -inwardNormal.z }
                : inwardNormal;
            const doorWidth = Math.hypot(baseEnd.x - baseStart.x, baseEnd.z - baseStart.z);
            const leafEndBase = {
                x: hingeBase.x + (swingNormal.x * doorWidth),
                y: 0,
                z: hingeBase.z + (swingNormal.z * doorWidth)
            };
            const leafEndTop = {
                ...leafEndBase,
                y: doorTopFeet
            };
            const projectedPoints = [hingeBase, leafEndBase, leafEndTop, hingeTop].map((point) => (
                projectPoint3D(rotatePoint3D(point, orbit.yaw, orbit.pitch), cameraDistance, viewportScale)
            ));

            return [{
                key: `door-leaf-${door.id}`,
                depth: matchingFace.depth + 0.02,
                projectedPoints
            }];
        }))
        .sort((doorA, doorB) => doorB.depth - doorA.depth);

    const previewCameras = (plan.cameras || []).map((camera) => {
        const cameraPoint = {
            x: ((camera.x || 0) - centerX) / pixelsPerFoot,
            y: 1.6,
            z: (centerY - (camera.y || 0)) / pixelsPerFoot
        };
        const marker = projectPoint3D(rotatePoint3D(cameraPoint, orbit.yaw, orbit.pitch), cameraDistance, viewportScale);

        return {
            id: camera.id,
            label: camera.label,
            x: marker.x,
            y: marker.y,
            depth: marker.depth
        };
    }).sort((cameraA, cameraB) => cameraB.depth - cameraA.depth);
    const plannerSceneFaces = buildPlannerSceneFaces(plan, wallFacesByIndex, orderedSegments, photoGuidance)
        .map((sceneFace) => {
            const projectedPoints = sceneFace.points.map((point) => (
                projectPoint3D(rotatePoint3D(point, orbit.yaw, orbit.pitch), cameraDistance, viewportScale)
            ));

            return {
                ...sceneFace,
                depth: projectedPoints.reduce((total, point) => total + point.depth, 0) / Math.max(projectedPoints.length, 1),
                projectedPoints
            };
        })
        .sort((faceA, faceB) => faceB.depth - faceA.depth);

    const projectedBounds = getProjectedBounds([
        projectedFloor,
        projectedCeiling,
        ...wallFaces.map((face) => face.projectedPoints),
        ...wallOpenings.map((opening) => opening.projectedPoints),
        ...doorLeaves.map((doorLeaf) => doorLeaf.projectedPoints),
        ...plannerSceneFaces.map((sceneFace) => sceneFace.projectedPoints),
        previewCameras.map((camera) => ([camera]))
    ]);
    const offsetX = projectedBounds
        ? ((PREVIEW_3D_VIEWBOX_WIDTH / 2) - ((projectedBounds.minX + projectedBounds.maxX) / 2))
        : 0;
    const offsetY = projectedBounds
        ? ((PREVIEW_3D_VIEWBOX_HEIGHT / 2) - ((projectedBounds.minY + projectedBounds.maxY) / 2))
        : 0;

    const centeredFloor = projectedFloor.map((point) => translateProjectedPoint(point, offsetX, offsetY));
    const centeredCeiling = projectedCeiling.map((point) => translateProjectedPoint(point, offsetX, offsetY));
    const centeredWallFaces = wallFaces.map((face) => {
        const translatedPoints = face.projectedPoints.map((point) => translateProjectedPoint(point, offsetX, offsetY));
        const faceBounds = getPointBounds(translatedPoints);
        const projectedWidth = faceBounds ? Math.max(faceBounds.maxX - faceBounds.minX, 1) : 1;
        const projectedHeight = faceBounds ? Math.max(faceBounds.maxY - faceBounds.minY, 1) : 1;
        const centroid = buildPolygonCentroid(translatedPoints);
        const faceSettings = normalizeTextureFaceSettings(textureSettingsByFace[face.key] || textureSettingsByFace[String(face.index)] || {});
        const focus = resolveTextureFocus(faceSettings.perspectivePreset, centroid.x, centroid.y);
        const imageWidth = Math.max(projectedWidth * faceSettings.scale, projectedWidth + 24);
        const imageHeight = Math.max(projectedHeight * Math.max(1.16, faceSettings.scale * 0.84), projectedHeight + 18);
        const imageX = faceBounds ? faceBounds.minX - ((imageWidth - projectedWidth) * focus.focusX) + (projectedWidth * faceSettings.offsetX) : 0;
        const imageY = faceBounds ? faceBounds.minY - ((imageHeight - projectedHeight) * focus.focusY) + (projectedHeight * faceSettings.offsetY) : 0;
        const textureOpacity = clampNumber(faceSettings.opacity + Math.min(projectedWidth / 900, 0.08), 0.18, 0.82);

        return {
            ...face,
            points: buildPreviewPolygon(translatedPoints),
            projectedPoints: translatedPoints,
            centroid,
            textureFrame: {
                x: imageX,
                y: imageY,
                width: imageWidth,
                height: imageHeight,
                opacity: textureOpacity,
                focusX: focus.focusX,
                focusY: focus.focusY,
                perspectivePreset: faceSettings.perspectivePreset,
                scale: faceSettings.scale,
                offsetX: faceSettings.offsetX,
                offsetY: faceSettings.offsetY
            }
        };
    });
    const centeredWallOpenings = wallOpenings.map((opening) => ({
        ...opening,
        points: buildPreviewPolygon(opening.projectedPoints.map((point) => translateProjectedPoint(point, offsetX, offsetY)))
    }));
    const centeredDoorLeaves = doorLeaves.map((doorLeaf) => ({
        ...doorLeaf,
        points: buildPreviewPolygon(doorLeaf.projectedPoints.map((point) => translateProjectedPoint(point, offsetX, offsetY)))
    }));
    const centeredSceneFaces = plannerSceneFaces.map((sceneFace) => ({
        ...sceneFace,
        points: buildPreviewPolygon(sceneFace.projectedPoints.map((point) => translateProjectedPoint(point, offsetX, offsetY)))
    }));
    const centeredPreviewCameras = previewCameras.map((camera) => ({
        ...camera,
        x: camera.x + offsetX,
        y: camera.y + offsetY
    }));

    return {
        wallFaces: centeredWallFaces,
        wallOpenings: centeredWallOpenings,
        doorLeaves: centeredDoorLeaves,
        sceneFaces: centeredSceneFaces,
        previewCameras: centeredPreviewCameras,
        floorPoints: buildPreviewPolygon(centeredFloor),
        ceilingPoints: buildPreviewPolygon(centeredCeiling),
        widthFeet,
        depthFeet,
        heightFeet
    };
}

const MANUAL_PLACEMENT_EDITABLE_KINDS = new Set([
    "cabinet",
    "cabinetUpper",
    "countertop",
    "sink",
    "faucet",
    "island",
    "table",
    "vanity",
    "mirror",
    "shower",
    "bath",
    "toilet",
    "fridge",
    "dishwasher",
    "washer",
    "dryer",
    "bench",
    "sofa",
    "shelf",
    "plant",
    "customObject",
    "lightWall",
    "lightRecessed",
    "lightPendant",
    "convector",
    "baseboardHeater",
    "radiator"
]);

function normalizeAngleRadians(value) {
    let nextValue = Number(value) || 0;

    while (nextValue <= -Math.PI) {
        nextValue += Math.PI * 2;
    }

    while (nextValue > Math.PI) {
        nextValue -= Math.PI * 2;
    }

    return nextValue;
}

function getFixtureDisplayLabel(kind, language = "fr") {
    const normalizedKind = String(kind || "").replace(/-\d+$/g, "");
    const labels = {
        cabinet: language === "en" ? "Cabinet" : "Armoire",
        cabinetUpper: language === "en" ? "Upper cabinet" : "Armoire haute",
        countertop: language === "en" ? "Countertop" : "Comptoir",
        sink: language === "en" ? "Kitchen sink" : "Évier",
        faucet: language === "en" ? "Faucet" : "Robinet",
        island: language === "en" ? "Island" : "Îlot",
        table: language === "en" ? "Table" : "Table",
        vanity: language === "en" ? "Vanity" : "Meuble lavabo",
        mirror: language === "en" ? "Mirror" : "Miroir",
        shower: language === "en" ? "Glass / shower" : "Paroi / douche",
        bath: language === "en" ? "Bathtub" : "Bain",
        toilet: language === "en" ? "Toilet" : "Toilette",
        fridge: language === "en" ? "Fridge" : "Frigo",
        dishwasher: language === "en" ? "Dishwasher" : "Lave-vaisselle",
        washer: language === "en" ? "Washer" : "Laveuse",
        dryer: language === "en" ? "Dryer" : "Sécheuse",
        bench: language === "en" ? "Bench" : "Banquette",
        sofa: language === "en" ? "Sofa" : "Canapé",
        shelf: language === "en" ? "Shelf" : "Étagère",
        plant: language === "en" ? "Plant" : "Plante",
        customObject: language === "en" ? "AI object" : "Objet IA",
        lightWall: language === "en" ? "Wall light" : "Applique murale",
        lightRecessed: language === "en" ? "Recessed light" : "Luminaire encastré",
        lightPendant: language === "en" ? "Pendant light" : "Luminaire suspendu",
        convector: language === "en" ? "Convector" : "Convectair",
        baseboardHeater: language === "en" ? "Baseboard heater" : "Plinthe chauffante",
        radiator: language === "en" ? "Radiator" : "Radiateur",
        exhaustFan: language === "en" ? "Exhaust fan" : "Ventilation plafond"
    };

    return labels[normalizedKind] || normalizedKind;
}

function getEditableSceneFixtures(sceneLayout = null, language = "fr") {
    if (!sceneLayout?.fixtures?.length) {
        return [];
    }

    const labelCounts = {};

    return sceneLayout.fixtures
        .filter((fixture) => fixture.isUserAdded || MANUAL_PLACEMENT_EDITABLE_KINDS.has(fixture.kind))
        .map((fixture, index) => {
            const promptDrivenLabel = buildPlannerFixturePromptLabel(fixture.sourcePrompt || fixture.promptLabel);

            if (!promptDrivenLabel) {
                return {
                    ...fixture,
                    label: `${getFixtureDisplayLabel(fixture.kind, language)} ${index + 1}`
                };
            }

            labelCounts[promptDrivenLabel] = (labelCounts[promptDrivenLabel] || 0) + 1;

            return {
                ...fixture,
                label: labelCounts[promptDrivenLabel] > 1 ? `${promptDrivenLabel} ${labelCounts[promptDrivenLabel]}` : promptDrivenLabel
            };
        });
}

function formatPlannerPlacementFeet(value, language = "fr") {
    if (!Number.isFinite(Number(value))) {
        return "--";
    }

    const normalizedValue = Number(value)
        .toFixed(2)
        .replace(/\.00$/, "")
        .replace(/(\.\d)0$/, "$1");

    return language === "en" ? `${normalizedValue} ft` : `${normalizedValue} pi`;
}

function getPlannerPlacementStatusLabel(status = "clear", language = "fr", minimumClearanceFeet = null, comfortClearanceFeet = 1.1) {
    if (status === "collision") {
        return language === "en" ? "Collision" : "Collision";
    }

    if (status === "tight") {
        return language === "en" ? "Tight" : "Serré";
    }

    if (Number.isFinite(minimumClearanceFeet) && minimumClearanceFeet >= comfortClearanceFeet) {
        return language === "en" ? "Comfort" : "Confort";
    }

    return language === "en" ? "Clean" : "Net";
}

function PlannerFixturePlacementEditor({
    sceneLayout,
    fixtures,
    selectedFixtureId,
    onSelectFixture,
    onUpdateFixtureOverride,
    onRotateFixture,
    onClearFixtureOverride,
    onDismiss,
    language
}) {
    const svgRef = useRef(null);
    const dragStateRef = useRef(null);
    const dragRafRef = useRef(null);
    const [isCollapsed, setIsCollapsed] = useState(false);

    if (!sceneLayout?.worldPoints?.length || !fixtures.length) {
        return null;
    }

    const polygonPoints = sceneLayout.worldPoints.map((point) => ({ x: point.x, y: -point.z }));
    const xValues = polygonPoints.map((point) => point.x);
    const yValues = polygonPoints.map((point) => point.y);
    const padding = 0.9;
    const minX = Math.min(...xValues) - padding;
    const maxX = Math.max(...xValues) + padding;
    const minY = Math.min(...yValues) - padding;
    const maxY = Math.max(...yValues) + padding;
    const viewBoxWidth = Math.max(maxX - minX, 1);
    const viewBoxHeight = Math.max(maxY - minY, 1);
    const selectedFixture = fixtures.find((fixture) => fixture.id === selectedFixtureId) || fixtures[0];

    const worldToSvg = (point) => ({ x: point.x, y: -point.z });
    const svgToWorld = (point) => ({ x: point.x, z: -point.y });
    const roomPolygon = polygonPoints.map((point) => `${point.x},${point.y}`).join(" ");

    const readSvgPoint = (event) => {
        const svgNode = svgRef.current;

        if (!svgNode) {
            return null;
        }

        const bounds = svgNode.getBoundingClientRect();

        if (!bounds.width || !bounds.height) {
            return null;
        }

        return {
            x: minX + (((event.clientX - bounds.left) / bounds.width) * viewBoxWidth),
            y: minY + (((event.clientY - bounds.top) / bounds.height) * viewBoxHeight)
        };
    };

    const getFixturePolygon = (fixture) => {
        const halfWidth = fixture.width / 2;
        const halfDepth = fixture.depth / 2;
        const cosine = Math.cos(fixture.yaw || 0);
        const sine = Math.sin(fixture.yaw || 0);
        const corners = [
            { x: -halfWidth, z: -halfDepth },
            { x: halfWidth, z: -halfDepth },
            { x: halfWidth, z: halfDepth },
            { x: -halfWidth, z: halfDepth }
        ];

        return corners.map((corner) => {
            const rotatedX = (corner.x * cosine) - (corner.z * sine);
            const rotatedZ = (corner.x * sine) + (corner.z * cosine);
            const svgPoint = worldToSvg({
                x: fixture.center.x + rotatedX,
                z: fixture.center.z + rotatedZ
            });

            return `${svgPoint.x},${svgPoint.y}`;
        }).join(" ");
    };

    const handleFixturePointerDown = (event, fixture) => {
        event.preventDefault();
        event.stopPropagation();
        onSelectFixture(fixture.id);

        const pointerPoint = readSvgPoint(event);

        if (!pointerPoint) {
            return;
        }

        dragStateRef.current = {
            fixtureId: fixture.id,
            pointerId: event.pointerId,
            startPointer: pointerPoint,
            startCenter: worldToSvg(fixture.center),
            startClientX: event.clientX,
            startClientY: event.clientY,
            isDragging: false
        };
        svgRef.current?.setPointerCapture?.(event.pointerId);
    };

    const handlePointerMove = (event) => {
        const dragState = dragStateRef.current;

        if (!dragState || dragState.pointerId !== event.pointerId) {
            return;
        }

        if (!dragState.isDragging) {
            const dx = event.clientX - dragState.startClientX;
            const dy = event.clientY - dragState.startClientY;

            if (Math.sqrt(dx * dx + dy * dy) < 2) {
                return;
            }

            dragState.isDragging = true;
            svgRef.current?.classList?.add("is-dragging-fixture");
            event.currentTarget?.querySelector?.(`[data-fixture-id="${dragState.fixtureId}"]`)?.classList?.add("is-dragging");
        }

        const pointerPoint = readSvgPoint(event);

        if (!pointerPoint) {
            return;
        }

        /* Store latest position but only dispatch once per animation frame */
        dragState.pendingWorldCenter = svgToWorld({
            x: dragState.startCenter.x + (pointerPoint.x - dragState.startPointer.x),
            y: dragState.startCenter.y + (pointerPoint.y - dragState.startPointer.y)
        });

        if (dragRafRef.current == null) {
            dragRafRef.current = requestAnimationFrame(() => {
                dragRafRef.current = null;
                const currentDragState = dragStateRef.current;

                if (currentDragState?.pendingWorldCenter) {
                    onUpdateFixtureOverride(currentDragState.fixtureId, {
                        x: currentDragState.pendingWorldCenter.x,
                        z: currentDragState.pendingWorldCenter.z,
                        _liveDrag: true
                    });
                    currentDragState.pendingWorldCenter = null;
                }
            });
        }
    };

    const handlePointerUp = (event) => {
        const dragState = dragStateRef.current;

        if (!dragState || dragState.pointerId !== event.pointerId) {
            return;
        }

        /* Cancel any pending rAF so it does not fire after release */
        if (dragRafRef.current != null) {
            cancelAnimationFrame(dragRafRef.current);
            dragRafRef.current = null;
        }

        /* If the user actually dragged, fire a final update without _liveDrag
           so that grid / wall / edge snapping settles the fixture. */
        if (dragState.isDragging) {
            const currentFixture = fixtures.find((f) => f.id === dragState.fixtureId);

            if (currentFixture?.center) {
                onUpdateFixtureOverride(dragState.fixtureId, {
                    x: currentFixture.center.x,
                    z: currentFixture.center.z
                });
            }
        }

        svgRef.current?.classList?.remove("is-dragging-fixture");
        svgRef.current?.querySelector?.(`[data-fixture-id="${dragState.fixtureId}"]`)?.classList?.remove("is-dragging");

        dragStateRef.current = null;
        svgRef.current?.releasePointerCapture?.(event.pointerId);
    };

    return (
        <div className="planner-placement-editor-overlay">
            <div className={isCollapsed ? "planner-placement-editor-card is-collapsed" : "planner-placement-editor-card"}>
                <div className="planner-placement-editor-header">
                    <div className="planner-placement-editor-copy">
                        <strong>{language === "en" ? "Manual placement" : "Placement manuel"}</strong>
                        <p>{isCollapsed
                            ? (language === "en" ? "Panel folded. Reopen it or leave placement mode to inspect the board." : "Panneau replié. Rouvre-le ou quitte le mode placement pour inspecter la planche.")
                            : (language === "en" ? "Drag objects on the top view, then rotate the selected one until the shell matches the imported photo." : "Glisse les objets sur la vue de dessus, puis fais pivoter l'objet sélectionné jusqu'à ce que le volume corresponde à la photo importée.")}</p>
                    </div>
                    <div className="planner-placement-editor-actions">
                        <button
                            className="planner-placement-editor-action"
                            onClick={() => setIsCollapsed((current) => !current)}
                            type="button"
                        >
                            {isCollapsed
                                ? (language === "en" ? "Open panel" : "Ouvrir")
                                : (language === "en" ? "Fold" : "Replier")}
                        </button>
                        <button
                            className="planner-placement-editor-action is-danger"
                            onClick={onDismiss}
                            type="button"
                        >
                            {language === "en" ? "Close" : "Fermer"}
                        </button>
                    </div>
                </div>
                {isCollapsed ? null : (
                    <div className="planner-placement-editor-layout">
                        <div className="planner-placement-canvas-shell">
                            <svg
                                className="planner-placement-canvas"
                                onPointerLeave={handlePointerUp}
                                onPointerMove={handlePointerMove}
                                onPointerUp={handlePointerUp}
                                ref={svgRef}
                                viewBox={`${minX} ${minY} ${viewBoxWidth} ${viewBoxHeight}`}
                            >
                                <polygon className="planner-placement-room" points={roomPolygon}></polygon>
                                {fixtures.map((fixture) => {
                                    const anchor = worldToSvg(fixture.center);
                                    const isSelected = fixture.id === selectedFixture?.id;

                                    return (
                                        <g key={fixture.id}>
                                            <polygon
                                                className={isSelected ? "planner-placement-fixture is-selected" : "planner-placement-fixture"}
                                                data-fixture-id={fixture.id}
                                                onPointerDown={(event) => handleFixturePointerDown(event, fixture)}
                                                points={getFixturePolygon(fixture)}
                                            ></polygon>
                                            <circle className="planner-placement-anchor" cx={anchor.x} cy={anchor.y} r="0.14"></circle>
                                        </g>
                                    );
                                })}
                            </svg>
                        </div>

                        <div className="planner-placement-sidebar">
                            <div className="planner-placement-fixture-list">
                                {fixtures.map((fixture) => (
                                    <button
                                        className={fixture.id === selectedFixture?.id ? "planner-placement-fixture-chip is-active" : "planner-placement-fixture-chip"}
                                        key={fixture.id}
                                        onClick={() => onSelectFixture(fixture.id)}
                                        type="button"
                                    >
                                        {fixture.label}
                                    </button>
                                ))}
                            </div>

                            {selectedFixture ? (
                                <div className="planner-placement-controls">
                                    <strong>{selectedFixture.label}</strong>
                                    <span>{`${language === "en" ? "Angle" : "Angle"} ${Math.round((normalizeAngleRadians(selectedFixture.yaw) * 180) / Math.PI)}°`}</span>
                                    <div className="planner-placement-control-row">
                                        <button onClick={() => onRotateFixture(selectedFixture.id, -Math.PI / 12)} type="button">{language === "en" ? "Rotate -15°" : "Tourner -15°"}</button>
                                        <button onClick={() => onRotateFixture(selectedFixture.id, Math.PI / 12)} type="button">{language === "en" ? "Rotate +15°" : "Tourner +15°"}</button>
                                    </div>
                                    <div className="planner-placement-control-row">
                                        <button onClick={() => onRotateFixture(selectedFixture.id, -Math.PI / 2)} type="button">{language === "en" ? "Rotate -90°" : "Tourner -90°"}</button>
                                        <button onClick={() => onRotateFixture(selectedFixture.id, Math.PI / 2)} type="button">{language === "en" ? "Rotate +90°" : "Tourner +90°"}</button>
                                    </div>
                                    <button className="planner-placement-reset-button" onClick={() => onClearFixtureOverride(selectedFixture.id)} type="button">{language === "en" ? "Reset object" : "Réinitialiser l'objet"}</button>
                                </div>
                            ) : null}
                        </div>
                    </div>
                )}
                
            </div>
        </div>
    );
}

function buildSegmentAxes(segment) {
    if (!segment) {
        return null;
    }

    const deltaX = segment.x2 - segment.x1;
    const deltaY = segment.y2 - segment.y1;
    const length = Math.hypot(deltaX, deltaY);

    if (length < 1) {
        return null;
    }

    return {
        length,
        tangent: {
            x: deltaX / length,
            y: deltaY / length
        },
        normal: {
            x: -deltaY / length,
            y: deltaX / length
        }
    };
}

/* MEP / electrical symbols catalog
   Each entry defines: id, label (fr/en), category, subCategory (finer
   grain than category — used so we can produce one PDF page per type of
   trade work, e.g. lighting vs. switches vs. outlets vs. thermostats),
   glyph (single char or short string used for the 2D icon), and a
   stroke color. Kept tiny on purpose — these are 2D plan annotations
   counted in the estimate, not 3D fixtures. */
const PLANNER_SYMBOL_CATALOG = [
    { id: "outlet",         category: "elec",  subCategory: "elec-outlets",   glyph: "⏚",   labelFr: "Prise",           labelEn: "Outlet",      color: "#2563eb" },
    { id: "outlet-gfci",    category: "elec",  subCategory: "elec-outlets",   glyph: "⏚G",  labelFr: "Prise GFCI",      labelEn: "GFCI outlet", color: "#16a34a" },
    { id: "outlet-220",     category: "elec",  subCategory: "elec-outlets",   glyph: "⏚²",  labelFr: "Prise 220V",      labelEn: "220V outlet", color: "#1d4ed8" },
    { id: "switch",         category: "elec",  subCategory: "elec-controls",  glyph: "S",   labelFr: "Interrupteur",    labelEn: "Switch",      color: "#0ea5e9" },
    { id: "switch-3way",    category: "elec",  subCategory: "elec-controls",  glyph: "S₃",  labelFr: "Inter. 3 voies",  labelEn: "3-way switch", color: "#0284c7" },
    { id: "light-ceiling",  category: "elec",  subCategory: "elec-lights",    glyph: "✺",   labelFr: "Plafonnier",      labelEn: "Ceiling light", color: "#f59e0b" },
    { id: "light-pot",      category: "elec",  subCategory: "elec-lights",    glyph: "◉",   labelFr: "Encastré (pot)",  labelEn: "Pot light",   color: "#eab308" },
    { id: "light-wall",     category: "elec",  subCategory: "elec-lights",    glyph: "◐",   labelFr: "Applique murale", labelEn: "Wall sconce", color: "#f59e0b" },
    { id: "smoke-detector", category: "elec",  subCategory: "elec-other",     glyph: "⊙",   labelFr: "Détecteur fumée", labelEn: "Smoke detector", color: "#ef4444" },
    { id: "thermostat",     category: "chauff", subCategory: "chauff",         glyph: "T°", labelFr: "Thermostat",      labelEn: "Thermostat",  color: "#dc2626" },
    { id: "ethernet",       category: "elec",  subCategory: "elec-other",     glyph: "RJ",  labelFr: "Réseau RJ45",     labelEn: "Ethernet",    color: "#6366f1" },
    { id: "baseboard-heater", category: "chauff", subCategory: "chauff", glyph: "≡", labelFr: "Plinthe chauffante", labelEn: "Baseboard heater", color: "#b91c1c" },
    { id: "wall-heater",    category: "chauff", subCategory: "chauff", glyph: "♨",   labelFr: "Chaufferette murale", labelEn: "Wall heater", color: "#dc2626" },
    { id: "heated-floor",   category: "chauff", subCategory: "chauff", glyph: "⌇",   labelFr: "Plancher chauffant", labelEn: "Heated floor", color: "#ea580c" },
    { id: "wall-ac",        category: "vent",   subCategory: "vent",   glyph: "❄",   labelFr: "Climatiseur mural",  labelEn: "Wall AC",      color: "#0284c7" },
    { id: "mini-split",     category: "vent",   subCategory: "vent",   glyph: "❅",   labelFr: "Thermopompe murale", labelEn: "Mini-split heat pump", color: "#0369a1" },
    /* Deux symboles d'évier distincts : le lavabo de salle de bain
     * déclenche `sym-sink` (plomberie SDB), l'évier de cuisine
     * déclenche `sym-kitchen-sink` (broyeur, double drain, etc.). */
    { id: "sink",           category: "plomb", subCategory: "plomb", glyph: "⌒",   labelFr: "Lavabo (SDB)",     labelEn: "Bathroom sink", color: "#0891b2" },
    { id: "sink-kitchen",   category: "plomb", subCategory: "plomb", glyph: "⊟",   labelFr: "Évier de cuisine", labelEn: "Kitchen sink",  color: "#0e7490" },
    { id: "toilet",         category: "plomb", subCategory: "plomb", glyph: "⏥",   labelFr: "Toilette",        labelEn: "Toilet",      color: "#0e7490" },
    { id: "shower-drain",   category: "plomb", subCategory: "plomb", glyph: "▣",   labelFr: "Drain douche",    labelEn: "Shower drain", color: "#0891b2" },
    { id: "bath-drain",     category: "plomb", subCategory: "plomb", glyph: "◍",   labelFr: "Drain bain",      labelEn: "Bath drain",   color: "#0e7490" },
    { id: "shower-valve",   category: "plomb", subCategory: "plomb", glyph: "⚘",   labelFr: "Robinet douche",  labelEn: "Shower valve", color: "#0369a1" },
    { id: "bath-faucet",    category: "plomb", subCategory: "plomb", glyph: "⚛",   labelFr: "Robinet bain",    labelEn: "Bath faucet",  color: "#0284c7" },
    { id: "floor-drain",    category: "plomb", subCategory: "plomb", glyph: "◫",   labelFr: "Drain plancher",  labelEn: "Floor drain", color: "#0e7490" },
    { id: "water-supply",   category: "plomb", subCategory: "plomb", glyph: "⊕",   labelFr: "Alim. eau",       labelEn: "Water supply", color: "#06b6d4" },
    { id: "shutoff-valve",  category: "plomb", subCategory: "plomb", glyph: "⊗",   labelFr: "Vanne d'arrêt",    labelEn: "Shut-off valve", color: "#0369a1" },
    { id: "angle-valve",    category: "plomb", subCategory: "plomb", glyph: "∠",   labelFr: "Robinet d'angle",  labelEn: "Angle stop",    color: "#0284c7" },
    { id: "gas-valve",      category: "plomb", subCategory: "plomb", glyph: "⊠",   labelFr: "Vanne gaz",        labelEn: "Gas valve",     color: "#ca8a04" },
    { id: "water-heater",   category: "plomb", subCategory: "plomb", glyph: "Ⓗ",   labelFr: "Réservoir eau chaude", labelEn: "Water heater",  color: "#b45309" },
    { id: "washer-box",     category: "plomb", subCategory: "plomb", glyph: "▤",   labelFr: "Renvoi laveuse",   labelEn: "Washer hookup", color: "#0e7490" },
    { id: "dryer-vent",     category: "vent",  subCategory: "vent",  glyph: "⊜",   labelFr: "Sortie sécheuse",  labelEn: "Dryer vent",    color: "#64748b" },
    { id: "vent",           category: "vent",  subCategory: "vent",  glyph: "⌬",   labelFr: "Bouche ventilation", labelEn: "Air vent",     color: "#64748b" },
    { id: "bath-fan",       category: "vent",  subCategory: "vent",  glyph: "⊛",   labelFr: "Ventilateur SDB",  labelEn: "Bath fan",      color: "#475569" },
    { id: "range-hood",     category: "vent",  subCategory: "vent",  glyph: "⊓",   labelFr: "Hotte de cuisinière", labelEn: "Range hood",    color: "#334155" },
    { id: "hrv",            category: "vent",  subCategory: "vent",  glyph: "⇄",   labelFr: "VRC/HRV",          labelEn: "HRV/ERV",       color: "#0f766e" }
];

function getSymbolDef(kind) {
    return PLANNER_SYMBOL_CATALOG.find((entry) => entry.id === kind) || null;
}

/* Pure helper extracted from drawPlannerSymbols so that hit-testing
   matches what the user sees. When several symbols cluster within
   `collisionRadiusWorld`, they get visually fanned out around the
   cluster centroid. We need the SAME displaced positions for click
   selection — otherwise tapping a visually fanned-out badge would
   match whichever symbol happens to sit at the cluster centroid in
   the raw data, which is the "plus qu'un symbole se sélectionne"
   regression reported May 2026.

   Returns an array of { sym, dispX, dispY, def } using the same
   filter rules as drawPlannerSymbols. */
function computeSymbolDisplayLayout(symbols, tradeFilter = "all") {
    if (!Array.isArray(symbols) || symbols.length === 0) return [];
    const allowList = tradeFilter === "all" || !tradeFilter
        ? null
        : (Array.isArray(tradeFilter) ? tradeFilter : [tradeFilter]);
    const filtered = allowList
        ? symbols.filter((sym) => {
            const def = getSymbolDef(sym.kind);
            if (!def) return false;
            return allowList.includes(def.category) || allowList.includes(def.subCategory);
        })
        : symbols;
    if (filtered.length === 0) return [];
    const collisionRadiusWorld = 14;
    const positioned = filtered.map((sym) => ({ sym, dispX: sym.x, dispY: sym.y, def: getSymbolDef(sym.kind) }));
    const visited = new Set();
    for (let i = 0; i < positioned.length; i += 1) {
        if (visited.has(i)) continue;
        const cluster = [i];
        visited.add(i);
        for (let j = i + 1; j < positioned.length; j += 1) {
            if (visited.has(j)) continue;
            const a = positioned[cluster[cluster.length - 1]];
            const b = positioned[j];
            if (Math.hypot(a.dispX - b.dispX, a.dispY - b.dispY) <= collisionRadiusWorld) {
                cluster.push(j);
                visited.add(j);
            }
        }
        if (cluster.length > 1) {
            let cx = 0;
            let cy = 0;
            cluster.forEach((idx) => { cx += positioned[idx].sym.x; cy += positioned[idx].sym.y; });
            cx /= cluster.length;
            cy /= cluster.length;
            const ring = Math.max(14, 8 + cluster.length * 2);
            cluster.forEach((idx, k) => {
                const angle = (k / cluster.length) * Math.PI * 2 - Math.PI / 2;
                positioned[idx].dispX = cx + Math.cos(angle) * ring;
                positioned[idx].dispY = cy + Math.sin(angle) * ring;
            });
        }
    }
    return positioned;
}

/* Pick the planner symbol whose VISUAL badge (after collision fan-out)
   is closest to a click point. Uses scale-aware tolerance: the hit
   radius is fixed in screen pixels (so it matches the visible badge
   size) regardless of zoom. Returns null when no badge is close enough.

   Honors the active trade filter so a click never matches a symbol
   that's currently hidden by the filter chip. */
function pickSymbolHit(symbols, rawPoint, viewport, tradeFilter = "all") {
    const positioned = computeSymbolDisplayLayout(symbols, tradeFilter);
    if (positioned.length === 0) return null;
    const scale = viewport?.scale || 1;
    // 18 screen px ≈ visible badge radius (15) + small tolerance.
    // Clamp to a minimum world radius so the badge stays grabbable
    // when zoomed very close.
    const hitWorld = Math.max(7, 18 / scale);
    let best = null;
    let bestDist = Infinity;
    for (const p of positioned) {
        const d = Math.hypot(p.dispX - rawPoint.x, p.dispY - rawPoint.y);
        if (d <= hitWorld && d < bestDist) {
            bestDist = d;
            best = p.sym;
        }
    }
    return best;
}

function drawPlannerSymbols(ctx, symbols, viewport, selectedSymbolId = null, tradeFilter = "all") {
    if (!Array.isArray(symbols) || symbols.length === 0) return;
    // Filter symbols by category OR sub-category when a trade-specific
    // view is active. Accepts "all", a single id, or an array of ids.
    // Matching is permissive — a filter value matches if it equals
    // either the symbol's `category` (coarse: elec/chauff/plomb/vent)
    // or its `subCategory` (fine: elec-lights/elec-controls/
    // elec-outlets/elec-thermostat/elec-other). That keeps the legacy
    // 4-way filter working while letting the PDF export and toolbar
    // request a single sub-trade (e.g. "just the lights").
    const allowList = tradeFilter === "all" || !tradeFilter
        ? null
        : (Array.isArray(tradeFilter) ? tradeFilter : [tradeFilter]);
    const filtered = allowList
        ? symbols.filter((sym) => {
            const def = getSymbolDef(sym.kind);
            if (!def) return false;
            return allowList.includes(def.category) || allowList.includes(def.subCategory);
        })
        : symbols;
    if (filtered.length === 0) return;
    // Collision-aware placement: when multiple symbols cluster within a
    // few pixels of each other (e.g. several outlets along a wall, drain
    // + valve at a shower), fan them out in a tight ring around their
    // centroid so each badge stays readable instead of stacking into an
    // unreadable blob. Positions computed in world coordinates first,
    // then projected to screen for drawing.
    const collisionRadiusWorld = 14;
    const positionedWorld = filtered.map((sym) => ({ sym, wx: sym.x, wy: sym.y, def: getSymbolDef(sym.kind) }));
    // Greedy clustering: group items that are within collisionRadius of
    // any already-clustered member. Each cluster is then spread on a
    // small ring around its centroid.
    const visited = new Set();
    for (let i = 0; i < positionedWorld.length; i += 1) {
        if (visited.has(i)) continue;
        const cluster = [i];
        visited.add(i);
        for (let j = i + 1; j < positionedWorld.length; j += 1) {
            if (visited.has(j)) continue;
            const a = positionedWorld[cluster[cluster.length - 1]];
            const b = positionedWorld[j];
            if (Math.hypot(a.wx - b.wx, a.wy - b.wy) <= collisionRadiusWorld) {
                cluster.push(j);
                visited.add(j);
            }
        }
        if (cluster.length > 1) {
            let cx = 0;
            let cy = 0;
            cluster.forEach((idx) => { cx += positionedWorld[idx].sym.x; cy += positionedWorld[idx].sym.y; });
            cx /= cluster.length;
            cy /= cluster.length;
            const ring = Math.max(14, 8 + cluster.length * 2);
            cluster.forEach((idx, k) => {
                const angle = (k / cluster.length) * Math.PI * 2 - Math.PI / 2;
                positionedWorld[idx].wx = cx + Math.cos(angle) * ring;
                positionedWorld[idx].wy = cy + Math.sin(angle) * ring;
            });
        }
    }
    ctx.save();
    // The planner viewport exposes { scale, offsetX, offsetY } (see
    // computePlannerCanvasViewport). Earlier versions of this function
    // looked for tx/ty which meant symbols rendered at the wrong screen
    // position (and disappeared when scale ≠ 1, e.g. on auto-fit zoom or
    // for AI-generated rooms).
    const scale = viewport?.scale || 1;
    const tx = (viewport?.offsetX ?? viewport?.tx) || 0;
    const ty = (viewport?.offsetY ?? viewport?.ty) || 0;
    // Draw a thin leader line from each displaced badge back to its real
    // anchor so the contractor still sees where the item physically sits.
    positionedWorld.forEach(({ sym, wx, wy, def }) => {
        if (!def) return;
        if (wx !== sym.x || wy !== sym.y) {
            const ax = (sym.x * scale) + tx;
            const ay = (sym.y * scale) + ty;
            const bx = (wx * scale) + tx;
            const by = (wy * scale) + ty;
            ctx.save();
            ctx.strokeStyle = hexToRgba(def.color, 0.55);
            ctx.lineWidth = 1;
            ctx.setLineDash([2, 2]);
            ctx.beginPath();
            ctx.moveTo(ax, ay);
            ctx.lineTo(bx, by);
            ctx.stroke();
            ctx.setLineDash([]);
            ctx.restore();
            // Tiny dot at the real anchor.
            ctx.beginPath();
            ctx.arc(ax, ay, 1.5, 0, Math.PI * 2);
            ctx.fillStyle = def.color;
            ctx.fill();
        }
    });
    positionedWorld.forEach(({ sym, wx, wy, def }) => {
        if (!def) return;
        const cx = (wx * scale) + tx;
        const cy = (wy * scale) + ty;
        const isSelected = selectedSymbolId === sym.id;
        // Badges grossis (15/16 au lieu de 10/11) pour rester lisibles
        // sur les plans denses et imprimés — demande utilisateur.
        const r = isSelected ? 16 : 15;

        // Subtle shadow under the badge for depth on busy plans.
        ctx.save();
        ctx.shadowColor = "rgba(15,23,42,0.28)";
        ctx.shadowBlur = 4;
        ctx.shadowOffsetY = 1.2;
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.fillStyle = "#ffffff";
        ctx.fill();
        ctx.restore();

        // Inner tinted halo so each symbol carries its category colour.
        ctx.beginPath();
        ctx.arc(cx, cy, r - 1.5, 0, Math.PI * 2);
        ctx.fillStyle = hexToRgba(def.color, 0.14);
        ctx.fill();

        // Colored ring. We use a high-contrast amber for the selected state
        // (instead of green) so it stays distinct even when def.color is
        // already green/blue/red — otherwise a selected GFCI outlet looks
        // identical to every other GFCI on the plan.
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.lineWidth = isSelected ? 3 : 1.8;
        ctx.strokeStyle = isSelected ? "#f59e0b" : def.color;
        ctx.stroke();

        // Selection feedback: large amber halo + reticle crosshair so the
        // active symbol is impossible to confuse with its neighbours.
        if (isSelected) {
            ctx.save();
            // Outer pulse ring.
            ctx.beginPath();
            ctx.arc(cx, cy, r + 7, 0, Math.PI * 2);
            ctx.lineWidth = 2;
            ctx.strokeStyle = "rgba(245,158,11,0.95)";
            ctx.stroke();
            // Softer halo.
            ctx.beginPath();
            ctx.arc(cx, cy, r + 11, 0, Math.PI * 2);
            ctx.lineWidth = 1.2;
            ctx.strokeStyle = "rgba(245,158,11,0.35)";
            ctx.stroke();
            // Crosshair ticks at N/E/S/W to make the active badge unmistakable.
            ctx.strokeStyle = "#f59e0b";
            ctx.lineWidth = 1.6;
            ctx.beginPath();
            ctx.moveTo(cx, cy - r - 13); ctx.lineTo(cx, cy - r - 6);
            ctx.moveTo(cx, cy + r + 6);  ctx.lineTo(cx, cy + r + 13);
            ctx.moveTo(cx - r - 13, cy); ctx.lineTo(cx - r - 6, cy);
            ctx.moveTo(cx + r + 6, cy);  ctx.lineTo(cx + r + 13, cy);
            ctx.stroke();
            ctx.restore();
        }

        // Glyph (slightly bolder + larger for legibility).
        ctx.fillStyle = def.color;
        ctx.font = "700 16px 'Segoe UI', system-ui, sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(def.glyph, cx, cy + 0.5);
    });
    ctx.restore();
}

function hexToRgba(hex, alpha) {
    if (typeof hex !== "string") return `rgba(99,102,241,${alpha})`;
    const m = hex.replace("#", "").match(/.{1,2}/g);
    if (!m || m.length < 3) return `rgba(99,102,241,${alpha})`;
    const [r, g, b] = m.map((c) => parseInt(c, 16));
    return `rgba(${r},${g},${b},${alpha})`;
}

/* Exterior cotation chain: bounding-box dimensions on top + left of the
   plan, drawn just outside the footprint. Useful for permits and contractor
   handoffs. Skipped when fewer than 2 walls exist. */
function formatDimensionLabel(feet, language = "fr") {
    if (!Number.isFinite(feet) || feet <= 0) return "—";
    const whole = Math.floor(feet);
    const inches = Math.round((feet - whole) * 12);
    if (inches === 0) return language === "en" ? `${whole}'` : `${whole} pi`;
    if (inches === 12) return language === "en" ? `${whole + 1}'` : `${whole + 1} pi`;
    return language === "en" ? `${whole}'${inches}"` : `${whole} pi ${inches} po`;
}

function drawExteriorDimensionChains(ctx, walls, viewport, pixelsPerFoot, language = "fr") {
    if (!Array.isArray(walls) || walls.length < 2) return;
    const scale = viewport?.scale || 1;
    const tx = viewport?.tx || 0;
    const ty = viewport?.ty || 0;
    const xs = [];
    const ys = [];
    walls.forEach((wall) => {
        xs.push((wall.x1 * scale) + tx, (wall.x2 * scale) + tx);
        ys.push((wall.y1 * scale) + ty, (wall.y2 * scale) + ty);
    });
    if (xs.length === 0) return;
    const minX = Math.min(...xs);
    const maxX = Math.max(...xs);
    const minY = Math.min(...ys);
    const maxY = Math.max(...ys);
    const widthFt = (maxX - minX) / (pixelsPerFoot * scale);
    const heightFt = (maxY - minY) / (pixelsPerFoot * scale);
    const offset = 36;
    const tickSize = 6;

    ctx.save();
    ctx.strokeStyle = "#475569";
    ctx.fillStyle = "#1f2937";
    ctx.lineWidth = 1;
    ctx.font = "600 11px 'Segoe UI', system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "bottom";

    // TOP chain
    const topY = minY - offset;
    ctx.beginPath(); ctx.moveTo(minX, topY); ctx.lineTo(maxX, topY); ctx.stroke();
    [minX, maxX].forEach((x) => { ctx.beginPath(); ctx.moveTo(x, topY - tickSize / 2); ctx.lineTo(x, topY + tickSize / 2); ctx.stroke(); });
    ctx.setLineDash([2, 3]);
    [minX, maxX].forEach((x) => { ctx.beginPath(); ctx.moveTo(x, topY + 2); ctx.lineTo(x, minY - 2); ctx.stroke(); });
    ctx.setLineDash([]);
    ctx.fillText(formatDimensionLabel(widthFt, language), (minX + maxX) / 2, topY - 4);

    // LEFT chain
    const leftX = minX - offset;
    ctx.beginPath(); ctx.moveTo(leftX, minY); ctx.lineTo(leftX, maxY); ctx.stroke();
    [minY, maxY].forEach((y) => { ctx.beginPath(); ctx.moveTo(leftX - tickSize / 2, y); ctx.lineTo(leftX + tickSize / 2, y); ctx.stroke(); });
    ctx.setLineDash([2, 3]);
    [minY, maxY].forEach((y) => { ctx.beginPath(); ctx.moveTo(leftX + 2, y); ctx.lineTo(minX - 2, y); ctx.stroke(); });
    ctx.setLineDash([]);
    ctx.save();
    ctx.translate(leftX - 6, (minY + maxY) / 2);
    ctx.rotate(-Math.PI / 2);
    ctx.textAlign = "center";
    ctx.textBaseline = "bottom";
    ctx.fillText(formatDimensionLabel(heightFt, language), 0, 0);
    ctx.restore();

    // Scale legend (bottom-left)
    ctx.font = "500 10px 'Segoe UI', system-ui, sans-serif";
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    ctx.fillStyle = "#64748b";
    const legendText = language === "en"
        ? `Scale: 1 ft = ${(pixelsPerFoot * scale).toFixed(1)} px on screen`
        : `Échelle : 1 pi = ${(pixelsPerFoot * scale).toFixed(1)} px à l'écran`;
    ctx.fillText(legendText, minX, maxY + 18);

    ctx.restore();
}

function drawDoorSwings(ctx, doors, footprint, highlightedDoorId = null) {
    ctx.save();

    doors.forEach((door) => {
        const axes = buildSegmentAxes(door);
        if (!axes) {
            return;
        }

        const isHighlighted = door.id === highlightedDoorId;
        const jambHalf = 7;
        const baseColor = isHighlighted ? "rgba(254, 240, 138, 0.98)" : PLANNER_CANVAS_COLORS.door;
        const frameColor = isHighlighted ? "rgba(254, 240, 138, 0.98)" : PLANNER_CANVAS_COLORS.doorFrame;
        const arcColor = isHighlighted ? "rgba(254, 240, 138, 0.56)" : PLANNER_CANVAS_COLORS.doorArc;
        const doorStyle = getDoorStyle(door);

        // Trait principal (épaisseur du seuil) — commun à tous les styles
        ctx.strokeStyle = isHighlighted ? "rgba(254, 240, 138, 0.28)" : "rgba(184, 126, 73, 0.22)";
        ctx.lineWidth = 4.2;
        ctx.beginPath();
        ctx.moveTo(door.x1, door.y1);
        ctx.lineTo(door.x2, door.y2);
        ctx.stroke();

        // Jambages (chambranles) — communs à tous les styles
        ctx.strokeStyle = frameColor;
        ctx.lineWidth = 2.4;
        [
            { x: door.x1, y: door.y1 },
            { x: door.x2, y: door.y2 }
        ].forEach((point) => {
            ctx.beginPath();
            ctx.moveTo(point.x - axes.normal.x * jambHalf, point.y - axes.normal.y * jambHalf);
            ctx.lineTo(point.x + axes.normal.x * jambHalf, point.y + axes.normal.y * jambHalf);
            ctx.stroke();
        });

        if (doorStyle === "bifold") {
            // Porte accordéon (bi-fold) — deux panneaux pliés en V de chaque côté.
            // Symbole architectural standard : V-V (zig-zag) projeté vers l'intérieur.
            drawBifoldDoorPanels(ctx, door, footprint, axes, baseColor, isHighlighted);
            ctx.restore();
            ctx.save();
            return;
        }

        if (doorStyle === "sliding" || doorStyle === "pocket") {
            // Porte coulissante / galandage — deux vantaux glissent l'un derrière l'autre.
            // Représentation : deux panneaux décalés latéralement le long du linteau,
            // avec un trait pointillé qui suit le rail.
            drawSlidingDoorPanels(ctx, door, axes, baseColor, frameColor, doorStyle === "pocket", isHighlighted);
            ctx.restore();
            ctx.save();
            return;
        }

        // Porte battante (swing) — arc + vantail
        const swingGeometry = buildDoorSwingGeometry(door, footprint);
        if (!swingGeometry) {
            return;
        }
        const angleDelta = normalizeAngleDelta(swingGeometry.openAngle - swingGeometry.closedAngle);

        ctx.strokeStyle = baseColor;
        ctx.lineWidth = isHighlighted ? 3.2 : 2.8;
        ctx.beginPath();
        ctx.moveTo(swingGeometry.hingePoint.x, swingGeometry.hingePoint.y);
        ctx.lineTo(swingGeometry.openPoint.x, swingGeometry.openPoint.y);
        ctx.stroke();

        ctx.fillStyle = isHighlighted ? "rgba(254, 240, 138, 0.98)" : PLANNER_CANVAS_COLORS.hingeFill;
        ctx.beginPath();
        ctx.arc(swingGeometry.hingePoint.x, swingGeometry.hingePoint.y, isHighlighted ? 3.2 : 2.6, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = arcColor;
        ctx.lineWidth = 1.6;
        ctx.setLineDash([7, 5]);
        ctx.beginPath();
        ctx.arc(
            swingGeometry.hingePoint.x,
            swingGeometry.hingePoint.y,
            swingGeometry.radius,
            swingGeometry.closedAngle,
            swingGeometry.closedAngle + angleDelta,
            angleDelta < 0
        );
        ctx.stroke();
        ctx.setLineDash([]);

        ctx.fillStyle = isHighlighted ? "rgba(254, 240, 138, 0.86)" : "rgba(184, 126, 73, 0.46)";
        ctx.beginPath();
        ctx.arc(swingGeometry.openPoint.x, swingGeometry.openPoint.y, 2.1, 0, Math.PI * 2);
        ctx.fill();
    });

    ctx.restore();
}

/* Dessine une porte accordéon (bi-fold) — typiquement utilisée pour
 * fermer un garde-robe. Deux jeux de deux panneaux pliés en V se
 * rejoignent au centre de l'ouverture. */
function drawBifoldDoorPanels(ctx, door, footprint, axes, baseColor, isHighlighted) {
    const deltaX = door.x2 - door.x1;
    const deltaY = door.y2 - door.y1;
    const doorLength = Math.hypot(deltaX, deltaY);
    if (doorLength < 1) return;
    const unit = { x: deltaX / doorLength, y: deltaY / doorLength };
    // Détermine la normale qui pointe vers l'intérieur de la pièce
    const midpoint = { x: (door.x1 + door.x2) / 2, y: (door.y1 + door.y2) / 2 };
    const centroid = footprint.length >= 3 ? buildPolygonCentroid(footprint) : null;
    const normalA = { x: -unit.y, y: unit.x };
    const normalB = { x: unit.y, y: -unit.x };
    const inwardNormal = centroid
        ? (distanceBetweenPoints({ x: midpoint.x + (normalA.x * 24), y: midpoint.y + (normalA.y * 24) }, centroid)
            <= distanceBetweenPoints({ x: midpoint.x + (normalB.x * 24), y: midpoint.y + (normalB.y * 24) }, centroid)
            ? normalA
            : normalB)
        : normalA;
    // Chaque côté plie deux panneaux de longueur ≈ leafLen = doorLength/4
    const leafLen = doorLength / 4;
    const foldDepth = leafLen * 0.9; // hauteur du V
    const start = { x: door.x1, y: door.y1 };
    const end = { x: door.x2, y: door.y2 };
    const mid = { x: midpoint.x, y: midpoint.y };
    // Pointes des V (à mi-largeur de chaque demi-ouverture, projetées vers l'intérieur)
    const quarter1 = { x: start.x + unit.x * (doorLength / 4), y: start.y + unit.y * (doorLength / 4) };
    const quarter3 = { x: start.x + unit.x * (3 * doorLength / 4), y: start.y + unit.y * (3 * doorLength / 4) };
    const tip1 = { x: quarter1.x + inwardNormal.x * foldDepth, y: quarter1.y + inwardNormal.y * foldDepth };
    const tip2 = { x: quarter3.x + inwardNormal.x * foldDepth, y: quarter3.y + inwardNormal.y * foldDepth };

    ctx.save();
    ctx.strokeStyle = baseColor;
    ctx.lineWidth = isHighlighted ? 2.6 : 2.2;
    ctx.lineJoin = "round";
    // Demi-gauche : start → tip1 → mid
    ctx.beginPath();
    ctx.moveTo(start.x, start.y);
    ctx.lineTo(tip1.x, tip1.y);
    ctx.lineTo(mid.x, mid.y);
    ctx.stroke();
    // Demi-droite : mid → tip2 → end
    ctx.beginPath();
    ctx.moveTo(mid.x, mid.y);
    ctx.lineTo(tip2.x, tip2.y);
    ctx.lineTo(end.x, end.y);
    ctx.stroke();
    // Petits points aux charnières
    ctx.fillStyle = isHighlighted ? "rgba(254, 240, 138, 0.98)" : "rgba(184, 126, 73, 0.74)";
    [start, tip1, mid, tip2, end].forEach((p) => {
        ctx.beginPath();
        ctx.arc(p.x, p.y, 1.8, 0, Math.PI * 2);
        ctx.fill();
    });
    ctx.restore();
}

/* Dessine une porte coulissante (sliding) ou à galandage (pocket).
 * Représentation : deux panneaux superposés le long du linteau, avec
 * un trait pointillé indiquant la course du rail. Le pocket ajoute un
 * cadre creux montrant la cavité dans la cloison. */
function drawSlidingDoorPanels(ctx, door, axes, baseColor, frameColor, isPocket, isHighlighted) {
    const deltaX = door.x2 - door.x1;
    const deltaY = door.y2 - door.y1;
    const doorLength = Math.hypot(deltaX, deltaY);
    if (doorLength < 1) return;
    const unit = { x: deltaX / doorLength, y: deltaY / doorLength };
    const panelThickness = 3.6;
    const offset = panelThickness * 0.6;
    // Deux panneaux décalés perpendiculairement
    const offsetA = { x: axes.normal.x * offset, y: axes.normal.y * offset };
    const offsetB = { x: -axes.normal.x * offset, y: -axes.normal.y * offset };
    // Panneau A : moitié gauche
    const aStart = { x: door.x1 + offsetA.x, y: door.y1 + offsetA.y };
    const aEnd = { x: door.x1 + unit.x * (doorLength * 0.55) + offsetA.x, y: door.y1 + unit.y * (doorLength * 0.55) + offsetA.y };
    // Panneau B : moitié droite
    const bStart = { x: door.x1 + unit.x * (doorLength * 0.45) + offsetB.x, y: door.y1 + unit.y * (doorLength * 0.45) + offsetB.y };
    const bEnd = { x: door.x2 + offsetB.x, y: door.y2 + offsetB.y };

    ctx.save();
    ctx.strokeStyle = baseColor;
    ctx.lineWidth = isHighlighted ? 3.4 : 2.8;
    ctx.beginPath();
    ctx.moveTo(aStart.x, aStart.y); ctx.lineTo(aEnd.x, aEnd.y);
    ctx.moveTo(bStart.x, bStart.y); ctx.lineTo(bEnd.x, bEnd.y);
    ctx.stroke();

    // Trait pointillé représentant le rail
    ctx.strokeStyle = frameColor;
    ctx.lineWidth = 1.2;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(door.x1, door.y1);
    ctx.lineTo(door.x2, door.y2);
    ctx.stroke();
    ctx.setLineDash([]);

    if (isPocket) {
        // Cavité dans la cloison : prolonge le rail au-delà du jambage gauche
        const pocketLen = doorLength * 0.85;
        const pocketStart = { x: door.x1 - unit.x * pocketLen, y: door.y1 - unit.y * pocketLen };
        ctx.strokeStyle = frameColor;
        ctx.lineWidth = 1.0;
        ctx.setLineDash([2, 3]);
        ctx.beginPath();
        ctx.moveTo(pocketStart.x + axes.normal.x * panelThickness, pocketStart.y + axes.normal.y * panelThickness);
        ctx.lineTo(door.x1 + axes.normal.x * panelThickness, door.y1 + axes.normal.y * panelThickness);
        ctx.moveTo(pocketStart.x - axes.normal.x * panelThickness, pocketStart.y - axes.normal.y * panelThickness);
        ctx.lineTo(door.x1 - axes.normal.x * panelThickness, door.y1 - axes.normal.y * panelThickness);
        ctx.stroke();
        ctx.setLineDash([]);
    }
    ctx.restore();
}

function drawWindowAssemblies(ctx, windows, highlightedWindowId = null) {
    ctx.save();

    windows.forEach((windowSegment) => {
        const axes = buildSegmentAxes(windowSegment);

        if (!axes) {
            return;
        }

        const isHighlighted = windowSegment.id === highlightedWindowId;
        const baseColor = isHighlighted ? "rgba(191, 229, 255, 0.98)" : PLANNER_CANVAS_COLORS.windowFrame;
        const glazingColor = isHighlighted ? "rgba(147, 197, 253, 0.82)" : PLANNER_CANVAS_COLORS.windowGlass;
        const mullionColor = isHighlighted ? "rgba(29, 78, 216, 0.9)" : PLANNER_CANVAS_COLORS.windowMullion;
        const frameOffset = 3.2;
        const startOuter = {
            x: windowSegment.x1 + axes.normal.x * frameOffset,
            y: windowSegment.y1 + axes.normal.y * frameOffset
        };
        const endOuter = {
            x: windowSegment.x2 + axes.normal.x * frameOffset,
            y: windowSegment.y2 + axes.normal.y * frameOffset
        };
        const startInner = {
            x: windowSegment.x1 - axes.normal.x * frameOffset,
            y: windowSegment.y1 - axes.normal.y * frameOffset
        };
        const endInner = {
            x: windowSegment.x2 - axes.normal.x * frameOffset,
            y: windowSegment.y2 - axes.normal.y * frameOffset
        };

        ctx.strokeStyle = glazingColor;
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.moveTo(windowSegment.x1, windowSegment.y1);
        ctx.lineTo(windowSegment.x2, windowSegment.y2);
        ctx.stroke();

        ctx.strokeStyle = baseColor;
        ctx.lineWidth = isHighlighted ? 2.8 : 2.2;
        ctx.beginPath();
        ctx.moveTo(startOuter.x, startOuter.y);
        ctx.lineTo(endOuter.x, endOuter.y);
        ctx.moveTo(startInner.x, startInner.y);
        ctx.lineTo(endInner.x, endInner.y);
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(startOuter.x, startOuter.y);
        ctx.lineTo(startInner.x, startInner.y);
        ctx.moveTo(endOuter.x, endOuter.y);
        ctx.lineTo(endInner.x, endInner.y);
        ctx.stroke();

        const mullionRatios = axes.length > (6 * SCALE)
            ? [1 / 3, 2 / 3]
            : [0.5];

        ctx.strokeStyle = mullionColor;
        ctx.lineWidth = 1.5;
        mullionRatios.forEach((ratio) => {
            const centerX = windowSegment.x1 + ((windowSegment.x2 - windowSegment.x1) * ratio);
            const centerY = windowSegment.y1 + ((windowSegment.y2 - windowSegment.y1) * ratio);
            ctx.beginPath();
            ctx.moveTo(centerX - axes.normal.x * (frameOffset - 0.4), centerY - axes.normal.y * (frameOffset - 0.4));
            ctx.lineTo(centerX + axes.normal.x * (frameOffset - 0.4), centerY + axes.normal.y * (frameOffset - 0.4));
            ctx.stroke();
        });
    });

    ctx.restore();
}

const PLANNER_CANVAS_COLORS = {
    gridMinor: "rgba(148, 163, 184, 0.08)",
    gridMajor: "rgba(52, 211, 153, 0.12)",
    roomFillTop: "rgba(30, 41, 59, 0.6)",
    roomFillBottom: "rgba(15, 23, 42, 0.55)",
    roomStroke: "rgba(148, 163, 184, 0.18)",
    roomShadow: "rgba(0, 0, 0, 0.25)",
    roomBadgeBackground: "rgba(30, 41, 59, 0.88)",
    roomBadgeBorder: "rgba(148, 163, 184, 0.14)",
    roomBadgeShadow: "rgba(0, 0, 0, 0.2)",
    roomBadgeText: "rgba(244, 239, 229, 0.95)",
    roomBadgeMeta: "rgba(148, 163, 184, 0.8)",
    cornerGuide: "rgba(52, 211, 153, 0.55)",
    cornerGuideShadow: "rgba(15, 23, 42, 0.6)",
    wall: "rgba(244, 239, 229, 0.92)",
    wallHalo: "rgba(15, 23, 42, 0.6)",
    door: "rgba(245, 158, 11, 0.88)",
    doorFrame: "rgba(245, 158, 11, 0.7)",
    doorArc: "rgba(245, 158, 11, 0.32)",
    doorHalo: "rgba(15, 23, 42, 0.5)",
    window: "rgba(96, 165, 250, 0.88)",
    windowFrame: "rgba(96, 165, 250, 0.92)",
    windowGlass: "rgba(96, 165, 250, 0.4)",
    windowMullion: "rgba(59, 130, 246, 0.85)",
    windowHalo: "rgba(15, 23, 42, 0.5)",
    hingeFill: "rgba(245, 158, 11, 0.85)",
    measurementText: "rgba(244, 239, 229, 0.92)",
    wallMeasurementBorder: "rgba(148, 163, 184, 0.16)",
    wallMeasurementBackground: "rgba(30, 41, 59, 0.88)",
    doorMeasurementBorder: "rgba(245, 158, 11, 0.22)",
    doorMeasurementBackground: "rgba(30, 41, 59, 0.88)",
    windowMeasurementBorder: "rgba(96, 165, 250, 0.22)",
    windowMeasurementBackground: "rgba(30, 41, 59, 0.88)",
    pendingPoint: "rgba(52, 211, 153, 0.88)"
};

function drawRoundedRectPath(ctx, x, y, width, height, radius) {
    const safeRadius = Math.min(radius, width / 2, height / 2);

    ctx.beginPath();
    ctx.moveTo(x + safeRadius, y);
    ctx.lineTo(x + width - safeRadius, y);
    ctx.quadraticCurveTo(x + width, y, x + width, y + safeRadius);
    ctx.lineTo(x + width, y + height - safeRadius);
    ctx.quadraticCurveTo(x + width, y + height, x + width - safeRadius, y + height);
    ctx.lineTo(x + safeRadius, y + height);
    ctx.quadraticCurveTo(x, y + height, x, y + height - safeRadius);
    ctx.lineTo(x, y + safeRadius);
    ctx.quadraticCurveTo(x, y, x + safeRadius, y);
    ctx.closePath();
}

function drawRoomFootprintFill(ctx, footprint, canvas) {
    if (!Array.isArray(footprint) || footprint.length < 3) {
        return;
    }

    const fillGradient = ctx.createLinearGradient(0, 0, 0, canvas.height);
    fillGradient.addColorStop(0, PLANNER_CANVAS_COLORS.roomFillTop);
    fillGradient.addColorStop(1, PLANNER_CANVAS_COLORS.roomFillBottom);

    ctx.save();
    ctx.shadowColor = PLANNER_CANVAS_COLORS.roomShadow;
    ctx.shadowBlur = 24;
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = 14;
    ctx.fillStyle = fillGradient;
    ctx.strokeStyle = PLANNER_CANVAS_COLORS.roomStroke;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(footprint[0].x, footprint[0].y);
    footprint.slice(1).forEach((point) => {
        ctx.lineTo(point.x, point.y);
    });
    ctx.closePath();
    ctx.fill();
    ctx.shadowColor = "transparent";
    ctx.shadowBlur = 0;
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = 0;
    ctx.stroke();
    ctx.restore();
}

function drawSegmentHalo(ctx, items, color, lineWidth) {
    if (!Array.isArray(items) || items.length === 0) {
        return;
    }

    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = lineWidth;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    items.forEach((item) => {
        ctx.beginPath();
        ctx.moveTo(item.x1, item.y1);
        ctx.lineTo(item.x2, item.y2);
        ctx.stroke();
    });

    ctx.restore();
}

function getMeasurementAnchor(item, { offset = 18, roomCentroid = null } = {}) {
    const midX = (item.x1 + item.x2) / 2;
    const midY = (item.y1 + item.y2) / 2;
    const deltaX = item.x2 - item.x1;
    const deltaY = item.y2 - item.y1;
    const length = Math.hypot(deltaX, deltaY) || 1;
    const normalX = -deltaY / length;
    const normalY = deltaX / length;

    let directionX = normalX;
    let directionY = normalY;

    if (roomCentroid && Number.isFinite(roomCentroid.x) && Number.isFinite(roomCentroid.y)) {
        const positiveDistance = Math.hypot((midX + (normalX * offset)) - roomCentroid.x, (midY + (normalY * offset)) - roomCentroid.y);
        const negativeDistance = Math.hypot((midX - (normalX * offset)) - roomCentroid.x, (midY - (normalY * offset)) - roomCentroid.y);

        if (negativeDistance > positiveDistance) {
            directionX = -normalX;
            directionY = -normalY;
        }
    }

    return {
        x: midX + directionX * offset,
        y: midY + directionY * offset
    };
}

function drawMeasurementPill(ctx, label, anchor, colors) {
    ctx.save();
    ctx.font = "600 11px Segoe UI";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";

    const paddingX = 10;
    const paddingY = 6;
    const textWidth = ctx.measureText(label).width;
    const width = textWidth + paddingX * 2;
    const height = 24;
    const x = anchor.x - width / 2;
    const y = anchor.y - height / 2;

    drawRoundedRectPath(ctx, x, y, width, height, 12);
    ctx.fillStyle = colors.background;
    ctx.fill();
    ctx.strokeStyle = colors.border;
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = colors.text;
    ctx.fillText(label, anchor.x, anchor.y + 0.5);
    ctx.restore();
}

function drawFootprintCornerGuides(ctx, footprint) {
    if (!Array.isArray(footprint) || footprint.length < 3) {
        return;
    }

    const centroid = buildPolygonCentroid(footprint);

    if (!centroid) {
        return;
    }

    const drawGuidePass = (strokeStyle, lineWidth) => {
        ctx.save();
        ctx.strokeStyle = strokeStyle;
        ctx.lineWidth = lineWidth;
        ctx.lineCap = "round";
        ctx.lineJoin = "round";

        footprint.forEach((point, index) => {
            const previousPoint = footprint[(index - 1 + footprint.length) % footprint.length];
            const nextPoint = footprint[(index + 1) % footprint.length];
            const previousLength = Math.hypot(point.x - previousPoint.x, point.y - previousPoint.y) || 1;
            const nextLength = Math.hypot(nextPoint.x - point.x, nextPoint.y - point.y) || 1;
            const centroidDistance = Math.hypot(centroid.x - point.x, centroid.y - point.y) || 1;
            const guideLength = Math.min(18, previousLength * 0.18, nextLength * 0.18);
            const insetDistance = Math.min(12, centroidDistance * 0.12);

            if (guideLength < 6 || insetDistance < 4) {
                return;
            }

            const anchorPoint = {
                x: point.x + (((centroid.x - point.x) / centroidDistance) * insetDistance),
                y: point.y + (((centroid.y - point.y) / centroidDistance) * insetDistance)
            };
            const previousGuidePoint = {
                x: anchorPoint.x + (((previousPoint.x - point.x) / previousLength) * guideLength),
                y: anchorPoint.y + (((previousPoint.y - point.y) / previousLength) * guideLength)
            };
            const nextGuidePoint = {
                x: anchorPoint.x + (((nextPoint.x - point.x) / nextLength) * guideLength),
                y: anchorPoint.y + (((nextPoint.y - point.y) / nextLength) * guideLength)
            };

            ctx.beginPath();
            ctx.moveTo(previousGuidePoint.x, previousGuidePoint.y);
            ctx.lineTo(anchorPoint.x, anchorPoint.y);
            ctx.lineTo(nextGuidePoint.x, nextGuidePoint.y);
            ctx.stroke();
        });

        ctx.restore();
    };

    drawGuidePass(PLANNER_CANVAS_COLORS.cornerGuideShadow, 5.4);
    drawGuidePass(PLANNER_CANVAS_COLORS.cornerGuide, 2.1);
}

function drawRoomFootprintBadge(ctx, footprint, primaryLabel, secondaryLabel = "") {
    if (!Array.isArray(footprint) || footprint.length < 3 || !primaryLabel) {
        return;
    }

    const centroid = buildPolygonCentroid(footprint);

    if (!centroid) {
        return;
    }

    const bounds = footprint.reduce((accumulator, point) => ({
        minX: Math.min(accumulator.minX, point.x),
        maxX: Math.max(accumulator.maxX, point.x),
        minY: Math.min(accumulator.minY, point.y),
        maxY: Math.max(accumulator.maxY, point.y)
    }), {
        minX: Number.POSITIVE_INFINITY,
        maxX: Number.NEGATIVE_INFINITY,
        minY: Number.POSITIVE_INFINITY,
        maxY: Number.NEGATIVE_INFINITY
    });
    const availableWidth = Math.max((bounds.maxX - bounds.minX) - 32, 0);

    if (availableWidth < 120) {
        return;
    }

    ctx.save();
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = "700 16px Segoe UI";
    const primaryWidth = ctx.measureText(primaryLabel).width;
    ctx.font = "600 11px Segoe UI";
    const secondaryWidth = secondaryLabel ? ctx.measureText(secondaryLabel).width : 0;
    const badgeWidth = Math.min(Math.max(primaryWidth, secondaryWidth) + 32, availableWidth);
    const badgeHeight = secondaryLabel ? 50 : 34;
    const badgeCenterX = Math.min(bounds.maxX - (badgeWidth / 2) - 14, Math.max(bounds.minX + (badgeWidth / 2) + 14, centroid.x));
    const badgeCenterY = Math.min(bounds.maxY - (badgeHeight / 2) - 14, Math.max(bounds.minY + (badgeHeight / 2) + 14, centroid.y));
    const badgeX = badgeCenterX - (badgeWidth / 2);
    const badgeY = badgeCenterY - (badgeHeight / 2);

    ctx.shadowColor = PLANNER_CANVAS_COLORS.roomBadgeShadow;
    ctx.shadowBlur = 18;
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = 10;
    drawRoundedRectPath(ctx, badgeX, badgeY, badgeWidth, badgeHeight, 18);
    ctx.fillStyle = PLANNER_CANVAS_COLORS.roomBadgeBackground;
    ctx.fill();
    ctx.shadowColor = "transparent";
    ctx.shadowBlur = 0;
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = 0;
    ctx.strokeStyle = PLANNER_CANVAS_COLORS.roomBadgeBorder;
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.fillStyle = PLANNER_CANVAS_COLORS.roomBadgeText;
    ctx.font = "700 16px Segoe UI";
    ctx.fillText(primaryLabel, badgeCenterX, badgeCenterY + (secondaryLabel ? -7 : 0));

    if (secondaryLabel) {
        ctx.fillStyle = PLANNER_CANVAS_COLORS.roomBadgeMeta;
        ctx.font = "600 11px Segoe UI";
        ctx.fillText(secondaryLabel, badgeCenterX, badgeCenterY + 11);
    }

    ctx.restore();
}

/**
 * Compute the display "Pièce N" number for each detected polygon, honoring
 * user-defined room groups. Returns an array of the same length as `faceCount`
 * where each entry is `{ displayNumber, isGroupAnchor, groupKey }`.
 *   • Standalone polygons → unique sequential numbers starting at 1.
 *   • Polygons that belong to a group → share the same number (= the lowest
 *     unused ordinal assigned at the FIRST encountered group member, which we
 *     call the "anchor"). Only the anchor draws a 2D badge / 3D sprite.
 *   • `groupKey` is a stable string ("g0", "g1", … for groups; "p3", "p7", …
 *     for standalone polys) — used by floor target chips so the same key can
 *     filter a whole group at once.
 */
function computeRoomNumbering(faceCount, groups) {
    const safeGroups = Array.isArray(groups) ? groups.filter((g) => Array.isArray(g) && g.length > 0) : [];
    // Map polyIndex → groupIndex (or null)
    const polyToGroup = new Array(faceCount).fill(null);
    safeGroups.forEach((group, gIdx) => {
        group.forEach((polyIdx) => {
            if (polyIdx >= 0 && polyIdx < faceCount && polyToGroup[polyIdx] === null) {
                polyToGroup[polyIdx] = gIdx;
            }
        });
    });
    const result = new Array(faceCount).fill(null);
    const groupNumberAssigned = new Array(safeGroups.length).fill(null);
    let nextNumber = 1;
    for (let polyIdx = 0; polyIdx < faceCount; polyIdx += 1) {
        const gIdx = polyToGroup[polyIdx];
        if (gIdx !== null) {
            if (groupNumberAssigned[gIdx] === null) {
                groupNumberAssigned[gIdx] = { number: nextNumber, anchor: polyIdx };
                nextNumber += 1;
                result[polyIdx] = { displayNumber: groupNumberAssigned[gIdx].number, isGroupAnchor: true, groupKey: `g${gIdx}` };
            } else {
                result[polyIdx] = { displayNumber: groupNumberAssigned[gIdx].number, isGroupAnchor: false, groupKey: `g${gIdx}` };
            }
        } else {
            result[polyIdx] = { displayNumber: nextNumber, isGroupAnchor: true, groupKey: `p${polyIdx}` };
            nextNumber += 1;
        }
    }
    return result;
}

/**
 * Draw a numbered circular badge at the centroid of each detected room.
 * Indexes match `getRoomFloorFaces(plan)` order — the same order used by
 * the per-room floor target chips in the Surfaces panel, so badge "1"
 * always refers to "Pièce 1" in the finishes UI.
 */
function drawRoomNumberBadges(ctx, faces, viewport, language = "fr", numbering = null) {
    if (!Array.isArray(faces) || faces.length === 0) return;
    faces.forEach((face, idx) => {
        if (!Array.isArray(face) || face.length < 3) return;
        // Skip polygons that are NOT the anchor of their group — only one
        // badge per logical room (a merged group keeps a single label).
        const entry = numbering ? numbering[idx] : null;
        if (entry && !entry.isGroupAnchor) return;
        const displayNum = entry ? entry.displayNumber : idx + 1;
        const projected = projectPlannerCanvasPolygon(face, viewport);
        // For non-convex shapes (L/U/T) the math centroid can fall OUTSIDE
        // the polygon, putting the badge over the neighbouring room. Use a
        // pole-of-inaccessibility approximation so the anchor is guaranteed
        // to land deep inside its own polygon.
        const anchor = getPolygonInteriorAnchor(projected);
        const centroid = { x: anchor.x, y: anchor.y };
        const projBounds = projected.reduce((acc, point) => ({
            minX: Math.min(acc.minX, point.x),
            maxX: Math.max(acc.maxX, point.x),
            minY: Math.min(acc.minY, point.y),
            maxY: Math.max(acc.maxY, point.y)
        }), { minX: Infinity, maxX: -Infinity, minY: Infinity, maxY: -Infinity });
        const availW = projBounds.maxX - projBounds.minX;
        const availH = projBounds.maxY - projBounds.minY;
        // Skip only if the room is truly unrenderable (a sliver). Small
        // closets / mechanical chases still deserve a "Pièce N" label so the
        // user can see they are counted as rooms — we just shrink the badge.
        if (availW < 14 || availH < 14) return;
        const compact = availW < 36 || availH < 36;

        // Single white tag "Pièce N" — the dark numbered pill was redundant
        // with this label and only added visual clutter.
        const cx = centroid.x;
        const cy = compact ? centroid.y : Math.max(projBounds.minY + 14, centroid.y - 14);
        const tag = language === "en" ? "Room" : "Pièce";
        const tagText = compact ? `${displayNum}` : `${tag} ${displayNum}`;

        ctx.save();
        ctx.font = compact ? "700 9px Segoe UI" : "700 11px Segoe UI";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        const tw = ctx.measureText(tagText).width;
        const pad = compact ? 4 : 7;
        const rectW = tw + pad * 2;
        const rectH = compact ? 14 : 18;
        const rectX = cx - rectW / 2;
        const rectY = cy - rectH / 2;
        ctx.shadowColor = "rgba(15,23,42,0.30)";
        ctx.shadowBlur = 5;
        ctx.shadowOffsetY = 1.5;
        ctx.fillStyle = "rgba(248, 250, 252, 0.96)";
        ctx.strokeStyle = "rgba(15, 23, 42, 0.45)";
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.roundRect ? ctx.roundRect(rectX, rectY, rectW, rectH, 6) : ctx.rect(rectX, rectY, rectW, rectH);
        ctx.fill();
        ctx.shadowColor = "transparent";
        ctx.shadowBlur = 0;
        ctx.shadowOffsetY = 0;
        ctx.stroke();
        ctx.fillStyle = "rgba(15, 23, 42, 0.92)";
        ctx.fillText(tagText, cx, cy + 1);
        ctx.restore();
    });
}

function drawRoomMeasurementBadges(ctx, faces, viewport, pixelsPerFoot, language = "fr") {
    if (!Array.isArray(faces) || faces.length === 0 || !pixelsPerFoot) {
        return;
    }
    const unit = language === "en" ? "ft" : "pi";
    const areaUnit = language === "en" ? "sq ft" : "pi²";

    faces.forEach((face) => {
        if (!Array.isArray(face) || face.length < 3) return;

        // World-space metrics (so they don't change with zoom).
        let minX = Number.POSITIVE_INFINITY;
        let maxX = Number.NEGATIVE_INFINITY;
        let minY = Number.POSITIVE_INFINITY;
        let maxY = Number.NEGATIVE_INFINITY;
        let twiceArea = 0;
        for (let i = 0; i < face.length; i += 1) {
            const a = face[i];
            const b = face[(i + 1) % face.length];
            if (a.x < minX) minX = a.x;
            if (a.x > maxX) maxX = a.x;
            if (a.y < minY) minY = a.y;
            if (a.y > maxY) maxY = a.y;
            twiceArea += (a.x * b.y) - (b.x * a.y);
        }
        const widthFeet = (maxX - minX) / pixelsPerFoot;
        const lengthFeet = (maxY - minY) / pixelsPerFoot;
        const areaSqFt = Math.abs(twiceArea) / 2 / (pixelsPerFoot ** 2);
        if (!Number.isFinite(widthFeet) || !Number.isFinite(lengthFeet) || areaSqFt <= 0) return;

        const projected = projectPlannerCanvasPolygon(face, viewport);
        const centroid = buildPolygonCentroid(projected);
        if (!centroid) return;

        const projBounds = projected.reduce((acc, point) => ({
            minX: Math.min(acc.minX, point.x),
            maxX: Math.max(acc.maxX, point.x),
            minY: Math.min(acc.minY, point.y),
            maxY: Math.max(acc.maxY, point.y)
        }), {
            minX: Number.POSITIVE_INFINITY,
            maxX: Number.NEGATIVE_INFINITY,
            minY: Number.POSITIVE_INFINITY,
            maxY: Number.NEGATIVE_INFINITY
        });

        const availableWidth = Math.max((projBounds.maxX - projBounds.minX) - 8, 0);
        const availableHeight = Math.max((projBounds.maxY - projBounds.minY) - 8, 0);

        // Adaptive layout: compact single-line badge for small rooms.
        const compact = availableWidth < 130 || availableHeight < 48;
        // Hard floor — below this the room is genuinely too tiny on screen.
        if (availableWidth < 40 || availableHeight < 22) return;

        const widthLabel = `${widthFeet.toFixed(widthFeet >= 10 ? 1 : 2)} × ${lengthFeet.toFixed(lengthFeet >= 10 ? 1 : 2)} ${unit}`;
        const areaLabel = `${Math.round(areaSqFt)} ${areaUnit}`;

        ctx.save();
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";

        const primaryFontSize = compact ? 11 : 14;
        const secondaryFontSize = compact ? 9 : 11;
        ctx.font = `700 ${primaryFontSize}px Segoe UI`;
        const widthTextWidth = ctx.measureText(widthLabel).width;
        ctx.font = `600 ${secondaryFontSize}px Segoe UI`;
        const areaTextWidth = ctx.measureText(areaLabel).width;
        const padding = compact ? 8 : 14;
        const contentWidth = Math.max(widthTextWidth, areaTextWidth);
        const badgeWidth = Math.min(contentWidth + (padding * 2), Math.max(availableWidth, contentWidth + 4));
        const badgeHeight = compact ? 30 : 42;

        // If the rendered badge would still overflow the room, skip.
        if (badgeHeight > availableHeight + 8) {
            ctx.restore();
            return;
        }

        const badgeCenterX = Math.min(
            projBounds.maxX - (badgeWidth / 2) - 8,
            Math.max(projBounds.minX + (badgeWidth / 2) + 8, centroid.x)
        );
        const badgeCenterY = Math.min(
            projBounds.maxY - (badgeHeight / 2) - 8,
            Math.max(projBounds.minY + (badgeHeight / 2) + 8, centroid.y)
        );
        const badgeX = badgeCenterX - (badgeWidth / 2);
        const badgeY = badgeCenterY - (badgeHeight / 2);

        ctx.shadowColor = PLANNER_CANVAS_COLORS.roomBadgeShadow;
        ctx.shadowBlur = 14;
        ctx.shadowOffsetX = 0;
        ctx.shadowOffsetY = 6;
        drawRoundedRectPath(ctx, badgeX, badgeY, badgeWidth, badgeHeight, compact ? 10 : 14);
        ctx.fillStyle = PLANNER_CANVAS_COLORS.roomBadgeBackground;
        ctx.fill();
        ctx.shadowColor = "transparent";
        ctx.shadowBlur = 0;
        ctx.shadowOffsetX = 0;
        ctx.shadowOffsetY = 0;
        ctx.strokeStyle = PLANNER_CANVAS_COLORS.roomBadgeBorder;
        ctx.lineWidth = 1;
        ctx.stroke();

        ctx.fillStyle = PLANNER_CANVAS_COLORS.roomBadgeText;
        ctx.font = `700 ${primaryFontSize}px Segoe UI`;
        ctx.fillText(widthLabel, badgeCenterX, badgeCenterY - (compact ? 5 : 7));
        ctx.fillStyle = PLANNER_CANVAS_COLORS.roomBadgeMeta;
        ctx.font = `600 ${secondaryFontSize}px Segoe UI`;
        ctx.fillText(areaLabel, badgeCenterX, badgeCenterY + (compact ? 7 : 9));

        ctx.restore();
    });
}

function drawGrid(ctx, canvas, viewport = { scale: 1, offsetX: 0, offsetY: 0 }) {
    ctx.save();
    const majorStep = GRID_SIZE * 4;
    const worldStartX = Math.floor(((-viewport.offsetX / viewport.scale) - majorStep) / GRID_SIZE) * GRID_SIZE;
    const worldEndX = Math.ceil((((canvas.width - viewport.offsetX) / viewport.scale) + majorStep) / GRID_SIZE) * GRID_SIZE;
    const worldStartY = Math.floor(((-viewport.offsetY / viewport.scale) - majorStep) / GRID_SIZE) * GRID_SIZE;
    const worldEndY = Math.ceil((((canvas.height - viewport.offsetY) / viewport.scale) + majorStep) / GRID_SIZE) * GRID_SIZE;

    for (let x = worldStartX; x <= worldEndX; x += GRID_SIZE) {
        const isMajor = x % majorStep === 0;
        const screenX = (x * viewport.scale) + viewport.offsetX;
        ctx.strokeStyle = isMajor ? PLANNER_CANVAS_COLORS.gridMajor : PLANNER_CANVAS_COLORS.gridMinor;
        ctx.lineWidth = isMajor ? 1.2 : 1;
        ctx.beginPath();
        ctx.moveTo(screenX, 0);
        ctx.lineTo(screenX, canvas.height);
        ctx.stroke();
    }

    for (let y = worldStartY; y <= worldEndY; y += GRID_SIZE) {
        const isMajor = y % majorStep === 0;
        const screenY = (y * viewport.scale) + viewport.offsetY;
        ctx.strokeStyle = isMajor ? PLANNER_CANVAS_COLORS.gridMajor : PLANNER_CANVAS_COLORS.gridMinor;
        ctx.lineWidth = isMajor ? 1.2 : 1;
        ctx.beginPath();
        ctx.moveTo(0, screenY);
        ctx.lineTo(canvas.width, screenY);
        ctx.stroke();
    }

    ctx.restore();
}

function drawSegments(ctx, items, color, lineWidth) {
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = lineWidth;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    items.forEach((item) => {
        ctx.beginPath();
        ctx.moveTo(item.x1, item.y1);
        ctx.lineTo(item.x2, item.y2);
        ctx.stroke();
    });

    ctx.restore();
}

function drawMeasurements(ctx, items, colors, options = {}) {
    const { roomCentroid = null } = options;

    items.forEach((item) => {
        const label = formatLengthLabel(item.lengthFeet);
        const anchor = getMeasurementAnchor(item, {
            offset: item.type === "wall" ? 28 : 24,
            roomCentroid
        });
        drawMeasurementPill(ctx, label, anchor, colors);
    });
}

function drawHighlightedSegment(ctx, item, color) {
    if (!item) {
        return;
    }

    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = 8;
    ctx.globalAlpha = 0.18;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(item.x1, item.y1);
    ctx.lineTo(item.x2, item.y2);
    ctx.stroke();
    ctx.restore();
}

function drawOpeningPlacementGuide(ctx, wall, anchorPoint, isCommitted = false) {
    if (!wall) {
        return;
    }

    ctx.save();
    ctx.strokeStyle = isCommitted ? "rgba(47, 107, 87, 0.34)" : "rgba(127, 175, 214, 0.28)";
    ctx.lineWidth = isCommitted ? 12 : 10;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(wall.x1, wall.y1);
    ctx.lineTo(wall.x2, wall.y2);
    ctx.stroke();

    ctx.strokeStyle = isCommitted ? "rgba(47, 107, 87, 0.92)" : "rgba(90, 138, 177, 0.94)";
    ctx.lineWidth = isCommitted ? 3.8 : 3.2;
    ctx.beginPath();
    ctx.moveTo(wall.x1, wall.y1);
    ctx.lineTo(wall.x2, wall.y2);
    ctx.stroke();

    if (anchorPoint) {
        ctx.fillStyle = isCommitted ? "rgba(47, 107, 87, 0.98)" : "rgba(90, 138, 177, 0.98)";
        ctx.beginPath();
        ctx.arc(anchorPoint.x, anchorPoint.y, isCommitted ? 5 : 4.5, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = "rgba(255, 250, 244, 0.94)";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(anchorPoint.x, anchorPoint.y, isCommitted ? 7.5 : 7, 0, Math.PI * 2);
        ctx.stroke();
    }

    ctx.restore();
}

function drawPreviewSegment(ctx, startPoint, endPoint, mode) {
    if (!startPoint || !endPoint) {
        return;
    }

    const previewColor = mode === "door"
        ? PLANNER_CANVAS_COLORS.door
        : mode === "window"
            ? PLANNER_CANVAS_COLORS.window
            : PLANNER_CANVAS_COLORS.wall;
    const previewWidth = mode === "wall" ? 3 : 5;

    ctx.save();
    ctx.strokeStyle = previewColor;
    ctx.lineWidth = previewWidth;
    ctx.globalAlpha = 0.55;
    ctx.setLineDash([8, 6]);
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(startPoint.x, startPoint.y);
    ctx.lineTo(endPoint.x, endPoint.y);
    ctx.stroke();
    ctx.restore();
}

function drawPendingPoint(ctx, pendingPoint) {
    if (!pendingPoint) {
        return;
    }

    ctx.save();
    ctx.fillStyle = PLANNER_CANVAS_COLORS.pendingPoint;
    ctx.beginPath();
    ctx.arc(pendingPoint.x, pendingPoint.y, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
}

function drawCameraPreview(ctx, startPoint, endPoint) {
    if (!startPoint || !endPoint) {
        return;
    }

    ctx.save();
    ctx.strokeStyle = "#60a5fa";
    ctx.fillStyle = "#dbeafe";
    ctx.lineWidth = 2;
    ctx.globalAlpha = 0.88;
    ctx.setLineDash([6, 5]);
    ctx.beginPath();
    ctx.moveTo(startPoint.x, startPoint.y);
    ctx.lineTo(endPoint.x, endPoint.y);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.beginPath();
    ctx.arc(startPoint.x, startPoint.y, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
}

// Top-down 2D rendering for catalog-placed fixtures (windows-as-objects and
// stairs that don't live on a wall segment). Operates on plannerSceneLayout
// fixtures whose `center` is in *feet, relative to the footprint bbox center*.
// We re-anchor them to world pixels via (centerX/Y + center.x/z * pixelsPerFoot)
// then project through plannerCanvasViewport just like walls/doors/windows.
function drawPlannerFixturesOverlay(ctx, fixtures, roomFootprint, pixelsPerFoot, viewport, selectedFixtureId = null) {
    if (!Array.isArray(fixtures) || fixtures.length === 0 || !Array.isArray(roomFootprint) || roomFootprint.length < 3) {
        return;
    }

    const xs = roomFootprint.map((p) => p.x);
    const ys = roomFootprint.map((p) => p.y);
    const bboxCenterX = (Math.min(...xs) + Math.max(...xs)) / 2;
    const bboxCenterY = (Math.min(...ys) + Math.max(...ys)) / 2;
    const ppf = Number(pixelsPerFoot) > 0 ? Number(pixelsPerFoot) : 20;
    const scale = (viewport && Number.isFinite(viewport.scale)) ? viewport.scale : 1;

    fixtures.forEach((fixture) => {
        const kind = String(fixture?.kind || "").toLowerCase();
        const isWindow = kind.startsWith("window") || kind === "fenetre";
        const isStair = kind.startsWith("stair") || kind === "escalier" || kind === "staircase";

        // Only draw catalog windows and stairs in 2D for now — other fixtures
        // (sofas, cabinets, beds) stay 3D-only to keep the floor plan readable.
        if (!isWindow && !isStair) {
            return;
        }

        const cx = Number(fixture?.center?.x);
        const cz = Number(fixture?.center?.z);
        const width = Number(fixture?.width) || 2;
        const depth = Number(fixture?.depth) || 2;

        if (!Number.isFinite(cx) || !Number.isFinite(cz)) {
            return;
        }

        const worldPx = bboxCenterX + (cx * ppf);
        const worldPy = bboxCenterY + (cz * ppf);
        const projected = projectPlannerCanvasPoint({ x: worldPx, y: worldPy }, viewport);

        if (!projected) {
            return;
        }

        const w = width * ppf * scale;
        const d = depth * ppf * scale;
        const yaw = Number(fixture?.yaw) || 0;

        ctx.save();
        ctx.translate(projected.x, projected.y);
        ctx.rotate(yaw);

        const isSelected = selectedFixtureId && fixture.id === selectedFixtureId;

        if (isSelected) {
            ctx.save();
            ctx.strokeStyle = "rgba(245, 158, 11, 0.95)";
            ctx.lineWidth = 3;
            ctx.setLineDash([6, 4]);
            ctx.strokeRect(-w / 2 - 4, -d / 2 - 4, w + 8, d + 8);
            ctx.restore();
        }

        if (isStair) {
            // Brown footprint with diagonal "tread" hatching and an up-arrow.
            ctx.fillStyle = "rgba(120, 72, 32, 0.32)";
            ctx.strokeStyle = "rgba(120, 72, 32, 0.92)";
            ctx.lineWidth = 1.5;
            ctx.fillRect(-w / 2, -d / 2, w, d);
            ctx.strokeRect(-w / 2, -d / 2, w, d);

            const spiral = kind.includes("spiral");
            if (spiral) {
                ctx.beginPath();
                ctx.arc(0, 0, Math.min(w, d) / 2 - 1, 0, Math.PI * 2);
                ctx.stroke();
                ctx.beginPath();
                ctx.arc(0, 0, 3, 0, Math.PI * 2);
                ctx.fillStyle = "rgba(120, 72, 32, 0.85)";
                ctx.fill();
            } else {
                // Tread lines along the run (long axis = depth).
                const treadCount = Math.max(4, Math.round(depth));
                ctx.beginPath();
                for (let i = 1; i < treadCount; i += 1) {
                    const y = -d / 2 + (i * d) / treadCount;
                    ctx.moveTo(-w / 2, y);
                    ctx.lineTo(w / 2, y);
                }
                ctx.stroke();

                // Up-arrow pointing toward the top of the run.
                ctx.strokeStyle = "rgba(72, 36, 8, 0.95)";
                ctx.lineWidth = 2;
                ctx.beginPath();
                ctx.moveTo(0, d / 2 - 2);
                ctx.lineTo(0, -d / 2 + 4);
                ctx.lineTo(-w / 4, -d / 2 + 4 + w / 4);
                ctx.moveTo(0, -d / 2 + 4);
                ctx.lineTo(w / 4, -d / 2 + 4 + w / 4);
                ctx.stroke();
            }

            ctx.fillStyle = "rgba(30, 18, 6, 0.95)";
            ctx.font = "bold 10px Segoe UI";
            ctx.textAlign = "center";
            ctx.textBaseline = "middle";
            ctx.rotate(-yaw);
            ctx.fillText("↑", 0, 0);
        } else if (isWindow) {
            // Cyan glass fill, gold frame, double-line glazing in the middle.
            ctx.fillStyle = "rgba(125, 211, 252, 0.40)";
            ctx.strokeStyle = "rgba(202, 138, 4, 0.95)";
            ctx.lineWidth = 2;
            ctx.fillRect(-w / 2, -d / 2, w, d);
            ctx.strokeRect(-w / 2, -d / 2, w, d);

            ctx.strokeStyle = "rgba(56, 189, 248, 0.95)";
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(-w / 2, -d / 6);
            ctx.lineTo(w / 2, -d / 6);
            ctx.moveTo(-w / 2, d / 6);
            ctx.lineTo(w / 2, d / 6);
            ctx.stroke();

            const isBasement = kind.includes("basement") || kind.includes("hopper") || kind.includes("egress");
            if (isBasement) {
                ctx.fillStyle = "rgba(15, 23, 42, 0.85)";
                ctx.font = "bold 9px Segoe UI";
                ctx.textAlign = "center";
                ctx.textBaseline = "middle";
                ctx.rotate(-yaw);
                ctx.fillText("B", 0, 0);
            }
        }

        ctx.restore();
    });
}

function drawCameraMarkers(ctx, cameras = []) {
    ctx.save();
    ctx.font = "11px Segoe UI";
    ctx.textAlign = "center";
    ctx.textBaseline = "bottom";

    cameras.forEach((camera, index) => {
        ctx.strokeStyle = "rgba(96, 165, 250, 0.86)";
        ctx.fillStyle = "rgba(15, 23, 42, 0.92)";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(camera.x, camera.y);
        ctx.lineTo(camera.lookAtX, camera.lookAtY);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(camera.x, camera.y, 10, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = "rgba(186, 230, 253, 0.95)";
        ctx.stroke();
        ctx.fillStyle = "#e0f2fe";
        ctx.fillText(`C${index + 1}`, camera.x, camera.y + 4);
    });

    ctx.restore();
}

function getModeLabel(mode, language = "fr") {
    if (mode === "camera") {
        return translateUiLabel(language, "Caméra");
    }

    if (mode === "door") {
        return translateUiLabel(language, "Porte");
    }

    if (mode === "window") {
        return translateUiLabel(language, "Fenêtre");
    }

    return translateUiLabel(language, "Mur");
}

function formatLengthLabel(lengthFeet) {
    const feet = Number(lengthFeet).toFixed(1).replace(/\.0$/, "");
    const meters = (Number(lengthFeet) * FEET_TO_METERS).toFixed(2);
    return `${feet} pi / ${meters} m`;
}

function parseLengthInput(rawValue) {
    if (typeof rawValue !== "string") {
        return DEFAULT_LENGTH_FEET;
    }

    const normalizedValue = rawValue.replace(",", ".").trim();

    if (!normalizedValue) {
        return DEFAULT_LENGTH_FEET;
    }

    const parsedValue = Number(normalizedValue);

    return Number.isFinite(parsedValue) && parsedValue > 0 ? parsedValue : DEFAULT_LENGTH_FEET;
}

// For walls we want "empty input" to mean "derive length from cursor distance"
// instead of forcing the default 10 ft. Returns 0 to signal auto-length.
function parseWallLengthInput(rawValue) {
    if (typeof rawValue !== "string") {
        return 0;
    }

    const normalizedValue = rawValue.replace(",", ".").trim();

    if (!normalizedValue) {
        return 0;
    }

    const parsedValue = Number(normalizedValue);

    return Number.isFinite(parsedValue) && parsedValue > 0 ? parsedValue : 0;
}

// Snap target onto the dominant axis from start so walls drawn freehand come
// out perfectly horizontal or vertical. Hold Shift to bypass and draw at any
// angle. Real-world rooms are 99% orthogonal, so this is the right default.
function snapToOrthogonalAxis(startPoint, targetPoint, freeAngle = false) {
    if (freeAngle) {
        return targetPoint;
    }

    const dx = targetPoint.x - startPoint.x;
    const dy = targetPoint.y - startPoint.y;

    if (dx === 0 && dy === 0) {
        return targetPoint;
    }

    return Math.abs(dx) >= Math.abs(dy)
        ? { x: targetPoint.x, y: startPoint.y }
        : { x: startPoint.x, y: targetPoint.y };
}

function distanceToSegment(point, segment) {
    const segmentLengthSquared = ((segment.x2 - segment.x1) ** 2) + ((segment.y2 - segment.y1) ** 2);

    if (segmentLengthSquared === 0) {
        return Math.hypot(point.x - segment.x1, point.y - segment.y1);
    }

    const projection = Math.max(
        0,
        Math.min(
            1,
            (((point.x - segment.x1) * (segment.x2 - segment.x1)) + ((point.y - segment.y1) * (segment.y2 - segment.y1))) / segmentLengthSquared
        )
    );

    const projectedX = segment.x1 + projection * (segment.x2 - segment.x1);
    const projectedY = segment.y1 + projection * (segment.y2 - segment.y1);

    return Math.hypot(point.x - projectedX, point.y - projectedY);
}

function distanceBetweenPoints(pointA, pointB) {
    return Math.hypot(pointA.x - pointB.x, pointA.y - pointB.y);
}

function isOpeningMode(modeValue) {
    return modeValue === "door" || modeValue === "window";
}

function computeScaledEndPoint(startPoint, targetPoint, lengthFeet, pixelsPerFoot = SCALE) {
    const deltaX = targetPoint.x - startPoint.x;
    const deltaY = targetPoint.y - startPoint.y;
    const distance = Math.hypot(deltaX, deltaY);
    const hasExplicitLength = Number.isFinite(lengthFeet) && lengthFeet > 0;
    // When the caller doesn't pass an explicit length, derive it from the actual
    // cursor distance (rounded to 0.1 ft) so click-and-click drawing matches
    // what the user sees on screen instead of forcing a fixed 10 ft default.
    const cursorLengthFeet = Math.max(Math.round((distance / pixelsPerFoot) * 10) / 10, 0.5);
    const safeLengthFeet = hasExplicitLength ? lengthFeet : cursorLengthFeet;
    const lengthPixels = safeLengthFeet * pixelsPerFoot;

    if (distance === 0) {
        return {
            x: Math.round(startPoint.x + lengthPixels),
            y: startPoint.y,
            lengthFeet: safeLengthFeet,
            lengthPixels
        };
    }

    return {
        x: Math.round(startPoint.x + (deltaX / distance) * lengthPixels),
        y: Math.round(startPoint.y + (deltaY / distance) * lengthPixels),
        lengthFeet: safeLengthFeet,
        lengthPixels
    };
}

function getNextSegmentId(plan = {}) {
    // nextIdRef is shared between segment ids (numeric) AND symbol ids
    // (strings like "sym-7"). We must also scan plannerSymbols and pick the
    // numeric tail, otherwise reloading a plan resets the counter low and
    // new symbols collide with existing ones (causing several symbols to
    // light up as "selected" because they share the same id).
    const symbolNums = (plan.plannerSymbols || []).map((item) => {
        if (typeof item?.id === "string") {
            const m = item.id.match(/(\d+)\s*$/);
            return m ? Number(m[1]) : 0;
        }
        return Number(item?.id) || 0;
    });
    return Math.max(
        0,
        ...(plan.walls || []).map((item) => Number(item.id) || 0),
        ...(plan.doors || []).map((item) => Number(item.id) || 0),
        ...(plan.windows || []).map((item) => Number(item.id) || 0),
        ...symbolNums
    ) + 1;
}

function getNextCameraId(cameras = []) {
    return Math.max(0, ...cameras.map((camera) => Number(camera.id) || 0)) + 1;
}

function RoomEditor({ onPlanChange, onSelectionChange, language, photoGuidance = null, plan: initialPlan, requestAiJson = null, onPrepareEstimateFromPlan = null }) {
    const [isPlannerAideOpen, setIsPlannerAideOpen] = useState(false);
    const normalizedIncomingPlan = useMemo(() => normalizePlanState(initialPlan), [initialPlan]);
    const tx = (value) => translateUiLabel(language, value);
    const canvasRef = useRef(null);
    const canvasStageRef = useRef(null);
    const photoTextureBaseIdRef = useRef(`planner-photo-texture-${Math.random().toString(36).slice(2, 10)}`);
    const nextIdRef = useRef(getNextSegmentId(normalizedIncomingPlan));
    const nextCameraIdRef = useRef(getNextCameraId(normalizedIncomingPlan.cameras));
    const nextPlacementFixtureIdRef = useRef(1);
    const previewDragRef = useRef(null);
    const orbitRafRef = useRef(null);
    const openingDragRef = useRef(null);
    // Drag state for moving a placement fixture (catalog window / stair)
    // directly on the 2D canvas. { pointerId, fixtureId, bboxCenter, pixelsPerFoot, startedDragging }
    const placementDragRef = useRef(null);
    // Drag state for moving a planner symbol (outlet, switch, light, sink,
    // toilet, drain, vent, etc.) on the 2D canvas. We capture the offset
    // between the cursor and the symbol's anchor so it follows the cursor
    // relative to the grab point instead of teleporting.
    // { pointerId, symbolId, grabOffsetX, grabOffsetY, startedDragging }
    const symbolDragRef = useRef(null);
    // Tracks the very first vertex of the active wall-drawing chain so that
    // clicking back on it (or close to it, within ANCHOR_TOLERANCE) closes the
    // loop and stops chaining instead of starting a new wall.
    const chainStartPointRef = useRef(null);
    const additionalPlacementFixtureIdsRef = useRef(new Set());

    const updateManualPlacementOverrideRef = useRef(null);
    const stableUpdateOverride = useCallback((fixtureId, patch) => updateManualPlacementOverrideRef.current?.(fixtureId, patch), []);
    const stableSelectFixture = useCallback((id) => setSelectedPlacementFixtureId(id), []);
    const stableWallClick = useCallback((wallIndex, info) => {
        if (wallIndex == null || !info) {
            setWallContextMenu(null);
            return;
        }
        setWallContextMenu({ wallIndex, screenX: info.screenX, screenY: info.screenY });
    }, []);

    function focusCameraOnWall(wallIndex) {
        if (!plannerSceneLayout?.walls?.[wallIndex]) {
            return;
        }
        const wall = plannerSceneLayout.walls[wallIndex];
        const inwardNormal = wall.inwardNormal || { x: 0, z: 1 };
        // Place camera on the inward side, looking back at the wall surface.
        const yaw = Math.atan2(inwardNormal.x, inwardNormal.z);
        const pitch = 0.12;
        const zoom = wall.length > 12 ? 0.95 : (wall.length > 8 ? 1.05 : 1.18);
        setPreviewNavigationMode("orbit");
        setActivePreviewCameraId(null);
        setPreviewOrbit({ yaw, pitch, zoom, panX: 0, panZ: 0 });
    }
    const stableGizmoScreenPos = useCallback((pos) => {
        setGizmoScreenPos(pos);
    }, []);
    const [planScale] = useState(() => normalizedIncomingPlan.scale);
    const [walls, setWalls] = useState(() => normalizedIncomingPlan.walls);
    const [doors, setDoors] = useState(() => normalizedIncomingPlan.doors);
    const [windows, setWindows] = useState(() => normalizedIncomingPlan.windows);
    const [roomMeta, setRoomMeta] = useState(() => normalizedIncomingPlan.roomMeta || { widthFeet: null, depthFeet: null, heightFeet: null });
    const [undoneItems, setUndoneItems] = useState([]);
    const [actionHistory, setActionHistory] = useState([]);
    const [mode, setMode] = useState("wall");
    const [viewMode, setViewMode] = useState("2d");
    const [pendingPoint, setPendingPoint] = useState(null);
    const [pendingOpeningPlacement, setPendingOpeningPlacement] = useState(null);
    const [hoveredOpeningPlacement, setHoveredOpeningPlacement] = useState(null);
    const [draftLengthFeet, setDraftLengthFeet] = useState(String(DEFAULT_LENGTH_FEET));
    const [floatingEditorPosition, setFloatingEditorPosition] = useState(null);
    const [selectedItem, setSelectedItem] = useState(null);
    const [selectedLengthFeet, setSelectedLengthFeet] = useState(String(DEFAULT_LENGTH_FEET));
    const [pointerPoint, setPointerPoint] = useState(null);
    const [hoveredItem, setHoveredItem] = useState(null);
    const [isEditMode, setIsEditMode] = useState(false);
    const [isPlannerInspectorOpen, setIsPlannerInspectorOpen] = useState(false);
    const [planVolumeBannerDismissed, setPlanVolumeBannerDismissed] = useState(false);
    useEffect(() => {
        if (planVolumeBannerDismissed) return undefined;
        const handle = setTimeout(() => setPlanVolumeBannerDismissed(true), 6000);
        return () => clearTimeout(handle);
    }, [planVolumeBannerDismissed]);
    const [isQuickStartOpen, setIsQuickStartOpen] = useState(false);
    // AI Plan generator — user types a prompt like "5x8 salle de bain
    // pratique" or "appartement 3 1/2 fonctionnel" and the backend returns
    // a full plan (walls, doors, windows, MEP symbols) that we apply.
    const [isAiPlanOpen, setIsAiPlanOpen] = useState(false);
    const [aiPlanPrompt, setAiPlanPrompt] = useState("");
    const [aiPlanBusy, setAiPlanBusy] = useState(false);
    const [aiPlanError, setAiPlanError] = useState("");
    const [aiPlanSummary, setAiPlanSummary] = useState("");
    const [showMeasurements, setShowMeasurements] = useState(true);
    // Architect-style cotation chains around the outside of the plan: total
    // bounding-box dimensions on top and left, and individual segment lengths
    // along the perimeter. Useful for permits and contractor handoffs.
    const [showExteriorDims, setShowExteriorDims] = useState(false);
    // Whether numbered badges (Pièce 1, 2, …) overlay each detected room on
    // the 2D planner board. Helps the user pick the correct room number in
    // the per-room floor target chips and in promenade mode. Default ON.
    const [showRoomNumbers, setShowRoomNumbers] = useState(true);
    // Bulk room-kind picker next to the Plan 2D / Volume 3D toggle. Lets the
    // user mark every room currently on the canvas as the same kind in one
    // click (typical use: tag every room of a basement floor as "Sous-sol"
    // so the C-28 R-14 acoustique ceiling kit kicks in everywhere).
    const [floorPickerOpen, setFloorPickerOpen] = useState(false);
    // Current floor level for the visible canvas. Affects ceiling insulation
    // and structural framing: basement → R-14 acoustique + foam wall + hopper
    // windows; 1er/2e étage → standard inter-floor assembly; sous-toit →
    // attic R-50+ batt + roof framing. Stored locally for now (single value
    // per plan, since multi-floor plans aren't yet supported).
    const [plannerFloorLevel, setPlannerFloorLevel] = useState(() => {
        const raw = normalizedIncomingPlan?.plannerFloorLevel;
        return typeof raw === "string" ? raw : "";
    });
    // Floor-level options (impact insulation + structure).
    const FLOOR_LEVEL_OPTIONS = useMemo(() => ([
        { id: "basement", labelFr: "Sous-sol",    labelEn: "Basement",   icon: "🏚️" },
        { id: "floor1",   labelFr: "1er étage",   labelEn: "1st floor",  icon: "🏠" },
        { id: "floor2",   labelFr: "2e étage",    labelEn: "2nd floor",  icon: "🏢" },
        { id: "attic",    labelFr: "Sous-toit",   labelEn: "Attic",      icon: "🔺" }
    ]), []);
    const activeFloorLevelMeta = useMemo(
        () => FLOOR_LEVEL_OPTIONS.find((opt) => opt.id === plannerFloorLevel) || null,
        [FLOOR_LEVEL_OPTIONS, plannerFloorLevel]
    );
    useEffect(() => {
        if (!floorPickerOpen) return undefined;
        const handler = (event) => {
            if (event.target && typeof event.target.closest === "function" && event.target.closest(".planner-floor-picker-wrap")) {
                return;
            }
            setFloorPickerOpen(false);
        };
        document.addEventListener("mousedown", handler);
        return () => document.removeEventListener("mousedown", handler);
    }, [floorPickerOpen]);
    /* Symbol trade filter — restricts which planner symbol categories
       render on the 2D canvas. Lets the user (and the PDF export) split a
       single plan into per-trade views (electricity+heating vs plumbing)
       so symbols don't overlap and each contractor sees only their items.
       Value: "all" or one of the category ids ("elec","plomb","chauff","vent").
       Arrays of category ids are also supported by `drawPlannerSymbols`
       and are used internally by the PDF export to combine elec+chauff
       onto one page. */
    const [symbolTradeFilter, setSymbolTradeFilter] = useState("all");
    /* User-defined room merges. Each entry is an array of polyIndexes
       (matching `getRoomFloorFaces(plan)` order) that should be treated as
       ONE logical room — useful when an interior half-wall, island, or
       archway splits a polygon DCEL-wise but the user considers it as a
       single room. Polygons not listed in any group stay standalone.
       Numbering assigns the lowest unused ordinal to the first poly of
       each group, then propagates the same number to the rest of the
       group. NB: polyIndex is positional (DCEL order). It is stable as
       long as the wall topology doesn't change; we accept this limitation
       in v1. */
    const [roomGroups, setRoomGroups] = useState([]);
    const [elementSemantics, setElementSemantics] = useState(() => normalizedIncomingPlan.elementSemantics || {});
    const [plannerCameras, setPlannerCameras] = useState(() => normalizedIncomingPlan.cameras || []);
    const [roomDimensionInput, setRoomDimensionInput] = useState(() => formatRoomDimensionInput(normalizedIncomingPlan.roomMeta));
    const [selectedRoomStarterPresetId, setSelectedRoomStarterPresetId] = useState(() => findRoomStarterPresetByDimensions(formatRoomDimensionInput(normalizedIncomingPlan.roomMeta))?.id || "");
    const [roomPresetFeedback, setRoomPresetFeedback] = useState(null);
    const initialPlannerVisualMode = normalizePlannerVisualMode(normalizedIncomingPlan.planner3DVisualMode);
    const [plannerVisualMode, setPlannerVisualMode] = useState(initialPlannerVisualMode);
    const [plannerSurfaceColors, setPlannerSurfaceColors] = useState(() => {
        const defaults = {
            wallMaterialMode: "carrelage",
            wallPaintColor: "#f5f0e8",
            wallColor: "#f6f2eb", wallGrout: "#c4bfb4", wallFinish: "satiné", wallPose: "subway_offset",
            wallFormatId: "subway", wallTileWFt: 0.5, wallTileHFt: 0.25, wallTileWPx: 26, wallTileHPx: 13, wallGroutPx: 1,
            wallTargets: "all",
            floorMaterialMode: "carrelage",
            floorColor: "#cbb292", floorGrout: "#9a8468", floorFinish: "satiné", floorPose: "straight",
            floorFormatId: "medium", floorTileWFt: 1.0, floorTileHFt: 1.0, floorTileWPx: 52, floorTileHPx: 52, floorGroutPx: 1,
            cabinetDoorStyle: "standard", cabinetHandleStyle: "bar", cabinetColor: "#f5f2ec"
        };
        const incoming = normalizedIncomingPlan.plannerSurfaceColors;
        return incoming && typeof incoming === "object" ? { ...defaults, ...incoming } : defaults;
    });
    const [isSurfacePanelOpen, setIsSurfacePanelOpen] = useState(false);
    const [isSurfacePresetsOpen, setIsSurfacePresetsOpen] = useState(false);
    const [surfaceActiveTab, setSurfaceActiveTab] = useState("wall");
    const [photoMaterialFeedback, setPhotoMaterialFeedback] = useState(null);
    const [previewOrbit, setPreviewOrbit] = useState(() => getDefaultPlannerPreviewOrbit(initialPlannerVisualMode));
    const [previewOrbitTarget, setPreviewOrbitTarget] = useState(() => getDefaultPlannerPreviewOrbit(initialPlannerVisualMode));
    const [activePreviewCameraId, setActivePreviewCameraId] = useState(null);
    const [previewNavigationMode, setPreviewNavigationMode] = useState("orbit");
    const [activeWalkRoomNumber, setActiveWalkRoomNumber] = useState(null);
    const [fixedPreviewPresetId, setFixedPreviewPresetId] = useState(() => resolveDefaultFixedPresetId(initialPlannerVisualMode));
    const [plannerLocalPhotoGuidance, setPlannerLocalPhotoGuidance] = useState(null);
    const [resolvedPhotoGuidance, setResolvedPhotoGuidance] = useState(null);
    const photoGuidanceAnalyzeLockRef = useRef({ url: null, status: "idle" }); // status: idle | inflight | done | error
    const [plannerPhotoUploadError, setPlannerPhotoUploadError] = useState("");
    const [isPlannerPhotoLoading, setIsPlannerPhotoLoading] = useState(false);
    const [isPlannerPhotoAnalyzing, setIsPlannerPhotoAnalyzing] = useState(false);
    const [textureSettingsByFace, setTextureSettingsByFace] = useState(() => normalizedIncomingPlan.textureSettingsByFace && typeof normalizedIncomingPlan.textureSettingsByFace === "object" ? normalizedIncomingPlan.textureSettingsByFace : {});
    const [selectedTextureFaceKey, setSelectedTextureFaceKey] = useState(null);
    const [viewer3DMode, setViewer3DMode] = useState("plan");
    const [planner3DSnapshot, setPlanner3DSnapshot] = useState(() => normalizedIncomingPlan.planner3DSnapshot || "");
    const [multiViewSnapshots, setMultiViewSnapshots] = useState(() => normalizedIncomingPlan.multiViewSnapshots || null);
    const [isExportingPlanPdf, setIsExportingPlanPdf] = useState(false);
    /* Bumped by the PDF export flow to force PlannerRoomScene3D to
       recapture fresh multi-view snapshots, bypassing the one-shot
       guard so the PDF reflects the current scene (not stale cached
       images from earlier sessions). */
    const [snapshotCaptureNonce, setSnapshotCaptureNonce] = useState(0);
    const multiViewSnapshotsRef = useRef(multiViewSnapshots);
    useEffect(() => { multiViewSnapshotsRef.current = multiViewSnapshots; }, [multiViewSnapshots]);
    const [placementPrompt, setPlacementPrompt] = useState("");
    const [placementPromptFeedback, setPlacementPromptFeedback] = useState("");
    const [photoRenderResult, setPhotoRenderResult] = useState(null); // { imageUrl, modelIdentifier, materialDescription }
    const [isRenderingFromPhoto, setIsRenderingFromPhoto] = useState(false);
    const [photoRenderError, setPhotoRenderError] = useState("");
    const [photoRenderSliderPercent, setPhotoRenderSliderPercent] = useState(50);
    const [isQuickAddCatalogOpen, setIsQuickAddCatalogOpen] = useState(false);
    const [catalogActiveRoom, setCatalogActiveRoom] = useState("salon");
    const [catalogSearchQuery, setCatalogSearchQuery] = useState("");
    const [cabinetFillPickerMode, setCabinetFillPickerMode] = useState(null); // null | "both" | "base" | "upper"
    const [wallContextMenu, setWallContextMenu] = useState(null); // { wallIndex, screenX, screenY }
    const [gizmoScreenPos, setGizmoScreenPos] = useState(null); // { x, y, topEdgeX, topEdgeY, bottomX, bottomY, pxPerFt } | null
    const heightResizeDragRef = useRef(null); // { handle:'top'|'bottom', startY, startH, startBaseY, pxPerFt }
    const [constructionView, setConstructionView] = useState(true); // drywall finish by default (chantier look)
    // Hour of day driving the sun position/color in the 3D scene
    // (0 = midnight, 6 = sunrise, 13 = early afternoon, 18 = sunset, 22 = night).
    const [sunHour, setSunHour] = useState(13);
    const [isSunPickerOpen, setIsSunPickerOpen] = useState(false);
    // 2D MEP/electrical symbols (outlets, switches, lights, drains, faucets, etc.)
    // Each entry: { id, kind, x, y } — placed by clicking on the canvas while
    // the matching mode is active. Used for estimating fixture counts and for
    // permit-ready 2D layouts.
    const [plannerSymbols, setPlannerSymbols] = useState(() => Array.isArray(normalizedIncomingPlan.plannerSymbols) ? normalizedIncomingPlan.plannerSymbols : []);
    // BOM (métré) — type de pièce et exclusion par numéro de pièce.
    // Clés = numéros de badge stables tant que la topologie n'est pas modifiée.
    const [bomRoomKinds, setBomRoomKinds] = useState(() => (
        normalizedIncomingPlan.roomKinds && typeof normalizedIncomingPlan.roomKinds === "object"
            ? { ...normalizedIncomingPlan.roomKinds } : {}
    ));
    const [bomExcludedRooms, setBomExcludedRooms] = useState(() => (
        normalizedIncomingPlan.bomExcludedRooms && typeof normalizedIncomingPlan.bomExcludedRooms === "object"
            ? { ...normalizedIncomingPlan.bomExcludedRooms } : {}
    ));
    const [roomFloorFinishes, setRoomFloorFinishes] = useState(() => (
        normalizedIncomingPlan.roomFloorFinishes && typeof normalizedIncomingPlan.roomFloorFinishes === "object"
            ? { ...normalizedIncomingPlan.roomFloorFinishes } : {}
    ));
    // Option opt-in par pièce sous-sol : refaire la dalle de béton existante
    // (démo + reconstruction avec isolation R10 + treillis + béton coulé).
    const [basementSlabRedo, setBasementSlabRedo] = useState(() => (
        normalizedIncomingPlan.basementSlabRedo && typeof normalizedIncomingPlan.basementSlabRedo === "object"
            ? { ...normalizedIncomingPlan.basementSlabRedo } : {}
    ));
    const [bomItemOverrides, setBomItemOverrides] = useState(() => (
        normalizedIncomingPlan.bomItemOverrides && typeof normalizedIncomingPlan.bomItemOverrides === "object"
            ? { ...normalizedIncomingPlan.bomItemOverrides } : {}
    ));
    const [bomCustomItems, setBomCustomItems] = useState(() => (
        Array.isArray(normalizedIncomingPlan.bomCustomItems)
            ? normalizedIncomingPlan.bomCustomItems.map((ci) => ({ ...ci })) : []
    ));
    const [isBomCustomizerOpen, setIsBomCustomizerOpen] = useState(false);
    const [activeSymbolKind, setActiveSymbolKind] = useState(null);
    const [plannerLayoutFeedback, setPlannerLayoutFeedback] = useState("");
    const [autoLayoutRoomNumber, setAutoLayoutRoomNumber] = useState("");
    const [autoLayoutCategory, setAutoLayoutCategory] = useState("kitchen");
    const [photoReconstructionResult, setPhotoReconstructionResult] = useState(null);
    const [isReconstructingPhoto3D, setIsReconstructingPhoto3D] = useState(false);
    const [photoReconstructionError, setPhotoReconstructionError] = useState("");
    const [isPhotoGuidanceEnabled, setIsPhotoGuidanceEnabled] = useState(() => Boolean(photoGuidance?.imageUrl));
    const [manualPlacementOverrides, setManualPlacementOverrides] = useState(() => normalizedIncomingPlan.manualPlacementOverrides || {});
    const [liveDragOverride, setLiveDragOverride] = useState(null);
    const [additionalPlacementFixtures, setAdditionalPlacementFixtures] = useState(() => normalizedIncomingPlan.additionalPlacementFixtures || []);
    const [placementClipboard, setPlacementClipboard] = useState(null);
    const [isPlacementEditorOpen, setIsPlacementEditorOpen] = useState(false);
    const [selectedPlacementFixtureId, setSelectedPlacementFixtureId] = useState(null);
    const [hiddenPlacementFixtureIds, setHiddenPlacementFixtureIds] = useState(() => new Set(normalizedIncomingPlan.hiddenPlacementFixtureIds || []));
    const [lockedPlacementFixtureIds, setLockedPlacementFixtureIds] = useState(() => new Set(normalizedIncomingPlan.lockedPlacementFixtureIds || []));
    const [hiddenFixtureLayers, setHiddenFixtureLayers] = useState(() => new Set());
    const [activeHudTab, setActiveHudTab] = useState("transform");

    const previewLengthFeet = parseLengthInput(draftLengthFeet);
    // For walls, an empty input means "let the cursor decide the length" (0).
    // Openings still use the default-aware parser so doors/windows fall back to
    // a sensible 10 ft when the field is blank.
    const wallPreviewLengthFeet = parseWallLengthInput(draftLengthFeet);
    const defaultPreviewOrbit = useMemo(() => getDefaultPlannerPreviewOrbit(plannerVisualMode), [plannerVisualMode]);
    const defaultFixedPreviewPreset = useMemo(() => (
        PREVIEW_ORBIT_PRESETS.find((preset) => preset.id === resolveDefaultFixedPresetId(plannerVisualMode)) || DEFAULT_FIXED_PRESET
    ), [plannerVisualMode]);
    const parsedRoomDimensions = useMemo(() => parseRoomDimensionsInput(roomDimensionInput), [roomDimensionInput]);
    const activeRoomStarterPresetId = useMemo(() => selectedRoomStarterPresetId || findRoomStarterPresetByDimensions(roomDimensionInput)?.id || "", [selectedRoomStarterPresetId, roomDimensionInput]);
    const recommendedRoomStarterPreset = useMemo(() => getRecommendedRoomStarterPreset(inferPhotoGuidanceRoomKind(photoGuidance)), [photoGuidance]);
    const rectangularRoomStarterPresets = useMemo(() => PLANNER_ROOM_STARTER_PRESETS.filter((preset) => preset.shapeType === "rect"), []);
    const guidedRoomStarterPresets = useMemo(() => PLANNER_ROOM_STARTER_PRESETS.filter((preset) => preset.shapeType === "footprint"), []);
    const isPlanBoardEmpty = walls.length === 0 && doors.length === 0 && windows.length === 0;
    // Real measurements of what the user actually drew — used by the empty-3D
    // state so it shows the traced shell's bounding box (and offers an
    // auto-close action) instead of the unrelated preset dimensions.
    const drawnWallsBoundingBox = useMemo(() => getDrawnWallsBoundingBox(walls, planScale.pixelsPerFoot), [walls, planScale.pixelsPerFoot]);
    const drawnLoopClosure = useMemo(() => describeWallLoopClosure(walls), [walls]);
    const openingWallSnapTolerance = useMemo(() => Math.max(ANCHOR_TOLERANCE + 6, planScale.gridSizePixels), [planScale]);
    const pendingOpeningWall = useMemo(() => {
        if (!pendingOpeningPlacement) {
            return null;
        }

        return walls.find((item) => item.id === pendingOpeningPlacement.wallId) || null;
    }, [pendingOpeningPlacement, walls]);
    const hoveredOpeningWall = useMemo(() => {
        if (!hoveredOpeningPlacement) {
            return null;
        }

        return walls.find((item) => item.id === hoveredOpeningPlacement.wallId) || null;
    }, [hoveredOpeningPlacement, walls]);
    const previewSegment = useMemo(() => {
        if (!pendingPoint || !pointerPoint) {
            return null;
        }

        if (isOpeningMode(mode)) {
            if (!pendingOpeningPlacement || !pendingOpeningWall) {
                return null;
            }

            return resolveWallConstrainedOpeningSegment({
                wall: pendingOpeningWall,
                anchorRatio: pendingOpeningPlacement.anchorRatio,
                targetPoint: pointerPoint,
                lengthFeet: previewLengthFeet,
                pixelsPerFoot: planScale.pixelsPerFoot
            });
        }

        const nextGeometry = computeScaledEndPoint(pendingPoint, pointerPoint, wallPreviewLengthFeet, planScale.pixelsPerFoot);

        return {
            startPoint: pendingPoint,
            endPoint: { x: nextGeometry.x, y: nextGeometry.y },
            lengthFeet: nextGeometry.lengthFeet
        };
    }, [pendingPoint, pointerPoint, mode, pendingOpeningPlacement, pendingOpeningWall, previewLengthFeet, wallPreviewLengthFeet, planScale]);
    const planSnapshot = useMemo(() => normalizePlanState({
        scale: planScale,
        walls,
        doors,
        windows,
        roomMeta,
        elementSemantics,
        cameras: plannerCameras,
        planner3DVisualMode: plannerVisualMode,
        plannerSymbols,
        plannerFloorLevel,
        roomKinds: bomRoomKinds,
        bomExcludedRooms,
        roomFloorFinishes,
        basementSlabRedo,
        bomItemOverrides,
        bomCustomItems
    }), [planScale, walls, doors, windows, roomMeta, elementSemantics, plannerCameras, plannerVisualMode, plannerSymbols, plannerFloorLevel, bomRoomKinds, bomExcludedRooms, roomFloorFinishes, basementSlabRedo, bomItemOverrides, bomCustomItems]);
    /* Set des `window.id` qui appartiennent à une pièce de type
     * "basement". Sert au rendu 3D pour transformer automatiquement
     * ces fenêtres en hopper sous-sol (court + appui haut), sans toggle
     * manuel. Reflète aussi la sélection de l'isolation de plafond. */
    const basementWindowIds = useMemo(() => {
        const faces = getRoomFloorFaces(planSnapshot);
        const numbering = computeRoomNumbering(faces.length, roomGroups);
        return computeBasementWindowIds(planSnapshot, faces, numbering);
    }, [planSnapshot, roomGroups]);
    const persistedPlanSnapshot = useMemo(() => normalizePlanState({
        ...planSnapshot,
        planner3DSnapshot,
        multiViewSnapshots,
        manualPlacementOverrides,
        additionalPlacementFixtures,
        hiddenPlacementFixtureIds: Array.from(hiddenPlacementFixtureIds),
        lockedPlacementFixtureIds: Array.from(lockedPlacementFixtureIds),
        plannerSurfaceColors,
        textureSettingsByFace
    }), [planSnapshot, planner3DSnapshot, multiViewSnapshots, manualPlacementOverrides, additionalPlacementFixtures, hiddenPlacementFixtureIds, lockedPlacementFixtureIds, plannerSurfaceColors, textureSettingsByFace]);
    const planInsights = planSnapshot.insights;
    const sourcePhotoGuidance = plannerLocalPhotoGuidance?.imageUrl ? plannerLocalPhotoGuidance : photoGuidance;
    const activePhotoGuidance = resolvedPhotoGuidance?.imageUrl && resolvedPhotoGuidance.imageUrl === sourcePhotoGuidance?.imageUrl
        ? resolvedPhotoGuidance
        : sourcePhotoGuidance;
    const planner3DPreview = useMemo(() => buildPlanner3DPreview(planSnapshot, previewOrbit, textureSettingsByFace, activePhotoGuidance), [planSnapshot, previewOrbit, textureSettingsByFace, activePhotoGuidance]);

    /* WALK ROOMS — every interior DCEL face becomes a numbered room the
       user can jump into via the walk-mode chips. Centroids are converted
       to world coords (feet, relative to outer footprint bbox center) so
       they line up with the 3D scene's coordinate frame. */
    const walkRooms = useMemo(() => {
        const faces = getRoomFloorFaces(planSnapshot || {});
        if (!Array.isArray(faces) || faces.length === 0) return [];
        const outerFootprint = getClosedRoomFootprint(planSnapshot || {});
        if (!Array.isArray(outerFootprint) || outerFootprint.length < 3) return [];
        const pxPerFt = planSnapshot?.scale?.pixelsPerFoot || 20;
        const xs = outerFootprint.map((p) => p.x);
        const ys = outerFootprint.map((p) => p.y);
        const centerX = (Math.min(...xs) + Math.max(...xs)) / 2;
        const centerY = (Math.min(...ys) + Math.max(...ys)) / 2;
        const polygonArea = (poly) => {
            let a = 0;
            for (let i = 0; i < poly.length; i += 1) {
                const p = poly[i];
                const q = poly[(i + 1) % poly.length];
                a += (p.x * q.y) - (q.x * p.y);
            }
            return Math.abs(a) / 2;
        };
        const polygonCentroid = (poly) => {
            let cx = 0;
            let cy = 0;
            let signed = 0;
            for (let i = 0; i < poly.length; i += 1) {
                const p = poly[i];
                const q = poly[(i + 1) % poly.length];
                const cross = (p.x * q.y) - (q.x * p.y);
                cx += (p.x + q.x) * cross;
                cy += (p.y + q.y) * cross;
                signed += cross;
            }
            if (Math.abs(signed) < 1e-6) {
                const xs2 = poly.map((p) => p.x);
                const ys2 = poly.map((p) => p.y);
                return { x: (Math.min(...xs2) + Math.max(...xs2)) / 2, y: (Math.min(...ys2) + Math.max(...ys2)) / 2 };
            }
            return { x: cx / (3 * signed), y: cy / (3 * signed) };
        };
        return faces
            .map((face) => {
                const areaPx = polygonArea(face);
                const areaSqFt = areaPx / (pxPerFt * pxPerFt);
                const centroidPx = polygonCentroid(face);
                return {
                    areaSqFt,
                    centroidWorld: {
                        x: (centroidPx.x - centerX) / pxPerFt,
                        z: (centroidPx.y - centerY) / pxPerFt
                    }
                };
            })
            .filter((entry) => entry.areaSqFt >= 6) // ignore micro-faces (mullion remnants)
            .sort((a, b) => b.areaSqFt - a.areaSqFt)
            .map((entry, index) => ({ ...entry, number: index + 1 }));
    }, [planSnapshot]);
    const canApplyPhotoMaterials = useMemo(
        () => hasMaterialBoardForPhoto(activePhotoGuidance) || hasMaterialBoardForPhoto(photoGuidance),
        [activePhotoGuidance, photoGuidance]
    );
    const plannerSceneLayout = useMemo(
        () => buildPlannerSceneLayout(planSnapshot, isPhotoGuidanceEnabled ? activePhotoGuidance : null, {
            overrides: manualPlacementOverrides,
            additionalFixtures: additionalPlacementFixtures
        }),
        [planSnapshot, activePhotoGuidance, isPhotoGuidanceEnabled, manualPlacementOverrides, additionalPlacementFixtures]
    );
    const allEditableSceneFixtures = useMemo(() => getEditableSceneFixtures(plannerSceneLayout, language), [plannerSceneLayout, language]);
    const fixtureLayers = useMemo(() => {
        const classify = (kind) => {
            const k = String(kind || "").toLowerCase().replace(/-manual-\d+$/i, "").replace(/-\d+$/i, "");
            if (/^(sink|faucet|toilet|shower|bath|drain|showerhead|panel|vanity)/.test(k)) return "plumbing";
            if (/^(light|lamp|sconce|pendant|recessed|chandelier|floorlamp|tablelamp)/.test(k)) return "lighting";
            if (/^(cabinet|stove|hood|microwave|fridge|dishwasher|countertop|island|range)/.test(k)) return "kitchen";
            if (/^(window|curtain|blind|door)/.test(k)) return "openings";
            if (/^(convector|baseboard|radiator|heater)/.test(k)) return "heating";
            if (/^(stair)/.test(k)) return "stairs";
            if (/^(rug|plant|art|fireplace|mirror|tv)/.test(k)) return "decor";
            if (/^(washer|dryer|laundry)/.test(k)) return "appliances";
            return "furniture";
        };
        const counts = { furniture: 0, lighting: 0, plumbing: 0, kitchen: 0, openings: 0, heating: 0, stairs: 0, decor: 0, appliances: 0 };
        const idByLayer = { furniture: [], lighting: [], plumbing: [], kitchen: [], openings: [], heating: [], stairs: [], decor: [], appliances: [] };
        const layerOf = new Map();
        allEditableSceneFixtures.forEach((f) => {
            const layer = classify(f.kind);
            counts[layer] = (counts[layer] || 0) + 1;
            idByLayer[layer].push(f.id);
            layerOf.set(f.id, layer);
        });
        return { counts, idByLayer, layerOf };
    }, [allEditableSceneFixtures]);
    const editableSceneFixtures = useMemo(() => {
        if (hiddenPlacementFixtureIds.size === 0 && hiddenFixtureLayers.size === 0) return allEditableSceneFixtures;
        return allEditableSceneFixtures.filter((fixture) => {
            if (hiddenPlacementFixtureIds.has(fixture.id)) return false;
            const layer = fixtureLayers.layerOf.get(fixture.id);
            if (layer && hiddenFixtureLayers.has(layer)) return false;
            return true;
        });
    }, [allEditableSceneFixtures, hiddenPlacementFixtureIds, hiddenFixtureLayers, fixtureLayers]);
    const selectedPlacementFixture = editableSceneFixtures.find((fixture) => fixture.id === selectedPlacementFixtureId) || null;
    const globalCollisionCount = useMemo(() => {
        if (!plannerSceneLayout || !Array.isArray(plannerSceneLayout.fixtures) || plannerSceneLayout.fixtures.length < 2) return 0;
        const list = plannerSceneLayout.fixtures;
        // Performance guard: skip global collision sweep above 20 fixtures
        // (was 40 — heavy resolvePlannerFixturePlacement re-runs were blocking
        // the 3D scene load on dense kitchens).
        if (list.length > 20) return 0;
        let count = 0;
        for (let i = 0; i < list.length; i += 1) {
            try {
                const diag = resolvePlannerFixturePlacement({
                    fixture: list[i],
                    sceneLayout: plannerSceneLayout,
                    occupiedFixtures: list.filter((f, idx) => idx !== i),
                    language,
                    snapMode: "transform"
                }).diagnostics;
                if (diag && diag.status === "collision") count += 1;
            } catch (_err) { /* ignore */ }
        }
        return count;
    }, [plannerSceneLayout, language]);
    const selectedPlacementAssist = useMemo(() => {
        if (!selectedPlacementFixture || !plannerSceneLayout) {
            return null;
        }

        return resolvePlannerFixturePlacement({
            fixture: selectedPlacementFixture,
            sceneLayout: plannerSceneLayout,
            occupiedFixtures: (plannerSceneLayout.fixtures || []).filter((fixture) => fixture.id !== selectedPlacementFixture.id),
            language,
            snapMode: "transform"
        }).diagnostics;
    }, [selectedPlacementFixture, plannerSceneLayout, language]);
    const effectivePlacementOverrides = useMemo(() => {
        if (!liveDragOverride) {
            return manualPlacementOverrides;
        }

        return {
            ...manualPlacementOverrides,
            [liveDragOverride.fixtureId]: {
                ...(manualPlacementOverrides[liveDragOverride.fixtureId] || {}),
                x: liveDragOverride.x,
                z: liveDragOverride.z
            }
        };
    }, [manualPlacementOverrides, liveDragOverride]);
    const activePreviewCameraIndex = plannerCameras.findIndex((camera) => camera.id === activePreviewCameraId);
    const inferredPhotoRoomKind = inferPhotoGuidanceRoomKind(sourcePhotoGuidance);
    const starterDrivenRoomKind = inferRoomKindFromStarterPresetId(activeRoomStarterPresetId);
    const plannerRoomKind = starterDrivenRoomKind || inferredPhotoRoomKind;
    const selectedSemanticEntry = selectedItem ? elementSemantics[getPlannerElementKey(selectedItem.type, selectedItem.item.id)] : null;
    const hasPhotoGuidance = Boolean(activePhotoGuidance?.imageUrl);
    const photoGuidanceAnalysis = typeof activePhotoGuidance?.analysis === "string" ? activePhotoGuidance.analysis.trim() : "";
    const photoGuidanceNote = typeof activePhotoGuidance?.note === "string" ? activePhotoGuidance.note.trim() : "";
    const photoGuidanceSummary = photoGuidanceAnalysis || photoGuidanceNote;
    const photoGuidanceExcerpt = photoGuidanceSummary.length > 220
        ? `${photoGuidanceSummary.slice(0, 217).trimEnd()}...`
        : photoGuidanceSummary;
    const hasRealPhoto3D = Boolean(activePhotoGuidance?.imageUrl && photoReconstructionResult?.depthImageUrl);
    const isPhoto3DPending = viewer3DMode === "photo" && isReconstructingPhoto3D && Boolean(activePhotoGuidance?.imageUrl);
    const selectedTextureFace = planner3DPreview?.wallFaces.find((face) => face.key === selectedTextureFaceKey) || planner3DPreview?.wallFaces[0] || null;
    const selectedTextureFaceSettings = normalizeTextureFaceSettings(selectedTextureFace ? textureSettingsByFace[selectedTextureFace.key] : {});
    const applicableSurfaceRoleOptions = selectedItem
        ? PLANNER_SURFACE_ROLE_OPTIONS.filter((option) => option.appliesTo.includes(selectedItem.type))
        : [];
    const plannerLayoutRecommendations = useMemo(() => buildPlannerLayoutRecommendations({
        sceneLayout: plannerSceneLayout,
        planInsights,
        roomKind: plannerRoomKind,
        language,
        hasPhotoGuidance,
        fixtures: plannerSceneLayout?.fixtures || []
    }), [plannerSceneLayout, planInsights, plannerRoomKind, language, hasPhotoGuidance]);
    const plannerDetectedFixtureCount = Math.max((plannerSceneLayout?.fixtures?.length || 0) - additionalPlacementFixtures.length, 0);
    const recommendedRoomStarterIsDemo = isPlannerStarterDemoPreset(recommendedRoomStarterPreset);
    const plannerFloorAreaLabel = (() => {
        const total = planInsights.quantities.floorAreaSqFt;
        const breakdown = Array.isArray(planInsights.quantities.roomAreasSqFt)
            ? planInsights.quantities.roomAreasSqFt
            : [];
        const unit = language === "en" ? "sq ft" : "pi²";
        if (breakdown.length >= 2) {
            return `${total} ${unit} (${breakdown.join(" + ")})`;
        }
        return `${total} ${unit}`;
    })();
    const plannerFootprintSizeLabel = roomMeta.widthFeet && roomMeta.depthFeet
        ? `${roomMeta.widthFeet} x ${roomMeta.depthFeet} ${language === "en" ? "ft" : "pi"}`
        : null;
    const plannerRoomDimensionLabel = roomMeta.widthFeet && roomMeta.depthFeet && roomMeta.heightFeet
        ? `${roomMeta.widthFeet} x ${roomMeta.depthFeet} x ${roomMeta.heightFeet} ${language === "en" ? "ft" : "pi"}`
        : null;
    const plannerElementCountsLabel = language === "en"
        ? `${walls.length} walls · ${doors.length} doors · ${windows.length} windows`
        : `${walls.length} murs · ${doors.length} portes · ${windows.length} fenêtres`;
    const plannerBoardMetaLabel = plannerRoomDimensionLabel
        ? `${plannerRoomDimensionLabel} · ${plannerElementCountsLabel} · ${plannerFloorAreaLabel}`
        : `${plannerElementCountsLabel} · ${plannerFloorAreaLabel}`;
    const plannerCanvasViewport = useMemo(() => computePlannerCanvasViewport({
        walls,
        doors,
        windows,
        cameras: plannerCameras
    }, {
        // Doit suivre les attributs `width`/`height` du <canvas> rendu plus
        // bas (1600×1200 — back-buffer doublé). L'auto-fit utilise ces
        // dimensions pour centrer le plan et calculer le facteur d'échelle ;
        // si on laisse 800×600 ici le plan se retrouve coincé dans le coin
        // supérieur gauche du canvas et utilise seulement un quart de la
        // surface disponible.
        canvasWidth: 1600,
        canvasHeight: 1200,
        // Marges réduites pour que le plan remplisse la planche — les
        // valeurs par défaut (88/74) étaient calibrées pour 800×600 et
        // laissaient trop de vide une fois la planche doublée à
        // 1600×1200, donnant un effet « zoomé out » illisible.
        paddingX: 32,
        paddingY: 32
    }), [walls, doors, windows, plannerCameras]);

    // Position absolue (en pixels viewport) de la barre « Direction de
    // l'escalier ». Sur demande utilisateur, elle est ancrée au-dessus du
    // bouton « Annuler » (ref direct sur ce bouton) plutôt que sur
    // l'escalier lui-même — toujours au même endroit donc plus facile à
    // localiser. Recalculée sur changement de sélection, resize/scroll.
    const undoButtonRef = useRef(null);
    const [stairToolbarScreenPos, setStairToolbarScreenPos] = useState(null);

    useLayoutEffect(() => {
        if (!selectedPlacementFixture) {
            setStairToolbarScreenPos(null);
            return undefined;
        }
        const kind = String(selectedPlacementFixture.kind || "").toLowerCase();
        const isStair = kind.startsWith("stair") || kind === "escalier" || kind === "staircase";
        if (!isStair) {
            setStairToolbarScreenPos(null);
            return undefined;
        }

        function compute() {
            const undoBtn = undoButtonRef.current
                || document.querySelector('[data-planner-history-key="undo"]');
            if (!undoBtn) {
                setStairToolbarScreenPos(null);
                return;
            }
            const rect = undoBtn.getBoundingClientRect();
            // Centre horizontal du bouton, juste au-dessus.
            setStairToolbarScreenPos({
                left: rect.left + rect.width / 2,
                top: rect.top - 20
            });
        }

        compute();
        window.addEventListener("resize", compute);
        window.addEventListener("scroll", compute, true);
        const interval = window.setInterval(compute, 250);
        return () => {
            window.removeEventListener("resize", compute);
            window.removeEventListener("scroll", compute, true);
            window.clearInterval(interval);
        };
    }, [selectedPlacementFixture]);

    useEffect(() => {
        setResolvedPhotoGuidance(sourcePhotoGuidance || null);
    }, [sourcePhotoGuidance]);

    const removeSelectedPlacementFixtureRef = useRef(null);
    const nudgeSelectedPlacementFixtureRef = useRef(null);
    const duplicateSelectedPlacementFixtureRef = useRef(null);
    const copySelectedPlacementFixtureRef = useRef(null);
    const pastePlacementFixtureRef = useRef(null);
    const rotateSelectedPlacementFixtureRef = useRef(null);
    const deleteSelectedItemRef = useRef(null);
    // Mirrors `selectedPlacementFixtureId` into a ref so the always-on
    // window keydown listener below can read the latest value without
    // re-installing itself on every selection change.
    const selectedPlacementFixtureIdRef = useRef(null);
    const selectedItemIdRef = useRef(null);
    useEffect(() => {
        selectedPlacementFixtureIdRef.current = selectedPlacementFixtureId;
    }, [selectedPlacementFixtureId]);
    useEffect(() => {
        selectedItemIdRef.current = selectedItem ? selectedItem.item.id : null;
    }, [selectedItem]);

    useEffect(() => {
        // Single window-capture keydown listener installed once at mount so
        // the user can always nudge / delete the selected placement fixture
        // with the keyboard, in 2D or 3D, regardless of the placement editor
        // open state.
        const handleKeyDown = (event) => {
            const target = event.target;
            if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.tagName === "SELECT" || target.isContentEditable)) {
                return;
            }

            const fixtureId = selectedPlacementFixtureIdRef.current;
            const segmentId = selectedItemIdRef.current;

            // Selected wall/door/window/symbol takes priority over any
            // lingering placement-fixture (stair, catalog window) selection.
            // Without this, hitting Delete after selecting a wall would still
            // remove the previously selected stair.
            if (segmentId && (event.key === "Delete" || event.key === "Backspace")) {
                event.preventDefault();
                deleteSelectedItemRef.current?.();
                return;
            }

            if (!fixtureId) {
                return;
            }

            if (event.key === "Delete" || event.key === "Backspace") {
                event.preventDefault();
                removeSelectedPlacementFixtureRef.current?.();
            } else if (event.key === "Escape") {
                event.preventDefault();
                setSelectedPlacementFixtureId(null);
            } else if (event.key === "ArrowUp" || event.key === "ArrowDown" || event.key === "ArrowLeft" || event.key === "ArrowRight") {
                event.preventDefault();
                event.stopPropagation();
                const step = event.shiftKey ? 0.5 : 0.1;
                const dx = event.key === "ArrowLeft" ? -step : event.key === "ArrowRight" ? step : 0;
                const dz = event.key === "ArrowUp" ? -step : event.key === "ArrowDown" ? step : 0;
                nudgeSelectedPlacementFixtureRef.current?.(dx, dz);
            } else if ((event.ctrlKey || event.metaKey) && (event.key === "d" || event.key === "D")) {
                event.preventDefault();
                duplicateSelectedPlacementFixtureRef.current?.();
            } else if ((event.ctrlKey || event.metaKey) && (event.key === "c" || event.key === "C")) {
                event.preventDefault();
                copySelectedPlacementFixtureRef.current?.();
            } else if ((event.ctrlKey || event.metaKey) && (event.key === "v" || event.key === "V")) {
                event.preventDefault();
                pastePlacementFixtureRef.current?.();
            } else if (event.key === "r" || event.key === "R") {
                if (event.ctrlKey || event.metaKey || event.altKey) return;
                event.preventDefault();
                const angle = event.shiftKey ? -Math.PI / 2 : Math.PI / 2;
                rotateSelectedPlacementFixtureRef.current?.(angle);
            }
        };

        window.addEventListener("keydown", handleKeyDown, true);

        return () => {
            window.removeEventListener("keydown", handleKeyDown, true);
        };
    }, []);

    // Escape during 2D wall drawing cancels the in-progress chain so users can
    // back out without committing a stray segment.
    useEffect(() => {
        if (!pendingPoint || mode !== "wall") {
            return undefined;
        }

        const handleDrawingKeyDown = (event) => {
            if (event.key !== "Escape") {
                return;
            }
            if (event.target?.tagName === "INPUT" || event.target?.tagName === "TEXTAREA" || event.target?.isContentEditable) {
                return;
            }
            event.preventDefault();
            chainStartPointRef.current = null;
            setPendingPoint(null);
            setPendingOpeningPlacement(null);
            setFloatingEditorPosition(null);
            setDraftLengthFeet(String(DEFAULT_LENGTH_FEET));
            setPointerPoint(null);
            setHoveredOpeningPlacement(null);
        };

        window.addEventListener("keydown", handleDrawingKeyDown);

        return () => {
            window.removeEventListener("keydown", handleDrawingKeyDown);
        };
    }, [pendingPoint, mode]);

    useEffect(() => {
        if (!hasPhotoGuidance) {
            setIsPhotoGuidanceEnabled(false);
            setViewer3DMode("plan");
            return;
        }

        setIsPhotoGuidanceEnabled(true);
    }, [hasPhotoGuidance, activePhotoGuidance?.imageUrl]);

    useEffect(() => {
        if (!planner3DPreview?.wallFaces?.length) {
            setSelectedTextureFaceKey(null);
            return;
        }

        setSelectedTextureFaceKey((current) => {
            if (current && planner3DPreview.wallFaces.some((face) => face.key === current)) {
                return current;
            }

            return planner3DPreview.wallFaces[0].key;
        });
    }, [planner3DPreview]);

    useEffect(() => {
        additionalPlacementFixtureIdsRef.current = new Set(additionalPlacementFixtures.map((fixture) => fixture.id));
    }, [additionalPlacementFixtures]);

    useEffect(() => {
        setPhotoReconstructionResult(null);
        setPhotoReconstructionError("");
        setViewer3DMode("plan");
        setManualPlacementOverrides((current) => Object.entries(current).reduce((accumulator, [fixtureId, override]) => {
            if (additionalPlacementFixtureIdsRef.current.has(fixtureId)) {
                accumulator[fixtureId] = override;
            }

            return accumulator;
        }, {}));
        setPlacementClipboard(null);
        setIsPlacementEditorOpen(false);
        setSelectedPlacementFixtureId(null);
    }, [activePhotoGuidance?.imageUrl]);

    useEffect(() => {
        if (!editableSceneFixtures.length) {
            setIsPlacementEditorOpen(false);
            setSelectedPlacementFixtureId(null);
            return;
        }

        setSelectedPlacementFixtureId((current) => {
            if (current && editableSceneFixtures.some((fixture) => fixture.id === current)) {
                return current;
            }

            return editableSceneFixtures[0].id;
        });
    }, [editableSceneFixtures]);

    useEffect(() => {
        let isCancelled = false;

        async function enrichPhotoGuidance() {
            if (!sourcePhotoGuidance?.imageUrl || typeof requestAiJson !== "function") {
                return;
            }

            const hasStructuredAnalysis = sourcePhotoGuidance?.structuredAnalysis && typeof sourcePhotoGuidance.structuredAnalysis === "object";
            const hasAnalysis = typeof sourcePhotoGuidance?.analysis === "string" && sourcePhotoGuidance.analysis.trim().length > 0;

            if (hasStructuredAnalysis && hasAnalysis) {
                if (!isCancelled) {
                    setResolvedPhotoGuidance(sourcePhotoGuidance);
                }
                return;
            }

            // Guard against re-fires when the parent re-renders and produces a
            // new sourcePhotoGuidance reference for the same image URL. Without
            // this lock the effect repeatedly POSTs /api/ai/analyze-photo (one
            // call per render = several Google Gemini calls per second on hot
            // re-render paths, which is extremely expensive).
            const currentUrl = sourcePhotoGuidance.imageUrl;
            const lock = photoGuidanceAnalyzeLockRef.current;
            const ERROR_COOLDOWN_MS = 60000; // wait 1 min before retrying after a failure
            if (lock.url === currentUrl) {
                if (lock.status === "inflight" || lock.status === "done") {
                    return;
                }
                if (lock.status === "error" && lock.lastAttemptAt && (Date.now() - lock.lastAttemptAt) < ERROR_COOLDOWN_MS) {
                    return;
                }
            }
            photoGuidanceAnalyzeLockRef.current = { url: currentUrl, status: "inflight", lastAttemptAt: Date.now() };

            setIsPlannerPhotoAnalyzing(true);

            try {
                const imagePayload = String(sourcePhotoGuidance.imageUrl).startsWith("data:")
                    ? {
                        dataUrl: sourcePhotoGuidance.imageUrl,
                        name: sourcePhotoGuidance.name || "planner-photo"
                    }
                    : {
                        url: sourcePhotoGuidance.imageUrl,
                        name: sourcePhotoGuidance.name || "planner-photo"
                    };
                const { result } = await requestAiJson(
                    "/api/ai/analyze-photo",
                    {
                        roomKind: inferredPhotoRoomKind,
                        note: sourcePhotoGuidance.note || "",
                        image: imagePayload
                    },
                    language === "en"
                        ? "Planner photo analysis timed out. Try a lighter image or retry in a moment."
                        : "L'analyse de la photo du planner a pris trop de temps. Essaie une image plus legere ou relance dans un instant."
                );

                if (!isCancelled) {
                    setResolvedPhotoGuidance({
                        ...sourcePhotoGuidance,
                        analysis: typeof result.analysis === "string" ? result.analysis : "",
                        structuredAnalysis: result.structured && typeof result.structured === "object" ? result.structured : null
                    });
                }
                photoGuidanceAnalyzeLockRef.current = { url: currentUrl, status: "done", lastAttemptAt: Date.now() };
            } catch (error) {
                photoGuidanceAnalyzeLockRef.current = { url: currentUrl, status: "error", lastAttemptAt: Date.now() };
                if (!isCancelled) {
                    setPlannerPhotoUploadError(error instanceof Error ? error.message : "Analyse de la photo du planner impossible.");
                }
            } finally {
                if (!isCancelled) {
                    setIsPlannerPhotoAnalyzing(false);
                }
            }
        }

        enrichPhotoGuidance();

        return () => {
            isCancelled = true;
        };
    }, [inferredPhotoRoomKind, language, requestAiJson, sourcePhotoGuidance]);

    useEffect(() => {
        let animationFrameId;

        function animateOrbit() {
            setPreviewOrbit((current) => {
                const targetPanX = previewOrbitTarget.panX || 0;
                const targetPanZ = previewOrbitTarget.panZ || 0;
                const currentPanX = current.panX || 0;
                const currentPanZ = current.panZ || 0;
                const nextOrbit = {
                    yaw: current.yaw + ((previewOrbitTarget.yaw - current.yaw) * 0.55),
                    pitch: current.pitch + ((previewOrbitTarget.pitch - current.pitch) * 0.55),
                    zoom: current.zoom + ((previewOrbitTarget.zoom - current.zoom) * 0.55),
                    panX: currentPanX + ((targetPanX - currentPanX) * 0.55),
                    panZ: currentPanZ + ((targetPanZ - currentPanZ) * 0.55)
                };
                const isSettled = Math.abs(nextOrbit.yaw - previewOrbitTarget.yaw) < 0.002
                    && Math.abs(nextOrbit.pitch - previewOrbitTarget.pitch) < 0.002
                    && Math.abs(nextOrbit.zoom - previewOrbitTarget.zoom) < 0.002
                    && Math.abs(nextOrbit.panX - targetPanX) < 0.002
                    && Math.abs(nextOrbit.panZ - targetPanZ) < 0.002;

                if (!isSettled) {
                    animationFrameId = requestAnimationFrame(animateOrbit);
                    return nextOrbit;
                }

                return previewOrbitTarget;
            });
        }

        animationFrameId = requestAnimationFrame(animateOrbit);

        return () => cancelAnimationFrame(animationFrameId);
    }, [previewOrbitTarget]);

    useEffect(() => {
        if (viewMode !== "3d") {
            return;
        }

        if (plannerCameras.length > 0 && previewNavigationMode === "camera" && activePreviewCameraId == null) {
            setActivePreviewCameraId(plannerCameras[0].id);
            setPreviewOrbitTarget(buildOrbitFromPlannerCamera(plannerCameras[0], planSnapshot, defaultPreviewOrbit));
        }
    }, [viewMode, plannerCameras, previewNavigationMode, activePreviewCameraId, planSnapshot, defaultPreviewOrbit]);

    /* WALK MODE — WASD / arrows move the camera along the floor plane,
       Q/E rotate the yaw, R/F adjust the pitch. This lets the user walk
       room-to-room instead of being locked to one camera view. */
    useEffect(() => {
        if (viewMode !== "3d" || previewNavigationMode !== "walk") {
            return undefined;
        }

        const moveStep = 0.6; // feet per keystroke (~7 inches)
        const sprintStep = 1.6;
        const yawStep = Math.PI / 24; // 7.5°
        const pitchStep = Math.PI / 36;

        function handleWalkKey(event) {
            if (event.defaultPrevented) return;
            const target = event.target;
            const tag = target && target.tagName ? target.tagName.toUpperCase() : "";
            if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || (target && target.isContentEditable)) {
                return;
            }
            const key = event.key.toLowerCase();
            const walkKeys = ["w", "a", "s", "d", "q", "e", "r", "f", "arrowup", "arrowdown", "arrowleft", "arrowright"];
            if (!walkKeys.includes(key)) return;
            event.preventDefault();

            const step = event.shiftKey ? sprintStep : moveStep;

            setPreviewOrbit((current) => {
                const yaw = current.yaw || 0;
                const pitch = current.pitch || 0;
                /* Forward axis = direction the camera looks (sin(yaw), cos(yaw)).
                   Right axis  = perpendicular (cos(yaw), -sin(yaw)). */
                let panX = current.panX || 0;
                let panZ = current.panZ || 0;
                let nextYaw = yaw;
                let nextPitch = pitch;

                if (key === "w" || key === "arrowup") {
                    panX += Math.sin(yaw) * step;
                    panZ += Math.cos(yaw) * step;
                } else if (key === "s" || key === "arrowdown") {
                    panX -= Math.sin(yaw) * step;
                    panZ -= Math.cos(yaw) * step;
                } else if (key === "d" || key === "arrowright") {
                    panX += Math.cos(yaw) * step;
                    panZ -= Math.sin(yaw) * step;
                } else if (key === "a" || key === "arrowleft") {
                    panX -= Math.cos(yaw) * step;
                    panZ += Math.sin(yaw) * step;
                } else if (key === "q") {
                    nextYaw = yaw - yawStep;
                } else if (key === "e") {
                    nextYaw = yaw + yawStep;
                } else if (key === "r") {
                    nextPitch = Math.min(pitch + pitchStep, 1.2);
                } else if (key === "f") {
                    nextPitch = Math.max(pitch - pitchStep, -1.0);
                }

                const next = { ...current, yaw: nextYaw, pitch: nextPitch, panX, panZ };
                setPreviewOrbitTarget(next);
                return next;
            });
        }

        window.addEventListener("keydown", handleWalkKey);
        return () => window.removeEventListener("keydown", handleWalkKey);
    }, [viewMode, previewNavigationMode]);

    useEffect(() => {
        if (viewMode === "3d") {
            return;
        }

        const canvas = canvasRef.current;

        if (!canvas) {
            return;
        }

        const ctx = canvas.getContext("2d");
        const roomFootprint = getClosedRoomFootprint({ walls });
        const projectedRoomFootprint = projectPlannerCanvasPolygon(roomFootprint, plannerCanvasViewport);
        const roomCentroid = buildPolygonCentroid(projectedRoomFootprint);
        const projectedWalls = walls.map((item) => projectPlannerCanvasSegment(item, plannerCanvasViewport));
        const projectedDoors = doors.map((item) => projectPlannerCanvasSegment(item, plannerCanvasViewport));
        const projectedWindows = windows.map((item) => projectPlannerCanvasSegment(item, plannerCanvasViewport));
        const projectedHoveredItem = hoveredItem ? {
            ...hoveredItem,
            item: projectPlannerCanvasSegment(hoveredItem.item, plannerCanvasViewport)
        } : null;
        const projectedSelectedItem = selectedItem ? {
            ...selectedItem,
            item: projectPlannerCanvasSegment(selectedItem.item, plannerCanvasViewport)
        } : null;
        const previewStartPoint = previewSegment?.startPoint || pendingPoint;
        const projectedPendingPoint = previewStartPoint ? projectPlannerCanvasPoint(previewStartPoint, plannerCanvasViewport) : null;
        const projectedPreviewEndPoint = previewSegment?.endPoint ? projectPlannerCanvasPoint(previewSegment.endPoint, plannerCanvasViewport) : null;
        const projectedPointerPoint = pointerPoint ? projectPlannerCanvasPoint(pointerPoint, plannerCanvasViewport) : null;
        const projectedPendingOpeningWall = pendingOpeningWall ? projectPlannerCanvasSegment(pendingOpeningWall, plannerCanvasViewport) : null;
        const projectedHoveredOpeningWall = hoveredOpeningWall ? projectPlannerCanvasSegment(hoveredOpeningWall, plannerCanvasViewport) : null;
        const projectedHoveredOpeningAnchor = hoveredOpeningPlacement?.anchorPoint ? projectPlannerCanvasPoint(hoveredOpeningPlacement.anchorPoint, plannerCanvasViewport) : null;
        const projectedPlannerCameras = plannerCameras.map((camera) => ({
            ...camera,
            ...projectPlannerCanvasPoint({ x: camera.x, y: camera.y }, plannerCanvasViewport),
            lookAtX: projectPlannerCanvasPoint({ x: camera.lookAtX, y: camera.lookAtY }, plannerCanvasViewport).x,
            lookAtY: projectPlannerCanvasPoint({ x: camera.lookAtX, y: camera.lookAtY }, plannerCanvasViewport).y
        }));

        ctx.clearRect(0, 0, canvas.width, canvas.height);
        drawGrid(ctx, canvas, plannerCanvasViewport);
        drawRoomFootprintFill(ctx, projectedRoomFootprint, canvas);
        drawFootprintCornerGuides(ctx, projectedRoomFootprint);
        if (isOpeningMode(mode) && !pendingPoint) {
            drawOpeningPlacementGuide(ctx, projectedHoveredOpeningWall, projectedHoveredOpeningAnchor, false);
        }
        drawHighlightedSegment(ctx, projectedHoveredItem?.item, "#3b82f6");
        drawHighlightedSegment(ctx, projectedSelectedItem?.item, "#f59e0b");
        drawSegmentHalo(ctx, projectedWalls, PLANNER_CANVAS_COLORS.wallHalo, 10);
        drawSegments(ctx, projectedWalls, PLANNER_CANVAS_COLORS.wall, 4.5);
        if (isOpeningMode(mode) && pendingPoint) {
            drawOpeningPlacementGuide(ctx, projectedPendingOpeningWall, projectedPendingPoint, true);
        }
        drawSegmentHalo(ctx, projectedDoors, PLANNER_CANVAS_COLORS.doorHalo, 9);
        drawDoorSwings(ctx, projectedDoors, projectedRoomFootprint, projectedSelectedItem?.type === "door" ? projectedSelectedItem.item.id : null);
        drawSegmentHalo(ctx, projectedWindows, PLANNER_CANVAS_COLORS.windowHalo, 9);
        drawWindowAssemblies(ctx, projectedWindows, projectedSelectedItem?.type === "window" ? projectedSelectedItem.item.id : null);
        drawPlannerFixturesOverlay(
            ctx,
            plannerSceneLayout?.fixtures || [],
            roomFootprint,
            planSnapshot?.scale?.pixelsPerFoot || SCALE,
            plannerCanvasViewport,
            selectedPlacementFixtureId
        );
        drawCameraMarkers(ctx, projectedPlannerCameras);
        // 2D MEP symbols (outlets, drains, lights, etc.) — drawn above
        // walls/openings so they're always visible regardless of zoom.
        drawPlannerSymbols(ctx, plannerSymbols, plannerCanvasViewport, selectedItem?.type === "symbol" ? selectedItem.item.id : null, symbolTradeFilter);
        // Exterior cotation chains (architect-style) when enabled.
        if (showExteriorDims) {
            drawExteriorDimensionChains(ctx, walls, plannerCanvasViewport, planSnapshot?.scale?.pixelsPerFoot || SCALE, language);
        }
        // Per-room measurement badges (width × length + area). Replaces per-segment
        // measurement labels — only rooms with a closed wall loop are annotated.
        if (showMeasurements) {
            const roomFaces = getRoomFloorFaces({ walls });
            const measurementPixelsPerFoot = planSnapshot?.scale?.pixelsPerFoot || SCALE;
            if (typeof window !== "undefined") {
                window.__plannerRoomFacesDebug = roomFaces.map((face) => {
                    const xs = face.map((p) => p.x);
                    const ys = face.map((p) => p.y);
                    return {
                        vertexCount: face.length,
                        widthFt: ((Math.max(...xs) - Math.min(...xs)) / measurementPixelsPerFoot).toFixed(2),
                        lengthFt: ((Math.max(...ys) - Math.min(...ys)) / measurementPixelsPerFoot).toFixed(2)
                    };
                });
                window.__plannerWallsDebug = walls.map((w) => ({
                    id: w.id,
                    x1: Math.round(w.x1), y1: Math.round(w.y1),
                    x2: Math.round(w.x2), y2: Math.round(w.y2)
                }));
            }
            drawRoomMeasurementBadges(ctx, roomFaces, plannerCanvasViewport, measurementPixelsPerFoot, language);
        }
        if (showRoomNumbers) {
            const numberedFaces = getRoomFloorFaces({ walls });
            const numbering = computeRoomNumbering(numberedFaces.length, roomGroups);
            drawRoomNumberBadges(ctx, numberedFaces, plannerCanvasViewport, language, numbering);
        }
        if (mode === "camera") {
            drawCameraPreview(ctx, projectedPendingPoint, projectedPointerPoint);
        } else {
            drawPreviewSegment(ctx, projectedPendingPoint, projectedPreviewEndPoint, mode);
        }
        if (mode !== "camera") {
            drawPendingPoint(ctx, projectedPendingPoint);
        }
    }, [viewMode, walls, doors, windows, pendingPoint, previewSegment, mode, hoveredItem, selectedItem, plannerCameras, pointerPoint, plannerCanvasViewport, pendingOpeningWall, hoveredOpeningWall, hoveredOpeningPlacement, showMeasurements, showRoomNumbers, roomGroups, plannerSceneLayout, planSnapshot, selectedPlacementFixtureId, language, plannerSymbols, showExteriorDims, symbolTradeFilter]);

    useEffect(() => {
        if (!onPlanChange) {
            return;
        }

        onPlanChange(persistedPlanSnapshot);
    }, [persistedPlanSnapshot, onPlanChange]);

    useEffect(() => {
        if (!onSelectionChange) {
            return;
        }

        onSelectionChange(selectedItem ? {
            ...selectedItem,
            canvasWidth: 800,
            canvasHeight: 600,
            scale: {
                pixelsPerFoot: planScale.pixelsPerFoot,
                gridSizePixels: planScale.gridSizePixels
            }
        } : null);
    }, [selectedItem, onSelectionChange, planScale]);

    const fixedPreviewPresets = useMemo(() => PREVIEW_ORBIT_PRESETS.filter((preset) => FIXED_PREVIEW_PRESET_IDS.includes(preset.id)), []);
    const selectedDoorMeta = selectedItem?.type === "door"
        ? {
            hingeSide: getDoorHingeSide(selectedItem.item),
            swingDirection: getDoorSwingDirection(selectedItem.item),
            doorStyle: getDoorStyle(selectedItem.item)
        }
        : null;

    const statusText = viewMode === "3d"
        ? (planner3DPreview
            ? isPlacementEditorOpen
                ? (previewNavigationMode === "fixed"
                    ? (language === "en"
                        ? "Manual placement is open while the view stays locked. Move the detected blocks from the panel without losing the fixed angle."
                        : "Le placement manuel est ouvert pendant que la vue reste figée. Déplace les blocs détectés depuis le panneau sans perdre l'angle verrouillé.")
                    : (language === "en"
                        ? "Manual placement is open. Move the detected blocks from the panel while keeping the current 3D view in place."
                        : "Le placement manuel est ouvert. Déplace les blocs détectés depuis le panneau tout en gardant la vue 3D actuelle."))
                : previewNavigationMode === "camera" && plannerCameras.length > 0
                ? (language === "en"
                    ? "Camera walk mode is active. Use previous/next for quick jumps, or drag directly on the volume to take control of the camera view instantly."
                    : "Le mode promenade caméra est actif. Utilise précédent/suivant pour des sauts rapides, ou glisse directement sur le volume pour reprendre la main instantanément sur la vue caméra.")
                : previewNavigationMode === "fixed"
                    ? (language === "en"
                        ? "Fixed view is active. Use the facade chips to lock the board on one exact angle while the door opening direction stays readable."
                        : "La vue fixe est active. Utilise les pastilles de façade pour verrouiller la planche sur un angle exact tout en gardant le sens d'ouverture lisible.")
                : (language === "en"
                    ? "Free view is active. Click and drag to place the room at the angle you want."
                    : "La vue libre est active. Clique et glisse pour placer la pièce à l'angle que tu veux.")
            : (language === "en"
                ? "Close the room shell in 2D first, then switch to 3D to inspect the volume."
                : "Referme d'abord le contour en 2D, puis passe en 3D pour inspecter le volume."))
        : mode === "camera" && pendingPoint
        ? (language === "en"
            ? "Camera mode is active. Aim a direction, then click again to save this viewpoint on the plan."
            : "Le mode caméra est actif. Orientez la vue, puis cliquez de nouveau pour enregistrer ce point de vue sur le plan.")
        : mode === "camera"
            ? (language === "en"
                ? "Camera mode is active. Click to place a viewpoint, then click again to orient it toward the room."
                : "Le mode caméra est actif. Cliquez pour poser un point de vue, puis cliquez de nouveau pour l'orienter vers la pièce.")
        : isOpeningMode(mode) && pendingPoint
        ? (language === "en"
            ? `Active mode: ${getModeLabel(mode, language)}. Move the mouse to preview the opening on the selected wall, adjust the length if needed, then click to place it.`
            : `Mode actif : ${getModeLabel(mode, language)}. Déplacez la souris pour prévisualiser l'ouverture sur le mur sélectionné, ajustez la longueur si besoin, puis cliquez pour la poser.`)
        : isOpeningMode(mode) && hoveredOpeningPlacement
            ? (language === "en"
                ? `Active mode: ${getModeLabel(mode, language)}. The highlighted wall is ready. Click to anchor the opening on it.`
                : `Mode actif : ${getModeLabel(mode, language)}. Le mur surligné est prêt. Clique pour y ancrer l'ouverture.`)
        : pendingPoint
        ? (language === "en"
            ? `Active mode: ${getModeLabel(mode, language)}. Move the mouse to preview the full-scale line, adjust the length if needed, then click to place the element.`
            : `Mode actif : ${getModeLabel(mode, language)}. Déplacez la souris pour prévisualiser la ligne à l'échelle, ajustez la longueur si besoin, puis cliquez pour poser l'élément.`)
        : isEditMode && selectedItem
            ? (language === "en"
                ? `Selected item: ${getModeLabel(selectedItem.type, language)}. You can adjust its individual dimension without affecting the other lines.`
                : `Élément sélectionné : ${getModeLabel(selectedItem.type, language)}. Vous pouvez modifier sa mesure individuelle sans toucher aux autres lignes.`)
            : isEditMode && hoveredItem
                ? (language === "en"
                    ? `Hover and click to edit this ${getModeLabel(hoveredItem.type, language).toLowerCase()}.`
                    : `Survolez puis cliquez pour modifier ce ${getModeLabel(hoveredItem.type, language).toLowerCase()}.`)
                : isEditMode
                    ? (language === "en" ? "Edit mode is active. Click an existing line to change its length." : "Mode modification actif. Cliquez sur une ligne existante pour changer sa longueur.")
                        : isOpeningMode(mode)
                            ? (language === "en"
                                ? `Active mode: ${getModeLabel(mode, language)}. Click a wall to anchor the opening, then click again to set its direction while staying inside the wall.`
                                : `Mode actif : ${getModeLabel(mode, language)}. Cliquez sur un mur pour ancrer l'ouverture, puis cliquez de nouveau pour définir sa direction tout en restant dans le mur.`)
                    : (language === "en"
                        ? `Active mode: ${getModeLabel(mode, language)}. Enter an exact length, click to start, then click again to orient the full-scale line. Nearby endpoints snap automatically.`
                        : `Mode actif : ${getModeLabel(mode, language)}. Entrez une longueur exacte, cliquez pour démarrer, puis cliquez pour orienter la ligne à l'échelle. Les extrémités proches s'alignent automatiquement.`);
    const planner3DViewModeOptions = [
        hasRealPhoto3D ? {
            key: "photo",
            isActive: viewer3DMode === "photo",
            label: language === "en" ? "Photo 3D" : "Photo 3D",
            onClick: () => setViewer3DMode("photo")
        } : null,
        {
            key: "plan",
            isActive: viewer3DMode === "plan",
            label: language === "en" ? "Plan volume" : "Volume plan",
            onClick: () => setViewer3DMode("plan")
        },
        hasPhotoGuidance ? {
            key: "guide",
            isActive: isPhotoGuidanceEnabled,
            label: language === "en" ? "Photo guide" : "Guide photo",
            onClick: () => setIsPhotoGuidanceEnabled((current) => !current)
        } : null
    ].filter(Boolean);
    const planner3DVisualModeOptions = PLANNER_VISUAL_MODE_OPTIONS.map((option) => ({
        key: option.id,
        isActive: plannerVisualMode === option.id,
        label: language === "en" ? option.labelEn : option.labelFr,
        onClick: () => setPlannerVisualMode(option.id)
    }));
    const planner3DNavigationOptions = [
        plannerCameras.length > 0 ? {
            key: "camera",
            isActive: previewNavigationMode === "camera",
            label: language === "en" ? "Camera walk" : "Promenade caméra",
            onClick: enableCameraMode
        } : null,
        {
            key: "orbit",
            isActive: previewNavigationMode === "orbit",
            label: language === "en" ? "Free view" : "Vue libre",
            onClick: enableOrbitMode
        },
        {
            key: "walk",
            isActive: previewNavigationMode === "walk",
            label: language === "en" ? "Walk through" : "Promenade",
            onClick: enableWalkMode
        },
        {
            key: "fixed",
            isActive: previewNavigationMode === "fixed",
            label: language === "en" ? "Fixed view" : "Vue fixe",
            onClick: enableFixedMode
        },
        editableSceneFixtures.length > 0 ? {
            key: "placement",
            isActive: isPlacementEditorOpen,
            label: language === "en" ? "Placement" : "Placement",
            onClick: enablePlacementMode
        } : null
    ].filter(Boolean);
    const planner3DSelectionDimensionGroups = selectedPlacementFixture ? [
        {
            key: "width",
            label: language === "en" ? "Width" : "Largeur",
            currentValue: selectedPlacementFixture.width,
            decrease: () => adjustSelectedPlacementDimension("width", -0.5),
            increase: () => adjustSelectedPlacementDimension("width", 0.5),
            onDirectInput: (value) => setSelectedPlacementDimensionDirect("width", value)
        },
        {
            key: "depth",
            label: language === "en" ? "Depth" : "Longueur",
            currentValue: selectedPlacementFixture.depth,
            decrease: () => adjustSelectedPlacementDimension("depth", -0.5),
            increase: () => adjustSelectedPlacementDimension("depth", 0.5),
            onDirectInput: (value) => setSelectedPlacementDimensionDirect("depth", value)
        },
        {
            key: "height",
            label: language === "en" ? "Height" : "Hauteur",
            currentValue: selectedPlacementFixture.height,
            decrease: () => adjustSelectedPlacementDimension("height", -0.25),
            increase: () => adjustSelectedPlacementDimension("height", 0.25),
            onDirectInput: (value) => setSelectedPlacementDimensionDirect("height", value)
        },
        {
            key: "rotation",
            label: language === "en" ? "Rotate" : "Rotation",
            currentValue: Math.round(((selectedPlacementFixture.yaw || 0) * 180 / Math.PI) % 360),
            decrease: () => rotateManualPlacementFixture(selectedPlacementFixture.id, -Math.PI / 12),
            increase: () => rotateManualPlacementFixture(selectedPlacementFixture.id, Math.PI / 12),
            decreaseLabel: "-15°",
            increaseLabel: "+15°",
            onDirectInput: (value) => setSelectedPlacementRotationDirect(value),
            isRotation: true
        },
        (selectedPlacementFixture.baseY > 0 || /^(light|convector|hood|microwave|cabinetUpper|cabinetOverRange|tv|mirror)/.test(String(selectedPlacementFixture.kind || "").replace(/-manual-\d+$/i, "").replace(/-\d+$/i, ""))) ? {
            key: "baseY",
            label: language === "en" ? "Elevation" : "Élévation",
            currentValue: Number(selectedPlacementFixture.baseY) || 0,
            decrease: () => adjustSelectedPlacementBaseY(-0.25),
            increase: () => adjustSelectedPlacementBaseY(0.25),
            onDirectInput: (value) => setSelectedPlacementBaseYDirect(value)
        } : null
    ].filter(Boolean) : [];
    const selectedFixtureStyleVariants = selectedPlacementFixture ? getFixtureStyleVariants(selectedPlacementFixture.kind) : null;
    const selectedFixtureCurrentStyle = selectedPlacementFixture?.styleVariant || "standard";
    const planner3DSelectionActionOptions = [
        selectedPlacementFixture ? {
            key: "duplicate",
            label: language === "en" ? "Duplicate" : "Dupliquer",
            onClick: duplicateSelectedPlacementFixture,
            tone: "default"
        } : null,
        selectedPlacementFixture ? {
            key: "copy",
            label: language === "en" ? "Copy" : "Copier",
            onClick: copySelectedPlacementFixture,
            tone: "default"
        } : null,
        placementClipboard ? {
            key: "paste",
            label: language === "en" ? "Paste" : "Coller",
            onClick: pastePlacementFixture,
            tone: "default"
        } : null,
        selectedPlacementFixture ? {
            key: "lock",
            label: lockedPlacementFixtureIds.has(selectedPlacementFixture.id)
                ? (language === "en" ? "🔓 Unlock" : "🔓 Déverrouiller")
                : (language === "en" ? "🔒 Lock" : "🔒 Verrouiller"),
            onClick: () => togglePlacementFixtureLock(selectedPlacementFixture.id),
            tone: "default"
        } : null,
        selectedPlacementFixture ? {
            key: "delete",
            label: language === "en" ? "Delete" : "Supprimer",
            onClick: removeSelectedPlacementFixture,
            tone: "danger"
        } : null,
        hiddenPlacementFixtureIds.size > 0 ? {
            key: "restore",
            label: language === "en" ? `Restore (${hiddenPlacementFixtureIds.size})` : `Restaurer (${hiddenPlacementFixtureIds.size})`,
            onClick: () => setHiddenPlacementFixtureIds(new Set()),
            tone: "default"
        } : null
    ].filter(Boolean);
    const planner3DSelectionGuideItems = selectedPlacementAssist ? [
        {
            key: "snap",
            label: language === "en" ? "Snap" : "Aimant",
            value: selectedPlacementAssist.snapLabel,
            tone: selectedPlacementAssist.snapType === "wall" || selectedPlacementAssist.snapType === "edge" || selectedPlacementAssist.snapType === "wall-edge" ? "accent" : "default"
        },
        {
            key: "wall",
            label: language === "en" ? "Wall gap" : "Mur",
            value: formatPlannerPlacementFeet(selectedPlacementAssist.wallClearanceFeet, language),
            tone: selectedPlacementAssist.status
        },
        {
            key: "fixture",
            label: language === "en" ? "Object gap" : "Objet",
            value: formatPlannerPlacementFeet(selectedPlacementAssist.fixtureClearanceFeet, language),
            tone: selectedPlacementAssist.status
        },
        {
            key: "status",
            label: language === "en" ? "Clearance" : "Dégagement",
            value: getPlannerPlacementStatusLabel(
                selectedPlacementAssist.status,
                language,
                selectedPlacementAssist.minimumClearanceFeet,
                selectedPlacementAssist.comfortClearanceFeet
            ),
            tone: selectedPlacementAssist.status
        }
    ] : [];
    const totalItems = walls.length + doors.length + windows.length;
    const editorSummaryItems = [
        {
            label: "Mode",
            value: viewMode === "3d" ? (language === "en" ? "Volume 3D" : "Volume 3D") : isEditMode ? tx("Édition") : getModeLabel(mode, language)
        },
        {
            label: tx("Éléments"),
            value: String(totalItems)
        },
        {
            label: tx("Surfaces"),
            value: String(planInsights.taggedSurfaceCount)
        },
        {
            label: tx("Vues"),
            value: String(planInsights.cameraCount)
        },
        {
            label: tx("Plan IQ"),
            value: `${planInsights.completenessScore}%`
        },
        {
            label: language === "en" ? "Height" : "Hauteur",
            value: `${getPlannerRoomHeightFeet(planSnapshot, 8)} pi`
        }
    ];
    const editorStepItems = [
        language === "en" ? "Choose a tool" : "Choisir un outil",
        language === "en" ? "Enter the length" : "Saisir la longueur",
        language === "en" ? "Set the start point" : "Poser le départ",
        language === "en" ? "Aim and confirm" : "Orienter puis valider"
    ];

    function getPlannerWarningCopy(warningId) {
        if (warningId === "missing-shell") {
            return language === "en"
                ? "Draw the room shell to unlock spatial guidance."
                : "Dessine le contour de la pièce pour débloquer l'intelligence spatiale.";
        }

        if (warningId === "open-shell") {
            return language === "en"
                ? "Close the shell to secure area and quantity calculations."
                : "Referme le contour pour fiabiliser les surfaces et quantités.";
        }

        if (warningId === "missing-openings") {
            return language === "en"
                ? "Add openings to improve realism and circulation checks."
                : "Ajoute des ouvertures pour mieux cadrer le réalisme et les dégagements.";
        }

        if (warningId === "missing-surfaces") {
            return language === "en"
                ? "Tag key walls or zones to connect the plan with finishes and AI edits."
                : "Tague les murs ou zones clés pour relier le plan aux finitions et aux retouches IA.";
        }

        return language === "en"
            ? "Add a saved viewpoint to tie renders to the plan."
            : "Ajoute un point de vue pour relier les rendus au plan.";
    }

    function getCanvasCoordinates(event) {
        const canvas = canvasRef.current;
        const rect = canvas.getBoundingClientRect();
        const scaleX = canvas.width / rect.width;
        const scaleY = canvas.height / rect.height;
        const viewportPoint = {
            x: (event.clientX - rect.left) * scaleX,
            y: (event.clientY - rect.top) * scaleY
        };
        const worldPoint = unprojectPlannerCanvasPoint(viewportPoint, plannerCanvasViewport);

        return {
            x: snapToGrid(worldPoint.x, planScale.gridSizePixels),
            y: snapToGrid(worldPoint.y, planScale.gridSizePixels)
        };
    }

    function getRawCanvasCoordinates(event) {
        const canvas = canvasRef.current;
        const rect = canvas.getBoundingClientRect();
        const scaleX = canvas.width / rect.width;
        const scaleY = canvas.height / rect.height;
        const viewportPoint = {
            x: (event.clientX - rect.left) * scaleX,
            y: (event.clientY - rect.top) * scaleY
        };

        return unprojectPlannerCanvasPoint(viewportPoint, plannerCanvasViewport);
    }

    function addItem(type, x1, y1, x2, y2, lengthFeet) {
        const item = {
            id: nextIdRef.current,
            type,
            x1,
            y1,
            x2,
            y2,
            lengthFeet,
            ...(type === "door"
                ? {
                    hingeSide: DEFAULT_DOOR_HINGE_SIDE,
                    swingDirection: DEFAULT_DOOR_SWING_DIRECTION,
                    doorStyle: DEFAULT_DOOR_STYLE
                }
                : {})
        };
        nextIdRef.current += 1;

        if (type === "wall") {
            setWalls((current) => [...current, item]);
        } else if (type === "door") {
            setDoors((current) => [...current, item]);
        } else {
            setWindows((current) => [...current, item]);
        }

        setActionHistory((current) => [...current, { action: "add", kind: type, item }]);
        setUndoneItems([]);
    }

    function getCollectionByType(type) {
        if (type === "wall") {
            return walls;
        }

        if (type === "door") {
            return doors;
        }

        return windows;
    }

    function setCollectionByType(type, updater) {
        if (type === "wall") {
            setWalls(updater);
            return;
        }

        if (type === "door") {
            setDoors(updater);
            return;
        }

        setWindows(updater);
    }

    function findSegmentAtPoint(point) {
        const candidates = [
            ...doors.map((item, index) => ({ type: "door", index, item })),
            ...windows.map((item, index) => ({ type: "window", index, item })),
            ...walls.map((item, index) => ({ type: "wall", index, item }))
        ];

        let bestMatch = null;

        candidates.forEach((candidate) => {
            const distance = distanceToSegment(point, candidate.item);

            if (distance <= HIT_TOLERANCE && (!bestMatch || distance < bestMatch.distance)) {
                bestMatch = { ...candidate, distance };
            }
        });

        return bestMatch;
    }

    // Hit-test for catalog-placed fixtures rendered on the 2D canvas.
    // Takes a raw world point (pixels, from getRawCanvasCoordinates) and
    // returns { fixture, bboxCenterX, bboxCenterY, pixelsPerFoot } or null.
    function findPlacementFixtureAtRawPoint(rawWorldPoint) {
        if (!rawWorldPoint || !plannerSceneLayout || !Array.isArray(plannerSceneLayout.fixtures) || plannerSceneLayout.fixtures.length === 0) {
            return null;
        }

        const roomFootprint = getClosedRoomFootprint({ walls });

        if (!Array.isArray(roomFootprint) || roomFootprint.length < 3) {
            return null;
        }

        const xs = roomFootprint.map((p) => p.x);
        const ys = roomFootprint.map((p) => p.y);
        const bboxCenterX = (Math.min(...xs) + Math.max(...xs)) / 2;
        const bboxCenterY = (Math.min(...ys) + Math.max(...ys)) / 2;
        const ppf = Number(planScale?.pixelsPerFoot) > 0 ? Number(planScale.pixelsPerFoot) : SCALE;

        let bestMatch = null;
        let bestArea = Infinity;

        for (const fixture of plannerSceneLayout.fixtures) {
            const kind = String(fixture?.kind || "").toLowerCase();
            const isWindow = kind.startsWith("window") || kind === "fenetre";
            const isStair = kind.startsWith("stair") || kind === "escalier" || kind === "staircase";

            if (!isWindow && !isStair) {
                continue; // only drawn-in-2D fixtures are selectable here
            }

            const cx = Number(fixture?.center?.x);
            const cz = Number(fixture?.center?.z);
            const width = Number(fixture?.width) || 2;
            const depth = Number(fixture?.depth) || 2;

            if (!Number.isFinite(cx) || !Number.isFinite(cz)) {
                continue;
            }

            const centerPx = bboxCenterX + (cx * ppf);
            const centerPy = bboxCenterY + (cz * ppf);
            const yaw = Number(fixture?.yaw) || 0;
            const cosY = Math.cos(-yaw);
            const sinY = Math.sin(-yaw);
            // Inverse-rotate the raw point into the fixture's local frame.
            const dx = rawWorldPoint.x - centerPx;
            const dy = rawWorldPoint.y - centerPy;
            const localX = (dx * cosY) - (dy * sinY);
            const localY = (dx * sinY) + (dy * cosY);
            const halfW = (width * ppf) / 2;
            const halfD = (depth * ppf) / 2;

            // Small slack so thin windows are easier to grab.
            const slack = Math.max(6, ppf * 0.15);

            if (Math.abs(localX) <= halfW + slack && Math.abs(localY) <= halfD + slack) {
                const area = (halfW * 2) * (halfD * 2);
                // Prefer the smaller fixture if multiple overlap (gives priority to windows over stairs).
                if (area < bestArea) {
                    bestMatch = { fixture, bboxCenterX, bboxCenterY, pixelsPerFoot: ppf };
                    bestArea = area;
                }
            }
        }

        return bestMatch;
    }

    function findNearestAnchorPoint(point) {
        const anchors = [
            ...walls.flatMap((item) => [{ x: item.x1, y: item.y1 }, { x: item.x2, y: item.y2 }]),
            ...doors.flatMap((item) => [{ x: item.x1, y: item.y1 }, { x: item.x2, y: item.y2 }]),
            ...windows.flatMap((item) => [{ x: item.x1, y: item.y1 }, { x: item.x2, y: item.y2 }])
        ];

        let bestAnchor = null;

        anchors.forEach((anchor) => {
            const distance = distanceBetweenPoints(point, anchor);

            if (distance <= ANCHOR_TOLERANCE && (!bestAnchor || distance < bestAnchor.distance)) {
                bestAnchor = { ...anchor, distance };
            }
        });

        return bestAnchor ? { x: bestAnchor.x, y: bestAnchor.y } : point;
    }

    function getModeColor(modeValue) {
        if (modeValue === "camera") {
            return "#60A5FA";
        }

        if (modeValue === "door") {
            return "#FF0000";
        }

        if (modeValue === "window") {
            return "#00AA00";
        }

        return "#000000";
    }

    function updateItemLength(itemDescriptor, nextLengthFeet) {
        const normalizedLength = Number.isFinite(nextLengthFeet) && nextLengthFeet > 0
            ? nextLengthFeet
            : DEFAULT_LENGTH_FEET;
        const updatedCollection = getCollectionByType(itemDescriptor.type);
        const existingItem = updatedCollection.find((item) => item.id === itemDescriptor.item.id);

        if (!existingItem) {
            return;
        }

        let nextGeometry = computeScaledEndPoint(
            { x: existingItem.x1, y: existingItem.y1 },
            { x: existingItem.x2, y: existingItem.y2 },
            normalizedLength,
            planScale.pixelsPerFoot
        );

        if (isOpeningMode(itemDescriptor.type)) {
            const openingWall = findNearestWallPlacement(
                { x: existingItem.x1, y: existingItem.y1 },
                walls,
                Math.max(HIT_TOLERANCE, planScale.gridSizePixels)
            );
            const constrainedGeometry = openingWall
                ? resolveWallConstrainedOpeningSegment({
                    wall: openingWall.wall,
                    anchorRatio: openingWall.anchorRatio,
                    targetPoint: { x: existingItem.x2, y: existingItem.y2 },
                    lengthFeet: normalizedLength,
                    pixelsPerFoot: planScale.pixelsPerFoot
                })
                : null;

            if (constrainedGeometry) {
                nextGeometry = {
                    x1: constrainedGeometry.startPoint.x,
                    y1: constrainedGeometry.startPoint.y,
                    x: constrainedGeometry.endPoint.x,
                    y: constrainedGeometry.endPoint.y,
                    lengthFeet: constrainedGeometry.lengthFeet
                };
            }
        }

        const updatedItem = {
            ...existingItem,
            x1: nextGeometry.x1 ?? existingItem.x1,
            y1: nextGeometry.y1 ?? existingItem.y1,
            x2: nextGeometry.x,
            y2: nextGeometry.y,
            lengthFeet: nextGeometry.lengthFeet
        };

        setCollectionByType(itemDescriptor.type, (current) => current.map((item) => (
            item.id === updatedItem.id ? updatedItem : item
        )));
        setActionHistory((current) => current.map((entry) => (
            entry.kind === itemDescriptor.type && entry.item?.id === updatedItem.id
                ? { ...entry, item: updatedItem }
                : entry
        )));
        setSelectedItem({ ...itemDescriptor, item: updatedItem });
        setSelectedLengthFeet(String(updatedItem.lengthFeet));
    }

    function addCamera(startPoint, targetPoint) {
        const nextCamera = {
            id: nextCameraIdRef.current,
            label: `${tx("Caméra")} ${nextCameraIdRef.current}`,
            x: startPoint.x,
            y: startPoint.y,
            lookAtX: targetPoint.x,
            lookAtY: targetPoint.y
        };

        nextCameraIdRef.current += 1;
        setPlannerCameras((current) => [...current, nextCamera]);
    }

    function updateSelectedSurfaceRole(roleId) {
        if (!selectedItem) {
            return;
        }

        const plannerElementKey = getPlannerElementKey(selectedItem.type, selectedItem.item.id);

        setElementSemantics((current) => ({
            ...current,
            [plannerElementKey]: {
                ...(current[plannerElementKey] || {}),
                roleId
            }
        }));
    }

    function updateSelectedDoorSwing(nextValues) {
        if (!selectedItem || selectedItem.type !== "door") {
            return;
        }

        const existingItem = doors.find((door) => door.id === selectedItem.item.id);

        if (!existingItem) {
            return;
        }

        const updatedItem = {
            ...existingItem,
            ...nextValues
        };

        setDoors((current) => current.map((door) => (door.id === updatedItem.id ? updatedItem : door)));
        setActionHistory((current) => current.map((entry) => (
            entry.kind === "door" && entry.item?.id === updatedItem.id
                ? { ...entry, item: updatedItem }
                : entry
        )));
        setSelectedItem((current) => current ? { ...current, item: updatedItem } : current);
    }

    function removeCamera(cameraId) {
        setPlannerCameras((current) => current.filter((camera) => camera.id !== cameraId));
    }

    /* Build a multi-page PDF combining the 2D plan canvas and the four
       pre-rendered 3D angles (top, hero, front, right). The 3D snapshots
       are captured automatically the first time the user opens Volume 3D
       (see PlannerRoomScene3D — `multiViewCapturedRef`), so if the user
       hits this button without ever visiting 3D, we still export the 2D
       page and warn them in the inline error message. */
    async function exportPlannerToPdf() {
        if (isExportingPlanPdf) return;

        const canvas = canvasRef.current;
        const has2D = !!(canvas && typeof canvas.toDataURL === "function");
        const hasAnySnapshots = !!(multiViewSnapshots && Object.keys(multiViewSnapshots).length > 0);
        /* Only consider 3D snapshots usable for the PDF if Volume 3D has
           actually been mounted at least once this session. If the user
           never opened 3D, the cached snapshots come from the persisted
           plan state and may be wildly outdated. */
        const canRefresh3D = viewMode === "3d";

        if (!has2D && !hasAnySnapshots) {
            window.alert(language === "en"
                ? "Nothing to export yet — draw a plan first."
                : "Rien à exporter — trace d'abord un plan.");
            return;
        }

        setIsExportingPlanPdf(true);

        /* If 3D is currently active, force a fresh capture so the PDF
           reflects the CURRENT scene rather than cached images saved
           with the plan. Wait until setMultiViewSnapshots fires with
           a new reference, or fall back to whatever we have after a
           timeout. */
        if (canRefresh3D) {
            const previousRef = multiViewSnapshotsRef.current;
            setSnapshotCaptureNonce((n) => n + 1);
            await new Promise((resolve) => {
                const startedAt = Date.now();
                const poll = () => {
                    if (multiViewSnapshotsRef.current !== previousRef) {
                        resolve();
                        return;
                    }
                    if (Date.now() - startedAt > 2500) {
                        resolve();
                        return;
                    }
                    window.setTimeout(poll, 80);
                };
                window.setTimeout(poll, 120);
            });
        }

        const freshSnapshots = multiViewSnapshotsRef.current;
        const has3D = !!(freshSnapshots && Object.keys(freshSnapshots).length > 0);

        try {
            const jspdfMod = await import("jspdf");
            const JsPDF = jspdfMod.jsPDF || jspdfMod.default || jspdfMod;
            const pdf = new JsPDF({ unit: "mm", format: "a4", orientation: "landscape", compress: true });
            const pageW = pdf.internal.pageSize.getWidth();
            const pageH = pdf.internal.pageSize.getHeight();
            const margin = 14;
            const titleY = 16;
            const captionH = 10;

            /* jsPDF (Helvetica WinAnsi) corrompt toute la chaîne dès
               qu'un caractère est hors Latin-1 : il bascule en UTF-16BE
               et chaque caractère se retrouve préfixé d'un faux « & ».
               On normalise donc TOUS les textes envoyés à pdf.text via
               un wrap-around. Cela couvre titres, captions, footers,
               BOM, etc. sans avoir à modifier chaque appel. */
            const sanitizePdfText = (raw) => {
                if (raw == null) return "";
                let s = String(raw);
                s = s
                    .replace(/\u2033/g, '"')
                    .replace(/\u2032/g, "'")
                    .replace(/\u2014/g, "-")
                    .replace(/\u2013/g, "-")
                    .replace(/\u2212/g, "-")
                    .replace(/\u2026/g, "...")
                    .replace(/\u00A0/g, " ")
                    .replace(/\u2009/g, " ")
                    .replace(/\u202F/g, " ")
                    .replace(/\u2018|\u2019/g, "'")
                    .replace(/\u201C|\u201D/g, '"')
                    .replace(/\u2248/g, "~")     // ≈ approx
                    .replace(/\u00D7/g, "x")     // × multiplication
                    .replace(/\u00B7/g, "-")     // · middle dot
                    .replace(/\u2022/g, "-")     // • bullet
                    .replace(/\u215B/g, "1/8").replace(/\u215C/g, "3/8")
                    .replace(/\u215D/g, "5/8").replace(/\u215E/g, "7/8")
                    .replace(/\u2153/g, "1/3").replace(/\u2154/g, "2/3")
                    .replace(/\u2155/g, "1/5").replace(/\u2156/g, "2/5")
                    .replace(/\u2157/g, "3/5").replace(/\u2158/g, "4/5")
                    .replace(/\u2159/g, "1/6").replace(/\u215A/g, "5/6")
                    .replace(/\u00BC/g, "1/4").replace(/\u00BD/g, "1/2")
                    .replace(/\u00BE/g, "3/4");
                // Remplace tout caractère restant > U+00FF par '?'
                s = s.replace(/[^\x00-\xFF]/g, "?");
                return s;
            };
            // Monkey-patch pdf.text pour appliquer le sanitizer
            // automatiquement à TOUTES les chaînes (string, array, ...).
            const _origPdfText = pdf.text.bind(pdf);
            pdf.text = function patchedText(text, ...rest) {
                let safe;
                if (Array.isArray(text)) {
                    safe = text.map(sanitizePdfText);
                } else {
                    safe = sanitizePdfText(text);
                }
                return _origPdfText(safe, ...rest);
            };

            const projectLabel = (planSnapshot?.name || planSnapshot?.title || (language === "en" ? "Renovation plan" : "Plan de rénovation")).toString();
            const generatedOn = new Date().toLocaleDateString(language === "en" ? "en-CA" : "fr-CA", {
                year: "numeric", month: "long", day: "numeric"
            });

            function drawHeader(title) {
                pdf.setFont("helvetica", "bold");
                pdf.setFontSize(16);
                pdf.setTextColor(20, 30, 40);
                pdf.text(title, margin, titleY);
                pdf.setFont("helvetica", "normal");
                pdf.setFontSize(9);
                pdf.setTextColor(110, 120, 130);
                pdf.text(`${projectLabel}  ·  ${generatedOn}`, pageW - margin, titleY, { align: "right" });
                pdf.setDrawColor(220, 224, 230);
                pdf.setLineWidth(0.2);
                pdf.line(margin, titleY + 3, pageW - margin, titleY + 3);
            }

            function placeImageFit(dataUrl, x, y, w, h) {
                return new Promise((resolve) => {
                    const img = new Image();
                    img.onload = () => {
                        const ratio = img.naturalWidth / Math.max(img.naturalHeight, 1);
                        const boxRatio = w / h;
                        let drawW = w;
                        let drawH = h;
                        if (ratio > boxRatio) {
                            drawH = w / ratio;
                        } else {
                            drawW = h * ratio;
                        }
                        const offsetX = x + (w - drawW) / 2;
                        const offsetY = y + (h - drawH) / 2;
                        try {
                            pdf.addImage(dataUrl, "PNG", offsetX, offsetY, drawW, drawH, undefined, "FAST");
                        } catch {
                            /* one bad snapshot shouldn't break the whole PDF */
                        }
                        resolve();
                    };
                    img.onerror = () => resolve();
                    img.src = dataUrl;
                });
            }

            function drawCaption(label, y) {
                pdf.setFont("helvetica", "italic");
                pdf.setFontSize(10);
                pdf.setTextColor(80, 90, 100);
                pdf.text(label, pageW / 2, y, { align: "center" });
            }

            let pageIndex = 0;
            function newPage(title) {
                if (pageIndex > 0) pdf.addPage();
                pageIndex += 1;
                drawHeader(title);
            }

            if (has2D) {
                /* If MEP symbols exist, generate a trade-specific 2D plan
                   per corps de métier so each contractor sees only their
                   items and symbols don't visually overlap. Default (no
                   symbols / "all"): keep the single classic 2D page. */
                const hasSymbols = Array.isArray(plannerSymbols) && plannerSymbols.length > 0;
                const originalFilter = symbolTradeFilter;
                const originalShowRoomNumbers = showRoomNumbers;
                const originalShowMeasurements = showMeasurements;
                // Always force room numbers ON for the PDF so the inventory
                // page "Pièce 1 / Pièce 2 …" cross-references the badges
                // visible on each 2D plan. Restored after capture.
                if (!originalShowRoomNumbers) setShowRoomNumbers(true);
                // Hide in-canvas measurement badges so the 2D plans stay
                // clean — dimensions are listed on the inventory page below.
                if (originalShowMeasurements) setShowMeasurements(false);
                const ppf = planSnapshot?.scale?.pixelsPerFoot || SCALE;
                const canvasW = canvas.width || 1;
                const pageImgW = pageW - margin * 2;
                const pxPerMm = canvasW / pageImgW;
                const ftPerMm = pxPerMm / Math.max(ppf, 1);
                const mmPerFt = 1 / Math.max(ftPerMm, 0.0001);

                async function captureWithFilter(filterValue) {
                    setSymbolTradeFilter(filterValue);
                    // Force measurements OFF for every capture so the PDF
                    // 2D pages stay clean — dimensions live on the dedicated
                    // "Dimensions par pièce" page below.
                    setShowMeasurements(false);
                    setShowRoomNumbers(true);
                    // Let React commit the state changes, then wait for the
                    // canvas effect to repaint before grabbing pixels.
                    // Triple-RAF + microtask wait guards against batched
                    // commits that would otherwise capture a stale frame.
                    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(r))));
                    await new Promise((r) => setTimeout(r, 30));
                    return canvas.toDataURL("image/png");
                }

                // Per-page legend strip: under each trade-filtered 2D plan
                // we render a compact, room-by-room recap of the symbols
                // visible on that page (icon disc + count × label). The
                // goal is that the contractor (electrician, plumber, …)
                // can work from a single page without flipping back to
                // the inventory section at the end of the PDF.
                function drawTradeLegendStrip(filterValue, regionY, regionH) {
                    if (!plannerSymbols || plannerSymbols.length === 0) return;
                    const filterList = Array.isArray(filterValue) ? filterValue : [filterValue];
                    const matchesFilter = (def) => !!def && (filterList.includes(def.category) || filterList.includes(def.subCategory));
                    const faces = getRoomFloorFaces({ walls }) || [];
                    const numbering = computeRoomNumbering(faces.length, roomGroups);
                    // Group symbols: room -> kind -> count.
                    const byRoom = new Map();
                    plannerSymbols.forEach((sym) => {
                        const def = getSymbolDef(sym.kind);
                        if (!matchesFilter(def)) return;
                        // Skip symbols that don't fall inside any room face.
                        // The user reported orphan entries appearing as
                        // "Hors pièce" in the PDF even though no symbol was
                        // actually visible on the plan, so we drop them
                        // from the legend rather than showing a confusing
                        // outside-rooms bucket.
                        let label = null;
                        let order = 9999;
                        for (let i = 0; i < faces.length; i += 1) {
                            if (isPointInPolygon({ x: sym.x, y: sym.y }, faces[i])) {
                                const rn = (numbering && numbering[i]?.displayNumber) || (i + 1);
                                label = `${language === "en" ? "Room" : "Pièce"} ${rn}`;
                                order = rn;
                                break;
                            }
                        }
                        if (!label) return;
                        if (!byRoom.has(label)) byRoom.set(label, { order, kinds: new Map() });
                        const km = byRoom.get(label).kinds;
                        km.set(sym.kind, (km.get(sym.kind) || 0) + 1);
                    });
                    if (byRoom.size === 0) return;
                    // Title above the legend block.
                    pdf.setFont("helvetica", "bold");
                    pdf.setFontSize(9.5);
                    pdf.setTextColor(40, 50, 65);
                    pdf.text(
                        language === "en" ? "Symbols on this page — by room" : "Symboles sur cette page — par pièce",
                        margin,
                        regionY
                    );
                    // Thin separator line.
                    pdf.setDrawColor(180, 190, 205);
                    pdf.setLineWidth(0.15);
                    pdf.line(margin, regionY + 1.6, pageW - margin, regionY + 1.6);
                    // 3-column flow.
                    const cols = 3;
                    const colGap = 4;
                    const colW = (pageW - margin * 2 - colGap * (cols - 1)) / cols;
                    const colStates = [];
                    for (let i = 0; i < cols; i += 1) {
                        colStates.push({ x: margin + i * (colW + colGap), y: regionY + 4.8 });
                    }
                    let ci = 0;
                    const lineH = 3.4;
                    const bottom = regionY + regionH - 1;
                    // Local hex -> rgb (helper hexToRgbTuple is defined
                    // later in the function scope and not hoisted).
                    const hexRgb = (hex) => {
                        if (typeof hex !== "string") return [120, 130, 150];
                        const m = hex.trim().replace("#", "");
                        if (m.length !== 6) return [120, 130, 150];
                        const n = parseInt(m, 16);
                        if (Number.isNaN(n)) return [120, 130, 150];
                        return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
                    };
                    const roomKeys = Array.from(byRoom.entries())
                        .sort((a, b) => a[1].order - b[1].order)
                        .map(([k]) => k);
                    for (const roomLabel of roomKeys) {
                        const { kinds } = byRoom.get(roomLabel);
                        const entries = Array.from(kinds.entries())
                            .map(([kind, count]) => ({ def: getSymbolDef(kind), count }))
                            .filter((e) => e.def)
                            .sort((a, b) =>
                                (language === "en" ? a.def.labelEn : a.def.labelFr)
                                    .localeCompare(language === "en" ? b.def.labelEn : b.def.labelFr, language === "en" ? "en" : "fr")
                            );
                        const blockH = lineH * (entries.length + 1) + 1;
                        // If current column overflows, advance — give up if all full.
                        if (colStates[ci].y + blockH > bottom) {
                            let placed = false;
                            for (let off = 1; off < cols; off += 1) {
                                const cand = (ci + off) % cols;
                                if (colStates[cand].y + blockH <= bottom) {
                                    ci = cand;
                                    placed = true;
                                    break;
                                }
                            }
                            if (!placed) {
                                // No space left — drop remaining rooms silently;
                                // the full per-room inventory page at the end
                                // still covers them.
                                break;
                            }
                        }
                        const col = colStates[ci];
                        pdf.setFont("helvetica", "bold");
                        pdf.setFontSize(8.5);
                        pdf.setTextColor(25, 35, 50);
                        pdf.text(roomLabel, col.x, col.y);
                        col.y += lineH;
                        pdf.setFont("helvetica", "normal");
                        pdf.setFontSize(8.5);
                        pdf.setTextColor(55, 65, 80);
                        for (const { def, count } of entries) {
                            if (col.y > bottom) break;
                            const rgb = hexRgb(def.color);
                            pdf.setFillColor(rgb[0], rgb[1], rgb[2]);
                            pdf.circle(col.x + 1.2, col.y - 0.9, 1.0, "F");
                            const txt = `${count} × ${language === "en" ? def.labelEn : def.labelFr}`;
                            pdf.text(txt, col.x + 3.4, col.y);
                            col.y += lineH;
                        }
                        col.y += 1;
                        ci = (ci + 1) % cols;
                    }
                }

                const tradePages = hasSymbols
                    ? (() => {
                        /* Build one PDF page per fine-grained trade so each
                           sub-contractor receives a clean overlay with only
                           his items. We skip pages where no matching symbol
                           exists in the project — no point printing an
                           empty plumbing plan on a kitchen-only job. */
                        const hasAnyOfSub = (subKey) => plannerSymbols.some((sym) => {
                            const def = getSymbolDef(sym.kind);
                            return def && def.subCategory === subKey;
                        });
                        const hasAnyOfCat = (catKey) => plannerSymbols.some((sym) => {
                            const def = getSymbolDef(sym.kind);
                            return def && def.category === catKey;
                        });
                        const candidatePages = [
                            {
                                cond: hasAnyOfSub("elec-lights"),
                                filter: ["elec-lights"],
                                title: language === "en" ? "2D plan — Electrical · Lighting" : "Plan 2D — Électricité · Éclairage",
                                caption: language === "en"
                                    ? `Lighting layout for the electrician — 1 ft ≈ ${mmPerFt.toFixed(1)} mm on paper`
                                    : `Plan d'éclairage pour l'électricien — 1 pi ≈ ${mmPerFt.toFixed(1)} mm sur papier`
                            },
                            {
                                cond: hasAnyOfSub("elec-controls"),
                                filter: ["elec-controls"],
                                title: language === "en" ? "2D plan — Electrical · Switches" : "Plan 2D — Électricité · Interrupteurs",
                                caption: language === "en"
                                    ? `Switch layout for the electrician — 1 ft ≈ ${mmPerFt.toFixed(1)} mm on paper`
                                    : `Plan des interrupteurs pour l'électricien — 1 pi ≈ ${mmPerFt.toFixed(1)} mm sur papier`
                            },
                            {
                                cond: hasAnyOfSub("elec-outlets"),
                                filter: ["elec-outlets"],
                                title: language === "en" ? "2D plan — Electrical · Outlets" : "Plan 2D — Électricité · Prises",
                                caption: language === "en"
                                    ? `Outlet layout for the electrician — 1 ft ≈ ${mmPerFt.toFixed(1)} mm on paper`
                                    : `Plan des prises pour l'électricien — 1 pi ≈ ${mmPerFt.toFixed(1)} mm sur papier`
                            },
                            {
                                cond: hasAnyOfSub("elec-other"),
                                filter: ["elec-other"],
                                title: language === "en" ? "2D plan — Electrical · Other (smoke / data)" : "Plan 2D — Électricité · Autres (fumée / réseau)",
                                caption: language === "en"
                                    ? `Smoke detectors, data outlets — 1 ft ≈ ${mmPerFt.toFixed(1)} mm on paper`
                                    : `Détecteurs de fumée, prises réseau — 1 pi ≈ ${mmPerFt.toFixed(1)} mm sur papier`
                            },
                            {
                                cond: hasAnyOfCat("chauff"),
                                filter: ["chauff"],
                                title: language === "en" ? "2D plan — Heating" : "Plan 2D — Chauffage",
                                caption: language === "en"
                                    ? `Heating layout — 1 ft ≈ ${mmPerFt.toFixed(1)} mm on paper`
                                    : `Plan Chauffage — 1 pi ≈ ${mmPerFt.toFixed(1)} mm sur papier`
                            },
                            {
                                cond: hasAnyOfCat("plomb"),
                                filter: ["plomb"],
                                title: language === "en" ? "2D plan — Plumbing" : "Plan 2D — Plomberie",
                                caption: language === "en"
                                    ? `Plumbing layout for the plumber — 1 ft ≈ ${mmPerFt.toFixed(1)} mm on paper`
                                    : `Plan Plomberie pour le plombier — 1 pi ≈ ${mmPerFt.toFixed(1)} mm sur papier`
                            },
                            {
                                cond: hasAnyOfCat("vent"),
                                filter: ["vent"],
                                title: language === "en" ? "2D plan — Ventilation & HVAC" : "Plan 2D — Ventilation & CVC",
                                caption: language === "en"
                                    ? `Ventilation / HVAC layout for the HVAC contractor — 1 ft ≈ ${mmPerFt.toFixed(1)} mm on paper`
                                    : `Plan Ventilation / CVC pour l'entrepreneur HVAC — 1 pi ≈ ${mmPerFt.toFixed(1)} mm sur papier`
                            }
                        ];
                        const filteredPages = candidatePages.filter((p) => p.cond);
                        // Safety net: if nothing matched (shouldn't happen
                        // when hasSymbols is true), fall back to one
                        // generic page so the export never produces zero
                        // plan pages.
                        return filteredPages.length > 0 ? filteredPages : [{
                            filter: "all",
                            title: language === "en" ? "2D plan" : "Plan 2D",
                            caption: language === "en"
                                ? `Top-down 2D plan — 1 ft ≈ ${mmPerFt.toFixed(1)} mm on paper`
                                : `Plan 2D — 1 pi ≈ ${mmPerFt.toFixed(1)} mm sur papier`
                        }];
                    })()
                    : [
                        {
                            filter: "all",
                            title: language === "en" ? "2D plan" : "Plan 2D",
                            caption: language === "en"
                                ? `Top-down 2D plan — 1 ft ≈ ${mmPerFt.toFixed(1)} mm on paper`
                                : `Plan 2D — 1 pi ≈ ${mmPerFt.toFixed(1)} mm sur papier`
                        }
                    ];

                for (const page of tradePages) {
                    const dataUrl = await captureWithFilter(page.filter);
                    newPage(page.title);
                    const imgY = titleY + 8;
                    // For trade-filtered pages with matching symbols we
                    // reserve a strip under the plan to print the legend
                    // and quantities specific to that trade — the
                    // contractor reads quantities directly under the plan
                    // instead of flipping to the inventory page.
                    const isTradeFiltered = Array.isArray(page.filter) && page.filter.length > 0;
                    const legendStripH = isTradeFiltered ? 46 : 0;
                    const imgH = pageH - imgY - margin - captionH - legendStripH;
                    await placeImageFit(dataUrl, margin, imgY, pageW - margin * 2, imgH);
                    if (isTradeFiltered) {
                        drawTradeLegendStrip(page.filter, imgY + imgH + 4, legendStripH - 4);
                    }
                    drawCaption(page.caption, pageH - margin);
                }

                /* Restore the user's filter selection. */
                setSymbolTradeFilter(originalFilter);
                if (!originalShowRoomNumbers) setShowRoomNumbers(false);
                if (originalShowMeasurements) setShowMeasurements(true);

                /* Dimensions par pièce — page dédiée listant largeur,
                   longueur et superficie de chaque pièce numérotée. Sert
                   de référence rapide pour les corps de métier sans
                   alourdir visuellement les plans 2D. */
                {
                    const dimRoomFaces = getRoomFloorFaces({ walls });
                    if (dimRoomFaces.length > 0) {
                        const dimNumbering = computeRoomNumbering(dimRoomFaces.length, roomGroups);
                        // Aggregate dimensions per displayNumber (so merged
                        // room groups print one combined entry).
                        const dimsByRoom = new Map();
                        dimRoomFaces.forEach((face, idx) => {
                            if (!Array.isArray(face) || face.length < 3) return;
                            const entry = dimNumbering ? dimNumbering[idx] : null;
                            const roomNumber = entry?.displayNumber || (idx + 1);
                            let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
                            let twiceArea = 0;
                            const edges = [];
                            for (let i = 0; i < face.length; i += 1) {
                                const a = face[i];
                                const b = face[(i + 1) % face.length];
                                if (a.x < minX) minX = a.x;
                                if (a.x > maxX) maxX = a.x;
                                if (a.y < minY) minY = a.y;
                                if (a.y > maxY) maxY = a.y;
                                twiceArea += (a.x * b.y) - (b.x * a.y);
                                const lenFt = Math.hypot(b.x - a.x, b.y - a.y) / Math.max(ppf, 1);
                                if (lenFt > 0.25) edges.push(lenFt);
                            }
                            const widthFt = (maxX - minX) / ppf;
                            const lengthFt = (maxY - minY) / ppf;
                            const areaSqFt = Math.abs(twiceArea) / 2 / (ppf ** 2);
                            const existing = dimsByRoom.get(roomNumber);
                            if (existing) {
                                // Merged group: keep max bbox, sum area, concat edges.
                                existing.widthFt = Math.max(existing.widthFt, widthFt);
                                existing.lengthFt = Math.max(existing.lengthFt, lengthFt);
                                existing.areaSqFt += areaSqFt;
                                existing.parts += 1;
                                existing.edges.push(...edges);
                            } else {
                                dimsByRoom.set(roomNumber, { widthFt, lengthFt, areaSqFt, parts: 1, edges });
                            }
                        });

                        const dimRoomNumbers = Array.from(dimsByRoom.keys()).sort((a, b) => a - b);
                        newPage(language === "en" ? "Room dimensions" : "Dimensions par pièce");
                        const unit = language === "en" ? "ft" : "pi";
                        const areaUnit = language === "en" ? "sq ft" : "pi²";
                        const dimStartY = titleY + 14;
                        const dimColW = (pageW - margin * 2 - 8) / 2;
                        const dimCols = [
                            { x: margin, y: dimStartY },
                            { x: margin + dimColW + 8, y: dimStartY }
                        ];
                        let dimColIdx = 0;
                        const dimLineH = 5.4;
                        const fmtFt = (v) => {
                            const whole = Math.floor(v);
                            const inches = Math.round((v - whole) * 12);
                            if (inches === 0) return `${whole} ${unit}`;
                            if (inches === 12) return `${whole + 1} ${unit}`;
                            return language === "en"
                                ? `${whole}'${inches}"`
                                : `${whole} ${unit} ${inches} po`;
                        };
                        dimRoomNumbers.forEach((rn) => {
                            const d = dimsByRoom.get(rn);
                            // Estimate lines: header + 3 base lines + 1-2 lines of walls.
                            const wallLineEstimate = d.edges && d.edges.length > 0
                                ? Math.ceil(d.edges.length / 4) + 1
                                : 0;
                            const linesNeeded = 4 + wallLineEstimate;
                            const col = dimCols[dimColIdx];
                            if (col.y + dimLineH * linesNeeded > pageH - margin - 6) {
                                if (dimColIdx === 0) {
                                    dimColIdx = 1;
                                } else {
                                    pdf.addPage();
                                    drawHeader(language === "en" ? "Room dimensions (continued)" : "Dimensions par pièce (suite)");
                                    dimCols[0].y = dimStartY;
                                    dimCols[1].y = dimStartY;
                                    dimColIdx = 0;
                                }
                            }
                            const c = dimCols[dimColIdx];
                            pdf.setFont("helvetica", "bold");
                            pdf.setFontSize(11);
                            pdf.setTextColor(20, 30, 40);
                            pdf.text(`${language === "en" ? "Room" : "Pièce"} ${rn}`, c.x, c.y);
                            c.y += dimLineH;
                            pdf.setFont("helvetica", "normal");
                            pdf.setFontSize(10);
                            pdf.setTextColor(60, 70, 85);
                            pdf.text(`  ${language === "en" ? "Width" : "Largeur"} : ${fmtFt(d.widthFt)}`, c.x, c.y);
                            c.y += dimLineH;
                            pdf.text(`  ${language === "en" ? "Length" : "Longueur"} : ${fmtFt(d.lengthFt)}`, c.x, c.y);
                            c.y += dimLineH;
                            pdf.text(`  ${language === "en" ? "Area" : "Superficie"} : ${d.areaSqFt.toFixed(1)} ${areaUnit}`, c.x, c.y);
                            c.y += dimLineH;
                            // Wall-by-wall perimeter: list each wall segment
                            // length so the contractor can verify the plan
                            // against site measurements piece by piece.
                            if (Array.isArray(d.edges) && d.edges.length > 0) {
                                pdf.setFont("helvetica", "bold");
                                pdf.setFontSize(9.5);
                                pdf.setTextColor(45, 55, 70);
                                pdf.text(`  ${language === "en" ? "Walls" : "Murs"} :`, c.x, c.y);
                                c.y += dimLineH;
                                pdf.setFont("helvetica", "normal");
                                pdf.setFontSize(9.5);
                                pdf.setTextColor(60, 70, 85);
                                // 4 wall segments per line, prefixed M1, M2 …
                                const perLine = 4;
                                for (let wi = 0; wi < d.edges.length; wi += perLine) {
                                    const chunk = d.edges.slice(wi, wi + perLine).map((len, k) => `M${wi + k + 1} ${fmtFt(len)}`);
                                    pdf.text(`     ${chunk.join("  ·  ")}`, c.x, c.y);
                                    c.y += dimLineH;
                                }
                            }
                            c.y += 2;
                        });
                    }
                }

                /* Métré — Surfaces & matériaux. Reprend les données du
                   panneau « Métré » (BomPanel) : surfaces planchers /
                   murs / plafond par pièce, total et liste détaillée des
                   matériaux par catégorie avec quantité, perte et qté à
                   commander. Utile pour l'entrepreneur et le client qui
                   reçoivent le PDF du plan. */
                try {
                    const bomFaces = getRoomFloorFaces({ walls });
                    if (bomFaces.length > 0) {
                        const bomEntries = computeRoomNumbering(bomFaces.length, roomGroups);
                        const bomResult = computeBom({
                            plan: planSnapshot,
                            faces: bomFaces,
                            roomEntries: bomEntries,
                            language: language === "en" ? "en" : "fr"
                        });
                        if (bomResult && Array.isArray(bomResult.rooms) && bomResult.rooms.length > 0) {
                            const bomLang = language === "en" ? "en" : "fr";
                            const areaUnitBom = bomLang === "en" ? "sq ft" : "pi²";
                            const lenUnitBom = bomLang === "en" ? "ft" : "pi";
                            /* jsPDF (Helvetica WinAnsi) corrompt toute la chaîne
                               dès qu'un caractère est hors Latin-1 : il bascule
                               en UTF-16BE et chaque caractère se retrouve
                               préfixé d'un faux « & ». On normalise donc en
                               équivalents ASCII-safe avant chaque pdf.text. */
                            const sanitizePdf = (raw) => {
                                if (raw == null) return "";
                                let s = String(raw);
                                s = s
                                    .replace(/\u2033/g, '"')   // ″ double prime → "
                                    .replace(/\u2032/g, "'")   // ′ prime → '
                                    .replace(/\u2014/g, "-")   // — em dash
                                    .replace(/\u2013/g, "-")   // – en dash
                                    .replace(/\u2212/g, "-")   // − minus
                                    .replace(/\u2026/g, "...") // …
                                    .replace(/\u00A0/g, " ")   // nbsp
                                    .replace(/\u2009/g, " ")   // thin space
                                    .replace(/\u202F/g, " ")   // narrow nbsp
                                    .replace(/\u2018|\u2019/g, "'") // ’ ‘
                                    .replace(/\u201C|\u201D/g, '"') // “ ”
                                    .replace(/\u215B/g, "1/8")
                                    .replace(/\u215C/g, "3/8")
                                    .replace(/\u215D/g, "5/8")
                                    .replace(/\u215E/g, "7/8")
                                    .replace(/\u2153/g, "1/3")
                                    .replace(/\u2154/g, "2/3")
                                    .replace(/\u2155/g, "1/5")
                                    .replace(/\u2156/g, "2/5")
                                    .replace(/\u2157/g, "3/5")
                                    .replace(/\u2158/g, "4/5")
                                    .replace(/\u2159/g, "1/6")
                                    .replace(/\u215A/g, "5/6")
                                    .replace(/\u00BC/g, "1/4")
                                    .replace(/\u00BD/g, "1/2")
                                    .replace(/\u00BE/g, "3/4");
                                // Remplace tout caractère restant > U+00FF par '?'
                                s = s.replace(/[^\x00-\xFF]/g, "?");
                                return s;
                            };
                            const fmtNum = (v) => {
                                if (!Number.isFinite(v)) return "-";
                                return Math.round(v * 10) / 10;
                            };
                            const fmtInt = (v) => {
                                if (!Number.isFinite(v)) return "-";
                                return Math.round(v);
                            };

                            newPage(bomLang === "en" ? "Surfaces & materials" : "Métré — Surfaces & matériaux");

                            // ── Section 1 : surfaces par pièce (deux colonnes) ──
                            const bomStartY = titleY + 12;
                            const bomBottomY = pageH - margin - 6;
                            const bomColW = (pageW - margin * 2 - 8) / 2;
                            const bomCols = [
                                { x: margin, y: bomStartY },
                                { x: margin + bomColW + 8, y: bomStartY }
                            ];
                            let bomColIdx = 0;
                            // Hauteur de ligne agrandie pour lecture entrepreneur
                            // (anciennement 4.8 / 9.5pt → 5.6 / 10.5pt).
                            const bomLineH = 5.6;

                            const ensureBomFits = (neededLines) => {
                                const col = bomCols[bomColIdx];
                                if (col.y + neededLines * bomLineH > bomBottomY) {
                                    if (bomColIdx === 0) {
                                        bomColIdx = 1;
                                    } else {
                                        pdf.addPage();
                                        drawHeader(bomLang === "en" ? "Surfaces & materials (continued)" : "Métré — Surfaces & matériaux (suite)");
                                        bomCols[0].y = bomStartY;
                                        bomCols[1].y = bomStartY;
                                        bomColIdx = 0;
                                    }
                                }
                            };

                            const writeBomLine = (text, options = {}) => {
                                ensureBomFits(1);
                                const c = bomCols[bomColIdx];
                                pdf.setFont("helvetica", options.bold ? "bold" : (options.italic ? "italic" : "normal"));
                                pdf.setFontSize(options.size || 10.5);
                                if (options.color) pdf.setTextColor(options.color[0], options.color[1], options.color[2]);
                                else pdf.setTextColor(40, 50, 65);
                                const wrapped = pdf.splitTextToSize(sanitizePdf(text), bomColW - 2);
                                wrapped.forEach((ln) => {
                                    pdf.text(ln, c.x, c.y);
                                    c.y += bomLineH;
                                });
                            };

                            // Heading
                            writeBomLine(bomLang === "en" ? "Per-room surfaces" : "Surfaces par pièce", { bold: true, size: 13.5, color: [20, 30, 40] });
                            bomCols[0].y += 2;
                            bomCols[1].y = bomCols[0].y;

                            // Per-room block
                            bomResult.rooms.forEach((room) => {
                                const linesNeeded = room.excluded ? 4 : 7;
                                ensureBomFits(linesNeeded);
                                const headLabel = `${bomLang === "en" ? "Room" : "Pièce"} ${room.number} — ${room.kindLabel || ""}${room.excluded ? (bomLang === "en" ? "  · excluded" : "  · exclue") : ""}`;
                                writeBomLine(headLabel, { bold: true, size: 11.5, color: room.excluded ? [140, 145, 155] : [25, 35, 50] });
                                if (!room.excluded) {
                                    writeBomLine(`  ${bomLang === "en" ? "Floor" : "Plancher"} : ${fmtNum(room.floorSf)} ${areaUnitBom}`);
                                    writeBomLine(`  ${bomLang === "en" ? "Ceiling" : "Plafond"} : ${fmtNum(room.ceilingSf)} ${areaUnitBom}`);
                                    writeBomLine(`  ${bomLang === "en" ? "Walls (total)" : "Murs (total)"} : ${fmtNum(room.wallSfTotal)} ${areaUnitBom}`);
                                    writeBomLine(`  ${bomLang === "en" ? "Perimeter" : "Périmètre"} : ${fmtInt(room.perimeterFt)} ${lenUnitBom}  ·  ${bomLang === "en" ? "baseboard" : "plinthes"} ${fmtInt(room.baseboardFt)} ${lenUnitBom}`);
                                    writeBomLine(`  ${bomLang === "en" ? "Doors / Windows" : "Portes / Fenêtres"} : ${room.doorCount} / ${room.windowCount}`);
                                }
                                bomCols[bomColIdx].y += 2;
                            });

                            // Totals
                            ensureBomFits(6);
                            bomCols[bomColIdx].y += 2;
                            writeBomLine(bomLang === "en" ? "Totals (included rooms)" : "Totaux (pièces incluses)", { bold: true, size: 12, color: [20, 30, 40] });
                            writeBomLine(`  ${bomLang === "en" ? "Total floor" : "Plancher total"} : ${fmtNum(bomResult.totals.floorSf)} ${areaUnitBom}`);
                            writeBomLine(`  ${bomLang === "en" ? "Total ceiling" : "Plafond total"} : ${fmtNum(bomResult.totals.ceilingSf)} ${areaUnitBom}`);
                            writeBomLine(`  ${bomLang === "en" ? "Total walls" : "Murs total"} : ${fmtNum(bomResult.totals.wallSfTotal)} ${areaUnitBom}`);
                            writeBomLine(`  ${bomLang === "en" ? "Total perimeter" : "Périmètre total"} : ${fmtInt(bomResult.totals.perimeterFt)} ${lenUnitBom}`);
                            writeBomLine(`  ${bomLang === "en" ? "Doors / Windows" : "Portes / Fenêtres"} : ${bomResult.totals.doorCount} / ${bomResult.totals.windowCount}`);

                            // ── Section 2 : matériaux par PHASE de chantier ──
                            //
                            // Réorganisation 2026-05 : au lieu d'une simple
                            // liste alphabétique de catégories, on regroupe
                            // les matériaux par PHASE d'exécution (démolition →
                            // rough-in → enveloppe → fermeture → finitions →
                            // pièces spécialisées). L'entrepreneur peut ainsi
                            // faire ses commandes / voyages quincaillerie dans
                            // l'ordre logique du chantier. Polices agrandies,
                            // bandeaux colorés par phase et lignes zébrées
                            // pour rester lisible sur le site.
                            if (Array.isArray(bomResult.byCategory) && bomResult.byCategory.length > 0) {
                                // Index byCategory pour lookup rapide par nom de cat.
                                const byCat = new Map(bomResult.byCategory.map((g) => [g.category, g]));
                                // Compose la liste des phases à rendre :
                                // chaque phase ne contient que les catégories
                                // qui ont effectivement des items, plus
                                // catch-all pour toute catégorie hors phases.
                                const usedCats = new Set();
                                const phases = BOM_PHASES.map((phase) => {
                                    const groups = phase.categories
                                        .map((cat) => byCat.get(cat))
                                        .filter((g) => g && g.items && g.items.length > 0);
                                    groups.forEach((g) => usedCats.add(g.category));
                                    return { ...phase, groups };
                                }).filter((p) => p.groups.length > 0);
                                // Catégories orphelines (non listées dans BOM_PHASES)
                                const orphans = bomResult.byCategory.filter((g) => !usedCats.has(g.category));
                                if (orphans.length > 0) {
                                    phases.push({
                                        id: "extras",
                                        labelFr: "Autres matériaux",
                                        labelEn: "Other materials",
                                        color: [110, 115, 130],
                                        groups: orphans
                                    });
                                }

                                pdf.addPage();
                                drawHeader(bomLang === "en" ? "Material take-off — by construction phase" : "Liste des matériaux — par phase de chantier");

                                // Géométrie de la table (A4 paysage, ~269 mm utiles)
                                const matX = margin;
                                const tableRight = pageW - margin;
                                const tableW = tableRight - matX;
                                const matRowH = 6.8;        // ↑ de 5.2 → 6.8 pour lisibilité
                                const headerRowH = 7.5;
                                const phaseBannerH = 9.5;
                                let matY = titleY + 10;

                                // Positions des colonnes (px depuis matX)
                                const colsX = {
                                    name: matX + 4,        // libellé matériau (gauche)
                                    qty: matX + 152,       // quantité brute (droite, fin = 174)
                                    unit: matX + 178,      // unité (gauche)
                                    waste: matX + 210,     // perte % (droite, fin = 224)
                                    order: matX + 256      // à commander (droite, fin = tableRight - 2)
                                };

                                /* Petit utilitaire : texte aligné à droite. */
                                const textRight = (str, xRight, y) => {
                                    const s = sanitizePdf(str);
                                    const w = pdf.getTextWidth(s);
                                    pdf.text(s, xRight - w, y);
                                };

                                const drawMatHeader = () => {
                                    // Fond de l'entête
                                    pdf.setFillColor(232, 237, 244);
                                    pdf.rect(matX, matY - 4, tableW, headerRowH, "F");
                                    pdf.setDrawColor(190, 200, 215);
                                    pdf.setLineWidth(0.25);
                                    pdf.line(matX, matY - 4 + headerRowH, matX + tableW, matY - 4 + headerRowH);
                                    pdf.setFont("helvetica", "bold");
                                    pdf.setFontSize(10.5);
                                    pdf.setTextColor(25, 35, 55);
                                    pdf.text(sanitizePdf(bomLang === "en" ? "Material" : "Matériau"), colsX.name, matY);
                                    textRight(bomLang === "en" ? "Qty" : "Qté",     matX + 174, matY);
                                    pdf.text(sanitizePdf(bomLang === "en" ? "Unit" : "Unité"), colsX.unit, matY);
                                    textRight(bomLang === "en" ? "Waste" : "Perte", matX + 224, matY);
                                    textRight(bomLang === "en" ? "To order" : "À commander", tableRight - 4, matY);
                                    matY += headerRowH;
                                };

                                const ensureMatRow = (rowsNeeded = 1) => {
                                    if (matY + rowsNeeded * matRowH > pageH - margin - 8) {
                                        pdf.addPage();
                                        drawHeader(bomLang === "en"
                                            ? "Material take-off — by construction phase (continued)"
                                            : "Liste des matériaux — par phase de chantier (suite)");
                                        matY = titleY + 10;
                                        drawMatHeader();
                                    }
                                };

                                const fmtMat = (value, unit) => {
                                    if (!Number.isFinite(value)) return "-";
                                    const discrete = isDiscreteUnit(unit);
                                    const rounded = discrete ? Math.ceil(value) : Math.round(value * 10) / 10;
                                    return rounded.toLocaleString(bomLang === "en" ? "en-CA" : "fr-CA");
                                };

                                /* Bandeau de phase coloré pleine largeur, avec
                                   numérotation, libellé et compte d'items. */
                                const drawPhaseBanner = (phase) => {
                                    ensureMatRow(3);
                                    matY += 2;
                                    const itemCount = phase.groups.reduce((n, g) => n + g.items.length, 0);
                                    const [r, g, b] = phase.color;
                                    pdf.setFillColor(r, g, b);
                                    pdf.rect(matX, matY - 5, tableW, phaseBannerH, "F");
                                    pdf.setFont("helvetica", "bold");
                                    pdf.setFontSize(12.5);
                                    pdf.setTextColor(255, 255, 255);
                                    const label = bomLang === "en" ? phase.labelEn : phase.labelFr;
                                    pdf.text(sanitizePdf(label), matX + 4, matY + 1);
                                    pdf.setFont("helvetica", "normal");
                                    pdf.setFontSize(9.5);
                                    const countLbl = bomLang === "en"
                                        ? `${itemCount} item${itemCount > 1 ? "s" : ""}`
                                        : `${itemCount} article${itemCount > 1 ? "s" : ""}`;
                                    textRight(countLbl, tableRight - 4, matY + 1);
                                    matY += phaseBannerH + 1;
                                };

                                /* Sous-titre de catégorie : pastille couleur de
                                   phase + nom de la catégorie + compte. */
                                const drawCategoryHeader = (categoryName, count, phaseColor) => {
                                    ensureMatRow(3);
                                    matY += 1.5;
                                    const [pr, pg, pb] = phaseColor;
                                    // pastille
                                    pdf.setFillColor(pr, pg, pb);
                                    pdf.circle(matX + 4, matY - 1.4, 1.6, "F");
                                    pdf.setFont("helvetica", "bold");
                                    pdf.setFontSize(11.5);
                                    pdf.setTextColor(30, 40, 55);
                                    pdf.text(sanitizePdf(`${categoryName}`), matX + 9, matY);
                                    pdf.setFont("helvetica", "normal");
                                    pdf.setFontSize(9);
                                    pdf.setTextColor(110, 120, 135);
                                    pdf.text(sanitizePdf(`(${count})`), matX + 9 + pdf.getTextWidth(sanitizePdf(categoryName)) + 2, matY);
                                    matY += matRowH;
                                    drawMatHeader();
                                };

                                phases.forEach((phase) => {
                                    drawPhaseBanner(phase);
                                    phase.groups.forEach((group) => {
                                        drawCategoryHeader(group.category, group.items.length, phase.color);
                                        let zebra = false;
                                        group.items.forEach((item) => {
                                            // Hauteur de ligne : 1 si pas de pack,
                                            // sinon 2 (ligne pack + couverture brute).
                                            const hasPack = item.pack && item.pack.count > 0;
                                            const lineH = hasPack ? matRowH * 1.7 : matRowH;
                                            // Wrap name
                                            const nameLines = pdf.splitTextToSize(
                                                sanitizePdf(item.name),
                                                colsX.qty - colsX.name - 6
                                            );
                                            const rowH = Math.max(lineH, nameLines.length * matRowH);
                                            ensureMatRow(Math.ceil(rowH / matRowH));
                                            // Zebra fond
                                            if (zebra) {
                                                pdf.setFillColor(246, 248, 251);
                                                pdf.rect(matX, matY - 4.6, tableW, rowH, "F");
                                            }
                                            zebra = !zebra;
                                            // Nom du matériau
                                            pdf.setFont("helvetica", "normal");
                                            pdf.setFontSize(10.5);
                                            pdf.setTextColor(40, 50, 65);
                                            nameLines.forEach((ln, li) => {
                                                pdf.text(ln, colsX.name, matY + li * matRowH);
                                            });
                                            // Qté brute (droite)
                                            pdf.setTextColor(60, 70, 85);
                                            textRight(`${fmtMat(item.quantity, item.unit)}`, matX + 174, matY);
                                            // Unité
                                            pdf.setTextColor(95, 105, 120);
                                            pdf.text(sanitizePdf(String(item.unit || "")), colsX.unit, matY);
                                            // Perte
                                            textRight(`${Math.round(((item.wasteFactor || 1) - 1) * 100)}%`, matX + 224, matY);
                                            // À commander (gras)
                                            pdf.setFont("helvetica", "bold");
                                            pdf.setFontSize(11);
                                            pdf.setTextColor(20, 30, 45);
                                            if (hasPack) {
                                                const packLbl = bomLang === "en" ? item.pack.labelEn : item.pack.labelFr;
                                                textRight(`${item.pack.count} ${packLbl}`, tableRight - 4, matY);
                                                pdf.setFont("helvetica", "italic");
                                                pdf.setFontSize(8.8);
                                                pdf.setTextColor(120, 128, 140);
                                                textRight(
                                                    `(${fmtMat(item.orderedQuantity, item.unit)} ${item.unit || ""})`,
                                                    tableRight - 4,
                                                    matY + matRowH - 0.2
                                                );
                                            } else {
                                                textRight(`${fmtMat(item.orderedQuantity, item.unit)} ${item.unit || ""}`, tableRight - 4, matY);
                                            }
                                            matY += rowH;
                                        });
                                        matY += 1.5;
                                    });
                                });

                                // Bas de page : disclaimer + légende colonnes
                                ensureMatRow(4);
                                matY += 4;
                                pdf.setDrawColor(200, 210, 220);
                                pdf.setLineWidth(0.3);
                                pdf.line(matX, matY - 2, tableRight, matY - 2);
                                pdf.setFont("helvetica", "bold");
                                pdf.setFontSize(9);
                                pdf.setTextColor(60, 70, 85);
                                pdf.text(sanitizePdf(bomLang === "en" ? "Reading the table" : "Lecture du tableau"), matX, matY + 2);
                                pdf.setFont("helvetica", "normal");
                                pdf.setFontSize(8.8);
                                pdf.setTextColor(95, 105, 120);
                                const legendLines = bomLang === "en"
                                    ? [
                                        "• Qty = raw take-off from the plan (before waste).",
                                        "• Waste = built-in waste factor (cuts, breakage, layout).",
                                        "• To order = rounded up quantity, in packaging units when applicable (boxes, rolls, sheets)."
                                    ]
                                    : [
                                        "• Qté = relevé brut tiré du plan (avant perte).",
                                        "• Perte = facteur de perte intégré (coupes, casse, mise en œuvre).",
                                        "• À commander = quantité arrondie au supérieur, en unités d'emballage quand applicable (boîtes, rouleaux, panneaux)."
                                    ];
                                legendLines.forEach((ln, li) => {
                                    pdf.text(sanitizePdf(ln), matX, matY + 6.5 + li * 4.2);
                                });
                                const disclaimerY = matY + 6.5 + legendLines.length * 4.2 + 2;
                                pdf.setFont("helvetica", "italic");
                                pdf.setFontSize(8.5);
                                pdf.setTextColor(140, 60, 60);
                                const disclaimer = bomLang === "en"
                                    ? "Quantities are estimates — verify with a licensed contractor before purchase."
                                    : "Quantités estimées — à valider avec un entrepreneur licencié avant l'achat.";
                                pdf.text(sanitizePdf(disclaimer), matX, disclaimerY);
                            }
                        }
                    }
                } catch (bomErr) {
                    // Le métré ne doit jamais bloquer l'export PDF.
                    console.warn("Plan PDF: BOM section skipped:", bomErr);
                }

                /* Per-room symbol inventory — grouped by trade — so the
                   contractor receiving the PDF gets a take-off list per
                   pièce: "Salle de bain : 1 thermostat, 2 prises, 1
                   plinthe chauffante, 1 toilette, 1 drain de douche, …". */
                if (hasSymbols) {
                    const roomFaces = getRoomFloorFaces({ walls });
                    const numbering = computeRoomNumbering(roomFaces.length, roomGroups);
                    /* Group symbols by room face. A symbol with no enclosing
                       face (e.g. dropped outside any room) is bucketed into
                       a "Hors pièce" group at the end. */
                    const symbolsByRoom = new Map();
                    const orphanSymbols = [];
                    plannerSymbols.forEach((sym) => {
                        const def = getSymbolDef(sym.kind);
                        if (!def) return;
                        let placed = false;
                        for (let i = 0; i < roomFaces.length; i += 1) {
                            if (isPointInPolygon({ x: sym.x, y: sym.y }, roomFaces[i])) {
                                const roomNumber = numbering && numbering[i]?.displayNumber
                                    ? numbering[i].displayNumber
                                    : (i + 1);
                                if (!symbolsByRoom.has(roomNumber)) symbolsByRoom.set(roomNumber, []);
                                symbolsByRoom.get(roomNumber).push({ sym, def });
                                placed = true;
                                break;
                            }
                        }
                        if (!placed) orphanSymbols.push({ sym, def });
                    });

                    const tradeLabel = (catId) => {
                        if (catId === "elec") return language === "en" ? "Electrical" : "Électricité";
                        if (catId === "plomb") return language === "en" ? "Plumbing" : "Plomberie";
                        if (catId === "chauff") return language === "en" ? "Heating" : "Chauffage";
                        if (catId === "vent") return language === "en" ? "Ventilation" : "Ventilation";
                        return catId;
                    };
                    const symbolLabel = (def) => language === "en" ? def.labelEn : def.labelFr;
                    /* Parse "#rrggbb" to a [r,g,b] tuple for jsPDF setTextColor. */
                    function hexToRgbTuple(hex) {
                        if (typeof hex !== "string") return [40, 50, 60];
                        const m = hex.replace("#", "").match(/.{1,2}/g);
                        if (!m || m.length < 3) return [40, 50, 60];
                        return m.map((c) => parseInt(c, 16));
                    }

                    function buildRoomSection(roomEntries) {
                        // Group { sym, def } pairs by category then by kind,
                        // counting occurrences for the take-off list.
                        const byCategory = new Map();
                        roomEntries.forEach(({ def }) => {
                            if (!byCategory.has(def.category)) byCategory.set(def.category, new Map());
                            const kindMap = byCategory.get(def.category);
                            kindMap.set(def.id, (kindMap.get(def.id) || 0) + 1);
                        });
                        return byCategory;
                    }

                    /* Lay out the inventory across one or more A4 landscape
                       pages, two-column layout to fit denser plans. */
                    newPage(language === "en" ? "Items per room — by trade" : "Liste par pièce — par corps de métier");

                    const startY = titleY + 12;
                    const bottomY = pageH - margin - 6;
                    const colW = (pageW - margin * 2 - 8) / 2;
                    const cols = [
                        { x: margin, y: startY },
                        { x: margin + colW + 8, y: startY }
                    ];
                    let activeColIdx = 0;
                    const lineHeight = 4.6;

                    function ensureRoomFits(neededLines) {
                        const col = cols[activeColIdx];
                        if (col.y + neededLines * lineHeight > bottomY) {
                            if (activeColIdx === 0) {
                                activeColIdx = 1;
                            } else {
                                pdf.addPage();
                                drawHeader(language === "en" ? "Items per room — by trade (continued)" : "Liste par pièce — par corps de métier (suite)");
                                cols[0].y = startY;
                                cols[1].y = startY;
                                activeColIdx = 0;
                            }
                        }
                    }

                    function writeLine(text, options = {}) {
                        const col = cols[activeColIdx];
                        if (col.y + lineHeight > bottomY) ensureRoomFits(1);
                        const c = cols[activeColIdx];
                        pdf.setFont("helvetica", options.bold ? "bold" : (options.italic ? "italic" : "normal"));
                        pdf.setFontSize(options.size || 10);
                        if (options.color) pdf.setTextColor(options.color[0], options.color[1], options.color[2]);
                        else pdf.setTextColor(40, 50, 60);
                        const wrapped = pdf.splitTextToSize(text, colW);
                        wrapped.forEach((ln) => {
                            pdf.text(ln, c.x, c.y);
                            c.y += lineHeight;
                        });
                    }

                    /* Render one symbol item line: indent + colored disc
                       badge (same fill colour as the on-plan badge) so
                       the contractor can visually correlate the PDF list
                       with the symbols printed on the 2D plan, followed
                       by "count × label". jsPDF's built-in helvetica
                       cannot render the unicode glyphs we use on screen,
                       so we draw a filled circle instead. */
                    function writeSymbolItem(def, count) {
                        ensureRoomFits(1);
                        const c = cols[activeColIdx];
                        const indent = 8;
                        const rgb = hexToRgbTuple(def.color);
                        const discR = 1.4; // mm
                        const discY = c.y - 1.2; // align with text baseline
                        pdf.setFillColor(rgb[0], rgb[1], rgb[2]);
                        pdf.setDrawColor(rgb[0], rgb[1], rgb[2]);
                        pdf.circle(c.x + indent, discY, discR, "F");
                        pdf.setFont("helvetica", "normal");
                        pdf.setFontSize(10);
                        pdf.setTextColor(40, 50, 60);
                        pdf.text(`  ${count} × ${symbolLabel(def)}`, c.x + indent + discR + 1, c.y);
                        c.y += lineHeight;
                    }

                    /* Stable room order: sorted room numbers + orphan bucket. */
                    const orderedRoomNumbers = Array.from(symbolsByRoom.keys()).sort((a, b) => a - b);

                    orderedRoomNumbers.forEach((roomNumber) => {
                        const entries = symbolsByRoom.get(roomNumber);
                        const byCat = buildRoomSection(entries);
                        const totalLines = 1 + Array.from(byCat.values()).reduce((acc, kindMap) => acc + 1 + kindMap.size, 0) + 1;
                        ensureRoomFits(totalLines);
                        writeLine(`${language === "en" ? "Room" : "Pièce"} ${roomNumber}  —  ${entries.length} ${language === "en" ? "items" : "items"}`, { bold: true, size: 11 });
                        // Stable trade order: elec, chauff, plomb, vent.
                        ["elec", "chauff", "plomb", "vent"].forEach((catId) => {
                            const kindMap = byCat.get(catId);
                            if (!kindMap) return;
                            writeLine(`  • ${tradeLabel(catId)}`, { bold: true, size: 10, color: [60, 70, 80] });
                            // Sort items alphabetically by display label so
                            // the take-off list reads predictably.
                            const sortedEntries = Array.from(kindMap.entries())
                                .map(([kindId, count]) => ({ def: getSymbolDef(kindId), count }))
                                .filter((e) => e.def)
                                .sort((a, b) => symbolLabel(a.def).localeCompare(symbolLabel(b.def), language === "en" ? "en" : "fr"));
                            sortedEntries.forEach(({ def, count }) => writeSymbolItem(def, count));
                        });
                        const col = cols[activeColIdx];
                        col.y += 2;
                    });

                    // Orphan symbols (no enclosing room face) used to be
                    // listed under "Hors pièce" / "Outside rooms", but the
                    // user reported entries (e.g. a shower drain) appearing
                    // there without being visible on the actual plan. We
                    // now drop the orphan bucket from the inventory PDF —
                    // any symbol that falls outside every room polygon is
                    // simply omitted from the take-off list.
                    void orphanSymbols;
                }
            }

            if (has3D) {
                const viewOrder = ["top", "hero", "front", "right"];
                const viewLabels = {
                    top: language === "en" ? "3D — Top view (all rooms)" : "3D — Vue de dessus (toutes les pièces)",
                    hero: language === "en" ? "3D — Perspective view" : "3D — Vue perspective",
                    front: language === "en" ? "3D — Front view" : "3D — Vue de face",
                    right: language === "en" ? "3D — Right side view" : "3D — Vue de droite"
                };
                for (const viewId of viewOrder) {
                    const snap = freshSnapshots[viewId];
                    if (!snap?.dataUrl) continue;
                    newPage(viewLabels[viewId]);
                    const imgY = titleY + 8;
                    const imgH = pageH - imgY - margin - captionH;
                    await placeImageFit(snap.dataUrl, margin, imgY, pageW - margin * 2, imgH);
                    drawCaption(snap.label || viewLabels[viewId], pageH - margin);
                }
            } else {
                /* No 3D snapshots yet — the user never opened Volume 3D.
                   Show a non-blocking hint AFTER the PDF saves successfully. */
                window.setTimeout(() => {
                    window.alert(language === "en"
                        ? "Tip: open Volume 3D once before exporting to include 3D views in the PDF."
                        : "Astuce : ouvre Volume 3D au moins une fois avant l'export pour inclure les vues 3D dans le PDF.");
                }, 200);
            }

            const fileName = `${(projectLabel || "plan").replace(/[^a-z0-9_\-]+/gi, "-").slice(0, 60)}-plan.pdf`;
            pdf.save(fileName);
        } catch (error) {
            console.warn("Plan PDF export failed:", error);
            window.alert(language === "en"
                ? "Could not generate the PDF. Try again."
                : "Impossible de générer le PDF. Réessaie.");
        } finally {
            setIsExportingPlanPdf(false);
        }
    }

    function handleViewModeChange(nextViewMode) {
        setViewMode(nextViewMode);
        if (nextViewMode === "3d") {
            setPlanVolumeBannerDismissed(false);
            if (plannerCameras.length > 0) {
                setPreviewNavigationMode("camera");
                const firstCamera = plannerCameras[0];
                setActivePreviewCameraId(firstCamera.id);
                setPreviewOrbitTarget(buildOrbitFromPlannerCamera(firstCamera, planSnapshot, defaultPreviewOrbit));
            } else {
                setPreviewNavigationMode("fixed");
                setFixedPreviewPresetId(defaultFixedPreviewPreset.id);
                setPreviewOrbitTarget(defaultFixedPreviewPreset.orbit);
                setPreviewOrbit(defaultFixedPreviewPreset.orbit);
            }
        } else if (isPlacementEditorOpen) {
            setIsPlacementEditorOpen(false);
            setSelectedPlacementFixtureId(null);
        }
        setPendingPoint(null);
        setPendingOpeningPlacement(null);
        setFloatingEditorPosition(null);
        setPointerPoint(null);
        setHoveredOpeningPlacement(null);
        setHoveredItem(null);
        setSelectedItem(null);
    }

    function handle3DPointerDown(event) {
        if (!planner3DPreview || previewNavigationMode === "fixed" || isPlacementEditorOpen) {
            return;
        }

        /* Focus the stage so arrow/WASD keys are received immediately after
           the user starts interacting with the 3D view. */
        if (event.currentTarget && typeof event.currentTarget.focus === "function") {
            event.currentTarget.focus({ preventScroll: true });
        }

        /* Walk mode keeps its mode (so the interior camera stays at eye
           level); orbit/camera modes converge to orbit so drag can swing
           the camera around the scene. */
        if (previewNavigationMode !== "orbit" && previewNavigationMode !== "walk") {
            setPreviewNavigationMode("orbit");
            setActivePreviewCameraId(null);
        }

        /* Pan-mode triggers:
           - Shift held when the drag starts (sticky for the whole gesture)
           - Middle mouse button (event.button === 1), classique 3D-software
           This lets the user slide the camera anywhere on the plan
           without losing the pan even if they release Shift mid-drag. */
        const startPan = event.shiftKey || event.button === 1 || event.buttons === 4;

        previewDragRef.current = {
            pointerId: event.pointerId,
            clientX: event.clientX,
            clientY: event.clientY,
            orbit: previewOrbit,
            basePanX: previewOrbit.panX || 0,
            basePanZ: previewOrbit.panZ || 0,
            dragYaw: previewOrbit.yaw || 0,
            panMode: startPan
        };
        event.currentTarget.setPointerCapture(event.pointerId);
    }

    function handle3DPointerMove(event) {
        const activeDrag = previewDragRef.current;

        if (!activeDrag || activeDrag.pointerId !== event.pointerId) {
            return;
        }

        const deltaX = event.clientX - activeDrag.clientX;
        const deltaY = event.clientY - activeDrag.clientY;

        /* Pan if Shift is held now OR if the drag started in pan mode
           (Shift at mousedown, or middle button). The "sticky" behaviour
           is important so the user doesn't accidentally start orbiting if
           they release Shift while still dragging. */
        if (event.shiftKey || activeDrag.panMode) {
            // Shift+drag (or middle-button drag) = pan camera pivot in XZ plane.
            const yaw = activeDrag.dragYaw;
            /* Adaptive pan: divide by zoom so zooming in gives finer
               precision (small movements when looking at a small area),
               zooming out gives bigger sweeps. Base scale is tuned so
               a full screen drag covers roughly half the visible scene. */
            const zoom = Math.max(previewOrbit.zoom || 1, 0.35);
            const panScale = 0.06 / zoom;
            // Camera right in XZ: (-cos(yaw), sin(yaw)), camera forward in XZ: (-sin(yaw), -cos(yaw))
            const panX = activeDrag.basePanX + (deltaX * (-Math.cos(yaw)) + deltaY * (-Math.sin(yaw))) * panScale;
            const panZ = activeDrag.basePanZ + (deltaX * Math.sin(yaw) + deltaY * (-Math.cos(yaw))) * panScale;

            activeDrag.pendingOrbit = {
                ...activeDrag.orbit,
                zoom: previewOrbit.zoom,
                panX,
                panZ
            };
        } else {
            /* Walk mode lets the user look up/down fully (360° feel);
               orbit mode keeps the original orbital pitch range. */
            const pitchMin = previewNavigationMode === "walk" ? -1.2 : MIN_PREVIEW_PITCH;
            const pitchMax = previewNavigationMode === "walk" ? 1.2 : MAX_PREVIEW_PITCH;
            activeDrag.pendingOrbit = {
                ...activeDrag.orbit,
                yaw: activeDrag.orbit.yaw + (deltaX * 0.0046),
                pitch: clampNumber(activeDrag.orbit.pitch + (deltaY * 0.003), pitchMin, pitchMax),
                zoom: previewOrbit.zoom
            };
        }

        if (orbitRafRef.current == null) {
            orbitRafRef.current = requestAnimationFrame(() => {
                orbitRafRef.current = null;
                const drag = previewDragRef.current;

                if (drag?.pendingOrbit) {
                    setActivePreviewCameraId(null);
                    setPreviewOrbit(drag.pendingOrbit);
                    setPreviewOrbitTarget(drag.pendingOrbit);
                    drag.pendingOrbit = null;
                }
            });
        }
    }

    function handle3DPointerUp(event) {
        if (previewDragRef.current?.pointerId === event.pointerId) {
            previewDragRef.current = null;
            event.currentTarget.releasePointerCapture(event.pointerId);

            if (orbitRafRef.current != null) {
                cancelAnimationFrame(orbitRafRef.current);
                orbitRafRef.current = null;
            }
        }
    }

    function handle3DWheel(event) {
        if (!planner3DPreview || previewNavigationMode === "fixed") {
            return;
        }

        if (event.nativeEvent?.cancelable) {
            event.preventDefault();
        }
        const zoomDelta = event.deltaY < 0 ? 0.10 : -0.10;

        setActivePreviewCameraId(null);
        setPreviewOrbitTarget((current) => ({
            ...current,
            zoom: clampNumber(current.zoom + zoomDelta, 0.48, 3.5)
        }));
    }

    function handle3DKeyDown(event) {
        if (!planner3DPreview) {
            return;
        }
        // Don't hijack typing in inputs/textareas/buttons.
        const tag = event.target?.tagName;
        if (tag === "INPUT" || tag === "TEXTAREA" || event.target?.isContentEditable) {
            return;
        }
        const key = event.key;
        const isArrow = key === "ArrowLeft" || key === "ArrowRight" || key === "ArrowUp" || key === "ArrowDown";
        const isMove = isArrow || ["w", "W", "a", "A", "s", "S", "d", "D"].includes(key);
        if (!isMove) return;
        event.preventDefault();

        // Snap out of any locked-camera/fixed preset so the user can move freely.
        if (previewNavigationMode === "fixed" || activePreviewCameraId) {
            setPreviewNavigationMode("orbit");
            setActivePreviewCameraId(null);
        }

        const yawStep = event.shiftKey ? 0.18 : 0.09;
        const pitchStep = event.shiftKey ? 0.16 : 0.08;
        const panStep = event.shiftKey ? 1.6 : 0.8;
        const zoomStep = 0.12;
        const isWalk = previewNavigationMode === "walk";
        const pitchMin = isWalk ? -1.2 : MIN_PREVIEW_PITCH;
        const pitchMax = isWalk ? 1.2 : MAX_PREVIEW_PITCH;

        setPreviewOrbitTarget((current) => {
            const next = { ...current };
            const yaw = next.yaw || 0;
            switch (key) {
                case "ArrowLeft":
                    next.yaw = yaw - yawStep;
                    break;
                case "ArrowRight":
                    next.yaw = yaw + yawStep;
                    break;
                case "ArrowUp":
                    next.pitch = clampNumber((next.pitch || 0) + pitchStep, pitchMin, pitchMax);
                    break;
                case "ArrowDown":
                    next.pitch = clampNumber((next.pitch || 0) - pitchStep, pitchMin, pitchMax);
                    break;
                case "w":
                case "W":
                    // Zoom in (orbit) or walk forward feel via zoom.
                    next.zoom = clampNumber((next.zoom || 1) + zoomStep, 0.48, 3.5);
                    break;
                case "s":
                case "S":
                    next.zoom = clampNumber((next.zoom || 1) - zoomStep, 0.48, 3.5);
                    break;
                case "a":
                case "A":
                    next.panX = (next.panX || 0) + (Math.cos(yaw) * panStep);
                    next.panZ = (next.panZ || 0) - (Math.sin(yaw) * panStep);
                    break;
                case "d":
                case "D":
                    next.panX = (next.panX || 0) - (Math.cos(yaw) * panStep);
                    next.panZ = (next.panZ || 0) + (Math.sin(yaw) * panStep);
                    break;
                default:
                    break;
            }
            return next;
        });
    }

    function adjust3DZoom(direction) {
        setActivePreviewCameraId(null);
        if (previewNavigationMode === "camera") {
            setPreviewNavigationMode("orbit");
        }
        setPreviewOrbitTarget((current) => ({
            ...current,
            zoom: clampNumber(current.zoom + (direction * 0.12), 0.48, 3.5)
        }));
    }

    function applyOrbitPreset(preset) {
        setActivePreviewCameraId(null);
        setPreviewNavigationMode("orbit");
        setPreviewOrbitTarget({ ...preset.orbit, panX: 0, panZ: 0 });
    }

    function applyFixedPreset(preset) {
        setActivePreviewCameraId(null);
        setPreviewNavigationMode("fixed");
        setFixedPreviewPresetId(preset.id);
        setPreviewOrbitTarget({ ...preset.orbit, panX: 0, panZ: 0 });
        setPreviewOrbit({ ...preset.orbit, panX: 0, panZ: 0 });
    }

    function enableOrbitMode() {
        setActivePreviewCameraId(null);
        setPreviewNavigationMode("orbit");
    }

    function enableWalkMode() {
        setActivePreviewCameraId(null);
        setPreviewNavigationMode("walk");
        /* Land in the first numbered room if we have one, otherwise center. */
        const firstRoom = walkRooms[0];
        const startOrbit = firstRoom
            ? { yaw: 0, pitch: 0.05, zoom: 1, panX: firstRoom.centroidWorld.x, panZ: firstRoom.centroidWorld.z }
            : { yaw: 0, pitch: 0.05, zoom: 1, panX: 0, panZ: 0 };
        setActiveWalkRoomNumber(firstRoom ? firstRoom.number : null);
        setPreviewOrbit(startOrbit);
        setPreviewOrbitTarget(startOrbit);
    }

    function walkToRoom(room) {
        if (!room) return;
        setActivePreviewCameraId(null);
        setPreviewNavigationMode("walk");
        setActiveWalkRoomNumber(room.number);
        setPreviewOrbit((current) => {
            const next = {
                yaw: current?.yaw || 0,
                pitch: current?.pitch ?? 0.05,
                zoom: current?.zoom || 1,
                panX: room.centroidWorld.x,
                panZ: room.centroidWorld.z
            };
            setPreviewOrbitTarget(next);
            return next;
        });
    }

    function dismissPlacementMode() {
        setSelectedPlacementFixtureId(null);
        setIsPlacementEditorOpen(false);
    }

    function enablePlacementMode() {
        if (!editableSceneFixtures.length) {
            return;
        }

        setIsPlacementEditorOpen((current) => {
            const next = !current;

            if (!next) {
                setSelectedPlacementFixtureId(null);
            }

            return next;
        });
    }

    function enableFixedMode() {
        const preset = fixedPreviewPresets.find((entry) => entry.id === fixedPreviewPresetId) || defaultFixedPreviewPreset;

        applyFixedPreset(preset);
    }

    function updateManualPlacementOverride(fixtureId, patch) {
        if (!fixtureId || !patch || typeof patch !== "object") {
            return;
        }

        const isCosmeticOnly = Object.keys(patch).every((key) => key === "fixtureColor" || key === "styleVariant" || key === "materialVariant");

        if (lockedPlacementFixtureIds.has(fixtureId) && !isCosmeticOnly) {
            return;
        }

        /* --- Live drag fast-path: bypass heavy state cascade --- */
        if (patch._liveDrag) {
            const sourceFixture = (plannerSceneLayout?.fixtures || []).find((fixture) => fixture.id === fixtureId)
                || editableSceneFixtures.find((fixture) => fixture.id === fixtureId);

            if (!sourceFixture || !plannerSceneLayout) {
                setLiveDragOverride({ fixtureId, x: patch.x, z: patch.z });
                return;
            }

            const candidateFixture = {
                ...sourceFixture,
                center: {
                    x: Number.isFinite(Number(patch.x)) ? Number(patch.x) : sourceFixture.center.x,
                    z: Number.isFinite(Number(patch.z)) ? Number(patch.z) : sourceFixture.center.z
                }
            };

            const placementResult = resolvePlannerFixturePlacement({
                fixture: candidateFixture,
                sceneLayout: plannerSceneLayout,
                occupiedFixtures: (plannerSceneLayout.fixtures || []).filter((fixture) => fixture.id !== fixtureId),
                language,
                snapMode: "drag",
                previousFixture: sourceFixture
            });

            const resolvedFixture = placementResult.fixture || candidateFixture;
            setLiveDragOverride({
                fixtureId,
                x: resolvedFixture.center.x,
                z: resolvedFixture.center.z
            });
            return;
        }

        /* --- Commit path (drag end / manual input): full snap pipeline --- */
        setLiveDragOverride(null);
        setManualPlacementOverrides((current) => {
            const currentOverride = current[fixtureId] || {};
            const sourceFixture = (plannerSceneLayout?.fixtures || []).find((fixture) => fixture.id === fixtureId)
                || editableSceneFixtures.find((fixture) => fixture.id === fixtureId);

            if (!sourceFixture || !plannerSceneLayout) {
                return {
                    ...current,
                    [fixtureId]: {
                        ...currentOverride,
                        ...patch
                    }
                };
            }

            const mergedFixture = {
                ...sourceFixture,
                width: Number.isFinite(Number(currentOverride.width)) ? Math.max(0.25, Number(currentOverride.width)) : sourceFixture.width,
                depth: Number.isFinite(Number(currentOverride.depth)) ? Math.max(0.25, Number(currentOverride.depth)) : sourceFixture.depth,
                height: Number.isFinite(Number(currentOverride.height)) ? Math.max(0.2, Number(currentOverride.height)) : sourceFixture.height,
                center: {
                    x: Number.isFinite(Number(currentOverride.x)) ? Number(currentOverride.x) : sourceFixture.center.x,
                    z: Number.isFinite(Number(currentOverride.z)) ? Number(currentOverride.z) : sourceFixture.center.z
                },
                yaw: Number.isFinite(Number(currentOverride.yaw)) ? Number(currentOverride.yaw) : sourceFixture.yaw
            };
            const candidateFixture = {
                ...mergedFixture,
                width: Number.isFinite(Number(patch.width)) ? Math.max(0.25, Number(patch.width)) : mergedFixture.width,
                depth: Number.isFinite(Number(patch.depth)) ? Math.max(0.25, Number(patch.depth)) : mergedFixture.depth,
                height: Number.isFinite(Number(patch.height)) ? Math.max(0.2, Number(patch.height)) : mergedFixture.height,
                center: {
                    x: Number.isFinite(Number(patch.x)) ? Number(patch.x) : mergedFixture.center.x,
                    z: Number.isFinite(Number(patch.z)) ? Number(patch.z) : mergedFixture.center.z
                },
                yaw: Number.isFinite(Number(patch.yaw)) ? Number(patch.yaw) : mergedFixture.yaw
            };
            const occupiedFixtures = (plannerSceneLayout.fixtures || [])
                .filter((fixture) => fixture.id !== fixtureId)
                .map((fixture) => {
                    const fixtureOverride = current[fixture.id] || {};

                    return {
                        ...fixture,
                        width: Number.isFinite(Number(fixtureOverride.width)) ? Math.max(0.25, Number(fixtureOverride.width)) : fixture.width,
                        depth: Number.isFinite(Number(fixtureOverride.depth)) ? Math.max(0.25, Number(fixtureOverride.depth)) : fixture.depth,
                        height: Number.isFinite(Number(fixtureOverride.height)) ? Math.max(0.2, Number(fixtureOverride.height)) : fixture.height,
                        center: {
                            x: Number.isFinite(Number(fixtureOverride.x)) ? Number(fixtureOverride.x) : fixture.center.x,
                            z: Number.isFinite(Number(fixtureOverride.z)) ? Number(fixtureOverride.z) : fixture.center.z
                        },
                        yaw: Number.isFinite(Number(fixtureOverride.yaw)) ? Number(fixtureOverride.yaw) : fixture.yaw
                    };
                });
            const placementResult = resolvePlannerFixturePlacement({
                fixture: candidateFixture,
                sceneLayout: plannerSceneLayout,
                occupiedFixtures,
                language,
                snapMode: (Object.prototype.hasOwnProperty.call(patch, "x") || Object.prototype.hasOwnProperty.call(patch, "z"))
                    ? "move"
                    : "transform",
                previousFixture: mergedFixture
            });
            const resolvedFixture = placementResult.fixture || candidateFixture;

            return {
                ...current,
                [fixtureId]: {
                    ...currentOverride,
                    x: resolvedFixture.center.x,
                    z: resolvedFixture.center.z,
                    width: resolvedFixture.width,
                    depth: resolvedFixture.depth,
                    height: resolvedFixture.height,
                    yaw: resolvedFixture.yaw,
                    ...(patch.baseY != null ? { baseY: patch.baseY } : currentOverride.baseY != null ? { baseY: currentOverride.baseY } : {}),
                    ...(patch.styleVariant ? { styleVariant: patch.styleVariant } : currentOverride.styleVariant ? { styleVariant: currentOverride.styleVariant } : {}),
                    ...(patch.materialVariant ? { materialVariant: patch.materialVariant } : currentOverride.materialVariant ? { materialVariant: currentOverride.materialVariant } : {}),
                    ...(patch.fixtureColor != null ? { fixtureColor: patch.fixtureColor } : currentOverride.fixtureColor ? { fixtureColor: currentOverride.fixtureColor } : {})
                }
            };
        });
    }
    updateManualPlacementOverrideRef.current = updateManualPlacementOverride;

    function handlePlacementPromptChange(event) {
        setPlacementPrompt(event.target.value);

        if (placementPromptFeedback) {
            setPlacementPromptFeedback("");
        }
    }

    function clearAdditionalPlacementObjects() {
        if (additionalPlacementFixtures.length === 0) {
            return;
        }

        const additionalFixtureIds = new Set(additionalPlacementFixtures.map((fixture) => fixture.id));

        setAdditionalPlacementFixtures([]);
        setManualPlacementOverrides((current) => Object.entries(current).reduce((accumulator, [fixtureId, override]) => {
            if (!additionalFixtureIds.has(fixtureId)) {
                accumulator[fixtureId] = override;
            }

            return accumulator;
        }, {}));
        setSelectedPlacementFixtureId(null);
        setLockedPlacementFixtureIds(new Set());
        setPlannerLayoutFeedback(language === "en"
            ? "Added planner objects cleared. The measured shell stays intact."
            : "Les objets ajoutes au planner ont ete retires. L'enveloppe mesuree reste intacte.");
    }

    function applyPlannerLayoutPackAction(packId) {
        const packResult = buildPlannerFixturePack({
            packId,
            sceneLayout: plannerSceneLayout,
            roomKind: plannerRoomKind,
            language,
            startingFixtureNumber: nextPlacementFixtureIdRef.current,
            existingFixtures: plannerSceneLayout?.fixtures || []
        });

        if (!packResult.fixtures.length) {
            setPlannerLayoutFeedback(packResult.feedback || (language === "en"
                ? "This pack could not be placed in the current shell."
                : "Ce pack n'a pas pu etre place dans l'enveloppe actuelle."));
            return;
        }

        nextPlacementFixtureIdRef.current = packResult.nextFixtureNumber;
        setAdditionalPlacementFixtures((current) => [...current, ...packResult.fixtures]);
        setSelectedPlacementFixtureId(packResult.fixtures[0].id);
        setIsPlacementEditorOpen(true);
        setPreviewNavigationMode("orbit");
        setActivePreviewCameraId(null);
        setPlannerLayoutFeedback(packResult.feedback);
    }

    // Build a sceneLayout-compatible object scoped to a single room polygon.
    // Reuses parent layout's openings (matched to the sub-room's wall segments).
    function buildSubRoomSceneLayout(worldPolygon, parentLayout) {
        if (!Array.isArray(worldPolygon) || worldPolygon.length < 3) return null;
        let cx = 0; let cz = 0;
        worldPolygon.forEach((p) => { cx += p.x; cz += p.z; });
        cx /= worldPolygon.length;
        cz /= worldPolygon.length;
        const centroid = { x: cx, z: cz };
        const walls = worldPolygon.map((start, index) => {
            const next = worldPolygon[(index + 1) % worldPolygon.length];
            const dx = next.x - start.x;
            const dz = next.z - start.z;
            const length = Math.hypot(dx, dz);
            const tangent = length > 0.0001 ? { x: dx / length, z: dz / length } : { x: 1, z: 0 };
            const normalA = { x: -tangent.z, z: tangent.x };
            const normalB = { x: tangent.z, z: -tangent.x };
            const midpoint = { x: (start.x + next.x) / 2, z: (start.z + next.z) / 2 };
            const sampleA = { x: midpoint.x + (normalA.x * 0.6), z: midpoint.z + (normalA.z * 0.6) };
            const sampleB = { x: midpoint.x + (normalB.x * 0.6), z: midpoint.z + (normalB.z * 0.6) };
            const distA = ((sampleA.x - centroid.x) ** 2) + ((sampleA.z - centroid.z) ** 2);
            const distB = ((sampleB.x - centroid.x) ** 2) + ((sampleB.z - centroid.z) ** 2);
            const inwardNormal = distA <= distB ? normalA : normalB;
            return {
                index,
                start: { x: start.x, z: start.z },
                end: { x: next.x, z: next.z },
                length,
                tangent,
                inwardNormal,
                angle: Math.atan2(dz, dx)
            };
        });

        const parentOpenings = Array.isArray(parentLayout?.wallOpenings) ? parentLayout.wallOpenings : [];
        const wallOpenings = [];
        parentOpenings.forEach((op) => {
            if (!op || !op.center) return;
            let best = null;
            walls.forEach((w) => {
                const vx = w.end.x - w.start.x;
                const vz = w.end.z - w.start.z;
                const wx = op.center.x - w.start.x;
                const wz = op.center.z - w.start.z;
                const denom = Math.max(0.0001, (vx * vx) + (vz * vz));
                const t = Math.max(0, Math.min(1, ((vx * wx) + (vz * wz)) / denom));
                const px = w.start.x + (vx * t);
                const pz = w.start.z + (vz * t);
                const d = Math.hypot(px - op.center.x, pz - op.center.z);
                if (!best || d < best.d) best = { d, wallIndex: w.index };
            });
            if (best && best.d < 0.5) {
                wallOpenings.push({ ...op, wallIndex: best.wallIndex });
            }
        });

        return {
            worldPoints: worldPolygon,
            walls,
            wallOpenings,
            fixtures: [],
            heightFeet: parentLayout?.heightFeet || 8
        };
    }

    const AUTO_LAYOUT_CATEGORY_PACKS = {
        kitchen:     { kinds: ["kitchen-core", "kitchen-social"], roomKind: "kitchen" },
        bathroom:    { kinds: ["bath-core", "bath-wet-zone"],      roomKind: "bathroom" },
        bedroom:     { kinds: ["bedroom-essentials"],              roomKind: "bedroom" },
        living:      { kinds: ["living-room-essentials"],          roomKind: "living-room" },
        laundry:     { kinds: ["laundry-wall"],                    roomKind: "laundry" },
        mudroom:     { kinds: ["mudroom-essentials"],              roomKind: "mudroom" },
        kitchenette: { kinds: ["kitchenette-essentials"],          roomKind: "kitchenette" }
    };

    // Returns Array<{ displayNumber, worldPolygon, index }> for every detected room.
    function listRoomsWithDisplayNumbers() {
        if (!plannerSceneLayout?.roomFaces?.length) return [];
        const pixelFaces = getRoomFloorFaces(planSnapshot || {});
        if (!pixelFaces.length) return [];
        const numbering = computeRoomNumbering(pixelFaces.length, roomGroups);
        const out = [];
        const limit = Math.min(pixelFaces.length, plannerSceneLayout.roomFaces.length);
        for (let i = 0; i < limit; i += 1) {
            const num = numbering[i]?.displayNumber ?? (i + 1);
            const world = plannerSceneLayout.roomFaces[i];
            if (Array.isArray(world) && world.length >= 3) {
                out.push({ displayNumber: num, worldPolygon: world, index: i });
            }
        }
        return out;
    }

    function applyAutoLayoutForRoom(displayNumber, categoryKey) {
        const config = AUTO_LAYOUT_CATEGORY_PACKS[categoryKey];
        if (!config) return;
        const rooms = listRoomsWithDisplayNumbers();
        const target = rooms.find((r) => Number(r.displayNumber) === Number(displayNumber));
        if (!target) {
            setPlannerLayoutFeedback(language === "en"
                ? `Could not locate room ${displayNumber}.`
                : `Impossible de localiser la pièce ${displayNumber}.`);
            return;
        }

        const subLayout = buildSubRoomSceneLayout(target.worldPolygon, plannerSceneLayout);
        if (!subLayout) return;

        let nextFixtureNumber = nextPlacementFixtureIdRef.current;
        const accumulated = [];
        const feedbacks = [];

        config.kinds.forEach((packId) => {
            const result = buildPlannerFixturePack({
                packId,
                sceneLayout: { ...subLayout, fixtures: accumulated },
                roomKind: config.roomKind,
                language,
                startingFixtureNumber: nextFixtureNumber,
                existingFixtures: accumulated
            });
            if (result?.fixtures?.length) {
                accumulated.push(...result.fixtures);
                nextFixtureNumber = result.nextFixtureNumber || nextFixtureNumber;
            }
            if (result?.feedback) feedbacks.push(result.feedback);
        });

        if (accumulated.length === 0) {
            setPlannerLayoutFeedback(feedbacks[0] || (language === "en"
                ? `Room ${displayNumber} is too small for this layout.`
                : `La pièce ${displayNumber} est trop petite pour cet aménagement.`));
            return;
        }

        // Avoid overlapping fixtures already placed in OTHER rooms.
        const otherFixtures = [
            ...(plannerSceneLayout?.fixtures || []),
            ...additionalPlacementFixtures
        ];
        const optimized = optimizePlannerAdditionalFixtures({
            fixtures: accumulated,
            sceneLayout: subLayout,
            occupiedFixtures: otherFixtures
        });

        nextPlacementFixtureIdRef.current = nextFixtureNumber;
        setAdditionalPlacementFixtures((current) => [...current, ...optimized]);
        setSelectedPlacementFixtureId(optimized[0]?.id || null);
        setIsPlacementEditorOpen(true);
        setPreviewNavigationMode("orbit");
        setActivePreviewCameraId(null);
        // Switch to 3D preview so the user can see the new volume layout immediately.
        setViewMode("3d");

        const batchId = `auto-layout-${Date.now()}`;
        setActionHistory((current) => [...current, {
            action: "add",
            kind: "fixtures",
            item: { id: batchId, fixtures: optimized }
        }]);
        setUndoneItems([]);

        const roomLabel = language === "en" ? `Room ${displayNumber}` : `Pièce ${displayNumber}`;
        const categoryLabel = ({
            kitchen:     language === "en" ? "kitchen"     : "cuisine",
            bathroom:    language === "en" ? "bathroom"    : "salle de bain",
            bedroom:     language === "en" ? "bedroom"     : "chambre",
            living:      language === "en" ? "living room" : "salon",
            laundry:     language === "en" ? "laundry"     : "buanderie",
            mudroom:     language === "en" ? "mudroom"     : "vestibule",
            kitchenette: language === "en" ? "kitchenette" : "cuisinette"
        })[categoryKey];
        setPlannerLayoutFeedback(language === "en"
            ? `${roomLabel}: ${optimized.length} ${categoryLabel} blocks placed automatically.`
            : `${roomLabel} : ${optimized.length} éléments placés automatiquement (${categoryLabel}).`);
    }

    function optimizePlannerObjectLayout() {
        if (!plannerSceneLayout || additionalPlacementFixtures.length === 0) {
            return;
        }

        const additionalFixtureIds = new Set(additionalPlacementFixtures.map((fixture) => fixture.id));
        const userLockedAdditional = additionalPlacementFixtures.filter((fixture) => lockedPlacementFixtureIds.has(fixture.id));
        const unlocked = additionalPlacementFixtures.filter((fixture) => !lockedPlacementFixtureIds.has(fixture.id));
        const immovableFixtures = [
            ...(plannerSceneLayout.fixtures || []).filter((fixture) => !additionalFixtureIds.has(fixture.id)),
            ...userLockedAdditional
        ];
        const optimizedFixtures = optimizePlannerAdditionalFixtures({
            fixtures: unlocked,
            sceneLayout: plannerSceneLayout,
            occupiedFixtures: immovableFixtures
        });

        setAdditionalPlacementFixtures([...userLockedAdditional, ...optimizedFixtures]);
        setPlannerLayoutFeedback(language === "en"
            ? `Planner objects reflowed to preserve shell readability and better spacing.${userLockedAdditional.length > 0 ? ` ${userLockedAdditional.length} locked object(s) kept in place.` : ""}`
            : `Les objets du planner ont ete reordonnes pour garder une lecture plus propre de la piece et de meilleurs degagements.${userLockedAdditional.length > 0 ? ` ${userLockedAdditional.length} objet(s) verrouille(s) conserve(s) en place.` : ""}`);
        setIsPlacementEditorOpen(true);
    }

    function generatePlacementFixtureFromPrompt() {
        const generation = buildPlannerPromptFixture(placementPrompt, plannerSceneLayout, nextPlacementFixtureIdRef.current, language);

        if (!generation) {
            setPlacementPromptFeedback(language === "en"
                ? "Describe an object first, for example: matte oak island 5x2.5x3."
                : "Décris d'abord un objet, par exemple : îlot chêne mat 5x2.5x3.");
            return;
        }

        nextPlacementFixtureIdRef.current += 1;
        setAdditionalPlacementFixtures((current) => [...current, generation.fixture]);
        setPlacementPrompt("");
        setPlacementPromptFeedback(generation.feedback);
        setPlannerLayoutFeedback("");
        setSelectedPlacementFixtureId(generation.fixture.id);
        setIsPlacementEditorOpen(true);
        setPreviewNavigationMode("orbit");
        setActivePreviewCameraId(null);
    }

    function handlePlacementPromptKeyDown(event) {
        if (event.key !== "Enter" || event.shiftKey) {
            return;
        }

        event.preventDefault();
        generatePlacementFixtureFromPrompt();
    }

    function handleQuickAddObject(libraryEntry) {
        if (!libraryEntry || !plannerSceneLayout?.worldPoints?.length) {
            return;
        }

        const fixtureNumber = nextPlacementFixtureIdRef.current;
        const xValues = plannerSceneLayout.worldPoints.map((p) => p.x);
        const zValues = plannerSceneLayout.worldPoints.map((p) => p.z);
        const roomCenter = {
            x: (Math.min(...xValues) + Math.max(...xValues)) / 2,
            z: (Math.min(...zValues) + Math.max(...zValues)) / 2
        };
        const orbitAngle = ((fixtureNumber - 1) % 8) * (Math.PI / 4);
        const radialOffset = Math.min(Math.max(plannerSceneLayout.maxSpan * 0.12, 0.6), 1.8) * Math.floor((fixtureNumber - 1) / 2);
        const fallbackCenter = {
            x: roomCenter.x + Math.cos(orbitAngle) * radialOffset,
            z: roomCenter.z + Math.sin(orbitAngle) * radialOffset
        };

        const roomHeightFeet = plannerSceneLayout?.heightFeet || 8;
        const resolvedBaseY = libraryEntry.placement === "ceiling"
            ? Math.max(0, roomHeightFeet - libraryEntry.height)
            : (libraryEntry.baseY || 0);

        const fixture = {
            id: `${libraryEntry.kind}-manual-${fixtureNumber}`,
            kind: libraryEntry.kind,
            width: libraryEntry.width,
            depth: libraryEntry.depth,
            height: libraryEntry.height,
            center: fallbackCenter,
            baseY: resolvedBaseY,
            yaw: 0,
            materialVariant: libraryEntry.materialVariant || "default",
            promptLabel: language === "en" ? libraryEntry.labelEn : libraryEntry.labelFr,
            isUserAdded: true,
            placement: libraryEntry.placement || null
        };

        nextPlacementFixtureIdRef.current += 1;
        setAdditionalPlacementFixtures((current) => [...current, fixture]);
        setPlacementPrompt("");
        setPlacementPromptFeedback(language === "en"
            ? `${libraryEntry.labelEn} added. Drag it in Placement mode to position.`
            : `${libraryEntry.labelFr} ajouté. Glisse-le en mode Placement pour le positionner.`);
        setPlannerLayoutFeedback("");
        setSelectedPlacementFixtureId(fixture.id);
        setIsPlacementEditorOpen(true);
        setPreviewNavigationMode("orbit");
        setActivePreviewCameraId(null);
    }

    // One-click "fill an entire wall with cabinets". Tiles base + upper modules
    // edge-to-edge along the chosen wall, automatically skipping over door and
    // window openings, so users don't have to drop and align modules one by one.
    function fillWallWithCabinets({ wallIndex = null, includeBase = true, includeUpper = true, moduleWidthFeet = 2.5 } = {}) {
        if (!plannerSceneLayout || !Array.isArray(plannerSceneLayout.walls) || plannerSceneLayout.walls.length === 0) {
            setPlacementPromptFeedback(language === "en" ? "Generate the 3D room first." : "Génère d'abord la pièce 3D.");
            return;
        }

        const walls = plannerSceneLayout.walls;
        const wallOpenings = Array.isArray(plannerSceneLayout.wallOpenings) ? plannerSceneLayout.wallOpenings : [];

        // Pick the requested wall, or the longest wall whose face isn't covered
        // by openings if no specific index was given.
        let wall = null;
        if (typeof wallIndex === "number" && walls[wallIndex]) {
            wall = walls[wallIndex];
        } else {
            wall = walls.slice().sort((wallA, wallB) => {
                const coverageA = wallOpenings.filter((opening) => opening.wallIndex === wallA.index).reduce((total, opening) => total + opening.length, 0) / Math.max(wallA.length, 0.1);
                const coverageB = wallOpenings.filter((opening) => opening.wallIndex === wallB.index).reduce((total, opening) => total + opening.length, 0) / Math.max(wallB.length, 0.1);
                return (wallB.length - (coverageB * wallB.length)) - (wallA.length - (coverageA * wallA.length));
            })[0];
        }

        if (!wall || wall.length < 1.5) {
            setPlacementPromptFeedback(language === "en" ? "No wall is long enough to fit cabinets." : "Aucun mur n'est assez long pour des armoires.");
            return;
        }

        const heightFeet = plannerSceneLayout.heightFeet || 8;
        const baseDepthFeet = 2.0;
        const baseHeightFeet = 2.9;
        const upperDepthFeet = 1.1;
        const upperHeightFeet = Math.min(2.7, Math.max(2.2, heightFeet - 4.8));
        const upperBaseYFeet = Math.max(4.5, heightFeet - upperHeightFeet - 0.6);
        const wallEndInset = 0.05;

        // Build a list of [start, end] runs along the wall's length axis,
        // splitting at door openings so cabinets don't pass through doors.
        // For base cabinets we also avoid windows below sill height.
        const doorBlocks = wallOpenings
            .filter((opening) => opening.wallIndex === wall.index && opening.kind === "door")
            .map((opening) => {
                const projectedRatio = (((opening.center.x - wall.start.x) * (wall.end.x - wall.start.x))
                    + ((opening.center.z - wall.start.z) * (wall.end.z - wall.start.z)))
                    / Math.max(wall.length * wall.length, 0.0001);
                const centerAlong = projectedRatio * wall.length;
                const halfLen = (opening.length || 3) / 2;
                return { start: Math.max(0, centerAlong - halfLen - 0.1), end: Math.min(wall.length, centerAlong + halfLen + 0.1) };
            })
            .sort((a, b) => a.start - b.start);

        const buildRunsExcluding = (blocks) => {
            const merged = [];
            blocks.forEach((block) => {
                const last = merged[merged.length - 1];
                if (last && block.start <= last.end) {
                    last.end = Math.max(last.end, block.end);
                } else {
                    merged.push({ ...block });
                }
            });
            const runs = [];
            let cursor = wallEndInset;
            merged.forEach((block) => {
                if (block.start - cursor > 1.2) {
                    runs.push({ start: cursor, end: block.start });
                }
                cursor = block.end;
            });
            if (wall.length - wallEndInset - cursor > 1.2) {
                runs.push({ start: cursor, end: wall.length - wallEndInset });
            }
            return runs;
        };

        const baseRuns = buildRunsExcluding(doorBlocks);

        // Upper cabinets also skip windows.
        const windowBlocks = wallOpenings
            .filter((opening) => opening.wallIndex === wall.index && opening.kind === "window")
            .map((opening) => {
                const projectedRatio = (((opening.center.x - wall.start.x) * (wall.end.x - wall.start.x))
                    + ((opening.center.z - wall.start.z) * (wall.end.z - wall.start.z)))
                    / Math.max(wall.length * wall.length, 0.0001);
                const centerAlong = projectedRatio * wall.length;
                const halfLen = (opening.length || 3) / 2;
                return { start: Math.max(0, centerAlong - halfLen - 0.1), end: Math.min(wall.length, centerAlong + halfLen + 0.1) };
            })
            .sort((a, b) => a.start - b.start);
        const upperRuns = buildRunsExcluding([...doorBlocks, ...windowBlocks].sort((a, b) => a.start - b.start));

        const newFixtures = [];
        const buildModule = ({ kind, runStart, runEnd, depth, height, baseY, materialVariant, labelFr, labelEn }) => {
            const runLength = runEnd - runStart;
            if (runLength < 1.2) {
                return;
            }
            const moduleCount = Math.max(1, Math.floor(runLength / moduleWidthFeet));
            const actualWidth = runLength / moduleCount;
            for (let i = 0; i < moduleCount; i += 1) {
                const segStart = runStart + (i * actualWidth);
                const segCenterAlong = segStart + (actualWidth / 2);
                const ratio = segCenterAlong / wall.length;
                const surfacePoint = {
                    x: wall.start.x + ((wall.end.x - wall.start.x) * ratio),
                    z: wall.start.z + ((wall.end.z - wall.start.z) * ratio)
                };
                const fixtureNumber = nextPlacementFixtureIdRef.current;
                nextPlacementFixtureIdRef.current += 1;
                newFixtures.push({
                    id: `${kind}-fillwall-${fixtureNumber}`,
                    kind,
                    width: actualWidth,
                    depth,
                    height,
                    center: {
                        x: surfacePoint.x + (wall.inwardNormal.x * (depth / 2)),
                        z: surfacePoint.z + (wall.inwardNormal.z * (depth / 2))
                    },
                    baseY,
                    yaw: wall.angle || 0,
                    materialVariant: materialVariant || "default",
                    promptLabel: language === "en" ? labelEn : labelFr,
                    isUserAdded: true,
                    placement: null
                });
            }
        };

        if (includeBase) {
            baseRuns.forEach((run) => buildModule({
                kind: "cabinet",
                runStart: run.start,
                runEnd: run.end,
                depth: baseDepthFeet,
                height: baseHeightFeet,
                baseY: 0,
                labelFr: "Armoire basse",
                labelEn: "Base cabinet"
            }));
        }
        if (includeUpper) {
            upperRuns.forEach((run) => buildModule({
                kind: "cabinetUpper",
                runStart: run.start,
                runEnd: run.end,
                depth: upperDepthFeet,
                height: upperHeightFeet,
                baseY: upperBaseYFeet,
                labelFr: "Armoire haute",
                labelEn: "Upper cabinet"
            }));
        }

        if (newFixtures.length === 0) {
            setPlacementPromptFeedback(language === "en" ? "No room left on this wall for cabinets." : "Pas assez d'espace sur ce mur pour des armoires.");
            return;
        }

        setAdditionalPlacementFixtures((current) => [...current, ...newFixtures]);
        setIsPlacementEditorOpen(true);
        setPreviewNavigationMode("orbit");
        setActivePreviewCameraId(null);
        setPlacementPromptFeedback(language === "en"
            ? `${newFixtures.length} cabinet module${newFixtures.length > 1 ? "s" : ""} placed along the wall.`
            : `${newFixtures.length} module${newFixtures.length > 1 ? "s" : ""} d'armoire placé${newFixtures.length > 1 ? "s" : ""} le long du mur.`);
    }


    function adjustSelectedPlacementDimension(dimensionKey, delta) {
        if (!selectedPlacementFixture || !dimensionKey) {
            return;
        }

        const minimumByDimension = {
            width: 0.25,
            depth: 0.25,
            height: 0.2
        };
        const currentValue = Number(selectedPlacementFixture[dimensionKey]);

        if (!Number.isFinite(currentValue)) {
            return;
        }

        updateManualPlacementOverride(selectedPlacementFixture.id, {
            [dimensionKey]: Math.max(minimumByDimension[dimensionKey] || 0.2, Number((currentValue + delta).toFixed(2)))
        });
    }

    function setSelectedPlacementDimensionDirect(dimensionKey, rawValue) {
        if (!selectedPlacementFixture || !dimensionKey) {
            return;
        }

        const parsed = Number(String(rawValue).replace(",", "."));

        if (!Number.isFinite(parsed) || parsed <= 0) {
            return;
        }

        const minimumByDimension = { width: 0.25, depth: 0.25, height: 0.2 };
        const maximumByDimension = { width: 14, depth: 14, height: 12 };

        updateManualPlacementOverride(selectedPlacementFixture.id, {
            [dimensionKey]: Math.max(minimumByDimension[dimensionKey] || 0.2, Math.min(maximumByDimension[dimensionKey] || 14, Number(parsed.toFixed(2))))
        });
    }

    function setSelectedPlacementRotationDirect(degrees) {
        if (!selectedPlacementFixture) {
            return;
        }

        const parsed = Number(degrees);

        if (!Number.isFinite(parsed)) {
            return;
        }

        updateManualPlacementOverride(selectedPlacementFixture.id, {
            yaw: (parsed % 360) * (Math.PI / 180)
        });
    }

    function adjustSelectedPlacementBaseY(delta) {
        if (!selectedPlacementFixture) {
            return;
        }

        const currentBaseY = Number(selectedPlacementFixture.baseY) || 0;
        updateManualPlacementOverride(selectedPlacementFixture.id, {
            baseY: Math.max(0, Number((currentBaseY + delta).toFixed(2)))
        });
    }

    function setSelectedPlacementBaseYDirect(rawValue) {
        if (!selectedPlacementFixture) {
            return;
        }

        const parsed = Number(String(rawValue).replace(",", "."));

        if (!Number.isFinite(parsed) || parsed < 0) {
            return;
        }

        updateManualPlacementOverride(selectedPlacementFixture.id, {
            baseY: Math.min(10, Number(parsed.toFixed(2)))
        });
    }

    function startHeightResize(event, handle) {
        if (!selectedPlacementFixture) return;
        event.stopPropagation();
        event.preventDefault();
        event.currentTarget.setPointerCapture(event.pointerId);
        heightResizeDragRef.current = {
            handle,
            startY: event.clientY,
            startH: selectedPlacementFixture.height,
            startBaseY: Number(selectedPlacementFixture.baseY) || 0,
            pxPerFt: gizmoScreenPos?.pxPerFt || 30,
        };
    }

    function moveHeightResize(event) {
        const drag = heightResizeDragRef.current;
        if (!drag || !selectedPlacementFixture) return;
        const dy = event.clientY - drag.startY;
        const pxPerFt = Math.max(1, drag.pxPerFt);
        if (drag.handle === "top") {
            // Top handle: drag up (negative dy) = taller
            const newH = Math.max(0.5, Number((drag.startH - dy / pxPerFt).toFixed(3)));
            updateManualPlacementOverride(selectedPlacementFixture.id, { height: newH });
        } else {
            // Bottom handle: drag down (positive dy) = taller, top stays fixed
            const deltaH  = dy / pxPerFt;
            const newH    = Math.max(0.5, Number((drag.startH + deltaH).toFixed(3)));
            const dActual = newH - drag.startH;
            const newBaseY = Math.max(0, Number((drag.startBaseY - dActual).toFixed(3)));
            updateManualPlacementOverride(selectedPlacementFixture.id, { height: newH, baseY: newBaseY });
        }
    }

    function endHeightResize() {
        heightResizeDragRef.current = null;
    }

    function applyStyleVariantToSelectedFixture(variantId) {
        if (!selectedPlacementFixture) {
            return;
        }

        const variants = getFixtureStyleVariants(selectedPlacementFixture.kind);

        if (!variants) {
            return;
        }

        const variant = variants.find((v) => v.id === variantId);

        if (!variant) {
            return;
        }

        const patch = { styleVariant: variantId };

        if (variant.width != null) {
            patch.width = variant.width;
        }
        if (variant.depth != null) {
            patch.depth = variant.depth;
        }
        if (variant.height != null) {
            patch.height = variant.height;
        }
        if (variant.baseY != null) {
            patch.baseY = variant.baseY;
        }
        if (variant.materialVariant != null) {
            patch.materialVariant = variant.materialVariant;
        }

        updateManualPlacementOverride(selectedPlacementFixture.id, patch);
    }

    function applyColorToSelectedFixture(hexColor) {
        if (!selectedPlacementFixture) return;
        updateManualPlacementOverride(selectedPlacementFixture.id, { fixtureColor: hexColor || null });
    }

    function togglePlacementFixtureVisibility(fixtureId) {
        if (!fixtureId) {
            return;
        }

        setHiddenPlacementFixtureIds((current) => {
            const next = new Set(current);

            if (next.has(fixtureId)) {
                next.delete(fixtureId);
            } else {
                next.add(fixtureId);
            }

            return next;
        });
    }

    function togglePlacementFixtureLock(fixtureId) {
        if (!fixtureId) {
            return;
        }

        setLockedPlacementFixtureIds((current) => {
            const next = new Set(current);

            if (next.has(fixtureId)) {
                next.delete(fixtureId);
            } else {
                next.add(fixtureId);
            }

            return next;
        });
    }

    function rotateManualPlacementFixture(fixtureId, deltaRadians) {
        const fixture = editableSceneFixtures.find((entry) => entry.id === fixtureId);

        if (!fixture) {
            return;
        }

        const override = manualPlacementOverrides[fixtureId] || {};
        const baseYaw = Number.isFinite(Number(override.yaw)) ? Number(override.yaw) : fixture.yaw;

        updateManualPlacementOverride(fixtureId, {
            yaw: normalizeAngleRadians(baseYaw + deltaRadians)
        });
    }

    function clearManualPlacementOverride(fixtureId) {
        if (!fixtureId) {
            return;
        }

        setManualPlacementOverrides((current) => {
            if (!current[fixtureId]) {
                return current;
            }

            const nextOverrides = { ...current };
            delete nextOverrides[fixtureId];
            return nextOverrides;
        });
    }

    function copySelectedPlacementFixture() {
        if (!selectedPlacementFixture) {
            return;
        }

        setPlacementClipboard({
            kind: selectedPlacementFixture.kind,
            width: selectedPlacementFixture.width,
            depth: selectedPlacementFixture.depth,
            height: selectedPlacementFixture.height,
            center: { ...selectedPlacementFixture.center },
            baseY: selectedPlacementFixture.baseY || 0,
            yaw: selectedPlacementFixture.yaw || 0,
            materialVariant: selectedPlacementFixture.materialVariant || "default"
        });
    }

    function pastePlacementFixture() {
        if (!placementClipboard) {
            return;
        }

        const nextFixtureId = `${placementClipboard.kind}-manual-${nextPlacementFixtureIdRef.current}`;
        nextPlacementFixtureIdRef.current += 1;

        const nextFixture = {
            id: nextFixtureId,
            kind: placementClipboard.kind,
            width: placementClipboard.width,
            depth: placementClipboard.depth,
            height: placementClipboard.height,
            center: {
                x: placementClipboard.center.x + 0.6,
                z: placementClipboard.center.z + 0.6
            },
            baseY: placementClipboard.baseY || 0,
            yaw: placementClipboard.yaw || 0,
            materialVariant: placementClipboard.materialVariant || "default"
        };

        setAdditionalPlacementFixtures((current) => [...current, nextFixture]);
        setSelectedPlacementFixtureId(nextFixtureId);
    }

    function duplicateSelectedPlacementFixture() {
        if (!selectedPlacementFixture) {
            return;
        }

        setPlacementClipboard({
            kind: selectedPlacementFixture.kind,
            width: selectedPlacementFixture.width,
            depth: selectedPlacementFixture.depth,
            height: selectedPlacementFixture.height,
            center: { ...selectedPlacementFixture.center },
            baseY: selectedPlacementFixture.baseY || 0,
            yaw: selectedPlacementFixture.yaw || 0,
            materialVariant: selectedPlacementFixture.materialVariant || "default"
        });

        const nextFixtureId = `${selectedPlacementFixture.kind}-manual-${nextPlacementFixtureIdRef.current}`;
        nextPlacementFixtureIdRef.current += 1;

        const duplicateFixture = {
            id: nextFixtureId,
            kind: selectedPlacementFixture.kind,
            width: selectedPlacementFixture.width,
            depth: selectedPlacementFixture.depth,
            height: selectedPlacementFixture.height,
            center: {
                x: selectedPlacementFixture.center.x + 0.6,
                z: selectedPlacementFixture.center.z + 0.6
            },
            baseY: selectedPlacementFixture.baseY || 0,
            yaw: selectedPlacementFixture.yaw || 0,
            materialVariant: selectedPlacementFixture.materialVariant || "default"
        };

        setAdditionalPlacementFixtures((current) => [...current, duplicateFixture]);
        setSelectedPlacementFixtureId(nextFixtureId);
    }

    function removeSelectedPlacementFixture() {
        if (!selectedPlacementFixture) {
            return;
        }

        const fixtureId = selectedPlacementFixture.id;
        const isAdditionalFixture = additionalPlacementFixtures.some((fixture) => fixture.id === fixtureId);

        if (isAdditionalFixture) {
            setAdditionalPlacementFixtures((current) => current.filter((fixture) => fixture.id !== fixtureId));
        } else {
            setHiddenPlacementFixtureIds((current) => {
                const next = new Set(current);
                next.add(fixtureId);
                return next;
            });
        }

        clearManualPlacementOverride(fixtureId);
        setSelectedPlacementFixtureId(null);
    }

    removeSelectedPlacementFixtureRef.current = removeSelectedPlacementFixture;
    duplicateSelectedPlacementFixtureRef.current = duplicateSelectedPlacementFixture;
    copySelectedPlacementFixtureRef.current = copySelectedPlacementFixture;
    pastePlacementFixtureRef.current = pastePlacementFixture;
    rotateSelectedPlacementFixtureRef.current = (delta) => {
        if (!selectedPlacementFixture) return;
        rotateManualPlacementFixture(selectedPlacementFixture.id, delta);
    };

    nudgeSelectedPlacementFixtureRef.current = (dx, dz) => {
        if (!selectedPlacementFixture) {
            return;
        }

        /* Free nudge: bypass snap pipeline, write raw position directly */
        const newX = Number((selectedPlacementFixture.center.x + dx).toFixed(3));
        const newZ = Number((selectedPlacementFixture.center.z + dz).toFixed(3));

        setManualPlacementOverrides((current) => {
            const currentOverride = current[selectedPlacementFixture.id] || {};

            return {
                ...current,
                [selectedPlacementFixture.id]: {
                    ...currentOverride,
                    x: newX,
                    z: newZ
                }
            };
        });
    };

    function enableCameraMode() {
        if (plannerCameras.length === 0) {
            return;
        }

        const fallbackCamera = plannerCameras[Math.max(activePreviewCameraIndex, 0)] || plannerCameras[0];
        setPreviewNavigationMode("camera");
        setActivePreviewCameraId(fallbackCamera.id);
        setPreviewOrbitTarget(buildOrbitFromPlannerCamera(fallbackCamera, planSnapshot, defaultPreviewOrbit));
    }

    function stepPreviewCamera(direction) {
        if (plannerCameras.length === 0) {
            return;
        }

        const nextIndex = activePreviewCameraIndex === -1
            ? 0
            : (activePreviewCameraIndex + direction + plannerCameras.length) % plannerCameras.length;

        applyPreviewCamera(plannerCameras[nextIndex]);
    }

    function applyPreviewCamera(camera) {
        setPreviewNavigationMode("camera");
        setActivePreviewCameraId(camera.id);
        setPreviewOrbitTarget(buildOrbitFromPlannerCamera(camera, planSnapshot, defaultPreviewOrbit));
    }

    function reset3DPreview() {
        setActivePreviewCameraId(null);
        if (plannerCameras.length > 0 && previewNavigationMode === "camera") {
            const fallbackCamera = plannerCameras[Math.max(activePreviewCameraIndex, 0)] || plannerCameras[0];
            setPreviewOrbitTarget(buildOrbitFromPlannerCamera(fallbackCamera, planSnapshot, defaultPreviewOrbit));
            return;
        }

        setPreviewNavigationMode("fixed");
        setFixedPreviewPresetId(defaultFixedPreviewPreset.id);
        setPreviewOrbitTarget(defaultFixedPreviewPreset.orbit);
        setPreviewOrbit(defaultFixedPreviewPreset.orbit);
    }

    async function handlePlannerPhotoUpload(event) {
        const file = event.target?.files?.[0];

        if (!file) {
            return;
        }

        setPlannerPhotoUploadError("");
        setIsPlannerPhotoLoading(true);

        try {
            const nextPhoto = await normalizePlannerPhotoFile(file, photoGuidance || activePhotoGuidance);
            setPlannerLocalPhotoGuidance(nextPhoto);
            setIsPhotoGuidanceEnabled(true);
        } catch (error) {
            setPlannerPhotoUploadError(error instanceof Error ? error.message : "Import de l'image impossible.");
        } finally {
            setIsPlannerPhotoLoading(false);
            if (event.target) {
                event.target.value = "";
            }
        }
    }

    function clearPlannerPhotoGuidance() {
        setPlannerLocalPhotoGuidance(null);
        setResolvedPhotoGuidance(null);
        setPlannerPhotoUploadError("");
        setPhotoReconstructionResult(null);
        setPhotoReconstructionError("");
        setViewer3DMode("plan");
    }

    function updateSelectedTextureFaceSettings(partialSettings) {
        if (!selectedTextureFace) {
            return;
        }

        setTextureSettingsByFace((current) => ({
            ...current,
            [selectedTextureFace.key]: {
                ...normalizeTextureFaceSettings(current[selectedTextureFace.key]),
                ...partialSettings
            }
        }));
    }

    function resetSelectedTextureFaceSettings() {
        if (!selectedTextureFace) {
            return;
        }

        setTextureSettingsByFace((current) => {
            const nextSettings = { ...current };
            delete nextSettings[selectedTextureFace.key];
            return nextSettings;
        });
    }

    async function handleReconstructPhoto3D() {
        if (!activePhotoGuidance?.imageUrl || typeof requestAiJson !== "function") {
            return;
        }

        setIsReconstructingPhoto3D(true);
        setPhotoReconstructionError("");
        setViewer3DMode("photo");

        try {
            const imagePayload = String(activePhotoGuidance.imageUrl).startsWith("data:")
                ? {
                    dataUrl: activePhotoGuidance.imageUrl,
                    name: activePhotoGuidance.name || "planner-photo"
                }
                : {
                    url: activePhotoGuidance.imageUrl,
                    name: activePhotoGuidance.name || "planner-photo"
                };
            const { result } = await requestAiJson(
                "/api/ai/reconstruct-photo-3d",
                {
                    roomKind: inferredPhotoRoomKind,
                    image: imagePayload
                },
                language === "en"
                    ? "Planner 3D reconstruction timed out. Retry with a clearer source photo."
                    : "La reconstruction 3D du planner a pris trop de temps. Reessaie avec une photo source plus claire."
            );

            setPhotoReconstructionResult({
                colorImageUrl: activePhotoGuidance.imageUrl,
                depthImageUrl: result.depthImageUrl,
                modelIdentifier: result.modelIdentifier || "",
                provider: result.provider || "replicate"
            });
            setViewer3DMode("photo");
        } catch (error) {
            setPhotoReconstructionError(error instanceof Error ? error.message : "Reconstruction 3D impossible.");
            setViewer3DMode("plan");
        } finally {
            setIsReconstructingPhoto3D(false);
        }
    }

    async function generatePhotoRealisticRender() {
        const guidance = activePhotoGuidance || photoGuidance;
        if (typeof requestAiJson !== "function") {
            setPhotoRenderError(language === "en" ? "AI client not available." : "Client IA indisponible.");
            return;
        }
        if (!planner3DSnapshot) {
            setPhotoRenderError(language === "en"
                ? "No 3D snapshot available yet. Open Volume 3D first."
                : "Aucune capture 3D disponible. Ouvre d'abord Volume 3D.");
            return;
        }
        const afterPhotoUrl = guidance?.imageUrl || "";
        setIsRenderingFromPhoto(true);
        setPhotoRenderError("");
        try {
            const board = Array.isArray(guidance?.materialBoard) ? guidance.materialBoard : [];
            const analyzedBoard = Array.isArray(guidance?.analyzedMaterialBoard) ? guidance.analyzedMaterialBoard : [];
            const { result } = await requestAiJson(
                "/api/ai/render-plan-3d",
                {
                    planImage: { source: planner3DSnapshot, name: "planner-3d-snapshot.png" },
                    afterPhoto: afterPhotoUrl ? { source: afterPhotoUrl, name: guidance?.name || "after-photo" } : null,
                    materialBoard: board,
                    analyzedMaterialBoard: analyzedBoard,
                    roomKind: guidance?.roomKind || inferredPhotoRoomKind || "interior room"
                },
                language === "en"
                    ? "Photo render timed out. Try again."
                    : "Le rendu photo a pris trop de temps. Réessaie."
            );
            setPhotoRenderResult({
                imageUrl: result.renderedImageUrl,
                modelIdentifier: result.modelIdentifier || "",
                materialDescription: result.materialDescription || "",
                provider: result.provider || "replicate"
            });
            setPhotoRenderSliderPercent(50);
        } catch (error) {
            setPhotoRenderError(error instanceof Error ? error.message : (language === "en" ? "Render failed." : "Rendu impossible."));
        } finally {
            setIsRenderingFromPhoto(false);
        }
    }

    function applyPhotoMaterialsToScene() {
        // Prefer whichever guidance object actually carries a material board.
        // `activePhotoGuidance` is sometimes a derived object that only forwards
        // the imageUrl, so it can be truthy yet have an empty materialBoard
        // while `photoGuidance` (the prop coming from App) holds the real data.
        const guidance = hasMaterialBoardForPhoto(activePhotoGuidance)
            ? activePhotoGuidance
            : (hasMaterialBoardForPhoto(photoGuidance) ? photoGuidance : (activePhotoGuidance || photoGuidance));
        if (!hasMaterialBoardForPhoto(guidance)) {
            // eslint-disable-next-line no-console
            console.info("[planner] applyPhotoMaterials: no material board on either guidance", { activePhotoGuidance, photoGuidance });
            setPhotoMaterialFeedback({
                kind: "info",
                message: language === "en"
                    ? "No analyzed material board available yet. Run the avant/après analysis first."
                    : "Aucune fiche matières analysée. Lance d'abord l'analyse avant/après."
            });
            return;
        }
        const { patch, applied } = extractSurfaceOverridesFromPhoto(guidance, { walls, doors });
        // eslint-disable-next-line no-console
        console.info("[planner] applyPhotoMaterials extracted", { patch, applied, board: guidance?.materialBoard });
        if (!patch || Object.keys(patch).length === 0) {
            setPhotoMaterialFeedback({
                kind: "info",
                message: language === "en"
                    ? "Material board found but no surface mapping could be inferred."
                    : "Fiche matières trouvée, mais aucune surface n'a pu être déduite."
            });
            return;
        }
        // Force a fresh object reference so the surfaceOverrides effect always
        // re-runs even when patched values happen to equal current ones.
        setPlannerSurfaceColors((current) => ({ ...current, ...patch, __photoApplyTick: Date.now() }));
        setPhotoMaterialFeedback({
            kind: "success",
            applied,
            message: language === "en"
                ? `Applied ${applied.length} surface${applied.length > 1 ? "s" : ""} from the after-photo.`
                : `${applied.length} surface${applied.length > 1 ? "s" : ""} appliquée${applied.length > 1 ? "s" : ""} depuis la photo après.`
        });
    }

    function applyRoomPreset(roomDimensionsSource = parsedRoomDimensions || roomDimensionInput, roomStarterPreset = null) {
        const resolvedRoomDimensionsSource = roomDimensionsSource && typeof roomDimensionsSource === "object" && !Array.isArray(roomDimensionsSource)
            && (typeof roomDimensionsSource.preventDefault === "function" || Object.prototype.hasOwnProperty.call(roomDimensionsSource, "nativeEvent"))
            ? (parsedRoomDimensions || roomDimensionInput)
            : roomDimensionsSource;

        // When the user already traced a real outline and clicks "Generate room
        // from dimensions" without picking a starter preset, prefer their own
        // geometry over a fresh 5x8x8 rectangle. Otherwise the 3D shell silently
        // replaces what they drew (or stays empty if loop detection failed),
        // which is what triggered the "room won't generate in 3D" complaint.
        //
        // BUT: if the user typed real dimensions in the Quick Dimensions field,
        // that is an explicit "redraw the shell at this size" request and we
        // must honor it — otherwise the button does nothing once any wall has
        // been placed on the board.
        const hasExplicitTypedDimensions = parsedRoomDimensions
            && Number(parsedRoomDimensions.widthFeet) > 0
            && Number(parsedRoomDimensions.depthFeet) > 0;
        let result = null;
        const heightFeetForDrawn = (parsedRoomDimensions && Number(parsedRoomDimensions.heightFeet)) || 8;
        // The 2D editor is pan/zoomable, so the underlying canvas isn't
        // limited to 800x600 px. We size the virtual layout area to whatever
        // is needed to fit the requested room (with comfortable margins),
        // which prevents the "room-too-large" rejection on big footprints
        // like 34.5 x 14 ft.
        const pxPerFt = planScale.pixelsPerFoot || 20;
        function virtualBoardForFeet(widthFeet, depthFeet) {
            const w = Math.max(0, Number(widthFeet) || 0);
            const d = Math.max(0, Number(depthFeet) || 0);
            return {
                canvasWidth: Math.max(800, Math.ceil((w * pxPerFt) + 240)),
                canvasHeight: Math.max(600, Math.ceil((d * pxPerFt) + 240))
            };
        }

        if (!roomStarterPreset && !hasExplicitTypedDimensions && Array.isArray(walls) && walls.length >= 3) {
            const drawnFootprint = getClosedRoomFootprint({ walls });
            if (drawnFootprint.length >= 3) {
                const footprintFeetPoints = drawnFootprint.map((point) => ({
                    x: point.x / planScale.pixelsPerFoot,
                    y: point.y / planScale.pixelsPerFoot
                }));
                const fpW = Math.max(...footprintFeetPoints.map((p) => p.x)) - Math.min(...footprintFeetPoints.map((p) => p.x));
                const fpD = Math.max(...footprintFeetPoints.map((p) => p.y)) - Math.min(...footprintFeetPoints.map((p) => p.y));
                const fpBoard = virtualBoardForFeet(fpW, fpD);
                const footprintResult = buildFootprintRoomPlan({
                    points: footprintFeetPoints,
                    heightFeet: heightFeetForDrawn
                }, {
                    pixelsPerFoot: planScale.pixelsPerFoot,
                    gridSizePixels: planScale.gridSizePixels,
                    canvasWidth: fpBoard.canvasWidth,
                    canvasHeight: fpBoard.canvasHeight
                });
                if (footprintResult.ok) {
                    result = footprintResult;
                }
            }
            if (!result) {
                const bbox = getDrawnWallsBoundingBox(walls, planScale.pixelsPerFoot);
                if (bbox && bbox.widthFeet >= 1 && bbox.depthFeet >= 1) {
                    const drawnBoard = virtualBoardForFeet(bbox.widthFeet, bbox.depthFeet);
                    const rectFromDrawn = buildRectangularRoomPlan({
                        widthFeet: Math.round(bbox.widthFeet * 10) / 10,
                        depthFeet: Math.round(bbox.depthFeet * 10) / 10,
                        heightFeet: heightFeetForDrawn
                    }, {
                        pixelsPerFoot: planScale.pixelsPerFoot,
                        gridSizePixels: planScale.gridSizePixels,
                        canvasWidth: drawnBoard.canvasWidth,
                        canvasHeight: drawnBoard.canvasHeight
                    });
                    if (rectFromDrawn.ok) {
                        result = rectFromDrawn;
                    }
                }
            }
        }

        if (!result) {
            let presetBoard = { canvasWidth: 800, canvasHeight: 600 };
            if (roomStarterPreset?.shapeType === "footprint" && Array.isArray(roomStarterPreset.footprint)) {
                const pts = roomStarterPreset.footprint;
                const w = Math.max(...pts.map((p) => Number(p.x) || 0)) - Math.min(...pts.map((p) => Number(p.x) || 0));
                const d = Math.max(...pts.map((p) => Number(p.y) || 0)) - Math.min(...pts.map((p) => Number(p.y) || 0));
                presetBoard = virtualBoardForFeet(w, d);
            } else {
                const dimsForBoard = roomStarterPreset?.dimensions || resolvedRoomDimensionsSource;
                const parsedForBoard = (dimsForBoard && typeof dimsForBoard === "object" && dimsForBoard.widthFeet)
                    ? dimsForBoard
                    : (typeof dimsForBoard === "string" ? parseRoomDimensionsInput(dimsForBoard) : null);
                if (parsedForBoard) {
                    presetBoard = virtualBoardForFeet(parsedForBoard.widthFeet, parsedForBoard.depthFeet);
                }
            }

            result = roomStarterPreset?.shapeType === "footprint"
                ? buildFootprintRoomPlan({
                    points: roomStarterPreset.footprint,
                    heightFeet: roomStarterPreset.heightFeet
                }, {
                    pixelsPerFoot: planScale.pixelsPerFoot,
                    gridSizePixels: planScale.gridSizePixels,
                    canvasWidth: presetBoard.canvasWidth,
                    canvasHeight: presetBoard.canvasHeight
                })
                : buildRectangularRoomPlan(roomStarterPreset?.dimensions || resolvedRoomDimensionsSource, {
                    pixelsPerFoot: planScale.pixelsPerFoot,
                    gridSizePixels: planScale.gridSizePixels,
                    canvasWidth: presetBoard.canvasWidth,
                    canvasHeight: presetBoard.canvasHeight
                });
        }

        if (!result.ok) {
            setRoomPresetFeedback(
                result.reason === "room-too-large"
                    ? (language === "en"
                        ? `Room is too large for the current board. Maximum: ${result.maxWidthFeet} x ${result.maxDepthFeet} ft.`
                        : `La pièce est trop grande pour cette planche. Maximum : ${result.maxWidthFeet} x ${result.maxDepthFeet} pi.`)
                    : (language === "en"
                        ? "Use a format like 5x8 or 5x8x8 to generate the room shell."
                        : "Utilise un format comme 5x8 ou 5x8x8 pour générer le contour de pièce.")
            );
            return;
        }

        const matchedStarterPreset = roomStarterPreset || findRoomStarterPresetByDimensions(
            typeof resolvedRoomDimensionsSource === "string"
                ? resolvedRoomDimensionsSource
                : formatRoomDimensionInput(resolvedRoomDimensionsSource)
        );
        const seededStarterState = buildPlannerStarterPresetSeed({
            preset: roomStarterPreset,
            basePlan: result.plan,
            roomKind: inferRoomKindFromStarterPresetId(roomStarterPreset?.id) || plannerRoomKind,
            language
        });
        const appliedPlan = seededStarterState?.plan || result.plan;
        const nextPlannerVisualMode = seededStarterState?.planner3DVisualMode || plannerVisualMode;
        const nextFixedPreviewPreset = PREVIEW_ORBIT_PRESETS.find((preset) => preset.id === resolveDefaultFixedPresetId(nextPlannerVisualMode)) || DEFAULT_FIXED_PRESET;

        setWalls(appliedPlan.walls);
        setDoors(appliedPlan.doors || []);
        setWindows(appliedPlan.windows || []);
        setRoomMeta(appliedPlan.roomMeta);
        setElementSemantics(appliedPlan.elementSemantics || {});
        setPlannerCameras(appliedPlan.cameras || []);
        setActionHistory([
            ...(appliedPlan.walls || []).map((item) => ({ action: "add", kind: "wall", item })),
            ...(appliedPlan.doors || []).map((item) => ({ action: "add", kind: "door", item })),
            ...(appliedPlan.windows || []).map((item) => ({ action: "add", kind: "window", item })),
            ...(appliedPlan.plannerSymbols || []).map((item) => ({ action: "add", kind: "symbol", item }))
        ]);
        setUndoneItems([]);
        setSelectedItem(null);
        setSelectedLengthFeet(String(DEFAULT_LENGTH_FEET));
        setPendingPoint(null);
        setPendingOpeningPlacement(null);
        setFloatingEditorPosition(null);
        setPointerPoint(null);
        setHoveredItem(null);
        setIsEditMode(false);
        setMode("wall");
        setPlannerVisualMode(nextPlannerVisualMode);
        setActivePreviewCameraId(null);
        setPreviewNavigationMode("fixed");
        setFixedPreviewPresetId(nextFixedPreviewPreset.id);
        setPreviewOrbit(nextFixedPreviewPreset.orbit);
        setPreviewOrbitTarget(nextFixedPreviewPreset.orbit);
        setManualPlacementOverrides({});
        setAdditionalPlacementFixtures([]);
        setSelectedPlacementFixtureId(null);
        setLockedPlacementFixtureIds(new Set());
        setIsPlacementEditorOpen(false);
        setPlacementPrompt("");
        setPlacementPromptFeedback("");
        setPlannerLayoutFeedback(seededStarterState?.feedback || "");
        nextIdRef.current = getNextSegmentId(appliedPlan);
        nextCameraIdRef.current = getNextCameraId(appliedPlan.cameras || []);
        nextPlacementFixtureIdRef.current = 1;
        setSelectedRoomStarterPresetId(matchedStarterPreset?.id || "");
        setRoomPresetFeedback(
            language === "en"
            ? `${matchedStarterPreset ? `${matchedStarterPreset.labelEn} ready. ` : ""}Room generated: ${result.dimensions.widthFeet} x ${result.dimensions.depthFeet}${result.dimensions.heightFeet ? ` x ${result.dimensions.heightFeet}` : ""} ft at ${planScale.pixelsPerFoot}px/ft.${seededStarterState?.feedback ? ` ${seededStarterState.feedback}` : ""}`
            : `${matchedStarterPreset ? `${matchedStarterPreset.labelFr} prêt. ` : ""}Pièce générée : ${result.dimensions.widthFeet} x ${result.dimensions.depthFeet}${result.dimensions.heightFeet ? ` x ${result.dimensions.heightFeet}` : ""} pi à ${planScale.pixelsPerFoot}px/pi.${seededStarterState?.feedback ? ` ${seededStarterState.feedback}` : ""}`
        );
    }

    function handleRoomStarterPresetClick(preset) {
        if (!preset) {
            return;
        }

        setRoomDimensionInput(preset.dimensions);
        applyRoomPreset(preset.dimensions, preset);
    }

    /* AI Plan generator: convert a free-text prompt into a full plan
       (walls + doors + windows + electrical/plumbing symbols) and apply it
       in place of the current planner state. Rectangles in feet from the
       backend are converted to pixel-space wall segments here. Adjacent
       rooms naturally produce coincident wall segments which the room-
       detection logic treats as interior partitions. */
    function buildPlanFromAiResponse(aiPlan) {
        if (!aiPlan || !Array.isArray(aiPlan.rooms) || aiPlan.rooms.length === 0) return null;
        const pxPerFt = planScale.pixelsPerFoot || 20;
        const minX = Math.min(...aiPlan.rooms.map((r) => r.x));
        const minY = Math.min(...aiPlan.rooms.map((r) => r.y));
        const maxX = Math.max(...aiPlan.rooms.map((r) => r.x + r.w));
        const maxY = Math.max(...aiPlan.rooms.map((r) => r.y + r.d));
        const planWidthFt = maxX - minX;
        const planDepthFt = maxY - minY;
        const marginPx = 80;
        const canvasWidth = Math.max(800, Math.ceil(planWidthFt * pxPerFt + marginPx * 2));
        const canvasHeight = Math.max(600, Math.ceil(planDepthFt * pxPerFt + marginPx * 2));
        const offsetX = Math.round((canvasWidth - planWidthFt * pxPerFt) / 2 - minX * pxPerFt);
        const offsetY = Math.round((canvasHeight - planDepthFt * pxPerFt) / 2 - minY * pxPerFt);
        const toPx = (xFt, yFt) => ({
            x: Math.round(offsetX + xFt * pxPerFt),
            y: Math.round(offsetY + yFt * pxPerFt)
        });

        let nextId = 1;
        const wallsOut = [];
        const wallRefsByRoom = []; // [{north, south, east, west} -> {wallId, from, to, axis}]

        aiPlan.rooms.forEach((room) => {
            const nw = toPx(room.x, room.y);
            const ne = toPx(room.x + room.w, room.y);
            const sw = toPx(room.x, room.y + room.d);
            const se = toPx(room.x + room.w, room.y + room.d);
            const refs = {};
            const pushWall = (key, a, b, lengthFt, axis) => {
                const wall = { id: nextId++, type: "wall", x1: a.x, y1: a.y, x2: b.x, y2: b.y, lengthFeet: Math.round(lengthFt * 10) / 10 };
                wallsOut.push(wall);
                refs[key] = { wallId: wall.id, from: a, to: b, axis, roomCornerNW: nw };
            };
            pushWall("north", nw, ne, room.w, "x");
            pushWall("east", ne, se, room.d, "y");
            pushWall("south", sw, se, room.w, "x"); // sw → se so offset increases with x
            pushWall("west", nw, sw, room.d, "y");
            wallRefsByRoom.push(refs);
        });

        function placeOpening(opening, isWindow) {
            const ref = wallRefsByRoom[opening.roomIndex]?.[opening.wall];
            if (!ref) return null;
            const offFt = Math.max(0.1, Math.min(opening.offsetFt, (ref.axis === "x" ? opening.offsetFt : opening.offsetFt)));
            const widthFt = Math.max(1.4, Math.min(opening.widthFt, 8));
            // start point = ref.from + offsetFt along axis (use NW corner reference)
            let start;
            let end;
            if (ref.axis === "x") {
                // walls run along X (north or south). offset is from west end of room.
                const startX = ref.roomCornerNW.x + offFt * pxPerFt;
                const endX = startX + widthFt * pxPerFt;
                const yFixed = ref.from.y;
                start = { x: Math.round(startX), y: yFixed };
                end = { x: Math.round(endX), y: yFixed };
            } else {
                // walls run along Y (east or west). offset is from north end of room.
                const startY = ref.roomCornerNW.y + offFt * pxPerFt;
                const endY = startY + widthFt * pxPerFt;
                const xFixed = ref.from.x;
                start = { x: xFixed, y: Math.round(startY) };
                end = { x: xFixed, y: Math.round(endY) };
            }
            const lengthFt = widthFt;
            const item = {
                id: nextId++,
                type: isWindow ? "window" : "door",
                x1: start.x, y1: start.y, x2: end.x, y2: end.y,
                lengthFeet: Math.round(lengthFt * 10) / 10
            };
            if (!isWindow) {
                item.hingeSide = "start";
                item.swingDirection = "inward";
            }
            return item;
        }

        const doorsOut = (aiPlan.doors || [])
            .map((d) => placeOpening(d, false))
            .filter(Boolean);
        const windowsOut = (aiPlan.windows || [])
            .map((w) => placeOpening(w, true))
            .filter(Boolean);

        const symbolsOut = (aiPlan.symbols || []).map((s) => {
            const pt = toPx(s.x, s.y);
            return {
                id: nextId++,
                kind: s.kind,
                x: pt.x,
                y: pt.y,
                rotation: 0
            };
        });

        const heightFt = Number(aiPlan.ceilingHeightFt) || 8;

        return {
            scale: { pixelsPerFoot: pxPerFt, gridSizePixels: planScale.gridSizePixels || 10 },
            walls: wallsOut,
            doors: doorsOut,
            windows: windowsOut,
            symbols: symbolsOut,
            roomMeta: {
                widthFeet: Math.round(planWidthFt * 10) / 10,
                depthFeet: Math.round(planDepthFt * 10) / 10,
                heightFeet: heightFt
            },
            nextId
        };
    }

    // Detect a "furnish-this-room" intent in the user's prompt:
    //   "fais-moi une cuisine dans la pièce 3"
    //   "make a bathroom in room 2"
    //   "amenage la chambre dans la pièce 1"
    // Returns { displayNumber, categoryKey } when matched, else null.
    function parseAutoFurnishIntent(rawPrompt) {
        if (!rawPrompt) return null;
        const text = rawPrompt.toLowerCase();
        const categoryPatterns = [
            { key: "kitchenette", re: /(cuisinette|kitchenette)/ },
            { key: "kitchen",     re: /(cuisine|kitchen)/ },
            { key: "bathroom",    re: /(salle\s*de\s*bain|salle\s*d['e]?\s*eau|bathroom|powder\s*room)/ },
            { key: "bedroom",     re: /(chambre|bedroom)/ },
            { key: "living",      re: /(salon|living\s*room|family\s*room|salle\s*de\s*sejour|salle\s*de\s*séjour)/ },
            { key: "laundry",     re: /(buanderie|laundry)/ },
            { key: "mudroom",     re: /(vestibule|mudroom|entr[ée]e)/ }
        ];
        const categoryHit = categoryPatterns.find((entry) => entry.re.test(text));
        if (!categoryHit) return null;

        // Room number after "pièce", "piece", "salle", or "room".
        const roomMatch = text.match(/(?:pi[èe]ce|salle|room)\s*(?:n[ouº°.]*\s*)?(\d{1,3})/);
        const verbHit = /(fais|fait|fais-?moi|am[ée]nage|am[ée]nag[eé]r|cr[ée]e|cr[ée]er|mets|installe|place|put|build|make|design|furnish)/.test(text);
        if (!verbHit) return null;

        const detectedRooms = listRoomsWithDisplayNumbers();
        if (detectedRooms.length === 0) return null;

        let displayNumber;
        if (roomMatch) {
            displayNumber = Number(roomMatch[1]);
        } else if (detectedRooms.length === 1) {
            displayNumber = Number(detectedRooms[0].displayNumber);
        } else {
            return null; // ambiguous — fall back to AI plan generator
        }

        if (!detectedRooms.some((r) => Number(r.displayNumber) === displayNumber)) {
            return null;
        }
        return { displayNumber, categoryKey: categoryHit.key };
    }

    async function generateAndApplyAiPlan() {
        const promptText = aiPlanPrompt.trim();
        if (!promptText) {
            setAiPlanError(language === "en" ? "Type a description first." : "Décris d'abord ce que tu veux.");
            return;
        }

        // Short-circuit: if the user asked to furnish a specific room, run the
        // local auto-layout pipeline instead of regenerating the whole plan.
        const furnishIntent = parseAutoFurnishIntent(promptText);
        if (furnishIntent) {
            setAiPlanError("");
            setAiPlanSummary(language === "en"
                ? `Auto-furnishing room ${furnishIntent.displayNumber}…`
                : `Aménagement automatique de la pièce ${furnishIntent.displayNumber}…`);
            applyAutoLayoutForRoom(furnishIntent.displayNumber, furnishIntent.categoryKey);
            setAiPlanPrompt("");
            return;
        }

        if (typeof requestAiJson !== "function") {
            setAiPlanError(language === "en"
                ? "AI service is not available in this build."
                : "Le service IA n'est pas disponible dans cette version.");
            return;
        }

        setAiPlanBusy(true);
        setAiPlanError("");
        setAiPlanSummary("");
        try {
            const { result } = await requestAiJson(
                "/api/ai/generate-plan",
                { prompt: promptText, language },
                language === "en"
                    ? "The plan generator timed out — try a shorter description."
                    : "Le générateur de plan a pris trop de temps — essaie une description plus courte."
            );
            const aiPlan = result?.plan;
            if (!aiPlan) {
                throw new Error(language === "en" ? "Empty AI plan." : "Plan IA vide.");
            }
            const built = buildPlanFromAiResponse(aiPlan);
            if (!built) {
                throw new Error(language === "en" ? "Could not build a valid plan." : "Impossible de construire un plan valide.");
            }

            // Apply to state
            setWalls(built.walls);
            setDoors(built.doors);
            setWindows(built.windows);
            setPlannerSymbols(built.symbols);
            setRoomMeta(built.roomMeta);
            setElementSemantics({});
            setPlannerCameras([]);
            setActionHistory([
                ...built.walls.map((item) => ({ action: "add", kind: "wall", item })),
                ...built.doors.map((item) => ({ action: "add", kind: "door", item })),
                ...built.windows.map((item) => ({ action: "add", kind: "window", item })),
                ...(built.symbols || []).map((item) => ({ action: "add", kind: "symbol", item }))
            ]);
            setUndoneItems([]);
            setSelectedItem(null);
            setPendingPoint(null);
            setPendingOpeningPlacement(null);
            setFloatingEditorPosition(null);
            setMode("wall");
            setIsEditMode(false);
            nextIdRef.current = built.nextId + 1;

            setAiPlanSummary(aiPlan.summary || "");
            setIsAiPlanOpen(false);
        } catch (error) {
            console.warn("AI plan generation failed:", error);
            setAiPlanError(
                error?.message
                || (language === "en" ? "Could not generate the plan. Try again." : "Impossible de générer le plan. Réessaie.")
            );
        } finally {
            setAiPlanBusy(false);
        }
    }

    // Closes a near-complete drawn outline by adding one wall between the two
    // dangling endpoints, so the user's traced room becomes a usable 3D volume
    // without forcing them to re-trace anything. Mirrors the addItem flow so the
    // new segment is undoable.
    function closeDrawnRoomShell() {
        const closure = describeWallLoopClosure(walls);
        if (closure.closed || !closure.gap) {
            return;
        }

        const { from, to } = closure.gap;
        const lengthFeet = Math.round((Math.hypot(to.x - from.x, to.y - from.y) / planScale.pixelsPerFoot) * 10) / 10;
        if (!Number.isFinite(lengthFeet) || lengthFeet <= 0) {
            return;
        }

        addItem("wall", from.x, from.y, to.x, to.y, lengthFeet);
        setSelectedItem(null);
        setPendingPoint(null);
        setPendingOpeningPlacement(null);
        setFloatingEditorPosition(null);
        setPointerPoint(null);
        setHoveredItem(null);
        chainStartPointRef.current = null;
    }

    /* Event-based undo/redo. Each entry in `actionHistory` is
       { action: "add"|"remove", kind: "wall"|"door"|"window"|"symbol", item }.
       Undo applies the inverse of the latest event so a deleted door is
       restored, a placed symbol is removed, etc. — independent of which
       element type the user touched last. */
    function applyHistoryEvent(event, { invert }) {
        if (!event || !event.kind || !event.item) return;
        const treatAsAdd = (event.action === "add") !== invert; // XOR
        const item = event.item;

        // Batched fixtures (e.g. AI auto-layout for a single room).
        if (event.kind === "fixtures") {
            const fixtureList = Array.isArray(item.fixtures) ? item.fixtures : [];
            if (fixtureList.length === 0) return;
            if (treatAsAdd) {
                setAdditionalPlacementFixtures((current) => {
                    const seen = new Set(current.map((f) => f.id));
                    return [...current, ...fixtureList.filter((f) => !seen.has(f.id))];
                });
            } else {
                const removeIds = new Set(fixtureList.map((f) => f.id));
                setAdditionalPlacementFixtures((current) => current.filter((f) => !removeIds.has(f.id)));
                setSelectedPlacementFixtureId((current) => (current && removeIds.has(current) ? null : current));
            }
            return;
        }

        const setterByKind = {
            wall: setWalls,
            door: setDoors,
            window: setWindows,
            symbol: setPlannerSymbols
        };
        const setter = setterByKind[event.kind];
        if (!setter) return;
        if (treatAsAdd) {
            setter((current) => (current.some((entry) => entry.id === item.id) ? current : [...current, item]));
        } else {
            setter((current) => current.filter((entry) => entry.id !== item.id));
            setSelectedItem((current) => (current && current.item?.id === item.id ? null : current));
            setHoveredItem((current) => (current && current.item?.id === item.id ? null : current));
        }
    }

    function handleUndo() {
        if (actionHistory.length === 0) {
            return;
        }

        const lastEvent = actionHistory[actionHistory.length - 1];
        setActionHistory((current) => current.slice(0, -1));
        applyHistoryEvent(lastEvent, { invert: true });
        setUndoneItems((current) => [...current, lastEvent]);
        setPendingPoint(null);
        setPendingOpeningPlacement(null);
    }

    function handleRedo() {
        if (undoneItems.length === 0) {
            return;
        }

        const restoredEvent = undoneItems[undoneItems.length - 1];
        setUndoneItems((current) => current.slice(0, -1));
        applyHistoryEvent(restoredEvent, { invert: false });
        setActionHistory((current) => [...current, restoredEvent]);
        setPendingPoint(null);
        setPendingOpeningPlacement(null);
    }

    function openFloatingEditor(event) {
        const stageRect = canvasStageRef.current.getBoundingClientRect();
        const left = Math.min(stageRect.width - 170, Math.max(10, event.clientX - stageRect.left + 12));
        const top = Math.min(stageRect.height - 80, Math.max(10, event.clientY - stageRect.top + 12));

        setFloatingEditorPosition({ left, top });
    }

    function handleCanvasPointerDown(event) {
        if (viewMode === "3d" || event.button !== 0) {
            return;
        }

        const rawPoint = getCanvasCoordinates(event);
        const rawWorldPoint = getRawCanvasCoordinates(event);

        // Catalog fixtures (windows-as-objects + stairs) sit "above" walls
        // in z-order, so check them first when the user clicks. Allow drag
        // even outside edit mode so the user can move freshly-added items.
        const fixtureHit = findPlacementFixtureAtRawPoint(rawWorldPoint);

        if (fixtureHit) {
            const ppf = fixtureHit.pixelsPerFoot || SCALE;
            // Capture how far the click landed *from* the fixture's center
            // (in feet). We re-apply this offset on every move so the
            // fixture follows the cursor relative to the grab point instead
            // of teleporting its center to the cursor.
            const cursorXFeet = (rawWorldPoint.x - fixtureHit.bboxCenterX) / ppf;
            const cursorZFeet = (rawWorldPoint.y - fixtureHit.bboxCenterY) / ppf;
            const grabOffsetX = cursorXFeet - Number(fixtureHit.fixture.center.x);
            const grabOffsetZ = cursorZFeet - Number(fixtureHit.fixture.center.z);

            placementDragRef.current = {
                pointerId: event.pointerId,
                fixtureId: fixtureHit.fixture.id,
                bboxCenterX: fixtureHit.bboxCenterX,
                bboxCenterY: fixtureHit.bboxCenterY,
                pixelsPerFoot: ppf,
                grabOffsetX,
                grabOffsetZ,
                startedDragging: false
            };
            event.currentTarget.setPointerCapture(event.pointerId);
            setSelectedPlacementFixtureId(fixtureHit.fixture.id);
            setIsPlacementEditorOpen(true);
            setSelectedItem(null);
            event.preventDefault();
            return;
        }

        if (!isEditMode) {
            return;
        }

        // Symbols sit on top of walls in z-order: test them first so the user
        // can grab and drag a placed symbol without accidentally selecting a
        // wall underneath. Use the fan-out-aware picker so the click matches
        // the badge actually drawn under the cursor (clustered symbols are
        // spread on a ring, so their visual centre ≠ raw sym.x/sym.y) and
        // respects the active trade filter.
        const symbolHit = pickSymbolHit(plannerSymbols, rawPoint, plannerCanvasViewport, symbolTradeFilter);
        if (symbolHit) {
            symbolDragRef.current = {
                pointerId: event.pointerId,
                symbolId: symbolHit.id,
                grabOffsetX: rawPoint.x - symbolHit.x,
                grabOffsetY: rawPoint.y - symbolHit.y,
                startedDragging: false
            };
            try { event.currentTarget.setPointerCapture(event.pointerId); } catch (e) { /* ignore */ }
            setSelectedItem({ type: "symbol", item: symbolHit });
            // Clear any previously selected placement fixture (stair, catalog
            // window, etc.) so the Delete key / Supprimer button targets this
            // symbol rather than the lingering fixture.
            setSelectedPlacementFixtureId(null);
            setIsPlacementEditorOpen(false);
            setPendingPoint(null);
            setPendingOpeningPlacement(null);
            setFloatingEditorPosition(null);
            setHoveredOpeningPlacement(null);
            event.preventDefault();
            return;
        }

        const point = findNearestAnchorPoint(rawPoint);
        const hitItem = findSegmentAtPoint(point);

        if (hitItem && isOpeningMode(hitItem.type)) {
            const hostWall = findNearestWallPlacement(
                { x: hitItem.item.x1, y: hitItem.item.y1 },
                walls,
                Math.max(HIT_TOLERANCE, planScale.gridSizePixels)
            );

            if (hostWall) {
                openingDragRef.current = {
                    pointerId: event.pointerId,
                    type: hitItem.type,
                    itemId: hitItem.item.id,
                    hostWall: hostWall.wall,
                    startedDragging: false
                };
                event.currentTarget.setPointerCapture(event.pointerId);
                setSelectedItem(hitItem);
                setSelectedPlacementFixtureId(null);
                setIsPlacementEditorOpen(false);
                setSelectedLengthFeet(String(hitItem.item.lengthFeet));
                event.preventDefault();
            }
        }
    }

    function handleCanvasPointerMove(event) {
        if (placementDragRef.current) {
            const dragRef = placementDragRef.current;
            dragRef.startedDragging = true;
            const rawPoint = getRawCanvasCoordinates(event);
            const ppf = dragRef.pixelsPerFoot || SCALE;
            // Cursor position in feet, then subtract the grab offset captured
            // at pointer-down so the fixture stays "stuck" to the same spot
            // under the cursor. Hold Shift for a fine 1/8" grid snap.
            const cursorXFeet = (rawPoint.x - dragRef.bboxCenterX) / ppf;
            const cursorZFeet = (rawPoint.y - dragRef.bboxCenterY) / ppf;
            let newX = cursorXFeet - (dragRef.grabOffsetX || 0);
            let newZ = cursorZFeet - (dragRef.grabOffsetZ || 0);
            if (event.shiftKey) {
                const snap = 1 / 12; // 1 inch
                newX = Math.round(newX / snap) * snap;
                newZ = Math.round(newZ / snap) * snap;
            }
            newX = Number(newX.toFixed(3));
            newZ = Number(newZ.toFixed(3));
            setManualPlacementOverrides((current) => {
                const currentOverride = current[dragRef.fixtureId] || {};
                return {
                    ...current,
                    [dragRef.fixtureId]: { ...currentOverride, x: newX, z: newZ }
                };
            });
            return;
        }

        if (symbolDragRef.current) {
            const dragRef = symbolDragRef.current;
            dragRef.startedDragging = true;
            const rawPoint = getCanvasCoordinates(event);
            const newX = rawPoint.x - (dragRef.grabOffsetX || 0);
            const newY = rawPoint.y - (dragRef.grabOffsetY || 0);
            setPlannerSymbols((current) => current.map((sym) => (
                sym.id === dragRef.symbolId ? { ...sym, x: newX, y: newY } : sym
            )));
            setSelectedItem((current) => (
                current && current.type === "symbol" && current.item?.id === dragRef.symbolId
                    ? { ...current, item: { ...current.item, x: newX, y: newY } }
                    : current
            ));
            return;
        }

        if (!openingDragRef.current) {
            return;
        }

        openingDragRef.current.startedDragging = true;
        const rawPoint = getRawCanvasCoordinates(event);
        const dragRef = openingDragRef.current;
        const collection = getCollectionByType(dragRef.type);
        const opening = collection.find((item) => item.id === dragRef.itemId);

        if (!opening) {
            return;
        }

        const repositioned = repositionOpeningAlongWall({
            opening,
            wall: dragRef.hostWall,
            dragPoint: rawPoint,
            pixelsPerFoot: planScale.pixelsPerFoot
        });

        if (!repositioned) {
            return;
        }

        const updatedItem = { ...opening, ...repositioned };

        setCollectionByType(dragRef.type, (current) => current.map((item) => (
            item.id === updatedItem.id ? updatedItem : item
        )));
        setSelectedItem((current) => current ? { ...current, item: updatedItem } : current);
    }

    function handleCanvasPointerUp(event) {
        if (placementDragRef.current) {
            const dragRef = placementDragRef.current;

            if (dragRef.startedDragging) {
                const rawPoint = getRawCanvasCoordinates(event);
                const ppf = dragRef.pixelsPerFoot || SCALE;
                const cursorXFeet = (rawPoint.x - dragRef.bboxCenterX) / ppf;
                const cursorZFeet = (rawPoint.y - dragRef.bboxCenterY) / ppf;
                let newX = cursorXFeet - (dragRef.grabOffsetX || 0);
                let newZ = cursorZFeet - (dragRef.grabOffsetZ || 0);
                if (event.shiftKey) {
                    const snap = 1 / 12;
                    newX = Math.round(newX / snap) * snap;
                    newZ = Math.round(newZ / snap) * snap;
                }
                newX = Number(newX.toFixed(3));
                newZ = Number(newZ.toFixed(3));
                setManualPlacementOverrides((current) => {
                    const currentOverride = current[dragRef.fixtureId] || {};
                    return {
                        ...current,
                        [dragRef.fixtureId]: { ...currentOverride, x: newX, z: newZ }
                    };
                });
            }

            try { event.currentTarget.releasePointerCapture(dragRef.pointerId); } catch (e) { /* ignore */ }
            const startedDragging = dragRef.startedDragging;
            requestAnimationFrame(() => { placementDragRef.current = null; });

            if (startedDragging) {
                event.preventDefault();
            }

            return;
        }

        if (symbolDragRef.current) {
            const dragRef = symbolDragRef.current;
            if (dragRef.startedDragging) {
                // Sync actionHistory so undo restores the symbol to its
                // post-drag position (matches the wall/opening drag pattern).
                const finalSymbol = plannerSymbols.find((sym) => sym.id === dragRef.symbolId);
                if (finalSymbol) {
                    setActionHistory((current) => current.map((entry) => (
                        entry.kind === "symbol" && entry.item?.id === finalSymbol.id
                            ? { ...entry, item: finalSymbol }
                            : entry
                    )));
                }
            }
            try { event.currentTarget.releasePointerCapture(dragRef.pointerId); } catch (e) { /* ignore */ }
            const startedDragging = dragRef.startedDragging;
            requestAnimationFrame(() => { symbolDragRef.current = null; });
            if (startedDragging) {
                event.preventDefault();
            }
            return;
        }

        const dragRef = openingDragRef.current;

        if (!dragRef) {
            return;
        }

        if (dragRef.startedDragging) {
            const collection = getCollectionByType(dragRef.type);
            const finalItem = collection.find((item) => item.id === dragRef.itemId);

            if (finalItem) {
                setActionHistory((current) => current.map((entry) => (
                    entry.kind === dragRef.type && entry.item?.id === finalItem.id
                        ? { ...entry, item: finalItem }
                        : entry
                )));
            }
        }

        event.currentTarget.releasePointerCapture(dragRef.pointerId);
        requestAnimationFrame(() => { openingDragRef.current = null; });
    }

    function handleCanvasClick(event) {
        if (viewMode === "3d") {
            return;
        }

        if (openingDragRef.current?.startedDragging) {
            return;
        }

        // Swallow the click that ends a placement-fixture drag so we don't
        // accidentally start drawing a wall on the same gesture.
        if (placementDragRef.current?.startedDragging) {
            return;
        }

        // Same swallow for symbol drag: a dragged symbol shouldn't also be
        // re-selected/placed on pointer-up.
        if (symbolDragRef.current?.startedDragging) {
            return;
        }

        const rawWorldPoint = getRawCanvasCoordinates(event);
        const fixtureHit = findPlacementFixtureAtRawPoint(rawWorldPoint);

        if (fixtureHit) {
            setSelectedPlacementFixtureId(fixtureHit.fixture.id);
            setIsPlacementEditorOpen(true);
            setSelectedItem(null);
            setPendingPoint(null);
            setPendingOpeningPlacement(null);
            setFloatingEditorPosition(null);
            setHoveredOpeningPlacement(null);
            return;
        }

        const rawPoint = getCanvasCoordinates(event);
        const point = findNearestAnchorPoint(rawPoint);

        if (isEditMode) {
            // Symbols sit on top of walls in z-order, so test them first.
            // Fan-out-aware picker keeps selection in sync with the visible
            // badge after collision spreading and respects the trade filter.
            const symbolHit = pickSymbolHit(plannerSymbols, rawPoint, plannerCanvasViewport, symbolTradeFilter);
            if (symbolHit) {
                setSelectedItem({ type: "symbol", item: symbolHit });
                setSelectedPlacementFixtureId(null);
                setIsPlacementEditorOpen(false);
                setPendingPoint(null);
                setPendingOpeningPlacement(null);
                setFloatingEditorPosition(null);
                setHoveredOpeningPlacement(null);
                return;
            }
            const hitItem = findSegmentAtPoint(point);

            if (hitItem) {
                setSelectedItem(hitItem);
                setSelectedPlacementFixtureId(null);
                setIsPlacementEditorOpen(false);
                setSelectedLengthFeet(String(hitItem.item.lengthFeet));
            } else {
                setSelectedItem(null);
            }

            setPendingPoint(null);
            setPendingOpeningPlacement(null);
            setFloatingEditorPosition(null);
            setHoveredOpeningPlacement(null);
            return;
        }

        if (mode === "symbol" && activeSymbolKind) {
            // Drop a single MEP symbol at the click point. No pending state —
            // each click places one symbol so users can rapidly seed a room
            // with outlets/lights. Recorded in actionHistory so Annuler /
            // Refaire treat symbol placement like any other element.
            const def = getSymbolDef(activeSymbolKind);
            if (def) {
                // String id so normalizePlanState's plannerSymbols filter
                // (which requires `typeof id === "string"`) keeps the
                // symbol on save/reload. Numeric ids used to be silently
                // dropped during the normalize step — see the May 2026
                // "plannerSymbols=0 on autosave" regression.
                const id = `sym-${nextIdRef.current}`;
                nextIdRef.current += 1;
                const placedSymbol = { id, kind: activeSymbolKind, x: rawPoint.x, y: rawPoint.y };
                setPlannerSymbols((current) => [...current, placedSymbol]);
                setActionHistory((current) => [...current, { action: "add", kind: "symbol", item: placedSymbol }]);
                setUndoneItems([]);
            }
            setPendingPoint(null);
            setHoveredOpeningPlacement(null);
            return;
        }

        if (mode === "camera") {
            if (!pendingPoint) {
                setSelectedItem(null);
                setPendingPoint(point);
                setFloatingEditorPosition(null);
                return;
            }

            addCamera(pendingPoint, point);
            setPendingPoint(null);
            setPendingOpeningPlacement(null);
            setPointerPoint(null);
            setHoveredOpeningPlacement(null);
            return;
        }

        if (isOpeningMode(mode)) {
            if (!pendingPoint) {
                const wallPlacement = hoveredOpeningPlacement || findNearestWallPlacement(rawPoint, walls, openingWallSnapTolerance);

                if (!wallPlacement) {
                    setSelectedItem(null);
                    setFloatingEditorPosition(null);
                    setHoveredOpeningPlacement(null);
                    return;
                }

                setSelectedItem(null);
                setPendingPoint(wallPlacement.anchorPoint);
                setPendingOpeningPlacement({
                    wallId: wallPlacement.wall.id,
                    anchorRatio: wallPlacement.anchorRatio
                });
                setHoveredOpeningPlacement(null);
                openFloatingEditor(event);
                return;
            }

            if (!pendingOpeningPlacement || !pendingOpeningWall) {
                cancelPendingElement();
                return;
            }

            const normalizedLength = parseLengthInput(draftLengthFeet);
            const constrainedSegment = resolveWallConstrainedOpeningSegment({
                wall: pendingOpeningWall,
                anchorRatio: pendingOpeningPlacement.anchorRatio,
                targetPoint: rawPoint,
                lengthFeet: normalizedLength,
                pixelsPerFoot: planScale.pixelsPerFoot
            });

            if (!constrainedSegment) {
                cancelPendingElement();
                return;
            }

            addItem(
                mode,
                constrainedSegment.startPoint.x,
                constrainedSegment.startPoint.y,
                constrainedSegment.endPoint.x,
                constrainedSegment.endPoint.y,
                constrainedSegment.lengthFeet
            );
            setPendingPoint(null);
            setPendingOpeningPlacement(null);
            setFloatingEditorPosition(null);
            setDraftLengthFeet(String(DEFAULT_LENGTH_FEET));
            setPointerPoint(null);
            setHoveredOpeningPlacement(null);
            return;
        }

        if (!pendingPoint) {
            setSelectedItem(null);
            setPendingPoint(point);
            chainStartPointRef.current = point;
            openFloatingEditor(event);
            return;
        }

        // Apply orthogonal-axis lock to the click point unless the user holds
        // Shift, but always honour an explicit anchor snap (so clicking on the
        // chain-start vertex closes the loop cleanly).
        let resolvedPoint = point;
        const snappedToAnchor = point.x !== rawPoint.x || point.y !== rawPoint.y;
        if (mode === "wall" && !event.shiftKey && !snappedToAnchor) {
            resolvedPoint = snapToOrthogonalAxis(pendingPoint, point);
        }

        // Wall length: respect an explicit input, otherwise use the actual
        // cursor distance (computeScaledEndPoint handles 0 as "auto").
        const normalizedLength = mode === "wall"
            ? parseWallLengthInput(draftLengthFeet)
            : parseLengthInput(draftLengthFeet);
        const { x, y, lengthFeet } = computeScaledEndPoint(pendingPoint, resolvedPoint, normalizedLength, planScale.pixelsPerFoot);

        // Skip degenerate walls (cursor never moved off the start point).
        if (mode === "wall" && Math.hypot(x - pendingPoint.x, y - pendingPoint.y) < 1) {
            return;
        }

        addItem(mode, pendingPoint.x, pendingPoint.y, x, y, lengthFeet);

        const newEndPoint = { x, y };
        const chainStart = chainStartPointRef.current;
        const closesChain = mode === "wall"
            && chainStart
            && distanceBetweenPoints(newEndPoint, chainStart) <= ANCHOR_TOLERANCE;

        if (mode === "wall" && !closesChain) {
            // Continue the chain: pin the new endpoint as the next start and
            // reposition the floating editor near the new vertex so the user
            // can still type an explicit length for the next segment if they
            // want. Reset the input so the next click defaults to cursor
            // distance.
            setPendingPoint(newEndPoint);
            setPendingOpeningPlacement(null);
            setDraftLengthFeet("");
            setPointerPoint(null);
            setHoveredOpeningPlacement(null);
            openFloatingEditor(event);
            return;
        }

        chainStartPointRef.current = null;
        setPendingPoint(null);
        setPendingOpeningPlacement(null);
        setFloatingEditorPosition(null);
        setDraftLengthFeet(String(DEFAULT_LENGTH_FEET));
        setPointerPoint(null);
        setHoveredOpeningPlacement(null);
    }

    function handleCanvasMouseMove(event) {
        if (viewMode === "3d") {
            return;
        }

        const rawPoint = getCanvasCoordinates(event);
        const isOpeningModeActive = isOpeningMode(mode);
        let point = isOpeningModeActive && pendingPoint ? rawPoint : findNearestAnchorPoint(rawPoint);

        // Orthogonal-axis lock for wall drawing (Shift to draw at any angle).
        // Skip if the cursor already snapped to an existing endpoint so the
        // user can close the chain by dragging onto a corner.
        if (mode === "wall" && pendingPoint && !event.shiftKey) {
            const snappedToAnchor = point.x !== rawPoint.x || point.y !== rawPoint.y;
            if (!snappedToAnchor) {
                point = snapToOrthogonalAxis(pendingPoint, point);
            }
        }

        if (isOpeningModeActive && !pendingPoint) {
            setHoveredOpeningPlacement(findNearestWallPlacement(rawPoint, walls, openingWallSnapTolerance));
        } else {
            setHoveredOpeningPlacement(null);
        }

        if (pendingPoint) {
            setPointerPoint(point);
            return;
        }

        setHoveredItem(isEditMode ? findSegmentAtPoint(point) : null);
    }

    function handleCanvasMouseLeave() {
        if (viewMode === "3d") {
            return;
        }

        setPointerPoint(null);
        setHoveredOpeningPlacement(null);
        setHoveredItem(null);
    }

    function handleModeChange(nextMode) {
        handleViewModeChange("2d");
        setMode(nextMode);
        setHoveredOpeningPlacement(null);
        setIsEditMode(false);
    }

    function handleToggleEditMode() {
        handleViewModeChange("2d");
        setIsEditMode((current) => {
            const nextValue = !current;

            if (!nextValue) {
                setSelectedItem(null);
            }

            return nextValue;
        });
    }

    function handleLengthChange(event) {
        setDraftLengthFeet(event.target.value);
    }

    function handleRoomDimensionInputChange(event) {
        setRoomDimensionInput(event.target.value);
        setSelectedRoomStarterPresetId("");
        setRoomPresetFeedback(null);
    }

    function handleRoomDimensionInputKeyDown(event) {
        if (event.key === "Enter") {
            event.preventDefault();
            applyRoomPreset();
        }
    }

    function handleSelectedLengthChange(event) {
        setSelectedLengthFeet(event.target.value);
    }

    function applySelectedLengthUpdate() {
        if (!selectedItem) {
            return;
        }

        const nextLengthFeet = parseLengthInput(selectedLengthFeet);
        updateItemLength(selectedItem, nextLengthFeet);
    }

    function deleteSelectedItem() {
        if (!selectedItem) {
            return;
        }

        const itemId = selectedItem.item.id;
        const itemType = selectedItem.type;
        const removedItem = selectedItem.item;

        if (itemType === "symbol") {
            setPlannerSymbols((current) => current.filter((entry) => entry.id !== itemId));
        } else {
            setCollectionByType(itemType, (current) => current.filter((entry) => entry.id !== itemId));
        }

        /* Record the deletion as a history event so Annuler restores the
           element. Previously deletions just dropped the matching add event
           from history, which made the action irreversible. */
        setActionHistory((current) => [...current, { action: "remove", kind: itemType, item: removedItem }]);
        setUndoneItems([]);
        setHoveredItem(null);
        setSelectedItem(null);
    }

    deleteSelectedItemRef.current = deleteSelectedItem;

    function cancelPendingElement() {
        chainStartPointRef.current = null;
        setPendingPoint(null);
        setPendingOpeningPlacement(null);
        setFloatingEditorPosition(null);
        setDraftLengthFeet(String(DEFAULT_LENGTH_FEET));
        setPointerPoint(null);
        setHoveredOpeningPlacement(null);
    }

    function handleLengthInputFocus(event) {
        event.target.select();
    }

    function preventEditorEventPropagation(event) {
        event.stopPropagation();
    }

    const plannerPrimaryTools = [
        {
            key: "wall",
            kicker: "W",
            label: tx("Mur"),
            badge: "⬜",
            isActive: mode === "wall" && !isEditMode,
            onClick: () => handleModeChange("wall"),
            title: language === "en" ? "Wall — draw room perimeter (W)" : "Mur — tracer le périmètre (W)"
        },
        {
            key: "door",
            kicker: "D",
            label: tx("Porte"),
            badge: "🚪",
            isActive: mode === "door" && !isEditMode,
            onClick: () => handleModeChange("door"),
            title: language === "en" ? "Door — place on a wall (D)" : "Porte — placer sur un mur (D)"
        },
        {
            key: "window",
            kicker: "F",
            label: tx("Fenêtre"),
            badge: "◻",
            isActive: mode === "window" && !isEditMode,
            onClick: () => handleModeChange("window"),
            title: language === "en" ? "Window — place on a wall (F)" : "Fenêtre — placer sur un mur (F)"
        },
        {
            key: "camera",
            kicker: "C",
            label: tx("Caméra"),
            badge: "⊙",
            isActive: mode === "camera" && !isEditMode,
            onClick: () => handleModeChange("camera"),
            title: language === "en" ? "Camera — save a render viewpoint (C)" : "Caméra — enregistrer un angle de vue (C)"
        },
        {
            key: "symbol",
            kicker: "Y",
            label: tx("Symboles"),
            badge: "⏚",
            isActive: mode === "symbol" && !isEditMode,
            onClick: () => {
                handleModeChange("symbol");
                if (!activeSymbolKind) setActiveSymbolKind("outlet");
            },
            title: language === "en" ? "Symbols — outlets, switches, drains, lights (Y)" : "Symboles — prises, interrupteurs, drains, luminaires (Y)"
        },
        {
            key: "edit",
            kicker: "E",
            label: tx("Éditer"),
            badge: "✎",
            isActive: isEditMode,
            onClick: handleToggleEditMode,
            title: language === "en" ? "Edit — click a line to resize or retag it (E)" : "Éditer — cliquer une ligne pour la redimensionner (E)"
        }
    ];
    const plannerHistoryTools = [
        {
            key: "undo",
            kicker: "⌘Z",
            label: tx("Annuler"),
            badge: "↩",
            disabled: actionHistory.length === 0,
            onClick: handleUndo,
            title: language === "en" ? "Undo last action" : "Annuler la dernière action"
        },
        {
            key: "redo",
            kicker: "⌘⇧Z",
            label: tx("Refaire"),
            badge: "↪",
            disabled: undoneItems.length === 0,
            onClick: handleRedo,
            title: language === "en" ? "Redo last undone action" : "Rétablir la dernière action"
        }
    ];

    useEffect(() => {
        if (selectedItem) {
            setIsPlannerInspectorOpen(true);
        }
    }, [selectedItem]);

    const hasPlannerLegendMetrics = planInsights.quantities.backsplashLinearFeet > 0
        || planInsights.quantities.featureWallLinearFeet > 0
        || planInsights.quantities.wetZoneLinearFeet > 0;
    const shouldShowPlanIQCard = !isPlanBoardEmpty;
    const shouldShowLegendCard = walls.length > 0 || doors.length > 0 || windows.length > 0 || hasPlannerLegendMetrics;
    const shouldShowCameraCard = plannerCameras.length > 0 || mode === "camera";
    const shouldShowSelectionCard = Boolean(selectedItem) || isEditMode;
    const shouldShowExpandedQuickStart = isQuickStartOpen;

    const plannerInspectorPanels = (
        <>
            <div className="planner-inspector-card">
                <div className="planner-inspector-head">
                    <p className="panel-eyebrow">{tx("Méthode")}</p>
                    <strong>{tx("Parcours rapide")}</strong>
                </div>
                <p className="planner-inspector-note">{language === "en" ? `Scale: ${planScale.pixelsPerFoot} pixels = 1 foot. Each wall, door, or window keeps its own dimension.` : `Échelle : ${planScale.pixelsPerFoot} pixels = 1 pied. Chaque mur, porte ou fenêtre garde sa mesure individuelle.`}</p>
                <div className="planner-room-preset">
                    <label className="length-field" htmlFor="planner-room-dimensions">
                        <span>{language === "en" ? "Quick room dimensions" : "Dimensions rapides"}</span>
                        <input
                            id="planner-room-dimensions"
                            inputMode="text"
                            onChange={handleRoomDimensionInputChange}
                            onKeyDown={handleRoomDimensionInputKeyDown}
                            placeholder="5x8x8"
                            type="text"
                            value={roomDimensionInput}
                        />
                    </label>
                    <button className="planner-room-preset-button" onClick={() => applyRoomPreset()} type="button">
                        {language === "en" ? "Draw room" : "Tracer la pièce"}
                    </button>
                    <p className="planner-inspector-note planner-room-preset-note">
                        {language === "en"
                            ? `Format: width x depth x height. Example: 5x8x8. The first two values draw the shell at ${planScale.pixelsPerFoot}px/ft${parsedRoomDimensions?.heightFeet ? `, height captured: ${parsedRoomDimensions.heightFeet} ft.` : "."}`
                            : `Format : largeur x profondeur x hauteur. Exemple : 5x8x8. Les deux premières valeurs tracent le contour à ${planScale.pixelsPerFoot}px/pi${parsedRoomDimensions?.heightFeet ? `, hauteur lue : ${parsedRoomDimensions.heightFeet} pi.` : "."}`}
                    </p>
                    {shouldShowExpandedQuickStart ? (
                        <>
                            <div className="planner-room-preset-section">
                                <span className="planner-room-preset-section-label">{language === "en" ? "Rectangular starters" : "Starters rectangulaires"}</span>
                                <div className="planner-room-preset-grid" role="list" aria-label={language === "en" ? "Rectangular starter room presets" : "Presets rectangulaires de départ"}>
                                    {rectangularRoomStarterPresets.map((preset) => {
                                        const isActive = preset.id === activeRoomStarterPresetId;

                                        return (
                                            <button
                                                className={isActive ? "planner-room-preset-card is-active" : "planner-room-preset-card"}
                                                key={preset.id}
                                                onClick={() => handleRoomStarterPresetClick(preset)}
                                                type="button"
                                            >
                                                <span className="planner-room-preset-badge" aria-hidden="true">{preset.badge}</span>
                                                <strong>{language === "en" ? preset.labelEn : preset.labelFr}</strong>
                                                <span>{language === "en" ? preset.noteEn : preset.noteFr}</span>
                                            </button>
                                        );
                                    })}
                                </div>
                            </div>
                            <div className="planner-room-preset-section">
                                <span className="planner-room-preset-section-label">{language === "en" ? "Guided shapes" : "Formes guidées"}</span>
                                <div className="planner-room-preset-grid" role="list" aria-label={language === "en" ? "Guided shape room presets" : "Presets guidés de formes de pièce"}>
                                    {guidedRoomStarterPresets.map((preset) => {
                                        const isActive = preset.id === activeRoomStarterPresetId;

                                        return (
                                            <button
                                                className={isActive ? "planner-room-preset-card is-active" : "planner-room-preset-card"}
                                                key={preset.id}
                                                onClick={() => handleRoomStarterPresetClick(preset)}
                                                type="button"
                                            >
                                                <span className="planner-room-preset-badge" aria-hidden="true">{preset.badge}</span>
                                                <strong>{language === "en" ? preset.labelEn : preset.labelFr}</strong>
                                                <span>{language === "en" ? preset.noteEn : preset.noteFr}</span>
                                            </button>
                                        );
                                    })}
                                </div>
                            </div>
                            {roomPresetFeedback ? <p className="planner-room-preset-feedback">{roomPresetFeedback}</p> : null}
                        </>
                    ) : (
                        <p className="planner-inspector-note">{language === "en" ? "Open Quick start to reveal demo presets and guided room shapes." : "Ouvre Démarrage rapide pour afficher les démos et les formes guidées."}</p>
                    )}
                </div>
                <div className="editor-step-pills" aria-hidden="true">
                    {editorStepItems.map((item) => <span className="workflow-summary-pill" key={item}>{item}</span>)}
                </div>
            </div>

            <div className="planner-inspector-card">
                <div className="planner-inspector-head">
                    <p className="panel-eyebrow">{tx("Statut")}</p>
                    <strong>{tx(isEditMode ? "Ajuster le plan" : "Tracer la pièce")}</strong>
                </div>
                <p className="planner-inspector-note planner-inspector-note-strong">{statusText}</p>
            </div>

            <div className="planner-inspector-card planner-summary-card">
                <div className="planner-inspector-head">
                    <p className="panel-eyebrow">{tx("Résumé du plan")}</p>
                    <strong>{viewMode === "3d" ? tx("Lecture rapide 3D") : tx("Lecture rapide")}</strong>
                </div>
                <div className="planner-summary-grid" aria-label={tx("Résumé du plan")}>
                    {editorSummaryItems.map((item) => (
                        <div className="planner-board-chip" key={item.label}>
                            <span>{item.label}</span>
                            <strong>{item.value}</strong>
                        </div>
                    ))}
                </div>
            </div>

            {(() => {
                const bomFaces = getRoomFloorFaces(planSnapshot || {});
                const bomEntries = computeRoomNumbering(bomFaces.length, roomGroups);
                return (
                    <BomPanel
                        plan={planSnapshot}
                        faces={bomFaces}
                        roomEntries={bomEntries}
                        language={language}
                        onChangeRoomKind={(roomNumber, kindId) => {
                            setBomRoomKinds((prev) => ({ ...prev, [roomNumber]: kindId }));
                        }}
                        onToggleExcluded={(roomNumber, excluded) => {
                            setBomExcludedRooms((prev) => {
                                const next = { ...prev };
                                if (excluded) next[roomNumber] = true;
                                else delete next[roomNumber];
                                return next;
                            });
                        }}
                        onChangeRoomFloorFinish={(roomNumber, finishId) => {
                            setRoomFloorFinishes((prev) => {
                                const next = { ...prev };
                                if (!finishId || finishId === "auto") delete next[roomNumber];
                                else next[roomNumber] = finishId;
                                return next;
                            });
                        }}
                        onToggleBasementSlabRedo={(roomNumber, enabled) => {
                            setBasementSlabRedo((prev) => {
                                const next = { ...prev };
                                if (enabled) next[roomNumber] = true;
                                else delete next[roomNumber];
                                return next;
                            });
                        }}
                    />
                );
            })()}

            {plannerSceneLayout ? (
                <div className="planner-inspector-card planner-layout-advisor-card">
                    <div className="planner-inspector-head">
                        <p className="panel-eyebrow">{language === "en" ? "Layout intelligence" : "Layout intelligent"}</p>
                        <strong>{language === "en" ? "Smart object staging" : "Mise en scene objets"}</strong>
                    </div>
                    <p className="planner-inspector-note">{plannerLayoutRecommendations.summary}</p>
                    <div className="planner-insight-metrics">
                        <span>{({ bathroom: language === "en" ? "Bathroom mode" : "Mode salle de bain", bedroom: language === "en" ? "Bedroom mode" : "Mode chambre", "living-room": language === "en" ? "Living room mode" : "Mode salon", mudroom: language === "en" ? "Mudroom mode" : "Mode vestibule", kitchenette: language === "en" ? "Kitchenette mode" : "Mode cuisinette", laundry: language === "en" ? "Laundry mode" : "Mode buanderie" })[plannerRoomKind] || (language === "en" ? "Kitchen mode" : "Mode cuisine")}</span>
                        <span>{language === "en" ? `${plannerSceneLayout.fixtures.length} blocks in room` : `${plannerSceneLayout.fixtures.length} blocs dans la piece`}</span>
                        <span>{language === "en" ? `${plannerDetectedFixtureCount} detected anchors` : `${plannerDetectedFixtureCount} ancrages detectes`}</span>
                        <span>{language === "en" ? `${plannerLayoutRecommendations.materialTargets.length} material targets` : `${plannerLayoutRecommendations.materialTargets.length} cibles materiaux`}</span>
                    </div>
                    {plannerLayoutFeedback ? <p className="planner-layout-feedback">{plannerLayoutFeedback}</p> : null}
                    {plannerLayoutRecommendations.quickActions.length > 0 ? (
                        <div className="planner-layout-pack-grid" role="list" aria-label={language === "en" ? "Smart planner packs" : "Packs intelligents du planner"}>
                            {plannerLayoutRecommendations.quickActions.map((action) => (
                                <button
                                    className={action.recommended ? "planner-layout-pack-card is-recommended" : "planner-layout-pack-card"}
                                    key={action.id}
                                    onClick={() => applyPlannerLayoutPackAction(action.id)}
                                    type="button"
                                >
                                    <span className="planner-layout-pack-kicker">{action.recommended ? (language === "en" ? "Recommended" : "Recommande") : (language === "en" ? "Optional" : "Option")}</span>
                                    <strong>{action.label}</strong>
                                    <p>{action.note}</p>
                                    <small>{language === "en" ? `${action.fixtureCount} blocks` : `${action.fixtureCount} blocs`}</small>
                                </button>
                            ))}
                        </div>
                    ) : null}
                    {(() => {
                        const detectedRooms = listRoomsWithDisplayNumbers();
                        if (detectedRooms.length === 0) return null;
                        const categoryOptions = [
                            { key: "kitchen",     labelFr: "Cuisine",        labelEn: "Kitchen" },
                            { key: "bathroom",    labelFr: "Salle de bain",  labelEn: "Bathroom" },
                            { key: "bedroom",     labelFr: "Chambre",        labelEn: "Bedroom" },
                            { key: "living",      labelFr: "Salon",          labelEn: "Living room" },
                            { key: "laundry",     labelFr: "Buanderie",      labelEn: "Laundry" },
                            { key: "mudroom",     labelFr: "Vestibule",      labelEn: "Mudroom" },
                            { key: "kitchenette", labelFr: "Cuisinette",     labelEn: "Kitchenette" }
                        ];
                        const effectiveRoom = autoLayoutRoomNumber || String(detectedRooms[0].displayNumber);
                        return (
                            <div className="planner-auto-layout-panel" style={{
                                marginTop: 10,
                                padding: "10px 12px",
                                background: "rgba(15,23,42,0.55)",
                                borderRadius: 10,
                                border: "1px solid rgba(56,189,248,0.25)"
                            }}>
                                <p className="panel-eyebrow" style={{ margin: 0, marginBottom: 6 }}>
                                    {language === "en" ? "AI auto-layout per room" : "Aménagement IA par pièce"}
                                </p>
                                <p className="planner-inspector-note" style={{ margin: 0, marginBottom: 8 }}>
                                    {language === "en"
                                        ? "Pick a room and a type — the AI will place the right cabinets, appliances and fixtures inside it."
                                        : "Choisis une pièce et un type — l'IA y place automatiquement armoires, électros et accessoires."}
                                </p>
                                <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
                                    <select
                                        value={effectiveRoom}
                                        onChange={(e) => setAutoLayoutRoomNumber(e.target.value)}
                                        aria-label={language === "en" ? "Room number" : "Numéro de pièce"}
                                        style={{
                                            padding: "6px 10px",
                                            background: "rgba(2,6,23,0.7)",
                                            color: "#e2e8f0",
                                            border: "1px solid rgba(56,189,248,0.35)",
                                            borderRadius: 6,
                                            fontSize: 13
                                        }}
                                    >
                                        {detectedRooms.map((r) => (
                                            <option key={r.displayNumber} value={String(r.displayNumber)}>
                                                {language === "en" ? `Room ${r.displayNumber}` : `Pièce ${r.displayNumber}`}
                                            </option>
                                        ))}
                                    </select>
                                    <select
                                        value={autoLayoutCategory}
                                        onChange={(e) => setAutoLayoutCategory(e.target.value)}
                                        aria-label={language === "en" ? "Room type" : "Type de pièce"}
                                        style={{
                                            padding: "6px 10px",
                                            background: "rgba(2,6,23,0.7)",
                                            color: "#e2e8f0",
                                            border: "1px solid rgba(56,189,248,0.35)",
                                            borderRadius: 6,
                                            fontSize: 13
                                        }}
                                    >
                                        {categoryOptions.map((c) => (
                                            <option key={c.key} value={c.key}>
                                                {language === "en" ? c.labelEn : c.labelFr}
                                            </option>
                                        ))}
                                    </select>
                                    <button
                                        type="button"
                                        className="planner-surface-role-chip"
                                        onClick={() => applyAutoLayoutForRoom(Number(effectiveRoom), autoLayoutCategory)}
                                        style={{
                                            background: "linear-gradient(135deg, #0284c7, #0ea5e9)",
                                            color: "#f8fafc",
                                            border: "1px solid rgba(56,189,248,0.6)",
                                            fontWeight: 600
                                        }}
                                    >
                                        {language === "en" ? "Auto-furnish" : "Aménager"}
                                    </button>
                                </div>
                            </div>
                        );
                    })()}
                    <div className="planner-layout-inline-actions">
                        <button className="planner-surface-role-chip" disabled={additionalPlacementFixtures.length === 0} onClick={optimizePlannerObjectLayout} type="button">
                            {language === "en" ? "Optimize placement" : "Optimiser le placement"}
                        </button>
                        <button className="planner-surface-role-chip" disabled={additionalPlacementFixtures.length === 0} onClick={clearAdditionalPlacementObjects} type="button">
                            {language === "en" ? "Clear added blocks" : "Effacer les ajouts"}
                        </button>
                    </div>
                    {plannerLayoutRecommendations.materialTargets.length > 0 ? (
                        <div className="planner-layout-targets">
                            {plannerLayoutRecommendations.materialTargets.map((target) => (
                                <span className="planner-layout-target-chip" key={target.categoryName}>{target.label}</span>
                            ))}
                        </div>
                    ) : null}
                    {plannerLayoutRecommendations.nextSteps.length > 0 ? (
                        <div className="planner-warning-list">
                            {plannerLayoutRecommendations.nextSteps.map((step) => (
                                <p className="planner-warning-chip" key={step}>{step}</p>
                            ))}
                        </div>
                    ) : null}
                </div>
            ) : null}

            {false && viewMode === "3d" ? (
                <div className="planner-inspector-card planner-photo-guidance-card">
                    <div className="planner-inspector-head">
                        <p className="panel-eyebrow">{language === "en" ? "Reference image" : "Image de référence"}</p>
                        <strong>{language === "en" ? "Photo-guided volume" : "Volume photo-guidé"}</strong>
                    </div>
                    <div className="planner-photo-upload-block">
                        <label className="planner-photo-upload-field">
                            <span>{language === "en" ? "Import directly into the planner" : "Importer directement dans le planner"}</span>
                            <input accept="image/*" onChange={handlePlannerPhotoUpload} type="file" />
                        </label>
                        {plannerLocalPhotoGuidance?.imageUrl ? <button className="planner-surface-role-chip" onClick={clearPlannerPhotoGuidance} type="button">{language === "en" ? "Use workspace photo" : "Revenir à la photo du workspace"}</button> : null}
                    </div>
                    {plannerPhotoUploadError ? <p className="planner-photo-upload-error">{plannerPhotoUploadError}</p> : null}
                    {isPlannerPhotoLoading ? <p className="planner-inspector-note">{language === "en" ? "Preparing image..." : "Préparation de l'image..."}</p> : null}
                    {isPlannerPhotoAnalyzing ? <p className="planner-inspector-note">{language === "en" ? "Analyzing planner photo..." : "Analyse de la photo du planner..."}</p> : null}
                    {hasPhotoGuidance ? (
                        <>
                            <div className="planner-photo-guidance-actions">
                                <span className={isPhotoGuidanceEnabled ? "planner-photo-guidance-badge is-active" : "planner-photo-guidance-badge"}>{isPhotoGuidanceEnabled ? (language === "en" ? "Used to build the room" : "Utilisee pour batir la piece") : (language === "en" ? "Guide paused" : "Guide en pause")}</span>
                                <button className={isPhotoGuidanceEnabled ? "planner-surface-role-chip is-active" : "planner-surface-role-chip"} onClick={() => setIsPhotoGuidanceEnabled((current) => !current)} type="button">
                                    {isPhotoGuidanceEnabled ? (language === "en" ? "Disable guide" : "Couper le guide") : (language === "en" ? "Enable guide" : "Activer le guide")}
                                </button>
                            </div>
                            <div className="planner-photo-guidance-actions">
                                <span className={hasRealPhoto3D ? "planner-photo-guidance-badge is-active" : "planner-photo-guidance-badge"}>{hasRealPhoto3D ? (language === "en" ? "Real 3D ready" : "Vrai 3D prêt") : (language === "en" ? "No 3D reconstruction yet" : "Pas encore de reconstruction 3D")}</span>
                                <button className={viewer3DMode === "photo" ? "planner-surface-role-chip is-active" : "planner-surface-role-chip"} disabled={isReconstructingPhoto3D || !activePhotoGuidance?.imageUrl || typeof requestAiJson !== "function"} onClick={handleReconstructPhoto3D} type="button">
                                    {isReconstructingPhoto3D
                                        ? (language === "en" ? "Reconstructing..." : "Reconstruction...")
                                        : (language === "en" ? "Recreate in real 3D" : "Recréer en vrai 3D")}
                                </button>
                            </div>
                            <figure className="planner-photo-guidance-figure">
                                <img alt={activePhotoGuidance?.name || (language === "en" ? "Imported reference photo" : "Photo de référence importée")} className="planner-photo-guidance-image" src={activePhotoGuidance.imageUrl} />
                            </figure>
                            {photoReconstructionError ? <p className="planner-photo-upload-error">{photoReconstructionError}</p> : null}
                            <p className="planner-inspector-note">
                                {language === "en"
                                    ? "The planner now uses the imported image to infer a full room shell and fixed elements in space, instead of projecting the image over the walls."
                                    : "Le planner utilise maintenant l'image importee pour inferer une piece complete et des elements fixes dans l'espace, au lieu de projeter l'image sur les murs."}
                            </p>
                            {photoGuidanceExcerpt ? <p className="planner-photo-guidance-caption">{photoGuidanceExcerpt}</p> : null}
                        </>
                    ) : (
                        <p className="planner-inspector-note">{language === "en" ? "Add a photo here or keep using the workspace reference image. The 3D room will use it to infer room composition and fixed elements." : "Ajoute ici une photo ou continue d'utiliser l'image de reference du workspace. La piece 3D s'en servira pour inferer la composition et les elements fixes."}</p>
                    )}
                </div>
            ) : null}

            {viewMode === "3d" && hasPhotoGuidance ? (
                <div className="planner-inspector-card planner-photo-guidance-card">
                    <div className="planner-inspector-head">
                        <p className="panel-eyebrow">{language === "en" ? "Room modeling" : "Modelisation de la piece"}</p>
                        <strong>{language === "en" ? "Volumetric room" : "Piece volumetrique"}</strong>
                    </div>
                    <p className="planner-inspector-note">{language === "en" ? "Volume plan is now built as a full 3D room with floor, walls, ceiling and fixed elements placed inside the shell. The reference photo guides room composition instead of being pasted over each wall." : "Volume plan est maintenant construit comme une vraie piece 3D avec plancher, murs, plafond et elements fixes places dans l'enveloppe. La photo de reference guide la composition au lieu d'etre collee sur chaque mur."}</p>
                    <p className="planner-inspector-note">{language === "en" ? "The next upgrade is precise per-object anchoring, so each cabinet, countertop and furniture block can be moved exactly where it belongs." : "La prochaine evolution sera un ancrage precis objet par objet, pour deplacer exactement chaque armoire, comptoir et bloc de mobilier a sa bonne place."}</p>
                </div>
            ) : null}

            {shouldShowPlanIQCard ? (
                <div className="planner-inspector-card planner-plan-iq-card">
                    <div className="planner-inspector-head">
                        <p className="panel-eyebrow">{tx("Plan IQ")}</p>
                        <strong>{language === "en" ? `Completeness ${planInsights.completenessScore}%` : `Complétude ${planInsights.completenessScore}%`}</strong>
                    </div>
                    <div className="planner-insight-metrics">
                        <span>{`${planInsights.quantities.floorAreaSqFt} pi²`}</span>
                        <span>{`${planInsights.quantities.wallLinearFeet} pi lin.`}</span>
                        <span>{`${planInsights.cameraCount} ${tx("Caméra").toLowerCase()}${planInsights.cameraCount > 1 ? "s" : ""}`}</span>
                    </div>
                    <div className="planner-warning-list">
                        {planInsights.warnings.length > 0 ? planInsights.warnings.map((warning) => (
                            <p className={warning.severity === "high" ? "planner-warning-chip is-high" : warning.severity === "medium" ? "planner-warning-chip is-medium" : "planner-warning-chip"} key={warning.id}>
                                {getPlannerWarningCopy(warning.id)}
                            </p>
                        )) : <p className="planner-inspector-note">{language === "en" ? "The planner now has enough structure to guide renders and quantities." : "Le planner a maintenant assez de structure pour guider les rendus et les quantités."}</p>}
                    </div>
                </div>
            ) : null}

            {shouldShowLegendCard ? (
                <div className="planner-inspector-card planner-legend-card">
                    <div className="planner-inspector-head">
                        <p className="panel-eyebrow">{tx("Repères")}</p>
                        <strong>{tx("Légende")}</strong>
                    </div>
                    <div className="legend legend-vertical planner-legend-list">
                        <span><i className="swatch wall"></i>{tx("Murs")}</span>
                        <span><i className="swatch door"></i>{tx("Portes")}</span>
                        <span><i className="swatch window"></i>{tx("Fenêtres")}</span>
                    </div>
                    <div className="planner-insight-metrics planner-insight-metrics-compact">
                        <span>{`${planInsights.quantities.backsplashLinearFeet} pi dosseret`}</span>
                        <span>{`${planInsights.quantities.featureWallLinearFeet} pi accent`}</span>
                        <span>{`${planInsights.quantities.wetZoneLinearFeet} pi zone humide`}</span>
                    </div>
                </div>
            ) : null}

            {shouldShowCameraCard ? (
                <div className="planner-inspector-card planner-camera-card">
                    <div className="planner-inspector-head">
                        <p className="panel-eyebrow">{tx("Caméras enregistrées")}</p>
                        <strong>{plannerCameras.length > 0 ? `${plannerCameras.length} ${tx("Vues")}` : tx("Aucune")}</strong>
                    </div>
                    {plannerCameras.length > 0 ? (
                        <div className="planner-camera-list">
                            {plannerCameras.map((camera) => (
                                <div className="planner-camera-row" key={camera.id}>
                                    <div>
                                        <strong>{camera.label}</strong>
                                        <small>{`${Math.round(camera.x)}, ${Math.round(camera.y)}`}</small>
                                    </div>
                                    <button onClick={() => removeCamera(camera.id)} type="button">{tx("Fermer")}</button>
                                </div>
                            ))}
                        </div>
                    ) : <p className="planner-inspector-note">{language === "en" ? "Use the camera tool to save useful render viewpoints directly on the plan." : "Utilise l'outil caméra pour enregistrer les points de vue utiles directement sur le plan."}</p>}
                </div>
            ) : null}

            {shouldShowSelectionCard ? (
                <div className={selectedItem ? "selected-item-panel planner-inspector-card planner-selected-card" : "planner-inspector-card planner-selected-card"}>
                <div className="planner-inspector-head">
                    <p className="panel-eyebrow">{selectedItem ? tx("Élément ciblé") : tx("Sélection")}</p>
                    <strong>{selectedItem
                        ? (selectedItem.type === "symbol"
                            ? (getSymbolDef(selectedItem.item.kind)?.[language === "en" ? "labelEn" : "labelFr"] || tx("Symbole"))
                            : tx("Mesure ciblée"))
                        : tx("Aucun élément")}</strong>
                </div>
                {selectedItem ? (
                    selectedItem.type === "symbol" ? (
                        /* Symbols (outlets, lights, thermostat, plumbing, vent
                           …) have no editable dimension or surface role, so the
                           selection card only shows the item name plus delete /
                           close actions — keeps the inspector lean instead of
                           reusing the wall/door controls that don't apply. */
                        <div className="selected-item-controls">
                            <div className="selected-item-actions">
                                <button className="planner-danger-btn" onClick={deleteSelectedItem} type="button">{tx("Supprimer")}</button>
                                <button onClick={() => setSelectedItem(null)} type="button">{tx("Fermer")}</button>
                            </div>
                        </div>
                    ) : (
                    <>
                        <p className="selected-item-meta">
                            {language === "en"
                                ? `${getModeLabel(selectedItem.type, language)} selected, current length: ${formatLengthLabel(selectedItem.item.lengthFeet)}.`
                                : `${getModeLabel(selectedItem.type, language)} sélectionné, longueur actuelle : ${formatLengthLabel(selectedItem.item.lengthFeet)}.`}
                        </p>
                        {selectedItem.type === "door" ? (
                            <p className="planner-inspector-note planner-door-swing-summary">
                                {(() => {
                                    const styleOption = DOOR_STYLE_OPTIONS.find((opt) => opt.id === selectedDoorMeta?.doorStyle);
                                    const styleLabel = styleOption
                                        ? (language === "en" ? styleOption.labelEn : styleOption.labelFr)
                                        : "";
                                    if (selectedDoorMeta?.doorStyle && selectedDoorMeta.doorStyle !== "swing") {
                                        return language === "en"
                                            ? `Current opening: ${styleLabel.toLowerCase()} door (ideal for closets and storage).`
                                            : `Ouverture actuelle : porte ${styleLabel.toLowerCase()} (idéale pour garde-robes et rangements).`;
                                    }
                                    return language === "en"
                                        ? `Current opening: ${styleLabel} — ${selectedDoorMeta?.hingeSide === "right" ? "right hinge" : "left hinge"}, ${selectedDoorMeta?.swingDirection === "outward" ? "opens outward" : "opens inward"}.`
                                        : `Ouverture actuelle : ${styleLabel.toLowerCase()} — charnière ${selectedDoorMeta?.hingeSide === "right" ? "droite" : "gauche"}, ouverture ${selectedDoorMeta?.swingDirection === "outward" ? "vers l'extérieur" : "vers l'intérieur"}.`;
                                })()}
                            </p>
                        ) : null}
                        <div className="selected-item-controls">
                            <label className="length-field" htmlFor="selected-element-length-feet">
                                <span>{tx("Nouvelle longueur")}</span>
                                <input
                                    id="selected-element-length-feet"
                                    inputMode="decimal"
                                    onFocus={handleLengthInputFocus}
                                    onChange={handleSelectedLengthChange}
                                    type="text"
                                    value={selectedLengthFeet}
                                />
                            </label>
                            {applicableSurfaceRoleOptions.length > 0 ? (
                                <div className="planner-surface-role-grid">
                                    {applicableSurfaceRoleOptions.map((option) => {
                                        const isActive = selectedSemanticEntry?.roleId === option.id;

                                        return (
                                            <button
                                                className={isActive ? "planner-surface-role-chip is-active" : "planner-surface-role-chip"}
                                                key={option.id}
                                                onClick={() => updateSelectedSurfaceRole(option.id)}
                                                type="button"
                                            >
                                                {tx(getSurfaceRoleMeta(option.id)?.label || option.label)}
                                            </button>
                                        );
                                    })}
                                </div>
                            ) : null}
                            {selectedItem.type === "door" ? (
                                <div className="planner-door-swing-controls">
                                    <div className="planner-door-swing-group">
                                        <span className="planner-door-swing-label">{language === "en" ? "Door style" : "Type de porte"}</span>
                                        <div className="planner-surface-role-grid">
                                            {DOOR_STYLE_OPTIONS.map((option) => (
                                                <button
                                                    className={selectedDoorMeta?.doorStyle === option.id ? "planner-surface-role-chip is-active" : "planner-surface-role-chip"}
                                                    key={option.id}
                                                    onClick={() => updateSelectedDoorSwing({ doorStyle: option.id })}
                                                    type="button"
                                                >
                                                    {language === "en" ? option.labelEn : option.labelFr}
                                                </button>
                                            ))}
                                        </div>
                                    </div>
                                    {selectedDoorMeta?.doorStyle === "swing" ? (
                                    <div className="planner-door-swing-group">
                                        <span className="planner-door-swing-label">{language === "en" ? "Hinge side" : "Côté charnière"}</span>
                                        <div className="planner-surface-role-grid">
                                            <button
                                                className={selectedDoorMeta?.hingeSide === "left" ? "planner-surface-role-chip is-active" : "planner-surface-role-chip"}
                                                onClick={() => updateSelectedDoorSwing({ hingeSide: "left" })}
                                                type="button"
                                            >
                                                {language === "en" ? "Left" : "Gauche"}
                                            </button>
                                            <button
                                                className={selectedDoorMeta?.hingeSide === "right" ? "planner-surface-role-chip is-active" : "planner-surface-role-chip"}
                                                onClick={() => updateSelectedDoorSwing({ hingeSide: "right" })}
                                                type="button"
                                            >
                                                {language === "en" ? "Right" : "Droite"}
                                            </button>
                                        </div>
                                    </div>
                                    ) : null}
                                    {selectedDoorMeta?.doorStyle === "swing" ? (
                                    <div className="planner-door-swing-group">
                                        <span className="planner-door-swing-label">{language === "en" ? "Opening direction" : "Sens d'ouverture"}</span>
                                        <div className="planner-surface-role-grid">
                                            <button
                                                className={selectedDoorMeta?.swingDirection === "inward" ? "planner-surface-role-chip is-active" : "planner-surface-role-chip"}
                                                onClick={() => updateSelectedDoorSwing({ swingDirection: "inward" })}
                                                type="button"
                                            >
                                                {language === "en" ? "Inward" : "Vers l'intérieur"}
                                            </button>
                                            <button
                                                className={selectedDoorMeta?.swingDirection === "outward" ? "planner-surface-role-chip is-active" : "planner-surface-role-chip"}
                                                onClick={() => updateSelectedDoorSwing({ swingDirection: "outward" })}
                                                type="button"
                                            >
                                                {language === "en" ? "Outward" : "Vers l'extérieur"}
                                            </button>
                                        </div>
                                    </div>
                                    ) : null}
                                </div>
                            ) : null}
                            <div className="selected-item-actions">
                                <button onClick={applySelectedLengthUpdate} type="button">{tx("Mettre à jour")}</button>
                                <button className="planner-danger-btn" onClick={deleteSelectedItem} type="button">{tx("Supprimer")}</button>
                                <button onClick={() => setSelectedItem(null)} type="button">{tx("Fermer")}</button>
                            </div>
                        </div>
                    </>
                    )
                ) : (
                    <p className="planner-inspector-note">{language === "en" ? "Switch to edit mode, then click a line on the plan board to adjust its exact length." : "Passe en mode édition, puis clique une ligne sur la planche pour ajuster sa longueur exacte."}</p>
                )}
                </div>
            ) : null}
        </>
    );

    return (
        <section className="editor-section planner-workbench">
            <div className="planner-shell">
                <div className="planner-board-column">
                    <div className="planner-board-shell">
                        <div className="planner-board-frame">
                            <div className={viewMode === "3d" ? "planner-board-header is-3d-header" : "planner-board-header"}>
                                {viewMode !== "3d" ? (
                                    <div className="planner-board-copy">
                                        <p className="panel-eyebrow">{language === "en" ? "Planner" : "Planner"}</p>
                                        <strong>{tx("Plan interactif")}</strong>
                                        <span className="planner-board-copy-meta">{plannerBoardMetaLabel}</span>
                                    </div>
                                ) : null}
                                <div className="planner-header-controls">
                                    <div className="planner-header-group">
                                        <div className="planner-view-toggle" role="tablist" aria-label={language === "en" ? "Planner view" : "Vue du planner"}>
                                            <button
                                                aria-pressed={viewMode === "2d" ? "true" : "false"}
                                                className={viewMode === "2d" ? "planner-view-toggle-button is-active" : "planner-view-toggle-button"}
                                                onClick={() => handleViewModeChange("2d")}
                                                type="button"
                                            >
                                                {language === "en" ? "Plan 2D" : "Plan 2D"}
                                            </button>
                                            <button
                                                aria-pressed={viewMode === "3d" ? "true" : "false"}
                                                className={viewMode === "3d" ? "planner-view-toggle-button is-active" : "planner-view-toggle-button"}
                                                onClick={() => handleViewModeChange("3d")}
                                                type="button"
                                            >
                                                {language === "en" ? "Volume 3D" : "Volume 3D"}
                                            </button>
                                        </div>
                                        <div className="planner-floor-picker-wrap">
                                            <button
                                                type="button"
                                                className={floorPickerOpen ? "planner-floor-picker-button is-open" : (activeFloorLevelMeta ? "planner-floor-picker-button is-set" : "planner-floor-picker-button")}
                                                onClick={(e) => { e.stopPropagation(); setFloorPickerOpen((v) => !v); }}
                                                title={language === "en" ? "Select the floor level (affects ceiling insulation & framing)" : "Sélectionner l'étage (influe sur isolation plafond et charpente)"}
                                            >
                                                <span aria-hidden="true">{activeFloorLevelMeta ? activeFloorLevelMeta.icon : "🏚️"}</span>
                                                <strong>
                                                    {activeFloorLevelMeta
                                                        ? (language === "en" ? activeFloorLevelMeta.labelEn : activeFloorLevelMeta.labelFr)
                                                        : (language === "en" ? "Floor" : "Étage")}
                                                </strong>
                                                <span className="planner-floor-picker-caret" aria-hidden="true">▾</span>
                                            </button>
                                            {floorPickerOpen ? (
                                                <div className="planner-floor-picker-menu" role="menu" onMouseDown={(e) => e.stopPropagation()}>
                                                    <p className="planner-floor-picker-hint">
                                                        {language === "en"
                                                            ? "Floor level (affects ceiling insulation & framing):"
                                                            : "Étage du plan (isolation plafond & charpente) :"}
                                                    </p>
                                                    <button
                                                        type="button"
                                                        role="menuitem"
                                                        className={plannerFloorLevel === "" ? "planner-floor-picker-option is-auto is-active" : "planner-floor-picker-option is-auto"}
                                                        onClick={(e) => {
                                                            e.stopPropagation();
                                                            setPlannerFloorLevel("");
                                                            setBomRoomKinds({});
                                                            setFloorPickerOpen(false);
                                                        }}
                                                    >
                                                        {language === "en" ? "— Auto (clear) —" : "— Auto (effacer) —"}
                                                    </button>
                                                    {FLOOR_LEVEL_OPTIONS.map((opt) => (
                                                        <button
                                                            key={opt.id}
                                                            type="button"
                                                            role="menuitem"
                                                            className={opt.id === plannerFloorLevel ? "planner-floor-picker-option is-active" : "planner-floor-picker-option"}
                                                            onClick={(e) => {
                                                                e.stopPropagation();
                                                                setPlannerFloorLevel(opt.id);
                                                                // Bridge to existing per-room kindId system: a basement
                                                                // floor tags every room kindId="basement" so the C-28
                                                                // R-14 acoustique ceiling kit + foam wall + hopper
                                                                // windows kick in automatically. Other levels clear
                                                                // the basement tag (other ceiling / framing impacts
                                                                // are wired downstream in a follow-up).
                                                                const faces = getRoomFloorFaces(planSnapshot);
                                                                const numbering = computeRoomNumbering(faces.length, roomGroups);
                                                                if (opt.id === "basement") {
                                                                    const next = {};
                                                                    faces.forEach((_, idx) => {
                                                                        const entry = numbering[idx];
                                                                        if (entry && !entry.isGroupAnchor) return;
                                                                        const displayNumber = entry ? entry.displayNumber : idx + 1;
                                                                        next[displayNumber] = "basement";
                                                                    });
                                                                    setBomRoomKinds(next);
                                                                } else {
                                                                    setBomRoomKinds((prev) => {
                                                                        const next = { ...prev };
                                                                        Object.keys(next).forEach((k) => {
                                                                            if (next[k] === "basement") delete next[k];
                                                                        });
                                                                        return next;
                                                                    });
                                                                }
                                                                setFloorPickerOpen(false);
                                                            }}
                                                        >
                                                            <span aria-hidden="true" style={{ marginRight: 6 }}>{opt.icon}</span>
                                                            {language === "en" ? opt.labelEn : opt.labelFr}
                                                        </button>
                                                    ))}
                                                </div>
                                            ) : null}
                                        </div>
                                    </div>
                                    <div className="planner-header-group planner-header-group-actions">
                                        <button
                                            aria-pressed={showMeasurements ? "true" : "false"}
                                            className={showMeasurements ? "planner-inspector-toggle is-active" : "planner-inspector-toggle"}
                                            onClick={() => setShowMeasurements((v) => !v)}
                                            title={showMeasurements ? (language === "en" ? "Hide measurements" : "Masquer les mesures") : (language === "en" ? "Show measurements" : "Afficher les mesures")}
                                            type="button"
                                        >
                                            <span aria-hidden="true">📐</span>
                                            <strong>{language === "en" ? "Measures" : "Mesures"}</strong>
                                        </button>
                                        <button
                                            aria-pressed={showRoomNumbers ? "true" : "false"}
                                            className={showRoomNumbers ? "planner-inspector-toggle is-active" : "planner-inspector-toggle"}
                                            onClick={() => setShowRoomNumbers((v) => !v)}
                                            title={showRoomNumbers ? (language === "en" ? "Hide room numbers" : "Masquer les numéros de pièce") : (language === "en" ? "Show room numbers" : "Afficher les numéros de pièce")}
                                            type="button"
                                        >
                                            <span aria-hidden="true">①</span>
                                            <strong>{language === "en" ? "Room #" : "N° pièce"}</strong>
                                        </button>
                                        <button
                                            aria-pressed={showExteriorDims ? "true" : "false"}
                                            className={showExteriorDims ? "planner-inspector-toggle is-active" : "planner-inspector-toggle"}
                                            onClick={() => setShowExteriorDims((v) => !v)}
                                            title={language === "en" ? "Architect-style exterior dimension chains (for permits)" : "Cotation extérieure type architecte (pour permis)"}
                                            type="button"
                                        >
                                            <span aria-hidden="true">⊢⊣</span>
                                            <strong>{language === "en" ? "Outer dims" : "Cotation"}</strong>
                                        </button>
                                        {plannerSymbols.length > 0 && (() => {
                                            const tradeFilterOptions = [
                                                { key: "all",    labelFr: "Tous",     labelEn: "All",       icon: "◉", color: "#94a3b8" },
                                                { key: "elec",   labelFr: "Élec",     labelEn: "Elec",      icon: "⚡", color: "#2563eb" },
                                                { key: "chauff", labelFr: "Chauff",   labelEn: "Heat",      icon: "♨",  color: "#dc2626" },
                                                { key: "plomb",  labelFr: "Plomb",    labelEn: "Plumb",     icon: "⌒", color: "#0891b2" },
                                                { key: "vent",   labelFr: "Vent",     labelEn: "Vent",      icon: "⌬", color: "#0f766e" },
                                                { key: "elec-lights",   labelFr: "Lum.",   labelEn: "Lights",  icon: "✺", color: "#f59e0b" },
                                                { key: "elec-controls", labelFr: "Inter.", labelEn: "Switch",  icon: "S", color: "#0ea5e9" },
                                                { key: "elec-outlets",  labelFr: "Prises", labelEn: "Outlets", icon: "⏚", color: "#2563eb" }
                                            ];
                                            const activeOpt = tradeFilterOptions.find((o) => o.key === symbolTradeFilter) || tradeFilterOptions[0];
                                            const activeLabel = language === "en" ? activeOpt.labelEn : activeOpt.labelFr;
                                            return (
                                                <label
                                                    className="planner-trade-filter-select"
                                                    aria-label={language === "en" ? "Trade filter" : "Filtre par corps de métier"}
                                                    style={{
                                                        display: "inline-flex",
                                                        alignItems: "center",
                                                        gap: "6px",
                                                        marginLeft: "6px",
                                                        padding: "3px 8px 3px 8px",
                                                        borderRadius: "8px",
                                                        background: symbolTradeFilter === "all" ? "rgba(255,255,255,0.04)" : hexToRgba(activeOpt.color, 0.18),
                                                        border: symbolTradeFilter === "all" ? "1px solid rgba(255,255,255,0.08)" : `1px solid ${activeOpt.color}`,
                                                        color: "#e2e8f0",
                                                        fontSize: "0.72rem",
                                                        fontWeight: 600,
                                                        cursor: "pointer",
                                                        position: "relative"
                                                    }}
                                                    title={language === "en" ? `Filter: ${activeOpt.labelEn}` : `Filtre : ${activeOpt.labelFr}`}
                                                >
                                                    <span aria-hidden="true" style={{ color: activeOpt.color }}>{activeOpt.icon}</span>
                                                    <span>{language === "en" ? "Filter" : "Filtre"}: {activeLabel}</span>
                                                    <span aria-hidden="true" style={{ opacity: 0.6, marginLeft: "2px" }}>▾</span>
                                                    <select
                                                        value={symbolTradeFilter}
                                                        onChange={(e) => setSymbolTradeFilter(e.target.value)}
                                                        aria-label={language === "en" ? "Trade filter" : "Filtre par corps de métier"}
                                                        style={{
                                                            position: "absolute",
                                                            inset: 0,
                                                            width: "100%",
                                                            height: "100%",
                                                            opacity: 0,
                                                            cursor: "pointer",
                                                            border: "none"
                                                        }}
                                                    >
                                                        {tradeFilterOptions.map((opt) => (
                                                            <option key={opt.key} value={opt.key}>
                                                                {opt.icon} {language === "en" ? opt.labelEn : opt.labelFr}
                                                            </option>
                                                        ))}
                                                    </select>
                                                </label>
                                            );
                                        })()}
                                        <button
                                            className="planner-inspector-toggle"
                                            onClick={() => setIsBomCustomizerOpen(true)}
                                            title={language === "en"
                                                ? "Pick variants and edit each BOM line before generating the PDF"
                                                : "Choisir les variantes et ajuster chaque ligne du métré avant de générer le PDF"}
                                            type="button"
                                        >
                                            <span aria-hidden="true">🧰</span>
                                            <strong>{language === "en" ? "Customize materials" : "Personnaliser matériaux"}</strong>
                                        </button>
                                        <button
                                            className="planner-inspector-toggle"
                                            onClick={exportPlannerToPdf}
                                            disabled={isExportingPlanPdf}
                                            title={language === "en"
                                                ? "Generate a PDF with the 2D plan and 3D views from multiple angles"
                                                : "Générer un PDF avec le plan 2D et les vues 3D sous plusieurs angles"}
                                            type="button"
                                        >
                                            <span aria-hidden="true">{isExportingPlanPdf ? "⏳" : "📄"}</span>
                                            <strong>{isExportingPlanPdf
                                                ? (language === "en" ? "Generating…" : "Génération…")
                                                : (language === "en" ? "PDF plan" : "PDF du plan")}</strong>
                                        </button>
                                        {onPrepareEstimateFromPlan ? (
                                            <button
                                                className="planner-inspector-toggle"
                                                onClick={() => {
                                                    /* On reproduit EXACTEMENT le même chemin que le PDF du plan :
                                                       getRoomFloorFaces({ walls }) → computeRoomNumbering(roomGroups)
                                                       → computeBom(planSnapshot, faces, entries). On passe ensuite
                                                       le bomResult tel quel à App.jsx pour que chaque ligne du PDF
                                                       devienne une ligne d'estimé avec prix + main d'oeuvre. */
                                                    try {
                                                        const bomFaces = getRoomFloorFaces({ walls });
                                                        if (!Array.isArray(bomFaces) || bomFaces.length === 0) {
                                                            window.alert(language === "en"
                                                                ? "The plan has no closed rooms yet — draw walls before estimating."
                                                                : "Le plan ne contient pas encore de pièce fermée — trace des murs avant d'estimer.");
                                                            return;
                                                        }
                                                        const bomEntries = computeRoomNumbering(bomFaces.length, roomGroups);
                                                        const bomResult = computeBom({
                                                            plan: planSnapshot,
                                                            faces: bomFaces,
                                                            roomEntries: bomEntries,
                                                            language: language === "en" ? "en" : "fr"
                                                        });
                                                        if (!bomResult || !Array.isArray(bomResult.materials) || bomResult.materials.length === 0) {
                                                            window.alert(language === "en"
                                                                ? "The plan has rooms but no materials could be extracted — make sure walls/ceiling/floor are defined."
                                                                : "Des pièces sont définies mais aucun matériau n'a pu être extrait — vérifie murs/plafond/plancher.");
                                                            return;
                                                        }
                                                        onPrepareEstimateFromPlan({ bomResult, plan: planSnapshot });
                                                    } catch (err) {
                                                        console.warn("[planner→estimate] failed to build BOM", err);
                                                        window.alert(language === "en"
                                                            ? "Could not build the estimate from the plan. See console."
                                                            : "Impossible de construire l'estimé depuis le plan. Voir la console.");
                                                    }
                                                }}
                                                disabled={isPlanBoardEmpty}
                                                title={language === "en"
                                                    ? "Transpose each material line from the plan into a priced estimate (same list as the PDF)"
                                                    : "Transposer chaque ligne matériaux du plan en estimé chiffré (même liste que le PDF)"}
                                                type="button"
                                            >
                                                <span aria-hidden="true">📊</span>
                                                <strong>{language === "en" ? "Estimate from plan" : "Estimer depuis le plan"}</strong>
                                            </button>
                                        ) : null}
                                        <button
                                            aria-controls="planner-overlay-inspector"
                                            aria-expanded={isPlannerInspectorOpen ? "true" : "false"}
                                            className={isPlannerInspectorOpen ? "planner-inspector-toggle is-active" : "planner-inspector-toggle"}
                                            onClick={() => setIsPlannerInspectorOpen((current) => !current)}
                                            title={isPlannerInspectorOpen ? (language === "en" ? "Hide panel" : "Masquer le panneau") : (language === "en" ? "Open panel" : "Ouvrir le panneau")}
                                            type="button"
                                        >
                                            <span aria-hidden="true">{isPlannerInspectorOpen ? "⊟" : "⊞"}</span>
                                            <strong>{selectedItem ? (language === "en" ? "Selection" : "Sélection") : viewMode === "3d" ? (language === "en" ? "3D" : "3D") : (language === "en" ? "Panel" : "Panneau")}</strong>
                                        </button>
                                    {viewMode !== "3d" && isPlanBoardEmpty ? (
                                        <div className={isQuickStartOpen ? "planner-header-quick-start is-open" : "planner-header-quick-start"}>
                                            <button
                                                aria-expanded={isQuickStartOpen ? "true" : "false"}
                                                className={isQuickStartOpen ? "planner-inspector-toggle is-active" : "planner-inspector-toggle"}
                                                onClick={() => setIsQuickStartOpen((current) => !current)}
                                                type="button"
                                            >
                                                <span aria-hidden="true">✦</span>
                                                <strong>{language === "en" ? "Quick start" : "Démarrage"}</strong>
                                            </button>
                                            {isQuickStartOpen ? (
                                                <div className="planner-header-quick-start-panel">
                                                    <p className="planner-empty-board-summary">{recommendedRoomStarterIsDemo
                                                        ? (language === "en"
                                                            ? `${recommendedRoomStarterPreset.labelEn} loads already staged.`
                                                            : `${recommendedRoomStarterPreset.labelFr} se charge déjà mise en scène.`)
                                                        : (language === "en"
                                                            ? `${recommendedRoomStarterPreset.labelEn} gives you a clean shell to edit.`
                                                            : `${recommendedRoomStarterPreset.labelFr} te donne une coque prête à éditer.`)}</p>
                                                    <div className="planner-empty-board-actions planner-empty-board-actions-edge">
                                                        <button className="planner-empty-board-primary" onClick={() => handleRoomStarterPresetClick(recommendedRoomStarterPreset)} type="button">{recommendedRoomStarterIsDemo ? (language === "en" ? `Load ${recommendedRoomStarterPreset.labelEn}` : `Charger ${recommendedRoomStarterPreset.labelFr}`) : (language === "en" ? `Start with ${recommendedRoomStarterPreset.labelEn}` : `Commencer avec ${recommendedRoomStarterPreset.labelFr}`)}</button>
                                                        <button className="planner-empty-board-secondary" onClick={() => setIsPlannerInspectorOpen(true)} type="button">{language === "en" ? "All starters" : "Tous les starters"}</button>
                                                    </div>
                                                    <div className="planner-empty-board-meta" aria-hidden="true">
                                                        <span className="planner-empty-board-tip">{language === "en" ? "Wall tool on the left rail" : "Mur dans le rail gauche"}</span>
                                                        <span className="planner-empty-board-tip">{language === "en" ? "Sizes in the integrated panel" : "Dimensions dans le panneau intégré"}</span>
                                                    </div>
                                                </div>
                                            ) : null}
                                        </div>
                                    ) : null}
                                        <button
                                            className="planner-inspector-toggle"
                                            onClick={() => { setAiPlanError(""); setIsAiPlanOpen(true); }}
                                            title={language === "en" ? "AI plan generator — describe what you want" : "Générateur de plan IA — décris ce que tu veux"}
                                            type="button"
                                        >
                                            <span aria-hidden="true">🪄</span>
                                            <strong>{language === "en" ? "AI plan" : "Plan IA"}</strong>
                                        </button>
                                        <AideButton language={language} onClick={() => setIsPlannerAideOpen(true)} />
                                    </div>{/* end planner-header-group-actions */}
                                </div>
                            </div>
                            <WorkspaceAide workspaceId="planner" language={language} isOpen={isPlannerAideOpen} onClose={() => setIsPlannerAideOpen(false)} />

                            {isAiPlanOpen ? (
                                <div
                                    className="ai-plan-overlay"
                                    role="dialog"
                                    aria-modal="true"
                                    aria-label={language === "en" ? "AI plan generator" : "Générateur de plan IA"}
                                    onClick={(event) => { if (event.target === event.currentTarget) setIsAiPlanOpen(false); }}
                                >
                                    <div className="ai-plan-modal">
                                        <div className="ai-plan-modal-head">
                                            <div>
                                                <p className="panel-eyebrow">{language === "en" ? "AI plan generator" : "Générateur de plan IA"}</p>
                                                <strong>{language === "en" ? "Describe the space you want" : "Décris l'espace que tu veux"}</strong>
                                            </div>
                                            <button className="ai-plan-close" type="button" onClick={() => setIsAiPlanOpen(false)} aria-label={language === "en" ? "Close" : "Fermer"}>×</button>
                                        </div>
                                        <p className="ai-plan-intro">
                                            {language === "en"
                                                ? "Type plain English — dimensions, room types, style. The AI will draw the walls, place doors and windows, and add electrical/plumbing symbols where they belong."
                                                : "Écris en français — dimensions, types de pièces, style. L'IA va dessiner les murs, placer les portes et fenêtres, et ajouter les symboles électriques et de plomberie où il faut."}
                                        </p>
                                        <div className="ai-plan-examples">
                                            <p className="ai-plan-examples-title">{language === "en" ? "Examples (click to fill)" : "Exemples (clique pour remplir)"}</p>
                                            <div className="ai-plan-examples-grid">
                                                {(language === "en"
                                                    ? [
                                                        "5x8 functional bathroom",
                                                        "12x14 practical master bedroom with closet",
                                                        "Create a functional 3 1/2 apartment, ~500 sq ft",
                                                        "Open-concept kitchen + living 18x14 with island",
                                                        "Small home office 8x10 with two outlets each wall"
                                                    ]
                                                    : [
                                                        "Salle de bain 5x8 fonctionnelle",
                                                        "Chambre des maîtres 12x14 avec garde-robe",
                                                        "Crée un appartement 3 1/2 fonctionnel, ~500 pi²",
                                                        "Cuisine + salon aire ouverte 18x14 avec îlot",
                                                        "Petit bureau 8x10 avec 2 prises par mur"
                                                    ]
                                                ).map((ex, idx) => (
                                                    <button
                                                        key={`ai-plan-ex-${idx}`}
                                                        type="button"
                                                        className="ai-plan-example-chip"
                                                        onClick={() => setAiPlanPrompt(ex)}
                                                    >
                                                        {ex}
                                                    </button>
                                                ))}
                                            </div>
                                        </div>
                                        <textarea
                                            className="ai-plan-textarea"
                                            rows={5}
                                            placeholder={language === "en"
                                                ? "e.g. 5x8 bathroom with corner shower, toilet near the door. — Or: \"make a kitchen in room 3\" to auto-furnish an existing room."
                                                : "Ex : Salle de bain 5x8 avec douche en coin, toilette près de la porte. — Ou : « fais-moi une cuisine dans la pièce 3 » pour aménager une pièce existante."}
                                            value={aiPlanPrompt}
                                            onChange={(event) => setAiPlanPrompt(event.target.value)}
                                            disabled={aiPlanBusy}
                                            autoFocus
                                        />
                                        {aiPlanError ? (
                                            <p className="ai-plan-error">{aiPlanError}</p>
                                        ) : null}
                                        <div className="ai-plan-warning">
                                            {language === "en"
                                                ? "⚠ This replaces the current plan. Make sure to save your project first if you want to keep it."
                                                : "⚠ Cela remplace le plan actuel. Sauvegarde ton projet d'abord si tu veux le garder."}
                                        </div>
                                        <div className="ai-plan-actions">
                                            <button
                                                type="button"
                                                className="ai-plan-cancel"
                                                onClick={() => setIsAiPlanOpen(false)}
                                                disabled={aiPlanBusy}
                                            >
                                                {language === "en" ? "Cancel" : "Annuler"}
                                            </button>
                                            <button
                                                type="button"
                                                className="ai-plan-generate"
                                                onClick={generateAndApplyAiPlan}
                                                disabled={aiPlanBusy || !aiPlanPrompt.trim()}
                                            >
                                                {aiPlanBusy
                                                    ? (language === "en" ? "Generating…" : "Génération…")
                                                    : (language === "en" ? "🪄 Generate plan" : "🪄 Générer le plan")}
                                            </button>
                                        </div>
                                    </div>
                                </div>
                            ) : null}
                            {aiPlanSummary ? (
                                <div className="ai-plan-toast" role="status">
                                    <strong>{language === "en" ? "Plan generated" : "Plan généré"}</strong>
                                    <span>{aiPlanSummary}</span>
                                    <button type="button" onClick={() => setAiPlanSummary("")} aria-label={language === "en" ? "Dismiss" : "Fermer"}>×</button>
                                </div>
                            ) : null}

                            <div className="planner-board-surface">
                                <div className={viewMode === "3d" ? "planner-canvas-shell is-3d" : "planner-canvas-shell"}>
                                    <div className={isPlannerInspectorOpen ? "planner-overlay-inspector is-open" : "planner-overlay-inspector"} id="planner-overlay-inspector" aria-label={language === "en" ? "Plan options" : "Options du plan"}>
                                        <div className="planner-overlay-inspector-header">
                                            <div>
                                                <p className="panel-eyebrow">{language === "en" ? "Integrated panel" : "Panneau intégré"}</p>
                                                <strong>{language === "en" ? "Plan controls on board" : "Contrôles du plan sur la planche"}</strong>
                                            </div>
                                            <button className="planner-overlay-inspector-close" onClick={() => setIsPlannerInspectorOpen(false)} type="button">
                                                {language === "en" ? "Hide" : "Masquer"}
                                            </button>
                                        </div>
                                        <div className="planner-overlay-inspector-scroll">
                                            {plannerInspectorPanels}
                                        </div>
                                    </div>

                                    <div className="planner-board-toolbelt planner-board-toolbelt-left" aria-label={language === "en" ? "Drawing tools" : "Outils de dessin"}>
                                        <div className="planner-tool-dock planner-tool-dock-board">
                                            {plannerPrimaryTools.map((tool) => (
                                                <button
                                                    aria-pressed={tool.isActive ? "true" : "false"}
                                                    className={tool.isActive ? "planner-tool-button planner-tool-button-board is-active" : "planner-tool-button planner-tool-button-board"}
                                                    key={tool.key}
                                                    onClick={tool.onClick}
                                                    title={tool.title}
                                                    type="button"
                                                >
                                                    <span className="planner-tool-button-icon" aria-hidden="true">{tool.badge}</span>
                                                    <strong>{tool.label}</strong>
                                                    <span className="planner-tool-button-shortcut" aria-hidden="true">{tool.kicker}</span>
                                                </button>
                                            ))}
                                        </div>
                                        {mode === "symbol" && !isEditMode && (
                                            <div className="planner-symbol-palette" role="toolbar" aria-label={language === "en" ? "Symbol palette" : "Palette de symboles"}>
                                                {[
                                                    { key: "elec",   labelFr: "Électricité", labelEn: "Electrical" },
                                                    { key: "plomb",  labelFr: "Plomberie",   labelEn: "Plumbing" },
                                                    { key: "chauff", labelFr: "Chauffage",   labelEn: "Heating" },
                                                    { key: "vent",   labelFr: "Ventilation", labelEn: "Ventilation" }
                                                ].map((cat) => (
                                                    <div key={cat.key} className="planner-symbol-palette-section">
                                                        <span className="planner-symbol-palette-title">{language === "en" ? cat.labelEn : cat.labelFr}</span>
                                                        <div className="planner-symbol-palette-row">
                                                            {PLANNER_SYMBOL_CATALOG.filter((s) => s.category === cat.key).map((s) => (
                                                                <button
                                                                    key={s.id}
                                                                    type="button"
                                                                    className={activeSymbolKind === s.id ? "planner-symbol-chip is-active" : "planner-symbol-chip"}
                                                                    title={language === "en" ? s.labelEn : s.labelFr}
                                                                    onClick={() => setActiveSymbolKind(s.id)}
                                                                    style={{ borderLeftColor: s.color }}
                                                                >
                                                                    <span className="planner-symbol-chip-glyph" style={{ color: s.color }}>{s.glyph}</span>
                                                                    <span className="planner-symbol-chip-label">{language === "en" ? s.labelEn : s.labelFr}</span>
                                                                </button>
                                                            ))}
                                                        </div>
                                                    </div>
                                                ))}
                                                {plannerSymbols.length > 0 && (
                                                    <div className="planner-symbol-palette-count">
                                                        {language === "en" ? `${plannerSymbols.length} symbols placed — switch to Edit mode to delete.` : `${plannerSymbols.length} symboles placés — passe en mode Éditer pour supprimer.`}
                                                    </div>
                                                )}
                                            </div>
                                        )}
                                    </div>

                                    <div className="planner-board-toolbelt planner-board-toolbelt-right" aria-label={language === "en" ? "History tools" : "Outils historiques"}>
                                        <div className="planner-tool-dock planner-tool-dock-board planner-tool-dock-board-history">
                                            {plannerHistoryTools.map((tool) => (
                                                <button
                                                    className="planner-tool-button planner-tool-button-board planner-tool-button-secondary"
                                                    data-planner-history-key={tool.key}
                                                    disabled={tool.disabled}
                                                    key={tool.key}
                                                    onClick={tool.onClick}
                                                    ref={tool.key === "undo" ? undoButtonRef : undefined}
                                                    title={tool.title}
                                                    type="button"
                                                >
                                                    <span className="planner-tool-button-icon" aria-hidden="true">{tool.badge}</span>
                                                    <strong>{tool.label}</strong>
                                                    <span className="planner-tool-button-shortcut" aria-hidden="true">{tool.kicker}</span>
                                                </button>
                                            ))}
                                        </div>
                                        <div className={isQuickAddCatalogOpen ? "planner-catalog-panel is-open" : "planner-catalog-panel"}>
                                            <button className="planner-catalog-toggle" onClick={() => setIsQuickAddCatalogOpen((c) => !c)} type="button">
                                                <span className="planner-catalog-toggle-icon" aria-hidden="true">{isQuickAddCatalogOpen ? "▾" : "▸"}</span>
                                                {language === "en" ? "Catalog" : "Catalogue"}
                                                <span className="planner-catalog-badge">{PLANNER_PROMPT_OBJECT_LIBRARY.filter((e) => e.kind !== "customObject").length}</span>
                                            </button>
                                            {isQuickAddCatalogOpen ? (
                                                <>
                                                    <div style={{ padding: "8px 10px 0" }}>
                                                        <input
                                                            type="text"
                                                            value={catalogSearchQuery}
                                                            onChange={(e) => setCatalogSearchQuery(e.target.value)}
                                                            placeholder={language === "en" ? "🔍 Search objects (e.g. sink, sofa…)" : "🔍 Rechercher (ex : évier, divan…)"}
                                                            style={{ width: "100%", padding: "7px 10px", borderRadius: "6px", border: "1px solid rgba(255,255,255,0.12)", background: "rgba(255,255,255,0.06)", color: "inherit", fontSize: "12.5px", outline: "none" }}
                                                        />
                                                    </div>
                                                    {catalogSearchQuery.trim() ? null : (
                                                    <div className="planner-catalog-tabs">
                                                        {CATALOG_ROOM_TABS.map((tab) => (
                                                            <button className={catalogActiveRoom === tab.id ? "planner-catalog-tab is-active" : "planner-catalog-tab"} key={tab.id} onClick={() => setCatalogActiveRoom(tab.id)} type="button">
                                                                <span className="planner-catalog-tab-icon">{tab.icon}</span>
                                                                <span className="planner-catalog-tab-label">{language === "en" ? tab.labelEn : tab.labelFr}</span>
                                                            </button>
                                                        ))}
                                                    </div>
                                                    )}
                                                    {catalogActiveRoom === "cuisine" && !catalogSearchQuery.trim() ? (
                                                        <div className="planner-catalog-quickactions">
                                                            <button
                                                                className="planner-catalog-quickaction planner-catalog-quickaction-primary"
                                                                onClick={() => setCabinetFillPickerMode(cabinetFillPickerMode === "both" ? null : "both")}
                                                                type="button"
                                                                title={language === "en" ? "Choose a wall, then fill it with base + upper cabinets" : "Choisis un mur, puis remplis-le d'armoires basses + hautes"}
                                                            >
                                                                {language === "en" ? "🪛 Fill wall with cabinets" : "🪛 Remplir un mur d'armoires"}
                                                            </button>
                                                            <div className="planner-catalog-quickaction-row">
                                                                <button
                                                                    className={cabinetFillPickerMode === "base" ? "planner-catalog-quickaction is-active" : "planner-catalog-quickaction"}
                                                                    onClick={() => setCabinetFillPickerMode(cabinetFillPickerMode === "base" ? null : "base")}
                                                                    type="button"
                                                                >
                                                                    {language === "en" ? "Base only" : "Basses seulement"}
                                                                </button>
                                                                <button
                                                                    className={cabinetFillPickerMode === "upper" ? "planner-catalog-quickaction is-active" : "planner-catalog-quickaction"}
                                                                    onClick={() => setCabinetFillPickerMode(cabinetFillPickerMode === "upper" ? null : "upper")}
                                                                    type="button"
                                                                >
                                                                    {language === "en" ? "Upper only" : "Hautes seulement"}
                                                                </button>
                                                            </div>
                                                            {cabinetFillPickerMode && Array.isArray(plannerSceneLayout?.walls) && plannerSceneLayout.walls.length > 0 ? (
                                                                <div className="planner-catalog-wallpicker">
                                                                    <div className="planner-catalog-wallpicker-label">
                                                                        {language === "en" ? "Pick a wall:" : "Choisis un mur :"}
                                                                    </div>
                                                                    <div className="planner-catalog-wallpicker-grid">
                                                                        {plannerSceneLayout.walls.map((wall) => (
                                                                            <button
                                                                                key={wall.index}
                                                                                className="planner-catalog-wallpicker-btn"
                                                                                type="button"
                                                                                onClick={() => {
                                                                                    fillWallWithCabinets({
                                                                                        wallIndex: wall.index,
                                                                                        includeBase: cabinetFillPickerMode !== "upper",
                                                                                        includeUpper: cabinetFillPickerMode !== "base"
                                                                                    });
                                                                                    setCabinetFillPickerMode(null);
                                                                                }}
                                                                                title={`${(wall.length || 0).toFixed(1)} ft`}
                                                                            >
                                                                                <span className="planner-catalog-wallpicker-num">{(wall.index ?? 0) + 1}</span>
                                                                                <span className="planner-catalog-wallpicker-len">{(wall.length || 0).toFixed(1)} ft</span>
                                                                            </button>
                                                                        ))}
                                                                    </div>
                                                                </div>
                                                            ) : null}
                                                        </div>
                                                    ) : null}
                                                    <div className="planner-catalog-items">
                                                        {(() => {
                                                            const q = catalogSearchQuery.trim().toLowerCase();
                                                            const items = PLANNER_PROMPT_OBJECT_LIBRARY.filter((e) => {
                                                                if (e.kind === "customObject") return false;
                                                                if (q) {
                                                                    const haystack = `${e.labelFr || ""} ${e.labelEn || ""} ${(e.keywords || []).join(" ")}`.toLowerCase();
                                                                    return haystack.includes(q);
                                                                }
                                                                return e.room === catalogActiveRoom;
                                                            });
                                                            if (items.length === 0) {
                                                                return (
                                                                    <div style={{ gridColumn: "1/-1", padding: "12px", textAlign: "center", opacity: 0.6, fontSize: "12px" }}>
                                                                        {language === "en" ? "No matches." : "Aucun résultat."}
                                                                    </div>
                                                                );
                                                            }
                                                            return items.map((entry) => (
                                                                <button className="planner-catalog-item" key={entry.kind} onClick={() => handleQuickAddObject(entry)} title={language === "en" ? entry.labelEn : entry.labelFr} type="button">
                                                                    {language === "en" ? entry.labelEn : entry.labelFr}
                                                                </button>
                                                            ));
                                                        })()}
                                                    </div>
                                                </>
                                            ) : null}
                                        </div>

                                        {viewMode === "3d" ? (
                                        <div className={isSurfacePanelOpen ? "planner-catalog-panel planner-surface-panel is-open" : "planner-catalog-panel planner-surface-panel"}>
                                            <button className="planner-catalog-toggle planner-surface-toggle" onClick={() => setIsSurfacePanelOpen((c) => !c)} type="button">
                                                <span className="planner-catalog-toggle-icon" aria-hidden="true">{isSurfacePanelOpen ? "▾" : "▸"}</span>
                                                {language === "en" ? "Surfaces" : "Surfaces"}
                                                <span className="planner-catalog-badge planner-surface-badge">3D</span>
                                            </button>
                                            {isSurfacePanelOpen ? (
                                                <div className="planner-surface-panel-body">

                                                    {/* ── PRIMARY TABS (real surface types) ── */}
                                                    <div className="planner-surface-tabs">
                                                        <button className={surfaceActiveTab === "wall" ? "planner-surface-tab is-active" : "planner-surface-tab"} onClick={() => setSurfaceActiveTab("wall")} type="button">🎨 {language === "en" ? "Walls" : "Murs"}</button>
                                                        <button className={surfaceActiveTab === "floor" ? "planner-surface-tab is-active" : "planner-surface-tab"} onClick={() => setSurfaceActiveTab("floor")} type="button">🪵 {language === "en" ? "Floor" : "Plancher"}</button>
                                                        <button className={surfaceActiveTab === "armoires" ? "planner-surface-tab is-active" : "planner-surface-tab"} onClick={() => setSurfaceActiveTab("armoires")} type="button">🚪 {language === "en" ? "Cabinets" : "Armoires"}</button>
                                                    </div>

                                                    {/* ════ MURS TAB ════ */}
                                                    {surfaceActiveTab === "wall" ? (
                                                        <>
                                                            {/* Mode selector */}
                                                            <div className="planner-surface-mode-row">
                                                                <button
                                                                    className={plannerSurfaceColors.wallMaterialMode === "peinture" ? "planner-surface-mode-btn is-active" : "planner-surface-mode-btn"}
                                                                    type="button"
                                                                    onClick={() => setPlannerSurfaceColors((p) => ({ ...p, wallMaterialMode: "peinture", wallPose: "paint", wallColor: p.wallPaintColor || p.wallColor }))}
                                                                >
                                                                    <span className="planner-surface-mode-icon">🎨</span>
                                                                    <span>Peinture</span>
                                                                </button>
                                                                <button
                                                                    className={plannerSurfaceColors.wallMaterialMode !== "peinture" ? "planner-surface-mode-btn is-active" : "planner-surface-mode-btn"}
                                                                    type="button"
                                                                    onClick={() => setPlannerSurfaceColors((p) => ({ ...p, wallMaterialMode: "carrelage", wallPose: p.wallFormatId === "subway" ? "subway_offset" : "straight" }))}
                                                                >
                                                                    <span className="planner-surface-mode-icon">🪨</span>
                                                                    <span>Carrelage</span>
                                                                </button>
                                                            </div>

                                                            {plannerSurfaceColors.wallMaterialMode === "peinture" ? (
                                                                <>
                                                                    {/* Paint colour grid */}
                                                                    <p className="planner-surface-section-head">Couleur de peinture</p>
                                                                    <div className="planner-surface-paint-grid">
                                                                        {WALL_PAINT_COLORS.map(({ c, n }) => (
                                                                            <button
                                                                                key={c}
                                                                                className={plannerSurfaceColors.wallColor === c ? "planner-surface-paint-swatch is-active" : "planner-surface-paint-swatch"}
                                                                                type="button"
                                                                                title={n}
                                                                                onClick={() => setPlannerSurfaceColors((p) => ({ ...p, wallColor: c, wallPaintColor: c }))}
                                                                            >
                                                                                <span className="planner-surface-paint-dot" style={{ "--pc": c }} />
                                                                                <span className="planner-surface-paint-label">{n}</span>
                                                                            </button>
                                                                        ))}
                                                                    </div>
                                                                    <p className="planner-surface-section-head">Fini</p>
                                                                    <div className="planner-surface-chip-row">
                                                                        {[{ id: "mat", fr: "Mat" }, { id: "satiné", fr: "Satiné" }, { id: "lustré", fr: "Lustré" }].map(({ id, fr }) => (
                                                                            <button className={plannerSurfaceColors.wallFinish === id ? "planner-surface-chip is-active" : "planner-surface-chip"} key={id} type="button" onClick={() => setPlannerSurfaceColors((p) => ({ ...p, wallFinish: id }))}>{fr}</button>
                                                                        ))}
                                                                    </div>
                                                                    {/* Wall target */}
                                                                    <p className="planner-surface-section-head">Appliquer sur</p>
                                                                    <div className="planner-surface-chip-row" style={{ flexWrap: "wrap" }}>
                                                                        {[{ id: "all", fr: "Tous" }, { id: 0, fr: "Mur 1" }, { id: 1, fr: "Mur 2" }, { id: 2, fr: "Mur 3" }, { id: 3, fr: "Mur 4" }].map(({ id, fr }) => {
                                                                            const cur = plannerSurfaceColors.wallTargets;
                                                                            const isArr = Array.isArray(cur);
                                                                            const active = id === "all" ? cur === "all" || !isArr : (isArr && cur.includes(id));
                                                                            return (
                                                                                <button className={active ? "planner-surface-chip is-active" : "planner-surface-chip"} key={String(id)} type="button"
                                                                                    onClick={() => {
                                                                                        if (id === "all") {
                                                                                            setPlannerSurfaceColors((p) => ({ ...p, wallTargets: "all" }));
                                                                                        } else {
                                                                                            const prev = Array.isArray(plannerSurfaceColors.wallTargets) ? plannerSurfaceColors.wallTargets : [];
                                                                                            const next = prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id];
                                                                                            setPlannerSurfaceColors((p) => ({ ...p, wallTargets: next.length ? next : "all" }));
                                                                                        }
                                                                                    }}
                                                                                >{fr}</button>
                                                                            );
                                                                        })}
                                                                    </div>
                                                                </>
                                                            ) : (
                                                                <>
                                                                    {/* ── CARRELAGE MODE ── */}
                                                                    <p className="planner-surface-section-head">Appliquer sur</p>
                                                                    <div className="planner-surface-chip-row" style={{ flexWrap: "wrap" }}>
                                                                        {[{ id: "all", fr: "Tous" }, { id: 0, fr: "Mur 1" }, { id: 1, fr: "Mur 2" }, { id: 2, fr: "Mur 3" }, { id: 3, fr: "Mur 4" }].map(({ id, fr }) => {
                                                                            const cur = plannerSurfaceColors.wallTargets;
                                                                            const isArr = Array.isArray(cur);
                                                                            const active = id === "all" ? cur === "all" || !isArr : (isArr && cur.includes(id));
                                                                            return (
                                                                                <button className={active ? "planner-surface-chip is-active" : "planner-surface-chip"} key={String(id)} type="button"
                                                                                    onClick={() => {
                                                                                        if (id === "all") {
                                                                                            setPlannerSurfaceColors((p) => ({ ...p, wallTargets: "all" }));
                                                                                        } else {
                                                                                            const prev = Array.isArray(plannerSurfaceColors.wallTargets) ? plannerSurfaceColors.wallTargets : [];
                                                                                            const next = prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id];
                                                                                            setPlannerSurfaceColors((p) => ({ ...p, wallTargets: next.length ? next : "all" }));
                                                                                        }
                                                                                    }}
                                                                                >{fr}</button>
                                                                            );
                                                                        })}
                                                                    </div>
                                                                    <p className="planner-surface-section-head">Fini</p>
                                                                    <div className="planner-surface-chip-row">
                                                                        {[{ id: "mat", fr: "Mat" }, { id: "satiné", fr: "Satiné" }, { id: "lustré", fr: "Lustré" }, { id: "porcelaine", fr: "Porcelaine" }].map(({ id, fr }) => (
                                                                            <button className={plannerSurfaceColors.wallFinish === id ? "planner-surface-chip is-active" : "planner-surface-chip"} key={id} type="button" onClick={() => setPlannerSurfaceColors((p) => ({ ...p, wallFinish: id }))}>{fr}</button>
                                                                        ))}
                                                                    </div>
                                                                    <p className="planner-surface-section-head">Pose</p>
                                                                    <div className="planner-surface-chip-row" style={{ flexWrap: "wrap" }}>
                                                                        {[
                                                                            { id: "straight", fr: "Droite" }, { id: "subway_offset", fr: "Brique ½" }, { id: "herringbone", fr: "Chevrons" },
                                                                            { id: "hexagonal", fr: "Hexagone" }, { id: "diagonal", fr: "Diagonal" }, { id: "mosaic", fr: "Mosaïque" },
                                                                            { id: "marble", fr: "Marbre naturel" }, { id: "marble_striped", fr: "Marbre veiné" }
                                                                        ].map(({ id, fr }) => (
                                                                            <button className={plannerSurfaceColors.wallPose === id ? "planner-surface-chip is-active" : "planner-surface-chip"} key={id} type="button" onClick={() => setPlannerSurfaceColors((p) => ({ ...p, wallPose: id }))}>{fr}</button>
                                                                        ))}
                                                                    </div>
                                                                    <p className="planner-surface-section-head">Format</p>
                                                                    <div className="planner-surface-chip-row" style={{ flexWrap: "wrap" }}>
                                                                        {[
                                                                            { id: "mosaic", fr: "Mosaïque 2×2", ftW: 0.167, ftH: 0.167, pxW: 12, pxH: 12, gp: 1 },
                                                                            { id: "subway", fr: "Métro 3×6", ftW: 0.5, ftH: 0.25, pxW: 26, pxH: 13, gp: 1 },
                                                                            { id: "medium", fr: "12×12 po", ftW: 1.0, ftH: 1.0, pxW: 52, pxH: 52, gp: 1 },
                                                                            { id: "large", fr: "12×24 po", ftW: 1.0, ftH: 2.0, pxW: 52, pxH: 104, gp: 1 },
                                                                            { id: "xl", fr: "24×24 po", ftW: 2.0, ftH: 2.0, pxW: 104, pxH: 104, gp: 1 },
                                                                            { id: "xxl", fr: "24×48 po", ftW: 2.0, ftH: 4.0, pxW: 104, pxH: 208, gp: 1 }
                                                                        ].map(({ id, fr, ftW, ftH, pxW, pxH, gp }) => (
                                                                            <button className={plannerSurfaceColors.wallFormatId === id ? "planner-surface-chip is-active" : "planner-surface-chip"} key={id} type="button" onClick={() => setPlannerSurfaceColors((p) => ({ ...p, wallFormatId: id, wallTileWFt: ftW, wallTileHFt: ftH, wallTileWPx: pxW, wallTileHPx: pxH, wallGroutPx: gp }))}>{fr}</button>
                                                                        ))}
                                                                    </div>
                                                                    <p className="planner-surface-section-head">Couleur tuile</p>
                                                                    <div className="planner-surface-tile-grid">
                                                                        {[
                                                                            { c: "#f8f5f0", g: "#d4cfc8", n: "Blanc cassé" }, { c: "#ede5d8", g: "#bdb4a8", n: "Beige chaud" },
                                                                            { c: "#d8d0c4", g: "#a8a098", n: "Greige" }, { c: "#bfb3a8", g: "#908880", n: "Taupe clair" },
                                                                            { c: "#908272", g: "#605448", n: "Taupe foncé" }, { c: "#2c2420", g: "#16100c", n: "Anthracite" },
                                                                            { c: "#e4ede6", g: "#b4c0b8", n: "Sauge pâle" }, { c: "#9ec4a4", g: "#6a9474", n: "Sage" },
                                                                            { c: "#b8cad8", g: "#8898aa", n: "Bleu ardoise" }, { c: "#d2c8b8", g: "#a09884", n: "Sable" },
                                                                            { c: "#c49070", g: "#945848", n: "Terracotta" }, { c: "#f4f4f4", g: "#cccccc", n: "Blanc pur" },
                                                                            { c: "#f2eee8", g: "#ccc8c0", n: "Marbre blanc" }, { c: "#e8e0d4", g: "#c0b8ac", n: "Calacatta" },
                                                                            { c: "#1a1a1a", g: "#0a0a0a", n: "Marbre noir" }, { c: "#d4c8a8", g: "#aca088", n: "Travertin" },
                                                                            { c: "#6a8868", g: "#485848", n: "Vert émeraude" }, { c: "#2c3848", g: "#181e28", n: "Bleu nuit" },
                                                                            { c: "#c4a878", g: "#9c8458", n: "Doré" }, { c: "#c8b8a0", g: "#9890888", n: "Marbre gris" }
                                                                        ].map(({ c, g, n }) => (
                                                                            <button aria-label={n} className={plannerSurfaceColors.wallColor === c ? "planner-surface-tile-swatch is-active" : "planner-surface-tile-swatch"} key={c} onClick={() => setPlannerSurfaceColors((p) => ({ ...p, wallColor: c, wallGrout: g }))} title={n} type="button">
                                                                                <span className="planner-surface-tile-thumb" style={{ "--tc": c, "--gc": g }} />
                                                                                <span className="planner-surface-tile-name">{n}</span>
                                                                            </button>
                                                                        ))}
                                                                    </div>
                                                                    <p className="planner-surface-section-head">Couleur joint</p>
                                                                    <div className="planner-surface-grout-row">
                                                                        {[
                                                                            { c: "#f0ece6", n: "Blanc" }, { c: "#d8d4cc", n: "Ivoire" }, { c: "#b8b4ac", n: "Gris pâle" },
                                                                            { c: "#909088", n: "Gris moyen" }, { c: "#605e58", n: "Gris foncé" }, { c: "#2a2826", n: "Noir" },
                                                                            { c: "#c8b8a0", n: "Sable" }, { c: "#8c7c6c", n: "Taupe" }
                                                                        ].map(({ c, n }) => (
                                                                            <button aria-label={n} className={plannerSurfaceColors.wallGrout === c ? "planner-surface-grout-swatch is-active" : "planner-surface-grout-swatch"} key={c} type="button" title={n} style={{ "--gc": c }} onClick={() => setPlannerSurfaceColors((p) => ({ ...p, wallGrout: c }))} />
                                                                        ))}
                                                                    </div>
                                                                </>
                                                            )}
                                                        </>

                                                    ) : surfaceActiveTab === "floor" ? (
                                                        <>
                                                            {/* Per-room target — only show when more than one room detected */}
                                                            {Array.isArray(plannerSceneLayout?.roomFaces) && plannerSceneLayout.roomFaces.length > 1 ? (
                                                                <>
                                                                    <p className="planner-surface-section-head">{language === "en" ? "Apply to" : "Appliquer sur"}</p>
                                                                    <div className="planner-surface-chip-row" style={{ flexWrap: "wrap" }}>
                                                                        {(() => {
                                                                            const cur = plannerSurfaceColors.floorTargets;
                                                                            const isArr = Array.isArray(cur);
                                                                            const allActive = !cur || cur === "all";
                                                                            const faceCount = plannerSceneLayout.roomFaces.length;
                                                                            const numbering = computeRoomNumbering(faceCount, roomGroups);
                                                                            // Build chips: one per logical room (= per group anchor).
                                                                            // Each chip carries the full list of polyIndexes it covers,
                                                                            // so toggling adds/removes all of them at once.
                                                                            const groupKeyToPolyIndexes = new Map();
                                                                            numbering.forEach((entry, polyIdx) => {
                                                                                if (!groupKeyToPolyIndexes.has(entry.groupKey)) {
                                                                                    groupKeyToPolyIndexes.set(entry.groupKey, { displayNumber: entry.displayNumber, polyIndexes: [] });
                                                                                }
                                                                                groupKeyToPolyIndexes.get(entry.groupKey).polyIndexes.push(polyIdx);
                                                                            });
                                                                            const chipDescriptors = [{ id: "all", label: language === "en" ? "All rooms" : "Toutes les pièces", polyIndexes: null }];
                                                                            Array.from(groupKeyToPolyIndexes.entries())
                                                                                .sort((a, b) => a[1].displayNumber - b[1].displayNumber)
                                                                                .forEach(([groupKey, info]) => {
                                                                                    chipDescriptors.push({
                                                                                        id: groupKey,
                                                                                        label: `${language === "en" ? "Room" : "Pièce"} ${info.displayNumber}${info.polyIndexes.length > 1 ? " ⌘" : ""}`,
                                                                                        polyIndexes: info.polyIndexes
                                                                                    });
                                                                                });
                                                                            return chipDescriptors.map(({ id, label, polyIndexes }) => {
                                                                                let active;
                                                                                if (id === "all") {
                                                                                    active = allActive;
                                                                                } else {
                                                                                    active = isArr && polyIndexes.every((p) => cur.includes(p));
                                                                                }
                                                                                return (
                                                                                    <button
                                                                                        className={active ? "planner-surface-chip is-active" : "planner-surface-chip"}
                                                                                        key={id}
                                                                                        type="button"
                                                                                        onClick={() => {
                                                                                            if (id === "all") {
                                                                                                setPlannerSurfaceColors((p) => ({ ...p, floorTargets: "all" }));
                                                                                            } else {
                                                                                                setPlannerSurfaceColors((p) => {
                                                                                                    const prev = Array.isArray(p.floorTargets) ? p.floorTargets : [];
                                                                                                    const allPresent = polyIndexes.every((idx) => prev.includes(idx));
                                                                                                    const next = allPresent
                                                                                                        ? prev.filter((v) => !polyIndexes.includes(v))
                                                                                                        : [...new Set([...prev, ...polyIndexes])];
                                                                                                    return { ...p, floorTargets: next.length ? next : "all" };
                                                                                                });
                                                                                            }
                                                                                        }}
                                                                                    >{label}</button>
                                                                                );
                                                                            });
                                                                        })()}
                                                                    </div>
                                                                    {/* Merge / unmerge controls — only meaningful when ≥2 chips are selected
                                                                        or when at least one merged group exists. */}
                                                                    {(() => {
                                                                        const cur = plannerSurfaceColors.floorTargets;
                                                                        const selectedPolys = Array.isArray(cur) ? cur : [];
                                                                        const hasGroups = Array.isArray(roomGroups) && roomGroups.some((g) => Array.isArray(g) && g.length > 0);
                                                                        // Build set of selected group keys
                                                                        const faceCount = plannerSceneLayout.roomFaces.length;
                                                                        const numbering = computeRoomNumbering(faceCount, roomGroups);
                                                                        const selectedGroupKeys = new Set(selectedPolys.map((idx) => numbering[idx]?.groupKey).filter(Boolean));
                                                                        const canMerge = selectedGroupKeys.size >= 2;
                                                                        const canUnmerge = selectedGroupKeys.size === 1 && Array.from(selectedGroupKeys)[0]?.startsWith("g");
                                                                        if (!canMerge && !canUnmerge && !hasGroups) return null;
                                                                        return (
                                                                            <div className="planner-surface-chip-row" style={{ flexWrap: "wrap", marginTop: 4 }}>
                                                                                {canMerge ? (
                                                                                    <button
                                                                                        className="planner-surface-chip"
                                                                                        type="button"
                                                                                        onClick={() => {
                                                                                            // Merge all selected polys (across their existing groups) into one new group.
                                                                                            const polysToMerge = new Set(selectedPolys);
                                                                                            // Also pull in any siblings of existing merged groups touched by the selection.
                                                                                            (Array.isArray(roomGroups) ? roomGroups : []).forEach((g) => {
                                                                                                if (Array.isArray(g) && g.some((p) => polysToMerge.has(p))) {
                                                                                                    g.forEach((p) => polysToMerge.add(p));
                                                                                                }
                                                                                            });
                                                                                            const remaining = (Array.isArray(roomGroups) ? roomGroups : [])
                                                                                                .map((g) => Array.isArray(g) ? g.filter((p) => !polysToMerge.has(p)) : [])
                                                                                                .filter((g) => g.length > 1);
                                                                                            setRoomGroups([...remaining, Array.from(polysToMerge).sort((a, b) => a - b)]);
                                                                                        }}
                                                                                        title={language === "en" ? "Treat these rooms as one" : "Considérer comme une seule pièce"}
                                                                                    >🔗 {language === "en" ? "Merge selection" : "Fusionner la sélection"}</button>
                                                                                ) : null}
                                                                                {canUnmerge ? (
                                                                                    <button
                                                                                        className="planner-surface-chip"
                                                                                        type="button"
                                                                                        onClick={() => {
                                                                                            // Remove the group that owns all selected polys.
                                                                                            const gKey = Array.from(selectedGroupKeys)[0];
                                                                                            const gIdx = parseInt(gKey.slice(1), 10);
                                                                                            setRoomGroups((groups) => (Array.isArray(groups) ? groups : []).filter((_g, idx) => idx !== gIdx));
                                                                                            // Drop targeting so the user can re-pick.
                                                                                            setPlannerSurfaceColors((p) => ({ ...p, floorTargets: "all" }));
                                                                                        }}
                                                                                        title={language === "en" ? "Split the merged room back into pieces" : "Séparer la pièce fusionnée"}
                                                                                    >✂️ {language === "en" ? "Unmerge" : "Séparer"}</button>
                                                                                ) : null}
                                                                                {hasGroups && !canMerge && !canUnmerge ? (
                                                                                    <button
                                                                                        className="planner-surface-chip"
                                                                                        type="button"
                                                                                        onClick={() => setRoomGroups([])}
                                                                                        title={language === "en" ? "Clear every room merge" : "Effacer toutes les fusions"}
                                                                                    >↺ {language === "en" ? "Reset merges" : "Annuler toutes les fusions"}</button>
                                                                                ) : null}
                                                                            </div>
                                                                        );
                                                                    })()}
                                                                </>
                                                            ) : null}

                                                            {/* Mode selector */}
                                                            <div className="planner-surface-mode-row">
                                                                <button
                                                                    className={plannerSurfaceColors.floorMaterialMode === "bois" ? "planner-surface-mode-btn is-active" : "planner-surface-mode-btn"}
                                                                    type="button"
                                                                    onClick={() => setPlannerSurfaceColors((p) => ({
                                                                        ...p,
                                                                        floorMaterialMode: "bois",
                                                                        floorPose: "wood_plank",
                                                                        floorTilePose: p.floorPose,
                                                                        floorTileWFt: 4, floorTileHFt: 0.25,
                                                                        floorTileWPx: 208, floorTileHPx: 13
                                                                    }))}
                                                                >
                                                                    <span className="planner-surface-mode-icon">🪵</span>
                                                                    <span>Bois</span>
                                                                </button>
                                                                <button
                                                                    className={plannerSurfaceColors.floorMaterialMode !== "bois" ? "planner-surface-mode-btn is-active" : "planner-surface-mode-btn"}
                                                                    type="button"
                                                                    onClick={() => setPlannerSurfaceColors((p) => ({
                                                                        ...p,
                                                                        floorMaterialMode: "carrelage",
                                                                        floorPose: p.floorTilePose || "straight",
                                                                        floorTileWFt: 1, floorTileHFt: 1,
                                                                        floorTileWPx: 52, floorTileHPx: 52
                                                                    }))}
                                                                >
                                                                    <span className="planner-surface-mode-icon">🪨</span>
                                                                    <span>Carrelage</span>
                                                                </button>
                                                            </div>

                                                            {plannerSurfaceColors.floorMaterialMode === "bois" ? (
                                                                <>
                                                                    <p className="planner-surface-section-head">Essence de bois</p>
                                                                    <div className="planner-surface-paint-grid">
                                                                        {FLOOR_WOOD_COLORS.map(({ c, n }) => (
                                                                            <button
                                                                                key={c}
                                                                                className={plannerSurfaceColors.floorColor === c ? "planner-surface-paint-swatch is-active" : "planner-surface-paint-swatch"}
                                                                                type="button"
                                                                                title={n}
                                                                                onClick={() => setPlannerSurfaceColors((p) => ({ ...p, floorColor: c }))}
                                                                            >
                                                                                <span className="planner-surface-paint-dot planner-surface-wood-dot" style={{ "--pc": c }} />
                                                                                <span className="planner-surface-paint-label">{n}</span>
                                                                            </button>
                                                                        ))}
                                                                    </div>
                                                                    <p className="planner-surface-section-head">Largeur de planche</p>
                                                                    <div className="planner-surface-chip-row" style={{ flexWrap: "wrap" }}>
                                                                        {[
                                                                            { id: "narrow", fr: "Étroite 2½″", pxW: 13, pxH: 208, ftW: 0.21, ftH: 4 },
                                                                            { id: "medium", fr: "Standard 3¼″", pxW: 17, pxH: 208, ftW: 0.27, ftH: 4 },
                                                                            { id: "wide", fr: "Large 5″", pxW: 26, pxH: 208, ftW: 0.42, ftH: 4 },
                                                                            { id: "xwide", fr: "X-Large 7″", pxW: 36, pxH: 208, ftW: 0.58, ftH: 4 }
                                                                        ].map(({ id, fr, pxW, pxH, ftW, ftH }) => (
                                                                            <button key={id} className={plannerSurfaceColors.floorTileWPx === pxW ? "planner-surface-chip is-active" : "planner-surface-chip"} type="button"
                                                                                onClick={() => setPlannerSurfaceColors((p) => ({ ...p, floorTileWPx: pxW, floorTileHPx: pxH, floorTileWFt: ftW, floorTileHFt: ftH }))}>{fr}</button>
                                                                        ))}
                                                                    </div>
                                                                    <p className="planner-surface-section-head">Fini</p>
                                                                    <div className="planner-surface-chip-row">
                                                                        {[{ id: "mat", fr: "Huilé" }, { id: "satiné", fr: "Satiné" }, { id: "lustré", fr: "Vitrifié" }].map(({ id, fr }) => (
                                                                            <button className={plannerSurfaceColors.floorFinish === id ? "planner-surface-chip is-active" : "planner-surface-chip"} key={id} type="button" onClick={() => setPlannerSurfaceColors((p) => ({ ...p, floorFinish: id }))}>{fr}</button>
                                                                        ))}
                                                                    </div>
                                                                </>
                                                            ) : (
                                                                <>
                                                                    {/* ── CARRELAGE MODE ── */}
                                                                    <p className="planner-surface-section-head">Fini</p>
                                                                    <div className="planner-surface-chip-row">
                                                                        {[{ id: "mat", fr: "Mat" }, { id: "satiné", fr: "Satiné" }, { id: "lustré", fr: "Lustré" }, { id: "porcelaine", fr: "Porcelaine" }].map(({ id, fr }) => (
                                                                            <button className={plannerSurfaceColors.floorFinish === id ? "planner-surface-chip is-active" : "planner-surface-chip"} key={id} type="button" onClick={() => setPlannerSurfaceColors((p) => ({ ...p, floorFinish: id }))}>{fr}</button>
                                                                        ))}
                                                                    </div>
                                                                    <p className="planner-surface-section-head">Pose</p>
                                                                    <div className="planner-surface-chip-row" style={{ flexWrap: "wrap" }}>
                                                                        {[
                                                                            { id: "straight", fr: "Droite" }, { id: "subway_offset", fr: "Brique ½" }, { id: "herringbone", fr: "Chevrons" },
                                                                            { id: "hexagonal", fr: "Hexagone" }, { id: "diagonal", fr: "Diagonal" }, { id: "mosaic", fr: "Mosaïque" },
                                                                            { id: "marble", fr: "Marbre naturel" }, { id: "marble_striped", fr: "Marbre veiné" }
                                                                        ].map(({ id, fr }) => (
                                                                            <button className={plannerSurfaceColors.floorPose === id ? "planner-surface-chip is-active" : "planner-surface-chip"} key={id} type="button" onClick={() => setPlannerSurfaceColors((p) => ({ ...p, floorPose: id }))}>{fr}</button>
                                                                        ))}
                                                                    </div>
                                                                    <p className="planner-surface-section-head">Format</p>
                                                                    <div className="planner-surface-chip-row" style={{ flexWrap: "wrap" }}>
                                                                        {[
                                                                            { id: "mosaic", fr: "Mosaïque 2×2", ftW: 0.167, ftH: 0.167, pxW: 12, pxH: 12, gp: 1 },
                                                                            { id: "medium", fr: "12×12 po", ftW: 1.0, ftH: 1.0, pxW: 52, pxH: 52, gp: 1 },
                                                                            { id: "large", fr: "12×24 po", ftW: 1.0, ftH: 2.0, pxW: 52, pxH: 104, gp: 1 },
                                                                            { id: "xl", fr: "24×24 po", ftW: 2.0, ftH: 2.0, pxW: 104, pxH: 104, gp: 1 },
                                                                            { id: "xxl", fr: "24×48 po", ftW: 2.0, ftH: 4.0, pxW: 104, pxH: 208, gp: 1 },
                                                                            { id: "xxxl", fr: "48×48 po", ftW: 4.0, ftH: 4.0, pxW: 208, pxH: 208, gp: 1 }
                                                                        ].map(({ id, fr, ftW, ftH, pxW, pxH, gp }) => (
                                                                            <button className={plannerSurfaceColors.floorFormatId === id ? "planner-surface-chip is-active" : "planner-surface-chip"} key={id} type="button" onClick={() => setPlannerSurfaceColors((p) => ({ ...p, floorFormatId: id, floorTileWFt: ftW, floorTileHFt: ftH, floorTileWPx: pxW, floorTileHPx: pxH, floorGroutPx: gp }))}>{fr}</button>
                                                                        ))}
                                                                    </div>
                                                                    <p className="planner-surface-section-head">Couleur tuile</p>
                                                                    <div className="planner-surface-tile-grid">
                                                                        {[
                                                                            { c: "#cbb292", g: "#9a8468", n: "Sable chêne" }, { c: "#bea07e", g: "#8e7054", n: "Caramel" },
                                                                            { c: "#9a7554", g: "#6a4530", n: "Noyer" }, { c: "#7a5c40", g: "#4a3020", n: "Bois foncé" },
                                                                            { c: "#f0ece4", g: "#c0bcb4", n: "Marbre blanc" }, { c: "#d4cfc8", g: "#a09898", n: "Pierre grise" },
                                                                            { c: "#b8b4ae", g: "#848280", n: "Ardoise" }, { c: "#6c6864", g: "#3c3834", n: "Ardoise foncé" },
                                                                            { c: "#e0d4c0", g: "#b0a490", n: "Travertin" }, { c: "#c4b8a4", g: "#947868", n: "Calcaire" },
                                                                            { c: "#2a2420", g: "#1a1410", n: "Noir" }, { c: "#f5f3ef", g: "#cccccc", n: "Blanc mat" }
                                                                        ].map(({ c, g, n }) => (
                                                                            <button aria-label={n} className={plannerSurfaceColors.floorColor === c ? "planner-surface-tile-swatch is-active" : "planner-surface-tile-swatch"} key={c} onClick={() => setPlannerSurfaceColors((p) => ({ ...p, floorColor: c, floorGrout: g }))} title={n} type="button">
                                                                                <span className="planner-surface-tile-thumb" style={{ "--tc": c, "--gc": g }} />
                                                                                <span className="planner-surface-tile-name">{n}</span>
                                                                            </button>
                                                                        ))}
                                                                    </div>
                                                                    <p className="planner-surface-section-head">Couleur joint</p>
                                                                    <div className="planner-surface-grout-row">
                                                                        {[
                                                                            { c: "#f0ece6", n: "Blanc" }, { c: "#d8d4cc", n: "Ivoire" }, { c: "#b8b4ac", n: "Gris pâle" },
                                                                            { c: "#909088", n: "Gris moyen" }, { c: "#605e58", n: "Gris foncé" }, { c: "#2a2826", n: "Noir" },
                                                                            { c: "#c8b8a0", n: "Sable" }, { c: "#8c7c6c", n: "Taupe" }
                                                                        ].map(({ c, n }) => (
                                                                            <button aria-label={n} className={plannerSurfaceColors.floorGrout === c ? "planner-surface-grout-swatch is-active" : "planner-surface-grout-swatch"} key={c} type="button" title={n} style={{ "--gc": c }} onClick={() => setPlannerSurfaceColors((p) => ({ ...p, floorGrout: c }))} />
                                                                        ))}
                                                                    </div>
                                                                </>
                                                            )}
                                                        </>

                                                    ) : (
                                                        <>
                                                            {/* ════ ARMOIRES TAB ════ */}
                                                            <p className="planner-surface-section-head">Style de porte</p>
                                                            <div className="planner-surface-chip-row">
                                                                {[{ id: "standard", fr: "Panneaux plats" }, { id: "shaker", fr: "Shaker" }, { id: "glass", fr: "Vitrée" }].map(({ id, fr }) => (
                                                                    <button className={plannerSurfaceColors.cabinetDoorStyle === id ? "planner-surface-chip is-active" : "planner-surface-chip"} key={id} type="button" onClick={() => setPlannerSurfaceColors((p) => ({ ...p, cabinetDoorStyle: id }))}>{fr}</button>
                                                                ))}
                                                            </div>
                                                            <p className="planner-surface-section-head">Style de poignée</p>
                                                            <div className="planner-surface-chip-row">
                                                                {[{ id: "bar", fr: "Barre" }, { id: "knob", fr: "Bouton" }, { id: "cup", fr: "Coupe" }, { id: "none", fr: "Aucune" }].map(({ id, fr }) => (
                                                                    <button className={plannerSurfaceColors.cabinetHandleStyle === id ? "planner-surface-chip is-active" : "planner-surface-chip"} key={id} type="button" onClick={() => setPlannerSurfaceColors((p) => ({ ...p, cabinetHandleStyle: id }))}>{fr}</button>
                                                                ))}
                                                            </div>
                                                            <p className="planner-surface-section-head">Couleur d'armoire</p>
                                                            <div className="planner-surface-paint-grid">
                                                                {[
                                                                    { c: "#f5f2ec", n: "Blanc classique" }, { c: "#f0ece0", n: "Crème" }, { c: "#e0d8c8", n: "Lin pâle" },
                                                                    { c: "#c8c0a8", n: "Greige" }, { c: "#9a8c78", n: "Taupe" }, { c: "#5a4a38", n: "Espresso" },
                                                                    { c: "#2a2420", n: "Noir mat" }, { c: "#3a4c40", n: "Vert forêt" }, { c: "#2c3a4c", n: "Bleu marine" },
                                                                    { c: "#c8a878", n: "Bois naturel" }, { c: "#b09060", n: "Noyer" }, { c: "#7a6048", n: "Acajou" }
                                                                ].map(({ c, n }) => (
                                                                    <button key={c} className={plannerSurfaceColors.cabinetColor === c ? "planner-surface-paint-swatch is-active" : "planner-surface-paint-swatch"} type="button" title={n}
                                                                        onClick={() => setPlannerSurfaceColors((p) => ({ ...p, cabinetColor: c }))}>
                                                                        <span className="planner-surface-paint-dot" style={{ "--pc": c }} />
                                                                        <span className="planner-surface-paint-label">{n}</span>
                                                                    </button>
                                                                ))}
                                                            </div>
                                                        </>
                                                    )}

                                                    {/* ── THEMES (style presets) — collapsible, secondary ── */}
                                                    <div className={isSurfacePresetsOpen ? "planner-surface-themes is-open" : "planner-surface-themes"}>
                                                        <button
                                                            className="planner-surface-themes-toggle"
                                                            type="button"
                                                            onClick={() => setIsSurfacePresetsOpen((c) => !c)}
                                                            aria-expanded={isSurfacePresetsOpen ? "true" : "false"}
                                                        >
                                                            <span className="planner-surface-themes-toggle-icon" aria-hidden="true">{isSurfacePresetsOpen ? "▾" : "▸"}</span>
                                                            <span className="planner-surface-themes-toggle-label">✨ {language === "en" ? "Quick themes" : "Thèmes prêts"}</span>
                                                            <span className="planner-surface-themes-toggle-hint">{language === "en" ? "1-click finish" : "1 clic"}</span>
                                                        </button>
                                                        {isSurfacePresetsOpen ? (
                                                            <div className="planner-surface-themes-grid">
                                                                {SURFACE_STYLE_PRESETS.map((preset) => (
                                                                    <button
                                                                        className="planner-surface-theme-btn"
                                                                        key={preset.id}
                                                                        type="button"
                                                                        onClick={() => setPlannerSurfaceColors((p) => ({ ...p, ...preset.surface }))}
                                                                        title={preset.name}
                                                                    >
                                                                        <span className="planner-surface-theme-icon">{preset.emoji}</span>
                                                                        <span className="planner-surface-theme-name">{preset.name}</span>
                                                                    </button>
                                                                ))}
                                                            </div>
                                                        ) : null}
                                                    </div>
                                                </div>
                                            ) : null}

                                        </div>
                                        ) : null}

                                    </div>

                                    <div className="canvas-stage planner-canvas-stage" ref={canvasStageRef}>
                                        {viewMode === "3d" ? (
                                            <div className="planner-3d-panel">
                                                {planner3DPreview ? (
                                                    <>
                                                        <div className="planner-3d-hud-left">
                                                            <span className="planner-3d-toolbar-size">{`${planner3DPreview.widthFeet.toFixed(1).replace(/\.0$/, "")}×${planner3DPreview.depthFeet.toFixed(1).replace(/\.0$/, "")}×${planner3DPreview.heightFeet.toFixed(1).replace(/\.0$/, "")}pi`}</span>
                                                            <div className="planner-3d-toolbar-group">
                                                                {planner3DViewModeOptions.map((option) => (
                                                                    <button className={option.isActive ? "planner-3d-mode-chip is-active" : "planner-3d-mode-chip"} key={option.key} onClick={option.onClick} type="button">{option.label}</button>
                                                                ))}
                                                            </div>
                                                            <div className="planner-3d-toolbar-group">
                                                                {planner3DVisualModeOptions.map((option) => (
                                                                    <button className={option.isActive ? "planner-3d-mode-chip is-active" : "planner-3d-mode-chip"} key={option.key} onClick={option.onClick} type="button">{option.label}</button>
                                                                ))}
                                                            </div>
                                                            <div className="planner-3d-toolbar-group">
                                                                {planner3DNavigationOptions.map((option) => (
                                                                    <button className={option.isActive ? "planner-3d-mode-chip is-active" : "planner-3d-mode-chip"} key={option.key} onClick={option.onClick} type="button">{option.label}</button>
                                                                ))}
                                                            </div>
                                                        </div>
                                                        <div className="planner-3d-hud-right">
                                                            {previewNavigationMode === "camera" && plannerCameras.length > 0 ? (
                                                                <div className="planner-3d-toolbar-group planner-3d-camera-strip-inline">
                                                                    {plannerCameras.map((camera) => (
                                                                        <button className={activePreviewCameraId === camera.id ? "planner-3d-camera-chip is-active" : "planner-3d-camera-chip"} key={camera.id} onClick={() => applyPreviewCamera(camera)} type="button">{camera.label}</button>
                                                                    ))}
                                                                </div>
                                                            ) : previewNavigationMode === "walk" ? (
                                                                <div className="planner-3d-toolbar-group planner-3d-camera-strip-inline">
                                                                    {walkRooms.length === 0 ? (
                                                                        <span className="planner-3d-mode-chip" style={{ opacity: 0.6 }}>{language === "en" ? "No rooms detected" : "Aucune pièce détectée"}</span>
                                                                    ) : walkRooms.map((room) => (
                                                                        <button className={activeWalkRoomNumber === room.number ? "planner-3d-angle-chip is-active" : "planner-3d-angle-chip"} key={room.number} onClick={() => walkToRoom(room)} type="button" title={`${room.areaSqFt.toFixed(0)} pi²`}>{`${language === "en" ? "Room" : "Pièce"} ${room.number}`}</button>
                                                                    ))}
                                                                </div>
                                                            ) : previewNavigationMode === "fixed" ? (
                                                                <div className="planner-3d-toolbar-group planner-3d-camera-strip-inline">
                                                                    {fixedPreviewPresets.map((preset) => (
                                                                        <button className={fixedPreviewPresetId === preset.id ? "planner-3d-angle-chip is-active" : "planner-3d-angle-chip"} key={preset.id} onClick={() => applyFixedPreset(preset)} type="button">{language === "en" ? preset.labelEn : preset.labelFr}</button>
                                                                    ))}
                                                                </div>
                                                            ) : (
                                                                <div className="planner-3d-toolbar-group planner-3d-camera-strip-inline">
                                                                    {PREVIEW_ORBIT_PRESETS.map((preset) => (
                                                                        <button className="planner-3d-angle-chip" key={preset.id} onClick={() => applyOrbitPreset(preset)} type="button">{language === "en" ? preset.labelEn : preset.labelFr}</button>
                                                                    ))}
                                                                </div>
                                                            )}
                                                            <div className="planner-3d-toolbar-utilities">
                                                                <button onClick={() => adjust3DZoom(-1)} type="button">−</button>
                                                                <span className="planner-3d-zoom-readout">{`${Math.round(previewOrbitTarget.zoom * 100)}%`}</span>
                                                                <button onClick={() => adjust3DZoom(1)} type="button">+</button>
                                                                <button onClick={reset3DPreview} type="button">↺</button>
                                                                {canApplyPhotoMaterials ? (
                                                                    <button
                                                                        className="planner-3d-toolbar-photo-materials"
                                                                        onClick={applyPhotoMaterialsToScene}
                                                                        title={language === "en" ? "Apply materials extracted from the after-photo to walls, floor and cabinets" : "Appliquer les matières extraites de la photo après aux murs, plancher et armoires"}
                                                                        type="button"
                                                                    >
                                                                        {language === "en" ? "Materialize from photo" : "Matérialiser d'après photo"}
                                                                    </button>
                                                                ) : null}
                                                                {(activePhotoGuidance?.imageUrl || photoGuidance?.imageUrl) && typeof requestAiJson === "function" ? (
                                                                    <button
                                                                        className="planner-3d-toolbar-photo-render"
                                                                        onClick={generatePhotoRealisticRender}
                                                                        disabled={isRenderingFromPhoto || !planner3DSnapshot}
                                                                        title={language === "en" ? "Generate a photorealistic render of the 3D plan in the style of the after-photo" : "Générer un rendu photoréaliste du plan 3D dans le style de la photo après"}
                                                                        type="button"
                                                                    >
                                                                        {isRenderingFromPhoto
                                                                            ? (language === "en" ? "Rendering…" : "Rendu en cours…")
                                                                            : (language === "en" ? "Generate photo render" : "Générer rendu photo")}
                                                                    </button>
                                                                ) : null}
                                                            </div>
                                                            {photoMaterialFeedback ? (
                                                                <div className={photoMaterialFeedback.kind === "success" ? "planner-3d-photo-materials-feedback is-success" : "planner-3d-photo-materials-feedback is-info"} role="status">
                                                                    <span className="planner-3d-photo-materials-feedback-text">{photoMaterialFeedback.message}</span>
                                                                    {Array.isArray(photoMaterialFeedback.applied) && photoMaterialFeedback.applied.length > 0 ? (
                                                                        <div className="planner-3d-photo-materials-chips">
                                                                            {photoMaterialFeedback.applied.map((entry) => (
                                                                                <span className="planner-3d-photo-materials-chip" key={`${entry.surface}-${entry.categoryName}`}>
                                                                                    {entry.color ? <span className="planner-3d-photo-materials-swatch" style={{ background: entry.color }} aria-hidden="true" /> : null}
                                                                                    <strong>{entry.categoryName}</strong>
                                                                                    {entry.value ? <span>{entry.value}</span> : null}
                                                                                </span>
                                                                            ))}
                                                                        </div>
                                                                    ) : null}
                                                                    <button className="planner-3d-photo-materials-feedback-close" onClick={() => setPhotoMaterialFeedback(null)} type="button" aria-label={language === "en" ? "Dismiss" : "Fermer"}>✕</button>
                                                                </div>
                                                            ) : null}
                                                            {photoRenderError ? (
                                                                <div className="planner-3d-photo-materials-feedback is-info" role="alert">
                                                                    <span className="planner-3d-photo-materials-feedback-text">{photoRenderError}</span>
                                                                    <button className="planner-3d-photo-materials-feedback-close" onClick={() => setPhotoRenderError("")} type="button" aria-label={language === "en" ? "Dismiss" : "Fermer"}>✕</button>
                                                                </div>
                                                            ) : null}
                                                            {photoRenderResult?.imageUrl ? (
                                                                <div className="planner-photo-render-modal" role="dialog" aria-modal="true">
                                                                    <div className="planner-photo-render-modal-backdrop" onClick={() => setPhotoRenderResult(null)} />
                                                                    <div className="planner-photo-render-modal-content">
                                                                        <header className="planner-photo-render-modal-header">
                                                                            <h3>{language === "en" ? "Photorealistic render" : "Rendu photoréaliste"}</h3>
                                                                            <button className="planner-photo-render-modal-close" onClick={() => setPhotoRenderResult(null)} type="button" aria-label={language === "en" ? "Close" : "Fermer"}>✕</button>
                                                                        </header>
                                                                        <div className="planner-photo-render-compare" style={{ "--slider-pct": `${photoRenderSliderPercent}%` }}>
                                                                            <img className="planner-photo-render-base" src={planner3DSnapshot} alt={language === "en" ? "3D plan snapshot" : "Capture du plan 3D"} draggable={false} />
                                                                            <div className="planner-photo-render-overlay">
                                                                                <img src={photoRenderResult.imageUrl} alt={language === "en" ? "Photorealistic render" : "Rendu photoréaliste"} draggable={false} />
                                                                            </div>
                                                                            <div className="planner-photo-render-divider" aria-hidden="true" />
                                                                            <input
                                                                                className="planner-photo-render-slider"
                                                                                type="range"
                                                                                min="0"
                                                                                max="100"
                                                                                step="1"
                                                                                value={photoRenderSliderPercent}
                                                                                onChange={(event) => setPhotoRenderSliderPercent(Number(event.target.value))}
                                                                                aria-label={language === "en" ? "Compare slider" : "Glissière de comparaison"}
                                                                            />
                                                                            <span className="planner-photo-render-label is-left">{language === "en" ? "3D plan" : "Plan 3D"}</span>
                                                                            <span className="planner-photo-render-label is-right">{language === "en" ? "Photo render" : "Rendu photo"}</span>
                                                                        </div>
                                                                        {photoRenderResult.materialDescription ? (
                                                                            <p className="planner-photo-render-meta">{photoRenderResult.materialDescription}</p>
                                                                        ) : null}
                                                                        <footer className="planner-photo-render-modal-footer">
                                                                            <a className="planner-photo-render-download" href={photoRenderResult.imageUrl} download="photo-render.png" target="_blank" rel="noopener noreferrer">
                                                                                {language === "en" ? "Open full size" : "Ouvrir en taille réelle"}
                                                                            </a>
                                                                            <button className="planner-photo-render-regenerate" onClick={generatePhotoRealisticRender} disabled={isRenderingFromPhoto} type="button">
                                                                                {isRenderingFromPhoto
                                                                                    ? (language === "en" ? "Rendering…" : "Rendu en cours…")
                                                                                    : (language === "en" ? "Regenerate" : "Régénérer")}
                                                                            </button>
                                                                        </footer>
                                                                    </div>
                                                                </div>
                                                            ) : null}
                                                            <div className="planner-3d-hud-bottom">
                                                                <div className="planner-3d-object-input-shell">
                                                                    <input
                                                                        className="planner-3d-object-input"
                                                                        onChange={handlePlacementPromptChange}
                                                                        onKeyDown={handlePlacementPromptKeyDown}
                                                                        placeholder={language === "en" ? "Add object…" : "Ajouter objet…"}
                                                                        type="text"
                                                                        value={placementPrompt}
                                                                    />
                                                                    <button className="planner-3d-object-generate" onClick={generatePlacementFixtureFromPrompt} type="button">+</button>
                                                                </div>
                                                                {placementPromptFeedback ? <p className="planner-3d-object-hint">{placementPromptFeedback}</p> : null}
                                                            </div>
                                                        </div>
                                                        <div className={isPlacementEditorOpen ? "planner-3d-viewport-layout is-placement" : "planner-3d-viewport-layout"}>
                                                        {viewer3DMode === "photo" && hasRealPhoto3D ? (
                                                            <div className="planner-3d-stage planner-3d-stage-photo">
                                                                <PhotoPointCloudViewer
                                                                    className="planner-photo-pointcloud-viewer"
                                                                    colorImageUrl={photoReconstructionResult.colorImageUrl}
                                                                    depthImageUrl={photoReconstructionResult.depthImageUrl}
                                                                />
                                                                <p className="planner-3d-hint">{language === "en" ? "This mode renders a real 3D point cloud from the imported photo and its estimated depth map. Drag to orbit, zoom to inspect, and return to Plan volume when you need the measured shell." : "Ce mode affiche un vrai nuage de points 3D à partir de la photo importée et de sa depth map estimée. Glisse pour orbiter, zoome pour inspecter, puis reviens à Volume plan quand tu veux relire l'enveloppe mesurée."}</p>
                                                            </div>
                                                        ) : isPhoto3DPending ? (
                                                            <div className="planner-3d-stage planner-3d-stage-photo planner-3d-stage-photo-pending">
                                                                <figure className="planner-photo-reconstruction-pending-figure">
                                                                    <img alt={activePhotoGuidance?.name || (language === "en" ? "Imported reference photo" : "Photo de référence importée")} className="planner-photo-reconstruction-pending-image" src={activePhotoGuidance.imageUrl} />
                                                                </figure>
                                                                <div className="planner-photo-reconstruction-pending-copy">
                                                                    <strong>{language === "en" ? "3D reconstruction in progress" : "Reconstruction 3D en cours"}</strong>
                                                                    <p>{language === "en" ? "The imported photo stays visible while the depth map is being generated. As soon as it is ready, the real 3D view will replace this preview automatically." : "La photo importée reste visible pendant la génération de la depth map. Dès qu'elle est prête, la vue 3D réelle remplace automatiquement cet aperçu."}</p>
                                                                </div>
                                                            </div>
                                                        ) : (
                                                            <div
                                                                className={["planner-3d-stage", previewNavigationMode === "fixed" ? "is-fixed" : "", isPlacementEditorOpen ? "is-placement" : "", plannerVisualMode === "schematic" ? "is-schematic" : "is-presentation"].filter(Boolean).join(" ")}
                                                                onPointerDown={handle3DPointerDown}
                                                                onPointerMove={handle3DPointerMove}
                                                                onPointerUp={handle3DPointerUp}
                                                                onPointerLeave={handle3DPointerUp}
                                                                onWheel={handle3DWheel}
                                                                onKeyDown={handle3DKeyDown}
                                                                tabIndex={0}
                                                            >
                                                                {!planVolumeBannerDismissed && (
                                                                    <div className="planner-volume-ready-banner" role="status">
                                                                        <span className="planner-volume-ready-check" aria-hidden="true">✓</span>
                                                                        <div className="planner-volume-ready-text">
                                                                            <strong>{language === "en" ? "Plan complete — surfaces ready for estimation" : "Plan complet — surfaces prêtes pour l'estimé"}</strong>
                                                                            <span>{language === "en" ? "Decorating is optional. This 3D volume defines the wall, floor and ceiling areas used for your quote." : "La décoration est facultative. Ce volume 3D définit les surfaces de murs, plancher et plafond pour ton estimé."}</span>
                                                                        </div>
                                                                        <button className="planner-volume-ready-close" onClick={() => setPlanVolumeBannerDismissed(true)} type="button" aria-label={language === "en" ? "Dismiss" : "Fermer"}>✕</button>
                                                                    </div>
                                                                )}
                                                                <div className="planner-quick-rail planner-quick-rail-right" aria-label={language === "en" ? "Scene shortcuts" : "Raccourcis scène"}>
                                                                    <button
                                                                        className={constructionView ? "planner-quick-rail-icon is-active" : "planner-quick-rail-icon"}
                                                                        type="button"
                                                                        title={language === "en" ? "Construction view: raw drywall + interior camera" : "Vue chantier : gypse brut + caméra intérieure"}
                                                                        aria-label={language === "en" ? "Construction view" : "Vue chantier"}
                                                                        aria-pressed={constructionView}
                                                                        onClick={() => setConstructionView((v) => !v)}
                                                                    >
                                                                        <span aria-hidden="true">🏗️</span>
                                                                    </button>
                                                                    <div className={isSunPickerOpen ? "planner-quick-rail-sun is-open" : "planner-quick-rail-sun"}>
                                                                        <button
                                                                            className={sunHour < 6 || sunHour > 19 ? "planner-quick-rail-icon is-active" : "planner-quick-rail-icon"}
                                                                            type="button"
                                                                            title={language === "en" ? `Sun & time (currently ${String(sunHour).padStart(2, "0")}h)` : `Soleil et heure (actuellement ${String(sunHour).padStart(2, "0")} h)`}
                                                                            aria-label={language === "en" ? "Sun and time" : "Soleil et heure"}
                                                                            aria-expanded={isSunPickerOpen}
                                                                            onClick={() => setIsSunPickerOpen((v) => !v)}
                                                                        >
                                                                            <span aria-hidden="true">{sunHour < 6 || sunHour > 19 ? "🌙" : (sunHour < 9 || sunHour > 17 ? "🌅" : "☀️")}</span>
                                                                        </button>
                                                                        {isSunPickerOpen && (
                                                                            <div className="planner-quick-rail-sun-popover" role="dialog" aria-label={language === "en" ? "Sun time" : "Heure du soleil"}>
                                                                                <div className="planner-quick-rail-sun-label">
                                                                                    <strong>{String(sunHour).padStart(2, "0")}h</strong>
                                                                                    <span>{language === "en"
                                                                                        ? (sunHour < 6 ? "Night" : sunHour < 9 ? "Sunrise" : sunHour < 17 ? "Midday" : sunHour < 20 ? "Sunset" : "Night")
                                                                                        : (sunHour < 6 ? "Nuit" : sunHour < 9 ? "Aube" : sunHour < 17 ? "Midi" : sunHour < 20 ? "Crépuscule" : "Nuit")}</span>
                                                                                </div>
                                                                                <input
                                                                                    type="range"
                                                                                    min={0}
                                                                                    max={24}
                                                                                    step={1}
                                                                                    value={sunHour}
                                                                                    onChange={(e) => setSunHour(Number(e.target.value))}
                                                                                    aria-label={language === "en" ? "Hour" : "Heure"}
                                                                                />
                                                                                <div className="planner-quick-rail-sun-presets">
                                                                                    {[[7, language === "en" ? "Sunrise" : "Aube"], [10, language === "en" ? "Morning" : "Matin"], [13, language === "en" ? "Noon" : "Midi"], [17, language === "en" ? "Late day" : "Fin journée"], [19, language === "en" ? "Sunset" : "Crépuscule"], [22, language === "en" ? "Night" : "Nuit"]].map(([h, label]) => (
                                                                                        <button key={h} type="button" className={sunHour === h ? "is-active" : ""} onClick={() => setSunHour(h)}>{label}</button>
                                                                                    ))}
                                                                                </div>
                                                                            </div>
                                                                        )}
                                                                    </div>
                                                                    <button
                                                                        className="planner-quick-rail-icon"
                                                                        type="button"
                                                                        title={language === "en" ? "Copy floor diagnostic" : "Copier diagnostic plancher"}
                                                                        aria-label="Diagnostic"
                                                                        onClick={() => {
                                                                            const debug = (typeof window !== "undefined" ? window.__plannerFloorDebug : null) || {};
                                                                            const trace = (typeof window !== "undefined" ? window.__plannerFootprintTrace : null) || {};
                                                                            const blob = JSON.stringify({ debug, trace }, null, 2);
                                                                            try {
                                                                                navigator.clipboard.writeText(blob);
                                                                                window.alert("Diagnostic copié dans le presse-papiers. Colle-le dans le chat (Ctrl+V).");
                                                                            } catch {
                                                                                const win = window.open("", "_blank");
                                                                                if (win) {
                                                                                    win.document.body.innerText = blob;
                                                                                } else {
                                                                                    window.prompt("Copie ce texte (Ctrl+C puis Entrée) :", blob);
                                                                                }
                                                                            }
                                                                        }}
                                                                    >
                                                                        <span aria-hidden="true">🐞</span>
                                                                    </button>
                                                                </div>
                                                                <PlannerRoomScene3D additionalPlacementFixtures={additionalPlacementFixtures} className={plannerVisualMode === "schematic" ? "planner-room-scene-3d is-schematic" : "planner-room-scene-3d is-presentation"} hiddenFixtureIds={hiddenPlacementFixtureIds} interiorView={previewNavigationMode === "walk"} onGizmoScreenPos={stableGizmoScreenPos} onMultiViewSnapshotsChange={setMultiViewSnapshots} onSelectFixture={stableSelectFixture} onSnapshotChange={setPlanner3DSnapshot} onUpdateFixtureOverride={stableUpdateOverride} onWallClick={stableWallClick} orbit={previewOrbit} photoGuidance={isPhotoGuidanceEnabled ? activePhotoGuidance : null} placementAssist={isPlacementEditorOpen ? selectedPlacementAssist : null} placementModeEnabled={isPlacementEditorOpen} placementOverrides={effectivePlacementOverrides} plan={planSnapshot} selectedFixtureId={isPlacementEditorOpen ? selectedPlacementFixtureId : null} showRoomNumbers={showRoomNumbers} roomGroups={roomGroups} basementWindowIds={basementWindowIds} sunHour={sunHour} snapshotCaptureNonce={snapshotCaptureNonce} surfaceOverrides={plannerSurfaceColors} visualMode={plannerVisualMode} wallFinish={constructionView ? "drywall" : "paint"} />
                                                                {isPlacementEditorOpen && selectedPlacementFixture && gizmoScreenPos ? (
                                                                    <div
                                                                        className="planner-fixture-gizmo"
                                                                        style={{ left: `${gizmoScreenPos.x}px`, top: `${gizmoScreenPos.y}px` }}
                                                                        onPointerDown={(event) => event.stopPropagation()}
                                                                    >
                                                                        {(selectedPlacementFixture.baseY > 0 || /^(cabinetUpper|cabinetOverRange|light|convector|hood|microwave|tv|mirror)/.test(String(selectedPlacementFixture.kind || "").replace(/-manual-\d+$/i, "").replace(/-\d+$/i, ""))) ? (
                                                                            <>
                                                                                <button
                                                                                    className="planner-fixture-gizmo-btn"
                                                                                    onClick={() => adjustSelectedPlacementBaseY(0.25)}
                                                                                    type="button"
                                                                                    aria-label={language === "en" ? "Move up" : "Monter"}
                                                                                    title={language === "en" ? "Move up (+3 in)" : "Monter (+3 po)"}
                                                                                >▲</button>
                                                                                <button
                                                                                    className="planner-fixture-gizmo-btn"
                                                                                    onClick={() => adjustSelectedPlacementBaseY(-0.25)}
                                                                                    type="button"
                                                                                    aria-label={language === "en" ? "Move down" : "Descendre"}
                                                                                    title={language === "en" ? "Move down (-3 in)" : "Descendre (-3 po)"}
                                                                                >▼</button>
                                                                            </>
                                                                        ) : null}
                                                                        <button
                                                                            className="planner-fixture-gizmo-btn"
                                                                            onClick={() => rotateManualPlacementFixture(selectedPlacementFixture.id, -Math.PI / 12)}
                                                                            type="button"
                                                                            aria-label={language === "en" ? "Rotate -15°" : "Tourner -15°"}
                                                                            title={language === "en" ? "Rotate -15°" : "Tourner -15°"}
                                                                        >↺</button>
                                                                        <button
                                                                            className="planner-fixture-gizmo-btn"
                                                                            onClick={() => rotateManualPlacementFixture(selectedPlacementFixture.id, Math.PI / 12)}
                                                                            type="button"
                                                                            aria-label={language === "en" ? "Rotate +15°" : "Tourner +15°"}
                                                                            title={language === "en" ? "Rotate +15°" : "Tourner +15°"}
                                                                        >↻</button>
                                                                        <button
                                                                            className="planner-fixture-gizmo-btn planner-fixture-gizmo-btn-danger"
                                                                            onClick={() => removeSelectedPlacementFixtureRef.current?.()}
                                                                            type="button"
                                                                            aria-label={language === "en" ? "Delete" : "Supprimer"}
                                                                            title={language === "en" ? "Delete" : "Supprimer"}
                                                                        >🗑</button>
                                                                    </div>
                                                                ) : null}
                                                                {isPlacementEditorOpen && selectedPlacementFixture && gizmoScreenPos?.topEdgeY != null && /^(cabinet|cabinetUpper|cabinetPantry|cabinetOverRange|vanity|island)/.test(String(selectedPlacementFixture.kind || "").replace(/-manual-\d+$/i, "").replace(/-\d+$/i, "")) ? (
                                                                    <>
                                                                        <div
                                                                            className="planner-resize-handle planner-resize-handle-top"
                                                                            style={{ left: `${gizmoScreenPos.topEdgeX}px`, top: `${gizmoScreenPos.topEdgeY}px` }}
                                                                            onPointerDown={(e) => startHeightResize(e, "top")}
                                                                            onPointerMove={moveHeightResize}
                                                                            onPointerUp={endHeightResize}
                                                                            title={language === "en" ? "Drag ↕ to resize height from top" : "Glisser ↕ pour ajuster la hauteur par le haut"}
                                                                        />
                                                                        <div
                                                                            className="planner-resize-handle planner-resize-handle-bottom"
                                                                            style={{ left: `${gizmoScreenPos.bottomX}px`, top: `${gizmoScreenPos.bottomY}px` }}
                                                                            onPointerDown={(e) => startHeightResize(e, "bottom")}
                                                                            onPointerMove={moveHeightResize}
                                                                            onPointerUp={endHeightResize}
                                                                            title={language === "en" ? "Drag ↕ to resize height from bottom" : "Glisser ↕ pour ajuster la hauteur par le bas"}
                                                                        />
                                                                    </>
                                                                ) : null}
                                                                {wallContextMenu && plannerSceneLayout?.walls?.[wallContextMenu.wallIndex] ? (
                                                                    <div
                                                                        className="planner-wall-context-menu"
                                                                        onPointerDown={(event) => event.stopPropagation()}
                                                                    >
                                                                        <div className="planner-wall-context-menu-header">
                                                                            {language === "en" ? `Wall ${wallContextMenu.wallIndex + 1}` : `Mur ${wallContextMenu.wallIndex + 1}`}
                                                                            <span className="planner-wall-context-menu-len">
                                                                                {(plannerSceneLayout.walls[wallContextMenu.wallIndex].length || 0).toFixed(1)} ft
                                                                            </span>
                                                                            <button className="planner-wall-context-menu-close" onClick={() => setWallContextMenu(null)} type="button" aria-label="Close">✕</button>
                                                                        </div>
                                                                        <div className="planner-wall-context-menu-actions">
                                                                            <button
                                                                                className="planner-wall-context-action planner-wall-context-action-primary"
                                                                                onClick={() => {
                                                                                    fillWallWithCabinets({ wallIndex: wallContextMenu.wallIndex, includeBase: true, includeUpper: true });
                                                                                    setWallContextMenu(null);
                                                                                }}
                                                                                type="button"
                                                                                title={language === "en" ? "Fill the wall with base + upper cabinets" : "Remplir le mur d'armoires basses + hautes"}
                                                                            >
                                                                                <span className="planner-wall-context-action-icon">🪛</span>
                                                                                <span>{language === "en" ? "Cabinets (full)" : "Armoires complètes"}</span>
                                                                            </button>
                                                                            <button
                                                                                className="planner-wall-context-action"
                                                                                onClick={() => {
                                                                                    fillWallWithCabinets({ wallIndex: wallContextMenu.wallIndex, includeBase: true, includeUpper: false });
                                                                                    setWallContextMenu(null);
                                                                                }}
                                                                                type="button"
                                                                            >
                                                                                <span className="planner-wall-context-action-icon">🧱</span>
                                                                                <span>{language === "en" ? "Base only" : "Basses"}</span>
                                                                            </button>
                                                                            <button
                                                                                className="planner-wall-context-action"
                                                                                onClick={() => {
                                                                                    fillWallWithCabinets({ wallIndex: wallContextMenu.wallIndex, includeBase: false, includeUpper: true });
                                                                                    setWallContextMenu(null);
                                                                                }}
                                                                                type="button"
                                                                            >
                                                                                <span className="planner-wall-context-action-icon">🔝</span>
                                                                                <span>{language === "en" ? "Upper only" : "Hautes"}</span>
                                                                            </button>
                                                                            <button
                                                                                className="planner-wall-context-action"
                                                                                onClick={() => {
                                                                                    focusCameraOnWall(wallContextMenu.wallIndex);
                                                                                    setWallContextMenu(null);
                                                                                }}
                                                                                type="button"
                                                                                title={language === "en" ? "Move the camera to face this wall" : "Recentre la caméra sur ce mur"}
                                                                            >
                                                                                <span className="planner-wall-context-action-icon">🔍</span>
                                                                                <span>{language === "en" ? "Focus this wall" : "Cadrer ce mur"}</span>
                                                                            </button>
                                                                        </div>
                                                                    </div>
                                                                ) : null}
                                                                <p className="planner-3d-hint">{isPlacementEditorOpen
                                                                    ? (previewNavigationMode === "fixed"
                                                                        ? (language === "en" ? "Fixed angle stays locked while placement mode is open. Drag a block inside the room and watch the floor guides for wall snap and clearance." : "L'angle figé reste verrouillé pendant le mode placement. Glisse un bloc dans la pièce et regarde les traits au sol pour l'aimantation murale et le dégagement.")
                                                                        : (language === "en" ? "Placement mode is open. Drag a block inside the room and watch the floor guides for wall snap and clearance." : "Le mode placement est ouvert. Glisse un bloc dans la pièce et regarde les traits au sol pour l'aimantation murale et le dégagement."))
                                                                    : previewNavigationMode === "camera" && plannerCameras.length > 0
                                                                    ? (language === "en" ? "Use previous/next to jump between saved viewpoints, or drag directly on the volume to move the camera view yourself immediately." : "Utilise précédent/suivant pour sauter entre les points de vue enregistrés, ou glisse directement sur le volume pour déplacer toi-même la vue caméra immédiatement.")
                                                                    : plannerVisualMode === "schematic"
                                                                        ? (language === "en" ? "Schematic mode keeps guides, edges, and room logic readable for layout review. Switch back to Presentation when you want the room to feel client-facing." : "Le mode schéma garde les guides, les arêtes et la logique de la pièce lisibles pour valider l'aménagement. Reviens à Présentation quand tu veux une vue plus client-facing.")
                                                                    : hasPhotoGuidance && isPhotoGuidanceEnabled
                                                                        ? (language === "en" ? "This view is now a full 3D room model. Drag to orbit around the shell and inspect the fixed blocks placed inside the room from the reference photo and the measured plan." : "Cette vue est maintenant une vraie piece 3D complete. Glisse pour orbiter autour de l'enveloppe et inspecter les blocs fixes places dans la piece a partir de la photo de reference et du plan mesure.")
                                                                    : previewNavigationMode === "fixed"
                                                                        ? (language === "en" ? "Presentation mode locks a cleaner hero angle by default. Click a door in edit mode, then choose hinge side and inward or outward swing to control how it opens." : "Le mode présentation verrouille par défaut un angle hero plus propre. Clique une porte en mode édition, puis choisis la charnière et l'ouverture intérieure ou extérieure pour contrôler son ouverture.")
                                                                        : (language === "en" ? "Click and drag to place the room at the angle you want. Use the quick angles only as shortcuts." : "Clique et glisse pour placer la pièce à l'angle que tu veux. Utilise les angles rapides seulement comme raccourcis.")}</p>
                                                            </div>
                                                        )}
                                                        {isPlacementEditorOpen ? (
                                                            <div className="planner-3d-hud-placement planner-3d-hud-redesigned" style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
                                                                {/* === HERO SELECTION CARD === */}
                                                                <div style={{ padding: "12px 14px", borderRadius: "12px", background: "linear-gradient(180deg, rgba(70,110,160,0.22), rgba(40,70,110,0.18))", border: "1px solid rgba(120,160,210,0.25)", boxShadow: "0 6px 18px rgba(0,0,0,0.25)" }}>
                                                                    {selectedPlacementFixture ? (
                                                                        <>
                                                                            <div style={{ display: "flex", alignItems: "center", gap: "10px", marginBottom: "4px" }}>
                                                                                <span style={{ fontSize: "22px", lineHeight: 1 }}>📦</span>
                                                                                <strong style={{ fontSize: "14px", color: "#f1f6ff", letterSpacing: "0.2px" }}>{selectedPlacementFixture.label}</strong>
                                                                            </div>
                                                                            <div style={{ display: "flex", gap: "6px", flexWrap: "wrap", marginTop: "6px" }}>
                                                                                <span style={{ fontSize: "10.5px", padding: "3px 7px", borderRadius: "10px", background: "rgba(255,255,255,0.08)", fontVariantNumeric: "tabular-nums", color: "#dce4f0" }}>{`L ${selectedPlacementFixture.width.toFixed(1)} pi`}</span>
                                                                                <span style={{ fontSize: "10.5px", padding: "3px 7px", borderRadius: "10px", background: "rgba(255,255,255,0.08)", fontVariantNumeric: "tabular-nums", color: "#dce4f0" }}>{`P ${selectedPlacementFixture.depth.toFixed(1)} pi`}</span>
                                                                                <span style={{ fontSize: "10.5px", padding: "3px 7px", borderRadius: "10px", background: "rgba(255,255,255,0.08)", fontVariantNumeric: "tabular-nums", color: "#dce4f0" }}>{`H ${selectedPlacementFixture.height.toFixed(1)} pi`}</span>
                                                                                <span style={{ fontSize: "10.5px", padding: "3px 7px", borderRadius: "10px", background: "rgba(255,255,255,0.08)", fontVariantNumeric: "tabular-nums", color: "#dce4f0" }}>{`${Math.round(((selectedPlacementFixture.yaw || 0) * 180 / Math.PI) % 360)}°`}</span>
                                                                            </div>
                                                                        </>
                                                                    ) : (
                                                                        <div style={{ display: "flex", alignItems: "center", gap: "8px", color: "rgba(220,230,250,0.7)", fontSize: "12.5px" }}>
                                                                            <span style={{ fontSize: "18px" }}>✋</span>
                                                                            <span>{language === "en" ? "Click a block to edit it" : "Clique un bloc à modifier"}</span>
                                                                        </div>
                                                                    )}
                                                                </div>

                                                                {/* === TABS === */}
                                                                <div style={{ display: "flex", gap: "2px", padding: "3px", borderRadius: "10px", background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.06)" }}>
                                                                    {[
                                                                        { id: "transform", icon: "↔", fr: "Forme", en: "Shape" },
                                                                        { id: "style", icon: "🎨", fr: "Style", en: "Style" },
                                                                        { id: "layers", icon: "▦", fr: "Calques", en: "Layers" },
                                                                        { id: "help", icon: "⌨", fr: "Aide", en: "Help" }
                                                                    ].map((tab) => {
                                                                        const active = activeHudTab === tab.id;
                                                                        return (
                                                                            <button
                                                                                key={tab.id}
                                                                                type="button"
                                                                                onClick={() => setActiveHudTab(tab.id)}
                                                                                style={{ flex: 1, padding: "7px 4px", border: "none", borderRadius: "7px", background: active ? "linear-gradient(180deg, rgba(120,170,230,0.28), rgba(70,120,190,0.22))" : "transparent", color: active ? "#f1f6ff" : "rgba(200,210,230,0.65)", fontSize: "11px", fontWeight: active ? 600 : 500, cursor: "pointer", display: "flex", flexDirection: "column", alignItems: "center", gap: "2px", transition: "background 120ms ease, color 120ms ease", boxShadow: active ? "0 2px 6px rgba(0,0,0,0.18) inset" : "none" }}
                                                                            >
                                                                                <span style={{ fontSize: "13px", lineHeight: 1 }}>{tab.icon}</span>
                                                                                <span>{language === "en" ? tab.en : tab.fr}</span>
                                                                            </button>
                                                                        );
                                                                    })}
                                                                </div>

                                                                {/* === TAB CONTENT === */}
                                                                {activeHudTab === "transform" ? (
                                                                <>
                                                                {selectedPlacementAssist ? (
                                                                    <div className="planner-3d-selection-guidance">
                                                                        <div className="planner-3d-selection-guidance-grid">
                                                                            {planner3DSelectionGuideItems.map((item) => (
                                                                                <div className={item.tone === "accent" ? "planner-3d-guide-chip is-accent" : item.tone === "collision" ? "planner-3d-guide-chip is-danger" : item.tone === "tight" ? "planner-3d-guide-chip is-warning" : "planner-3d-guide-chip"} key={item.key}>
                                                                                    <span>{item.label}</span>
                                                                                    <strong>{item.value}</strong>
                                                                                </div>
                                                                            ))}
                                                                        </div>
                                                                        <p className={selectedPlacementAssist.status === "collision" ? "planner-3d-selection-feedback is-danger" : selectedPlacementAssist.status === "tight" ? "planner-3d-selection-feedback is-warning" : "planner-3d-selection-feedback"}>{selectedPlacementAssist.feedback}</p>
                                                                    </div>
                                                                ) : null}
                                                                {selectedPlacementFixture ? (
                                                                    <div className="planner-3d-selection-controls">
                                                                        {planner3DSelectionDimensionGroups.map((group) => (
                                                                            <div className="planner-3d-stepper-group" key={group.key}>
                                                                                <span>{group.label}</span>
                                                                                <div className="planner-3d-stepper-row">
                                                                                    <div className="planner-3d-stepper-actions">
                                                                                        <button onClick={group.decrease} type="button">{group.decreaseLabel || "−"}</button>
                                                                                        <button onClick={group.increase} type="button">{group.increaseLabel || "+"}</button>
                                                                                    </div>
                                                                                    <input className="planner-3d-dimension-input" defaultValue={group.isRotation ? `${group.currentValue}°` : group.currentValue.toFixed(1)} key={`${group.key}-${group.isRotation ? group.currentValue : group.currentValue.toFixed(1)}`} onBlur={(e) => group.onDirectInput(e.target.value.replace("°", ""))} onKeyDown={(e) => { if (e.key === "Enter") { e.target.blur(); } }} type="text" />
                                                                                </div>
                                                                                {group.isRotation ? (<input className="planner-3d-rotation-slider" max="360" min="0" onChange={(e) => group.onDirectInput(e.target.value)} step="5" type="range" value={group.currentValue} />) : null}
                                                                            </div>
                                                                        ))}
                                                                    </div>
                                                                ) : null}
                                                                {planner3DSelectionActionOptions.length > 0 ? (
                                                                    <div className="planner-3d-selection-actions">
                                                                        {planner3DSelectionActionOptions.map((action) => (<button className={action.tone === "danger" ? "planner-3d-mode-chip is-danger" : "planner-3d-mode-chip"} key={action.key} onClick={action.onClick} type="button">{action.label}</button>))}
                                                                    </div>
                                                                ) : null}
                                                                {selectedPlacementFixture ? (
                                                                    <div className="planner-3d-arrow-pad">
                                                                        <span className="planner-3d-arrow-pad-label">{language === "en" ? "Move (free)" : "Déplacer (libre)"}</span>
                                                                        <div className="planner-3d-arrow-pad-grid">
                                                                            <div className="planner-3d-arrow-pad-row"><button className="planner-3d-arrow-btn" onClick={() => nudgeSelectedPlacementFixtureRef.current?.(0, -0.05)} title={language === "en" ? "Move up" : "Vers le haut"} type="button">▲</button></div>
                                                                            <div className="planner-3d-arrow-pad-row"><button className="planner-3d-arrow-btn" onClick={() => nudgeSelectedPlacementFixtureRef.current?.(-0.05, 0)} title={language === "en" ? "Move left" : "Vers la gauche"} type="button">◀</button><button className="planner-3d-arrow-btn planner-3d-arrow-btn-center" onClick={() => nudgeSelectedPlacementFixtureRef.current?.(0, 0)} title={language === "en" ? "Center (no move)" : "Centre"} type="button">·</button><button className="planner-3d-arrow-btn" onClick={() => nudgeSelectedPlacementFixtureRef.current?.(0.05, 0)} title={language === "en" ? "Move right" : "Vers la droite"} type="button">▶</button></div>
                                                                            <div className="planner-3d-arrow-pad-row"><button className="planner-3d-arrow-btn" onClick={() => nudgeSelectedPlacementFixtureRef.current?.(0, 0.05)} title={language === "en" ? "Move down" : "Vers le bas"} type="button">▼</button></div>
                                                                        </div>
                                                                        <span className="planner-3d-arrow-pad-hint">{language === "en" ? "1 px per tap · Shift+Arrow = 0.5 ft" : "1 px par clic · Maj+Flèche = 0,5 pi"}</span>
                                                                    </div>
                                                                ) : null}
                                                                {!selectedPlacementFixture && Array.isArray(plannerSceneLayout?.walls) && plannerSceneLayout.walls.length > 0 ? (
                                                                    <div style={{ padding: "10px 12px", borderRadius: "8px", background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.08)", fontSize: "11px", color: "rgba(220,225,235,0.85)" }}>
                                                                        <div style={{ fontWeight: 600, marginBottom: "6px", opacity: 0.7, textTransform: "uppercase", letterSpacing: "0.4px", fontSize: "10px" }}>{language === "en" ? "Wall lengths" : "Longueurs des murs"}</div>
                                                                        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "3px 10px" }}>
                                                                            {plannerSceneLayout.walls.slice(0, 12).map((wall) => (
                                                                                <span key={wall.index ?? wall.id} style={{ display: "flex", justifyContent: "space-between", gap: "6px" }}>
                                                                                    <span style={{ opacity: 0.6 }}>{language === "en" ? `Wall ${wall.index + 1}` : `Mur ${wall.index + 1}`}</span>
                                                                                    <strong style={{ fontVariantNumeric: "tabular-nums" }}>{(wall.length || 0).toFixed(1)} pi</strong>
                                                                                </span>
                                                                            ))}
                                                                        </div>
                                                                    </div>
                                                                ) : null}
                                                                </>
                                                                ) : null}

                                                                {activeHudTab === "style" ? (
                                                                <>
                                                                {selectedFixtureStyleVariants && selectedPlacementFixture ? (
                                                                    <div className="planner-3d-style-selector">
                                                                        <span className="planner-3d-style-heading">{language === "en" ? "Style" : "Style"}</span>
                                                                        <div className="planner-3d-style-grid">
                                                                            {selectedFixtureStyleVariants.map((variant) => (<button className={selectedFixtureCurrentStyle === variant.id ? "planner-3d-style-chip is-active" : "planner-3d-style-chip"} key={variant.id} onClick={() => applyStyleVariantToSelectedFixture(variant.id)} type="button">{language === "en" ? variant.labelEn : variant.labelFr}</button>))}
                                                                        </div>
                                                                    </div>
                                                                ) : null}
                                                                {selectedPlacementFixture ? (
                                                                    <div className="planner-3d-style-selector">
                                                                        <span className="planner-3d-style-heading">{language === "en" ? "Color" : "Couleur"}</span>
                                                                        <div className="planner-3d-color-grid">
                                                                            {FIXTURE_COLOR_PRESETS.map((preset) => (<button className={selectedPlacementFixture.fixtureColor === preset.hex ? "planner-3d-color-swatch is-active" : "planner-3d-color-swatch"} key={preset.hex} onClick={() => applyColorToSelectedFixture(preset.hex)} style={{ backgroundColor: preset.hex }} title={language === "en" ? preset.labelEn : preset.labelFr} type="button" />))}
                                                                            <label className="planner-3d-color-custom" title={language === "en" ? "Custom color" : "Couleur personnalisée"}><span className="planner-3d-color-custom-icon">🎨</span><input type="color" value={selectedPlacementFixture.fixtureColor || "#f5f5f0"} onChange={(e) => applyColorToSelectedFixture(e.target.value)} className="planner-3d-color-input-hidden" /></label>
                                                                            {selectedPlacementFixture.fixtureColor ? (<button className="planner-3d-color-reset" onClick={() => applyColorToSelectedFixture(null)} title={language === "en" ? "Reset to default" : "Réinitialiser"} type="button">✕</button>) : null}
                                                                        </div>
                                                                    </div>
                                                                ) : (
                                                                    <div style={{ padding: "20px", textAlign: "center", color: "rgba(200,210,230,0.55)", fontSize: "12px" }}>
                                                                        {language === "en" ? "Select a block to change its style or color." : "Sélectionne un bloc pour changer son style ou sa couleur."}
                                                                    </div>
                                                                )}
                                                                </>
                                                                ) : null}

                                                                {activeHudTab === "layers" ? (
                                                                <>
                                                                {globalCollisionCount > 0 ? (
                                                                    <div style={{ padding: "10px 12px", borderRadius: "8px", background: "linear-gradient(180deg, rgba(200,70,70,0.22), rgba(150,50,50,0.18))", border: "1px solid rgba(220,80,80,0.45)", color: "#ffd6d6", fontSize: "11.5px", display: "flex", alignItems: "center", gap: "10px" }}>
                                                                        <span style={{ fontSize: "16px" }}>⚠️</span>
                                                                        <span>{language === "en" ? `${globalCollisionCount} object${globalCollisionCount > 1 ? "s" : ""} overlap` : `${globalCollisionCount} objet${globalCollisionCount > 1 ? "s" : ""} en collision`}</span>
                                                                    </div>
                                                                ) : null}
                                                                {allEditableSceneFixtures.length > 0 ? (
                                                                    <div style={{ padding: "10px 12px", borderRadius: "8px", background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.08)" }}>
                                                                        <div style={{ fontWeight: 600, fontSize: "10px", textTransform: "uppercase", letterSpacing: "0.5px", opacity: 0.7, marginBottom: "8px", color: "rgba(220,235,250,0.85)" }}>{language === "en" ? "Layers" : "Calques"}</div>
                                                                        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "5px" }}>
                                                                            {[
                                                                                { id: "furniture", labelFr: "Mobilier", labelEn: "Furniture", icon: "🛋️" },
                                                                                { id: "kitchen", labelFr: "Cuisine", labelEn: "Kitchen", icon: "🍳" },
                                                                                { id: "plumbing", labelFr: "Plomberie", labelEn: "Plumbing", icon: "🚿" },
                                                                                { id: "lighting", labelFr: "Éclairage", labelEn: "Lighting", icon: "💡" },
                                                                                { id: "openings", labelFr: "Ouvertures", labelEn: "Openings", icon: "🪟" },
                                                                                { id: "heating", labelFr: "Chauffage", labelEn: "Heating", icon: "🔥" },
                                                                                { id: "appliances", labelFr: "Appareils", labelEn: "Appliances", icon: "🧺" },
                                                                                { id: "stairs", labelFr: "Escalier", labelEn: "Stairs", icon: "🪜" },
                                                                                { id: "decor", labelFr: "Décor", labelEn: "Decor", icon: "🪴" }
                                                                            ].filter((layer) => (fixtureLayers.counts[layer.id] || 0) > 0).map((layer) => {
                                                                                const hidden = hiddenFixtureLayers.has(layer.id);
                                                                                return (
                                                                                    <button
                                                                                        key={layer.id}
                                                                                        type="button"
                                                                                        onClick={() => setHiddenFixtureLayers((current) => { const next = new Set(current); if (next.has(layer.id)) next.delete(layer.id); else next.add(layer.id); return next; })}
                                                                                        title={language === "en" ? layer.labelEn : layer.labelFr}
                                                                                        style={{ padding: "6px 8px", borderRadius: "7px", border: hidden ? "1px solid rgba(180,100,100,0.3)" : "1px solid rgba(120,160,210,0.25)", background: hidden ? "rgba(120,80,80,0.18)" : "rgba(80,130,170,0.18)", color: hidden ? "rgba(220,180,180,0.7)" : "rgba(220,235,250,0.95)", fontSize: "10.5px", cursor: "pointer", textAlign: "left", display: "flex", alignItems: "center", justifyContent: "space-between", gap: "4px", transition: "background 120ms ease" }}
                                                                                    >
                                                                                        <span>{layer.icon} {language === "en" ? layer.labelEn : layer.labelFr}</span>
                                                                                        <span style={{ opacity: 0.65, fontSize: "10px", fontVariantNumeric: "tabular-nums" }}>{hidden ? "◻" : fixtureLayers.counts[layer.id]}</span>
                                                                                    </button>
                                                                                );
                                                                            })}
                                                                        </div>
                                                                    </div>
                                                                ) : null}
                                                                {allEditableSceneFixtures.length > 1 ? (
                                                                    <div className="planner-3d-visibility-list">
                                                                        <span className="planner-3d-visibility-heading">{language === "en" ? "Objects" : "Objets"}</span>
                                                                        {allEditableSceneFixtures.map((fixture) => (
                                                                            <div className="planner-3d-visibility-row" key={fixture.id}>
                                                                                <button className={hiddenPlacementFixtureIds.has(fixture.id) ? "planner-3d-visibility-btn is-hidden" : "planner-3d-visibility-btn"} onClick={() => togglePlacementFixtureVisibility(fixture.id)} title={fixture.label} type="button"><span className="planner-3d-visibility-icon" aria-hidden="true">{hiddenPlacementFixtureIds.has(fixture.id) ? "◻" : "◼"}</span><span className="planner-3d-visibility-label">{fixture.label}{lockedPlacementFixtureIds.has(fixture.id) ? " 🔒" : ""}</span></button>
                                                                                <button className={lockedPlacementFixtureIds.has(fixture.id) ? "planner-3d-lock-btn is-locked" : "planner-3d-lock-btn"} onClick={() => togglePlacementFixtureLock(fixture.id)} title={lockedPlacementFixtureIds.has(fixture.id) ? (language === "en" ? "Unlock" : "Déverrouiller") : (language === "en" ? "Lock" : "Verrouiller")} type="button">{lockedPlacementFixtureIds.has(fixture.id) ? "🔒" : "🔓"}</button>
                                                                            </div>
                                                                        ))}
                                                                    </div>
                                                                ) : null}
                                                                </>
                                                                ) : null}

                                                                {activeHudTab === "help" ? (
                                                                    <div style={{ padding: "12px 14px", borderRadius: "10px", background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.08)", fontSize: "11.5px", lineHeight: 1.7, color: "rgba(220,225,235,0.9)" }}>
                                                                        <div style={{ fontWeight: 700, marginBottom: "10px", fontSize: "11px", textTransform: "uppercase", letterSpacing: "0.6px", opacity: 0.75 }}>
                                                                            {language === "en" ? "⌨ Keyboard shortcuts" : "⌨ Raccourcis clavier"}
                                                                        </div>
                                                                        <div style={{ display: "grid", gridTemplateColumns: "auto 1fr", gap: "6px 12px" }}>
                                                                            <kbd style={{ background: "rgba(255,255,255,0.1)", padding: "2px 7px", borderRadius: "4px", fontSize: "10.5px", textAlign: "center", border: "1px solid rgba(255,255,255,0.08)" }}>↑↓←→</kbd><span>{language === "en" ? "Move 0.1 ft · Shift = 0.5 ft" : "Bouger 0,1 pi · Maj = 0,5 pi"}</span>
                                                                            <kbd style={{ background: "rgba(255,255,255,0.1)", padding: "2px 7px", borderRadius: "4px", fontSize: "10.5px", textAlign: "center", border: "1px solid rgba(255,255,255,0.08)" }}>R</kbd><span>{language === "en" ? "Rotate 90° · Shift+R = -90°" : "Tourner 90° · Maj+R = -90°"}</span>
                                                                            <kbd style={{ background: "rgba(255,255,255,0.1)", padding: "2px 7px", borderRadius: "4px", fontSize: "10.5px", textAlign: "center", border: "1px solid rgba(255,255,255,0.08)" }}>Ctrl+D</kbd><span>{language === "en" ? "Duplicate" : "Dupliquer"}</span>
                                                                            <kbd style={{ background: "rgba(255,255,255,0.1)", padding: "2px 7px", borderRadius: "4px", fontSize: "10.5px", textAlign: "center", border: "1px solid rgba(255,255,255,0.08)" }}>Ctrl+C / V</kbd><span>{language === "en" ? "Copy / Paste" : "Copier / Coller"}</span>
                                                                            <kbd style={{ background: "rgba(255,255,255,0.1)", padding: "2px 7px", borderRadius: "4px", fontSize: "10.5px", textAlign: "center", border: "1px solid rgba(255,255,255,0.08)" }}>Del</kbd><span>{language === "en" ? "Delete" : "Supprimer"}</span>
                                                                            <kbd style={{ background: "rgba(255,255,255,0.1)", padding: "2px 7px", borderRadius: "4px", fontSize: "10.5px", textAlign: "center", border: "1px solid rgba(255,255,255,0.08)" }}>Esc</kbd><span>{language === "en" ? "Deselect" : "Désélectionner"}</span>
                                                                        </div>
                                                                        <div style={{ marginTop: "12px", paddingTop: "10px", borderTop: "1px solid rgba(255,255,255,0.07)", fontSize: "11px", opacity: 0.7 }}>
                                                                            {language === "en" ? "💡 Tip: drag a block directly inside the 3D view. The floor guides show wall snap and clearance in real time." : "💡 Astuce : glisse un bloc directement dans la vue 3D. Les traits au sol montrent l'aimantation murale et le dégagement en temps réel."}
                                                                        </div>
                                                                    </div>
                                                                ) : null}
                                                            </div>
                                                        ) : null}
                                                        </div>{/* end planner-3d-viewport-layout */}
                                                    </>
                                                ) : (
                                                    <div className="planner-3d-stage is-empty">
                                                        <div className="planner-3d-empty-state">
                                                            <span className="planner-3d-empty-icon" aria-hidden="true">▦</span>
                                                            <strong>{
                                                                walls.length > 0 && !drawnLoopClosure.closed
                                                                    ? (language === "en" ? "Drawn outline isn't closed yet" : "Le contour tracé n'est pas encore fermé")
                                                                    : (language === "en" ? "No usable 3D shell yet" : "Pas encore de volume 3D exploitable")
                                                            }</strong>
                                                            <p>{
                                                                walls.length > 0 && !drawnLoopClosure.closed && drawnLoopClosure.gap
                                                                    ? (language === "en"
                                                                        ? "Two wall ends are still open. Click \"Auto-close outline\" to bridge them, or return to 2D to draw the missing wall yourself. The 3D view will rebuild from the exact shape you traced."
                                                                        : "Deux extrémités de murs sont encore ouvertes. Clique « Fermer automatiquement le contour » pour les relier, ou retourne au plan 2D pour tracer le mur manquant. La vue 3D se reconstruira à partir de la forme exacte que tu as tracée.")
                                                                    : (language === "en"
                                                                        ? "Generate a starter room from the dimensions, or jump back to the 2D plan to draw the shell. The 3D view rebuilds automatically."
                                                                        : "Génère une pièce de départ à partir des dimensions, ou retourne au plan 2D pour tracer le contour. La vue 3D se reconstruit automatiquement.")
                                                            }</p>
                                                            <div className="planner-empty-board-actions planner-empty-board-actions-centered">
                                                                {walls.length > 0 && !drawnLoopClosure.closed && drawnLoopClosure.gap ? (
                                                                    <button
                                                                        className="planner-empty-board-primary"
                                                                        onClick={closeDrawnRoomShell}
                                                                        type="button"
                                                                    >
                                                                        {language === "en" ? "Auto-close drawn outline" : "Fermer automatiquement le contour"}
                                                                    </button>
                                                                ) : (
                                                                    <button
                                                                        className="planner-empty-board-primary"
                                                                        onClick={() => { applyRoomPreset(); }}
                                                                        type="button"
                                                                    >
                                                                        {language === "en" ? "Generate room from dimensions" : "Générer la pièce depuis les dimensions"}
                                                                    </button>
                                                                )}
                                                                <button
                                                                    className="planner-empty-board-secondary"
                                                                    onClick={() => {
                                                                        setIsQuickStartOpen(true);
                                                                        setViewMode("2d");
                                                                    }}
                                                                    type="button"
                                                                >
                                                                    {language === "en" ? "Open Quick start" : "Ouvrir Démarrage rapide"}
                                                                </button>
                                                                <button className="planner-empty-board-secondary" onClick={() => setViewMode("2d")} type="button">{language === "en" ? "Return to 2D" : "Retour au plan 2D"}</button>
                                                            </div>
                                                            <p className="planner-empty-board-footnote">
                                                                {walls.length > 0 && drawnWallsBoundingBox
                                                                    ? (language === "en"
                                                                        ? `Drawn outline: ${formatLengthLabel(drawnWallsBoundingBox.widthFeet)} × ${formatLengthLabel(drawnWallsBoundingBox.depthFeet)} ft (${walls.length} walls). The 3D shell will use these exact lines once the outline is closed.`
                                                                        : `Contour tracé : ${formatLengthLabel(drawnWallsBoundingBox.widthFeet)} × ${formatLengthLabel(drawnWallsBoundingBox.depthFeet)} pi (${walls.length} murs). La vue 3D utilisera exactement ce tracé dès que le contour sera fermé.`)
                                                                    : (language === "en"
                                                                        ? `Current dimensions: ${roomDimensionInput || "5x8x8"}. Edit them in the right inspector to change the starter shell.`
                                                                        : `Dimensions actuelles : ${roomDimensionInput || "5x8x8"}. Modifie-les dans l'inspecteur à droite pour changer la pièce de départ.`)}
                                                            </p>
                                                        </div>
                                                    </div>
                                                )}
                                            </div>
                                        ) : (
                                            <>
                                                <canvas
                                                    className={openingDragRef.current?.startedDragging ? "drawing-canvas is-dragging" : pendingPoint ? "drawing-canvas is-drawing" : hoveredItem ? "drawing-canvas is-hovering" : "drawing-canvas"}
                                                    height="1200"
                                                    onClick={handleCanvasClick}
                                                    onMouseLeave={handleCanvasMouseLeave}
                                                    onMouseMove={handleCanvasMouseMove}
                                                    onPointerDown={handleCanvasPointerDown}
                                                    onPointerMove={handleCanvasPointerMove}
                                                    onPointerUp={handleCanvasPointerUp}
                                                    ref={canvasRef}
                                                    width="1600"
                                                ></canvas>

                                                {/* 2D stair direction toolbar — petit popup ancré pile au-dessus
                                                    de l'escalier sélectionné. Position calculée en pixels écran
                                                    via getBoundingClientRect (position: fixed → indépendant des
                                                    parents). N'apparaît qu'en mode édition lorsqu'un escalier
                                                    est sélectionné. Chaque clic sur une rotation applique la
                                                    direction puis désélectionne → la barre disparaît. */}
                                                {selectedPlacementFixture && /stair|escalier|staircase/i.test(String(selectedPlacementFixture.kind || "")) && stairToolbarScreenPos
                                                    ? createPortal((
                                                        <div
                                                            className="planner-2d-stair-toolbar"
                                                            style={{
                                                                position: "fixed",
                                                                left: `${stairToolbarScreenPos.left}px`,
                                                                top: `${stairToolbarScreenPos.top}px`,
                                                                transform: "translate(-50%, -100%)",
                                                                zIndex: 99999,
                                                                display: "inline-flex",
                                                                flexDirection: "row",
                                                                alignItems: "center",
                                                                gap: "4px",
                                                                padding: "3px 5px",
                                                                background: "rgba(20,24,30,0.95)",
                                                                border: "1px solid rgba(245,158,11,0.55)",
                                                                borderRadius: "999px",
                                                                boxShadow: "0 4px 12px rgba(0,0,0,0.5)",
                                                                backdropFilter: "blur(6px)",
                                                                color: "#f5f5f5",
                                                                pointerEvents: "auto",
                                                                whiteSpace: "nowrap",
                                                                animation: "none"
                                                            }}
                                                            onPointerDown={(event) => event.stopPropagation()}
                                                            onClick={(event) => event.stopPropagation()}
                                                        >
                                                            <button
                                                                className="planner-fixture-gizmo-btn"
                                                                type="button"
                                                                style={{ width: "22px", height: "22px", fontSize: "12px", lineHeight: 1, display: "inline-flex", alignItems: "center", justifyContent: "center", flex: "0 0 auto" }}
                                                                title={language === "en" ? "Rotate -90°" : "Tourner -90°"}
                                                                aria-label={language === "en" ? "Rotate -90°" : "Tourner -90°"}
                                                                onClick={() => {
                                                                    rotateManualPlacementFixture(selectedPlacementFixture.id, -Math.PI / 2);
                                                                    setSelectedPlacementFixtureId(null);
                                                                }}
                                                            >↺</button>
                                                            <button
                                                                className="planner-fixture-gizmo-btn"
                                                                type="button"
                                                                style={{ width: "22px", height: "22px", fontSize: "12px", lineHeight: 1, display: "inline-flex", alignItems: "center", justifyContent: "center", flex: "0 0 auto" }}
                                                                title={language === "en" ? "Flip 180°" : "Inverser 180°"}
                                                                aria-label={language === "en" ? "Flip 180°" : "Inverser 180°"}
                                                                onClick={() => {
                                                                    rotateManualPlacementFixture(selectedPlacementFixture.id, Math.PI);
                                                                    setSelectedPlacementFixtureId(null);
                                                                }}
                                                            >⇅</button>
                                                            <button
                                                                className="planner-fixture-gizmo-btn"
                                                                type="button"
                                                                style={{ width: "22px", height: "22px", fontSize: "12px", lineHeight: 1, display: "inline-flex", alignItems: "center", justifyContent: "center", flex: "0 0 auto" }}
                                                                title={language === "en" ? "Rotate +90°" : "Tourner +90°"}
                                                                aria-label={language === "en" ? "Rotate +90°" : "Tourner +90°"}
                                                                onClick={() => {
                                                                    rotateManualPlacementFixture(selectedPlacementFixture.id, Math.PI / 2);
                                                                    setSelectedPlacementFixtureId(null);
                                                                }}
                                                            >↻</button>
                                                        </div>
                                                    ), document.body)
                                                    : null}

                                                {pendingPoint && floatingEditorPosition ? (
                                                    <div
                                                        className="floating-length-editor"
                                                        onClick={preventEditorEventPropagation}
                                                        onMouseDown={preventEditorEventPropagation}
                                                        style={{ left: floatingEditorPosition.left, top: floatingEditorPosition.top }}
                                                    >
                                                        <div className="floating-color-chip" style={{ backgroundColor: getModeColor(mode) }}></div>
                                                        <label className="length-field" htmlFor="element-length-feet">
                                                            <span>{language === "en" ? `Length of this ${getModeLabel(mode, language).toLowerCase()}` : `Longueur de ce ${getModeLabel(mode, language).toLowerCase()}`}</span>
                                                            <input
                                                                autoFocus
                                                                id="element-length-feet"
                                                                inputMode="decimal"
                                                                onFocus={handleLengthInputFocus}
                                                                onChange={handleLengthChange}
                                                                placeholder={mode === "wall" ? (language === "en" ? "auto (cursor)" : "auto (curseur)") : String(DEFAULT_LENGTH_FEET)}
                                                                type="text"
                                                                value={draftLengthFeet}
                                                            />
                                                        </label>
                                                        <p className="floating-length-hint">{formatLengthLabel(previewSegment?.lengthFeet ?? (mode === "wall" ? wallPreviewLengthFeet : previewLengthFeet))}</p>
                                                        <p className="floating-length-subhint">
                                                            {mode === "wall"
                                                                ? (language === "en"
                                                                    ? "Click to drop the next corner. Shift = free angle. Esc = cancel."
                                                                    : "Cliquez pour placer le prochain coin. Maj = angle libre. Échap = annuler.")
                                                                : (language === "en"
                                                                    ? "The dashed line shows the real scaled length."
                                                                    : "La ligne pointillée montre la longueur réelle à l'échelle.")}
                                                        </p>
                                                        <button onClick={cancelPendingElement} type="button">{tx("Annuler cet ajout")}</button>
                                                    </div>
                                                ) : null}
                                            </>
                                        )}
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
            <BomCustomizerModal
                isOpen={isBomCustomizerOpen}
                onClose={() => setIsBomCustomizerOpen(false)}
                onSave={(next) => {
                    if (next && typeof next === "object" && !Array.isArray(next) && ("overrides" in next || "customItems" in next)) {
                        setBomItemOverrides(next.overrides || {});
                        setBomCustomItems(Array.isArray(next.customItems) ? next.customItems : []);
                    } else {
                        /* Backward-compat: legacy callers pass plain overrides map. */
                        setBomItemOverrides(next || {});
                    }
                }}
                plan={planSnapshot}
                faces={getRoomFloorFaces(planSnapshot || {})}
                roomEntries={computeRoomNumbering(getRoomFloorFaces(planSnapshot || {}).length, roomGroups)}
                language={language}
                initialOverrides={bomItemOverrides}
                initialCustomItems={bomCustomItems}
            />
        </section>
    );
}

export default RoomEditor;
