import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { translateUiLabel } from "./i18n.js";
import PhotoPointCloudViewer from "./PhotoPointCloudViewer.jsx";
import PlannerRoomScene3D, { buildPlannerSceneLayout } from "./PlannerRoomScene3D.jsx";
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
    getClosedRoomFootprint,
    getPlannerElementKey,
    getPlannerRoomHeightFeet,
    getSurfaceRoleMeta,
    normalizePlanState,
    parseRoomDimensionsInput,
    PLANNER_SURFACE_ROLE_OPTIONS
} from "./plannerModel.js";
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
const ANCHOR_TOLERANCE = 12;
const PREVIEW_3D_VIEWBOX_WIDTH = 640;
const PREVIEW_3D_VIEWBOX_HEIGHT = 420;
const MAX_PLANNER_PHOTO_DIMENSION = 1600;
const PLANNER_PHOTO_EXPORT_QUALITY = 0.86;
const DEFAULT_PREVIEW_ORBIT = getDefaultPlannerPreviewOrbit("presentation");
const MIN_PREVIEW_PITCH = -1.28;
const MAX_PREVIEW_PITCH = 1.28;
const DEFAULT_DOOR_HINGE_SIDE = "left";
const DEFAULT_DOOR_SWING_DIRECTION = "inward";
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
    { kind: "countertop", room: "cuisine", keywords: ["comptoir", "countertop", "plan de travail"], width: 4, depth: 2.1, height: 0.16, baseY: 2.9, materialVariant: "bright", labelFr: "Comptoir", labelEn: "Countertop" },
    { kind: "island", room: "cuisine", keywords: ["ilot", "îlot", "island"], width: 4.8, depth: 2.6, height: 2.94, baseY: 0, materialVariant: "default", labelFr: "Îlot", labelEn: "Island" },
    { kind: "stove", room: "cuisine", keywords: ["cuisiniere", "cuisinière", "stove", "four", "oven", "poele cuisson", "range"], width: 2.5, depth: 2.4, height: 3, baseY: 0, materialVariant: "metal", labelFr: "Cuisinière", labelEn: "Stove" },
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

            if (Math.sqrt(dx * dx + dy * dy) < 5) {
                return;
            }

            dragState.isDragging = true;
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

function drawDoorSwings(ctx, doors, footprint, highlightedDoorId = null) {
    ctx.save();

    doors.forEach((door) => {
        const swingGeometry = buildDoorSwingGeometry(door, footprint);
        const axes = buildSegmentAxes(door);

        if (!swingGeometry || !axes) {
            return;
        }

        const isHighlighted = door.id === highlightedDoorId;
        const angleDelta = normalizeAngleDelta(swingGeometry.openAngle - swingGeometry.closedAngle);
        const jambHalf = 7;
        const baseColor = isHighlighted ? "rgba(254, 240, 138, 0.98)" : PLANNER_CANVAS_COLORS.door;
        const frameColor = isHighlighted ? "rgba(254, 240, 138, 0.98)" : PLANNER_CANVAS_COLORS.doorFrame;
        const arcColor = isHighlighted ? "rgba(254, 240, 138, 0.56)" : PLANNER_CANVAS_COLORS.doorArc;

        ctx.strokeStyle = isHighlighted ? "rgba(254, 240, 138, 0.28)" : "rgba(184, 126, 73, 0.22)";
        ctx.lineWidth = 4.2;
        ctx.beginPath();
        ctx.moveTo(door.x1, door.y1);
        ctx.lineTo(door.x2, door.y2);
        ctx.stroke();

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
    const safeLengthFeet = Number.isFinite(lengthFeet) && lengthFeet > 0 ? lengthFeet : DEFAULT_LENGTH_FEET;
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
    return Math.max(
        0,
        ...(plan.walls || []).map((item) => Number(item.id) || 0),
        ...(plan.doors || []).map((item) => Number(item.id) || 0),
        ...(plan.windows || []).map((item) => Number(item.id) || 0)
    ) + 1;
}

function getNextCameraId(cameras = []) {
    return Math.max(0, ...cameras.map((camera) => Number(camera.id) || 0)) + 1;
}

function RoomEditor({ onPlanChange, onSelectionChange, language, photoGuidance = null, plan: initialPlan, requestAiJson = null }) {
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
    const additionalPlacementFixtureIdsRef = useRef(new Set());

    const updateManualPlacementOverrideRef = useRef(null);
    const stableUpdateOverride = useCallback((fixtureId, patch) => updateManualPlacementOverrideRef.current?.(fixtureId, patch), []);
    const stableSelectFixture = useCallback((id) => setSelectedPlacementFixtureId(id), []);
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
    const [isQuickStartOpen, setIsQuickStartOpen] = useState(false);
    const [showMeasurements, setShowMeasurements] = useState(true);
    const [elementSemantics, setElementSemantics] = useState(() => normalizedIncomingPlan.elementSemantics || {});
    const [plannerCameras, setPlannerCameras] = useState(() => normalizedIncomingPlan.cameras || []);
    const [roomDimensionInput, setRoomDimensionInput] = useState(() => formatRoomDimensionInput(normalizedIncomingPlan.roomMeta));
    const [selectedRoomStarterPresetId, setSelectedRoomStarterPresetId] = useState(() => findRoomStarterPresetByDimensions(formatRoomDimensionInput(normalizedIncomingPlan.roomMeta))?.id || "");
    const [roomPresetFeedback, setRoomPresetFeedback] = useState(null);
    const initialPlannerVisualMode = normalizePlannerVisualMode(normalizedIncomingPlan.planner3DVisualMode);
    const [plannerVisualMode, setPlannerVisualMode] = useState(initialPlannerVisualMode);
    const [previewOrbit, setPreviewOrbit] = useState(() => getDefaultPlannerPreviewOrbit(initialPlannerVisualMode));
    const [previewOrbitTarget, setPreviewOrbitTarget] = useState(() => getDefaultPlannerPreviewOrbit(initialPlannerVisualMode));
    const [activePreviewCameraId, setActivePreviewCameraId] = useState(null);
    const [previewNavigationMode, setPreviewNavigationMode] = useState("orbit");
    const [fixedPreviewPresetId, setFixedPreviewPresetId] = useState(() => resolveDefaultFixedPresetId(initialPlannerVisualMode));
    const [plannerLocalPhotoGuidance, setPlannerLocalPhotoGuidance] = useState(null);
    const [resolvedPhotoGuidance, setResolvedPhotoGuidance] = useState(null);
    const [plannerPhotoUploadError, setPlannerPhotoUploadError] = useState("");
    const [isPlannerPhotoLoading, setIsPlannerPhotoLoading] = useState(false);
    const [isPlannerPhotoAnalyzing, setIsPlannerPhotoAnalyzing] = useState(false);
    const [textureSettingsByFace, setTextureSettingsByFace] = useState({});
    const [selectedTextureFaceKey, setSelectedTextureFaceKey] = useState(null);
    const [viewer3DMode, setViewer3DMode] = useState("plan");
    const [planner3DSnapshot, setPlanner3DSnapshot] = useState(() => normalizedIncomingPlan.planner3DSnapshot || "");
    const [multiViewSnapshots, setMultiViewSnapshots] = useState(() => normalizedIncomingPlan.multiViewSnapshots || null);
    const [placementPrompt, setPlacementPrompt] = useState("");
    const [placementPromptFeedback, setPlacementPromptFeedback] = useState("");
    const [isQuickAddCatalogOpen, setIsQuickAddCatalogOpen] = useState(false);
    const [catalogActiveRoom, setCatalogActiveRoom] = useState("salon");
    const [plannerLayoutFeedback, setPlannerLayoutFeedback] = useState("");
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

    const previewLengthFeet = parseLengthInput(draftLengthFeet);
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

        const nextGeometry = computeScaledEndPoint(pendingPoint, pointerPoint, previewLengthFeet, planScale.pixelsPerFoot);

        return {
            startPoint: pendingPoint,
            endPoint: { x: nextGeometry.x, y: nextGeometry.y },
            lengthFeet: nextGeometry.lengthFeet
        };
    }, [pendingPoint, pointerPoint, mode, pendingOpeningPlacement, pendingOpeningWall, previewLengthFeet, planScale]);
    const planSnapshot = useMemo(() => normalizePlanState({
        scale: planScale,
        walls,
        doors,
        windows,
        roomMeta,
        elementSemantics,
        cameras: plannerCameras,
        planner3DVisualMode: plannerVisualMode
    }), [planScale, walls, doors, windows, roomMeta, elementSemantics, plannerCameras, plannerVisualMode]);
    const persistedPlanSnapshot = useMemo(() => normalizePlanState({
        ...planSnapshot,
        planner3DSnapshot,
        multiViewSnapshots,
        manualPlacementOverrides,
        additionalPlacementFixtures,
        hiddenPlacementFixtureIds: Array.from(hiddenPlacementFixtureIds),
        lockedPlacementFixtureIds: Array.from(lockedPlacementFixtureIds)
    }), [planSnapshot, planner3DSnapshot, multiViewSnapshots, manualPlacementOverrides, additionalPlacementFixtures, hiddenPlacementFixtureIds, lockedPlacementFixtureIds]);
    const planInsights = planSnapshot.insights;
    const sourcePhotoGuidance = plannerLocalPhotoGuidance?.imageUrl ? plannerLocalPhotoGuidance : photoGuidance;
    const activePhotoGuidance = resolvedPhotoGuidance?.imageUrl && resolvedPhotoGuidance.imageUrl === sourcePhotoGuidance?.imageUrl
        ? resolvedPhotoGuidance
        : sourcePhotoGuidance;
    const planner3DPreview = useMemo(() => buildPlanner3DPreview(planSnapshot, previewOrbit, textureSettingsByFace, activePhotoGuidance), [planSnapshot, previewOrbit, textureSettingsByFace, activePhotoGuidance]);
    const plannerSceneLayout = useMemo(
        () => buildPlannerSceneLayout(planSnapshot, isPhotoGuidanceEnabled ? activePhotoGuidance : null, {
            overrides: manualPlacementOverrides,
            additionalFixtures: additionalPlacementFixtures
        }),
        [planSnapshot, activePhotoGuidance, isPhotoGuidanceEnabled, manualPlacementOverrides, additionalPlacementFixtures]
    );
    const allEditableSceneFixtures = useMemo(() => getEditableSceneFixtures(plannerSceneLayout, language), [plannerSceneLayout, language]);
    const editableSceneFixtures = useMemo(() => {
        return hiddenPlacementFixtureIds.size > 0 ? allEditableSceneFixtures.filter((fixture) => !hiddenPlacementFixtureIds.has(fixture.id)) : allEditableSceneFixtures;
    }, [allEditableSceneFixtures, hiddenPlacementFixtureIds]);
    const selectedPlacementFixture = editableSceneFixtures.find((fixture) => fixture.id === selectedPlacementFixtureId) || null;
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
    const plannerFloorAreaLabel = language === "en"
        ? `${planInsights.quantities.floorAreaSqFt} sq ft`
        : `${planInsights.quantities.floorAreaSqFt} pi²`;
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
        canvasWidth: 800,
        canvasHeight: 600
    }), [walls, doors, windows, plannerCameras]);

    useEffect(() => {
        setResolvedPhotoGuidance(sourcePhotoGuidance || null);
    }, [sourcePhotoGuidance]);

    const removeSelectedPlacementFixtureRef = useRef(null);
    const nudgeSelectedPlacementFixtureRef = useRef(null);

    useEffect(() => {
        if (!isPlacementEditorOpen) {
            return;
        }

        const handleKeyDown = (event) => {
            if (event.target.tagName === "INPUT" || event.target.tagName === "TEXTAREA" || event.target.tagName === "SELECT" || event.target.isContentEditable) {
                return;
            }

            if (event.key === "Delete" || event.key === "Backspace") {
                if (selectedPlacementFixtureId) {
                    event.preventDefault();
                    removeSelectedPlacementFixtureRef.current?.();
                }
            } else if (event.key === "Escape") {
                if (selectedPlacementFixtureId) {
                    event.preventDefault();
                    setSelectedPlacementFixtureId(null);
                }
            } else if (event.key === "ArrowUp" || event.key === "ArrowDown" || event.key === "ArrowLeft" || event.key === "ArrowRight") {
                if (selectedPlacementFixtureId) {
                    event.preventDefault();
                    event.stopPropagation();
                    const step = event.shiftKey ? 0.5 : 0.05;
                    const dx = event.key === "ArrowLeft" ? -step : event.key === "ArrowRight" ? step : 0;
                    const dz = event.key === "ArrowUp" ? -step : event.key === "ArrowDown" ? step : 0;
                    nudgeSelectedPlacementFixtureRef.current?.(dx, dz);
                }
            }
        };

        window.addEventListener("keydown", handleKeyDown, true);

        return () => {
            window.removeEventListener("keydown", handleKeyDown, true);
        };
    }, [isPlacementEditorOpen, selectedPlacementFixtureId]);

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
            } catch (error) {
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
                const nextOrbit = {
                    yaw: current.yaw + ((previewOrbitTarget.yaw - current.yaw) * 0.55),
                    pitch: current.pitch + ((previewOrbitTarget.pitch - current.pitch) * 0.55),
                    zoom: current.zoom + ((previewOrbitTarget.zoom - current.zoom) * 0.55)
                };
                const isSettled = Math.abs(nextOrbit.yaw - previewOrbitTarget.yaw) < 0.002
                    && Math.abs(nextOrbit.pitch - previewOrbitTarget.pitch) < 0.002
                    && Math.abs(nextOrbit.zoom - previewOrbitTarget.zoom) < 0.002;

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
        drawRoomFootprintBadge(ctx, projectedRoomFootprint, plannerFloorAreaLabel, plannerFootprintSizeLabel || plannerRoomDimensionLabel || "");
        drawCameraMarkers(ctx, projectedPlannerCameras);
        if (showMeasurements) {
            drawMeasurements(ctx, projectedWalls, {
                background: PLANNER_CANVAS_COLORS.wallMeasurementBackground,
                border: PLANNER_CANVAS_COLORS.wallMeasurementBorder,
                text: PLANNER_CANVAS_COLORS.measurementText
            }, {
                roomCentroid
            });
            drawMeasurements(ctx, projectedDoors, {
                background: PLANNER_CANVAS_COLORS.doorMeasurementBackground,
                border: PLANNER_CANVAS_COLORS.doorMeasurementBorder,
                text: PLANNER_CANVAS_COLORS.measurementText
            }, {
                roomCentroid
            });
            drawMeasurements(ctx, projectedWindows, {
                background: PLANNER_CANVAS_COLORS.windowMeasurementBackground,
                border: PLANNER_CANVAS_COLORS.windowMeasurementBorder,
                text: PLANNER_CANVAS_COLORS.measurementText
            }, {
                roomCentroid
            });
        }
        if (mode === "camera") {
            drawCameraPreview(ctx, projectedPendingPoint, projectedPointerPoint);
        } else {
            drawPreviewSegment(ctx, projectedPendingPoint, projectedPreviewEndPoint, mode);
        }
        if (mode !== "camera") {
            drawPendingPoint(ctx, projectedPendingPoint);
        }
    }, [viewMode, walls, doors, windows, pendingPoint, previewSegment, mode, hoveredItem, selectedItem, plannerCameras, pointerPoint, plannerCanvasViewport, plannerFloorAreaLabel, plannerFootprintSizeLabel, plannerRoomDimensionLabel, pendingOpeningWall, hoveredOpeningWall, hoveredOpeningPlacement, showMeasurements]);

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
            swingDirection: getDoorSwingDirection(selectedItem.item)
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
            decrease: () => rotateManualPlacementFixture(selectedPlacementFixture.id, Math.PI / 2),
            increase: () => rotateManualPlacementFixture(selectedPlacementFixture.id, Math.PI),
            decreaseLabel: "90°",
            increaseLabel: "180°",
            onDirectInput: (value) => setSelectedPlacementRotationDirect(value),
            isRotation: true
        },
        (selectedPlacementFixture.baseY > 0 || /^(light|convector|hood|microwave|cabinetUpper|tv|mirror)/.test(String(selectedPlacementFixture.kind || "").replace(/-manual-\d+$/i, "").replace(/-\d+$/i, ""))) ? {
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
                    swingDirection: DEFAULT_DOOR_SWING_DIRECTION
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

        setActionHistory((current) => [...current, item]);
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
        setActionHistory((current) => current.map((item) => (
            item.id === updatedItem.id ? updatedItem : item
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
        setActionHistory((current) => current.map((item) => (item.id === updatedItem.id ? updatedItem : item)));
        setSelectedItem((current) => current ? { ...current, item: updatedItem } : current);
    }

    function removeCamera(cameraId) {
        setPlannerCameras((current) => current.filter((camera) => camera.id !== cameraId));
    }

    function handleViewModeChange(nextViewMode) {
        setViewMode(nextViewMode);
        if (nextViewMode === "3d") {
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

        if (previewNavigationMode !== "orbit") {
            setPreviewNavigationMode("orbit");
            setActivePreviewCameraId(null);
        }

        previewDragRef.current = {
            pointerId: event.pointerId,
            clientX: event.clientX,
            clientY: event.clientY,
            orbit: previewOrbit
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

        activeDrag.pendingOrbit = {
            ...activeDrag.orbit,
            yaw: activeDrag.orbit.yaw + (deltaX * 0.006),
            pitch: clampNumber(activeDrag.orbit.pitch + (deltaY * 0.004), MIN_PREVIEW_PITCH, MAX_PREVIEW_PITCH),
            zoom: previewOrbit.zoom
        };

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
        const zoomDelta = event.deltaY < 0 ? 0.18 : -0.18;

        setActivePreviewCameraId(null);
        setPreviewOrbitTarget((current) => ({
            ...current,
            zoom: clampNumber(current.zoom + zoomDelta, 0.4, 2.5)
        }));
    }

    function adjust3DZoom(direction) {
        setActivePreviewCameraId(null);
        if (previewNavigationMode === "camera") {
            setPreviewNavigationMode("orbit");
        }
        setPreviewOrbitTarget((current) => ({
            ...current,
            zoom: clampNumber(current.zoom + (direction * 0.2), 0.4, 2.5)
        }));
    }

    function applyOrbitPreset(preset) {
        setActivePreviewCameraId(null);
        setPreviewNavigationMode("orbit");
        setPreviewOrbitTarget(preset.orbit);
    }

    function applyFixedPreset(preset) {
        setActivePreviewCameraId(null);
        setPreviewNavigationMode("fixed");
        setFixedPreviewPresetId(preset.id);
        setPreviewOrbitTarget(preset.orbit);
        setPreviewOrbit(preset.orbit);
    }

    function enableOrbitMode() {
        setActivePreviewCameraId(null);
        setPreviewNavigationMode("orbit");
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

        if (lockedPlacementFixtureIds.has(fixtureId)) {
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

    function applyRoomPreset(roomDimensionsSource = parsedRoomDimensions || roomDimensionInput, roomStarterPreset = null) {
        const resolvedRoomDimensionsSource = roomDimensionsSource && typeof roomDimensionsSource === "object" && !Array.isArray(roomDimensionsSource)
            && (typeof roomDimensionsSource.preventDefault === "function" || Object.prototype.hasOwnProperty.call(roomDimensionsSource, "nativeEvent"))
            ? (parsedRoomDimensions || roomDimensionInput)
            : roomDimensionsSource;
        const result = roomStarterPreset?.shapeType === "footprint"
            ? buildFootprintRoomPlan({
                points: roomStarterPreset.footprint,
                heightFeet: roomStarterPreset.heightFeet
            }, {
                pixelsPerFoot: planScale.pixelsPerFoot,
                gridSizePixels: planScale.gridSizePixels,
                canvasWidth: 800,
                canvasHeight: 600
            })
            : buildRectangularRoomPlan(roomStarterPreset?.dimensions || resolvedRoomDimensionsSource, {
                pixelsPerFoot: planScale.pixelsPerFoot,
                gridSizePixels: planScale.gridSizePixels,
                canvasWidth: 800,
                canvasHeight: 600
            });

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
        setActionHistory([...(appliedPlan.walls || []), ...(appliedPlan.doors || []), ...(appliedPlan.windows || [])]);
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

    function handleUndo() {
        if (actionHistory.length === 0) {
            return;
        }

        const lastItem = actionHistory[actionHistory.length - 1];
        setActionHistory((current) => current.slice(0, -1));

        if (lastItem.type === "wall") {
            setWalls((current) => current.slice(0, -1));
        } else if (lastItem.type === "door") {
            setDoors((current) => current.slice(0, -1));
        } else {
            setWindows((current) => current.slice(0, -1));
        }

        setUndoneItems((current) => [...current, lastItem]);
        setPendingPoint(null);
        setPendingOpeningPlacement(null);
    }

    function handleRedo() {
        if (undoneItems.length === 0) {
            return;
        }

        const restoredItem = undoneItems[undoneItems.length - 1];
        setUndoneItems((current) => current.slice(0, -1));

        if (restoredItem.type === "wall") {
            setWalls((current) => [...current, restoredItem]);
        } else if (restoredItem.type === "door") {
            setDoors((current) => [...current, restoredItem]);
        } else {
            setWindows((current) => [...current, restoredItem]);
        }

        setActionHistory((current) => [...current, restoredItem]);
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
        if (viewMode === "3d" || !isEditMode || event.button !== 0) {
            return;
        }

        const rawPoint = getCanvasCoordinates(event);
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
                setSelectedLengthFeet(String(hitItem.item.lengthFeet));
                event.preventDefault();
            }
        }
    }

    function handleCanvasPointerMove(event) {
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
        const dragRef = openingDragRef.current;

        if (!dragRef) {
            return;
        }

        if (dragRef.startedDragging) {
            const collection = getCollectionByType(dragRef.type);
            const finalItem = collection.find((item) => item.id === dragRef.itemId);

            if (finalItem) {
                setActionHistory((current) => current.map((item) => (
                    item.id === finalItem.id ? finalItem : item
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

        const rawPoint = getCanvasCoordinates(event);
        const point = findNearestAnchorPoint(rawPoint);

        if (isEditMode) {
            const hitItem = findSegmentAtPoint(point);

            if (hitItem) {
                setSelectedItem(hitItem);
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
            openFloatingEditor(event);
            return;
        }

        const normalizedLength = parseLengthInput(draftLengthFeet);
        const { x, y, lengthFeet } = computeScaledEndPoint(pendingPoint, point, normalizedLength, planScale.pixelsPerFoot);

        addItem(mode, pendingPoint.x, pendingPoint.y, x, y, lengthFeet);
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
        const point = isOpeningMode(mode) && pendingPoint ? rawPoint : findNearestAnchorPoint(rawPoint);

        if (isOpeningMode(mode) && !pendingPoint) {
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

    function cancelPendingElement() {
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
            kicker: language === "en" ? "Draw" : "Tracer",
            label: tx("Mur"),
            badge: "W",
            isActive: mode === "wall" && !isEditMode,
            onClick: () => handleModeChange("wall")
        },
        {
            key: "door",
            kicker: language === "en" ? "Open" : "Ouverture",
            label: tx("Porte"),
            badge: "D",
            isActive: mode === "door" && !isEditMode,
            onClick: () => handleModeChange("door")
        },
        {
            key: "window",
            kicker: language === "en" ? "Light" : "Lumière",
            label: tx("Fenêtre"),
            badge: "F",
            isActive: mode === "window" && !isEditMode,
            onClick: () => handleModeChange("window")
        },
        {
            key: "camera",
            kicker: language === "en" ? "View" : "Vue",
            label: tx("Caméra"),
            badge: "C",
            isActive: mode === "camera" && !isEditMode,
            onClick: () => handleModeChange("camera")
        },
        {
            key: "edit",
            kicker: language === "en" ? "Adjust" : "Ajuster",
            label: tx("Éditer"),
            badge: "ED",
            isActive: isEditMode,
            onClick: handleToggleEditMode
        }
    ];
    const plannerHistoryTools = [
        {
            key: "undo",
            kicker: language === "en" ? "History" : "Historique",
            label: tx("Retour"),
            badge: "-",
            disabled: actionHistory.length === 0,
            onClick: handleUndo
        },
        {
            key: "redo",
            kicker: language === "en" ? "History" : "Historique",
            label: tx("Refaire"),
            badge: "+",
            disabled: undoneItems.length === 0,
            onClick: handleRedo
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

            {viewMode === "3d" ? (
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
                    <strong>{selectedItem ? tx("Mesure ciblée") : tx("Aucun élément")}</strong>
                </div>
                {selectedItem ? (
                    <>
                        <p className="selected-item-meta">
                            {language === "en"
                                ? `${getModeLabel(selectedItem.type, language)} selected, current length: ${formatLengthLabel(selectedItem.item.lengthFeet)}.`
                                : `${getModeLabel(selectedItem.type, language)} sélectionné, longueur actuelle : ${formatLengthLabel(selectedItem.item.lengthFeet)}.`}
                        </p>
                        {selectedItem.type === "door" ? (
                            <p className="planner-inspector-note planner-door-swing-summary">
                                {language === "en"
                                    ? `Current opening: ${selectedDoorMeta?.hingeSide === "right" ? "right hinge" : "left hinge"}, ${selectedDoorMeta?.swingDirection === "outward" ? "opens outward" : "opens inward"}.`
                                    : `Ouverture actuelle : charnière ${selectedDoorMeta?.hingeSide === "right" ? "droite" : "gauche"}, ouverture ${selectedDoorMeta?.swingDirection === "outward" ? "vers l'extérieur" : "vers l'intérieur"}.`}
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
                                </div>
                            ) : null}
                            <div className="selected-item-actions">
                                <button onClick={applySelectedLengthUpdate} type="button">{tx("Mettre à jour")}</button>
                                <button onClick={() => setSelectedItem(null)} type="button">{tx("Fermer")}</button>
                            </div>
                        </div>
                    </>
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
                                        <p className="panel-eyebrow">{language === "en" ? "Planner board" : "Planche planner"}</p>
                                        <strong>{tx("Plan interactif")}</strong>
                                        <span className="planner-board-copy-meta">{plannerBoardMetaLabel}</span>
                                    </div>
                                ) : null}
                                <div className="planner-header-controls">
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
                                    <button
                                        aria-pressed={showMeasurements ? "true" : "false"}
                                        className={showMeasurements ? "planner-inspector-toggle is-active" : "planner-inspector-toggle"}
                                        onClick={() => setShowMeasurements((v) => !v)}
                                        type="button"
                                    >
                                        <strong>{showMeasurements ? (language === "en" ? "Measurements" : "Mesures") : (language === "en" ? "Measurements" : "Mesures")}</strong>
                                        <span>{showMeasurements ? "✓" : "○"}</span>
                                    </button>
                                    <button
                                        aria-controls="planner-overlay-inspector"
                                        aria-expanded={isPlannerInspectorOpen ? "true" : "false"}
                                        className={isPlannerInspectorOpen ? "planner-inspector-toggle is-active" : "planner-inspector-toggle"}
                                        onClick={() => setIsPlannerInspectorOpen((current) => !current)}
                                        type="button"
                                    >
                                        <strong>{selectedItem ? (language === "en" ? "Selection open" : "Sélection ouverte") : viewMode === "3d" ? (language === "en" ? "3D controls" : "Contrôles 3D") : (language === "en" ? "Board details" : "Détails planche")}</strong>
                                    </button>
                                    {viewMode !== "3d" && isPlanBoardEmpty ? (
                                        <div className={isQuickStartOpen ? "planner-header-quick-start is-open" : "planner-header-quick-start"}>
                                            <button
                                                aria-expanded={isQuickStartOpen ? "true" : "false"}
                                                className={isQuickStartOpen ? "planner-header-quick-start-toggle is-active" : "planner-header-quick-start-toggle"}
                                                onClick={() => setIsQuickStartOpen((current) => !current)}
                                                type="button"
                                            >
                                                <strong>{language === "en" ? "Quick start" : "Démarrage rapide"}</strong>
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
                                </div>
                            </div>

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

                                    {viewMode === "3d" && planner3DPreview ? (
                                        <>
                                            <div className="planner-3d-hud-top">
                                                <div className="planner-3d-toolbar">
                                                    <span className="planner-3d-toolbar-size">{`${planner3DPreview.widthFeet.toFixed(1).replace(/\.0$/, "")} x ${planner3DPreview.depthFeet.toFixed(1).replace(/\.0$/, "")} x ${planner3DPreview.heightFeet.toFixed(1).replace(/\.0$/, "")} pi`}</span>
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
                                                    <div className="planner-3d-toolbar-utilities">
                                                        <button onClick={() => adjust3DZoom(-1)} type="button">−</button>
                                                        <span className="planner-3d-zoom-readout">{`${Math.round(previewOrbitTarget.zoom * 100)}%`}</span>
                                                        <button onClick={() => adjust3DZoom(1)} type="button">+</button>
                                                        <button onClick={reset3DPreview} type="button">{language === "en" ? "Reset" : "Reset"}</button>
                                                    </div>
                                                </div>
                                                {previewNavigationMode === "camera" && plannerCameras.length > 0 ? (
                                                    <div className="planner-3d-camera-strip">
                                                        {plannerCameras.map((camera) => (
                                                            <button className={activePreviewCameraId === camera.id ? "planner-3d-camera-chip is-active" : "planner-3d-camera-chip"} key={camera.id} onClick={() => applyPreviewCamera(camera)} type="button">{camera.label}</button>
                                                        ))}
                                                    </div>
                                                ) : previewNavigationMode === "fixed" ? (
                                                    <div className="planner-3d-angle-strip">
                                                        {fixedPreviewPresets.map((preset) => (
                                                            <button className={fixedPreviewPresetId === preset.id ? "planner-3d-angle-chip is-active" : "planner-3d-angle-chip"} key={preset.id} onClick={() => applyFixedPreset(preset)} type="button">{language === "en" ? preset.labelEn : preset.labelFr}</button>
                                                        ))}
                                                    </div>
                                                ) : (
                                                    <div className="planner-3d-angle-strip">
                                                        {PREVIEW_ORBIT_PRESETS.map((preset) => (
                                                            <button className="planner-3d-angle-chip" key={preset.id} onClick={() => applyOrbitPreset(preset)} type="button">{language === "en" ? preset.labelEn : preset.labelFr}</button>
                                                        ))}
                                                    </div>
                                                )}
                                            </div>
                                            <div className="planner-3d-hud-bottom">
                                                <div className="planner-3d-object-input-shell">
                                                    <input
                                                        className="planner-3d-object-input"
                                                        onChange={handlePlacementPromptChange}
                                                        onKeyDown={handlePlacementPromptKeyDown}
                                                        placeholder={language === "en" ? "Type to add: sofa, bed, TV, dresser, shelf... or custom 3x2x4" : "Tape pour ajouter : canapé, lit, TV, commode, étagère... ou custom 3x2x4"}
                                                        type="text"
                                                        value={placementPrompt}
                                                    />
                                                    <button className="planner-3d-object-generate" onClick={generatePlacementFixtureFromPrompt} type="button">
                                                        {language === "en" ? "Generate" : "Générer"}
                                                    </button>
                                                </div>
                                                {placementPromptFeedback ? <p className="planner-3d-object-hint">{placementPromptFeedback}</p> : null}
                                            </div>
                                            {isPlacementEditorOpen ? (
                                                <div className="planner-3d-hud-placement">
                                                    <div className="planner-3d-selection-summary">
                                                        <strong>{selectedPlacementFixture ? selectedPlacementFixture.label : (language === "en" ? "Select a block" : "Sélectionne un bloc")}</strong>
                                                        {selectedPlacementFixture ? <span>{`${selectedPlacementFixture.width.toFixed(1)} x ${selectedPlacementFixture.depth.toFixed(1)} x ${selectedPlacementFixture.height.toFixed(1)} pi`}</span> : null}
                                                    </div>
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
                                                                        <input
                                                                            className="planner-3d-dimension-input"
                                                                            defaultValue={group.isRotation ? `${group.currentValue}°` : group.currentValue.toFixed(1)}
                                                                            key={`${group.key}-${group.isRotation ? group.currentValue : group.currentValue.toFixed(1)}`}
                                                                            onBlur={(e) => group.onDirectInput(e.target.value.replace("°", ""))}
                                                                            onKeyDown={(e) => { if (e.key === "Enter") { e.target.blur(); } }}
                                                                            type="text"
                                                                        />
                                                                    </div>
                                                                    {group.isRotation ? (
                                                                        <input
                                                                            className="planner-3d-rotation-slider"
                                                                            max="360"
                                                                            min="0"
                                                                            onChange={(e) => group.onDirectInput(e.target.value)}
                                                                            step="5"
                                                                            type="range"
                                                                            value={group.currentValue}
                                                                        />
                                                                    ) : null}
                                                                </div>
                                                            ))}
                                                        </div>
                                                    ) : null}
                                                    {selectedFixtureStyleVariants && selectedPlacementFixture ? (
                                                        <div className="planner-3d-style-selector">
                                                            <span className="planner-3d-style-heading">{language === "en" ? "Style" : "Style"}</span>
                                                            <div className="planner-3d-style-grid">
                                                                {selectedFixtureStyleVariants.map((variant) => (
                                                                    <button
                                                                        className={selectedFixtureCurrentStyle === variant.id ? "planner-3d-style-chip is-active" : "planner-3d-style-chip"}
                                                                        key={variant.id}
                                                                        onClick={() => applyStyleVariantToSelectedFixture(variant.id)}
                                                                        type="button"
                                                                    >
                                                                        {language === "en" ? variant.labelEn : variant.labelFr}
                                                                    </button>
                                                                ))}
                                                            </div>
                                                        </div>
                                                    ) : null}
                                                    {selectedPlacementFixture ? (
                                                        <div className="planner-3d-style-selector">
                                                            <span className="planner-3d-style-heading">{language === "en" ? "Color" : "Couleur"}</span>
                                                            <div className="planner-3d-color-grid">
                                                                {FIXTURE_COLOR_PRESETS.map((preset) => (
                                                                    <button
                                                                        className={selectedPlacementFixture.fixtureColor === preset.hex ? "planner-3d-color-swatch is-active" : "planner-3d-color-swatch"}
                                                                        key={preset.hex}
                                                                        onClick={() => applyColorToSelectedFixture(preset.hex)}
                                                                        style={{ backgroundColor: preset.hex }}
                                                                        title={language === "en" ? preset.labelEn : preset.labelFr}
                                                                        type="button"
                                                                    />
                                                                ))}
                                                                <label className="planner-3d-color-custom" title={language === "en" ? "Custom color" : "Couleur personnalisée"}>
                                                                    <span className="planner-3d-color-custom-icon">🎨</span>
                                                                    <input
                                                                        type="color"
                                                                        value={selectedPlacementFixture.fixtureColor || "#f5f5f0"}
                                                                        onChange={(e) => applyColorToSelectedFixture(e.target.value)}
                                                                        className="planner-3d-color-input-hidden"
                                                                    />
                                                                </label>
                                                                {selectedPlacementFixture.fixtureColor ? (
                                                                    <button
                                                                        className="planner-3d-color-reset"
                                                                        onClick={() => applyColorToSelectedFixture(null)}
                                                                        title={language === "en" ? "Reset to default" : "Réinitialiser"}
                                                                        type="button"
                                                                    >✕</button>
                                                                ) : null}
                                                            </div>
                                                        </div>
                                                    ) : null}
                                                    {allEditableSceneFixtures.length > 1 ? (
                                                        <div className="planner-3d-visibility-list">
                                                            <span className="planner-3d-visibility-heading">{language === "en" ? "Visibility" : "Visibilité"}</span>
                                                            {allEditableSceneFixtures.map((fixture) => (
                                                                <div className="planner-3d-visibility-row" key={fixture.id}>
                                                                    <button
                                                                        className={hiddenPlacementFixtureIds.has(fixture.id) ? "planner-3d-visibility-btn is-hidden" : "planner-3d-visibility-btn"}
                                                                        onClick={() => togglePlacementFixtureVisibility(fixture.id)}
                                                                        title={fixture.label}
                                                                        type="button"
                                                                    >
                                                                        <span className="planner-3d-visibility-icon" aria-hidden="true">{hiddenPlacementFixtureIds.has(fixture.id) ? "◻" : "◼"}</span>
                                                                        <span className="planner-3d-visibility-label">{fixture.label}{lockedPlacementFixtureIds.has(fixture.id) ? " 🔒" : ""}</span>
                                                                    </button>
                                                                    <button
                                                                        className={lockedPlacementFixtureIds.has(fixture.id) ? "planner-3d-lock-btn is-locked" : "planner-3d-lock-btn"}
                                                                        onClick={() => togglePlacementFixtureLock(fixture.id)}
                                                                        title={lockedPlacementFixtureIds.has(fixture.id) ? (language === "en" ? "Unlock" : "Déverrouiller") : (language === "en" ? "Lock" : "Verrouiller")}
                                                                        type="button"
                                                                    >
                                                                        {lockedPlacementFixtureIds.has(fixture.id) ? "🔒" : "🔓"}
                                                                    </button>
                                                                </div>
                                                            ))}
                                                        </div>
                                                    ) : null}
                                                    {planner3DSelectionActionOptions.length > 0 ? (
                                                        <div className="planner-3d-selection-actions">
                                                            {planner3DSelectionActionOptions.map((action) => (
                                                                <button className={action.tone === "danger" ? "planner-3d-mode-chip is-danger" : "planner-3d-mode-chip"} key={action.key} onClick={action.onClick} type="button">{action.label}</button>
                                                            ))}
                                                        </div>
                                                    ) : null}
                                                    {selectedPlacementFixture ? (
                                                        <div className="planner-3d-arrow-pad">
                                                            <span className="planner-3d-arrow-pad-label">{language === "en" ? "Move (free)" : "Déplacer (libre)"}</span>
                                                            <div className="planner-3d-arrow-pad-grid">
                                                                <div className="planner-3d-arrow-pad-row">
                                                                    <button className="planner-3d-arrow-btn" onClick={() => nudgeSelectedPlacementFixtureRef.current?.(0, -0.05)} title={language === "en" ? "Move up" : "Vers le haut"} type="button">▲</button>
                                                                </div>
                                                                <div className="planner-3d-arrow-pad-row">
                                                                    <button className="planner-3d-arrow-btn" onClick={() => nudgeSelectedPlacementFixtureRef.current?.(-0.05, 0)} title={language === "en" ? "Move left" : "Vers la gauche"} type="button">◀</button>
                                                                    <button className="planner-3d-arrow-btn planner-3d-arrow-btn-center" onClick={() => nudgeSelectedPlacementFixtureRef.current?.(0, 0)} title={language === "en" ? "Center (no move)" : "Centre"} type="button">·</button>
                                                                    <button className="planner-3d-arrow-btn" onClick={() => nudgeSelectedPlacementFixtureRef.current?.(0.05, 0)} title={language === "en" ? "Move right" : "Vers la droite"} type="button">▶</button>
                                                                </div>
                                                                <div className="planner-3d-arrow-pad-row">
                                                                    <button className="planner-3d-arrow-btn" onClick={() => nudgeSelectedPlacementFixtureRef.current?.(0, 0.05)} title={language === "en" ? "Move down" : "Vers le bas"} type="button">▼</button>
                                                                </div>
                                                            </div>
                                                            <span className="planner-3d-arrow-pad-hint">{language === "en" ? "1 px per tap · Shift+Arrow = 0.5 ft" : "1 px par clic · Maj+Flèche = 0,5 pi"}</span>
                                                        </div>
                                                    ) : null}
                                                </div>
                                            ) : null}
                                        </>
                                    ) : null}

                                    <div className="planner-board-toolbelt planner-board-toolbelt-left" aria-label={language === "en" ? "Drawing tools" : "Outils de dessin"}>
                                        <div className="planner-tool-dock planner-tool-dock-board">
                                            {plannerPrimaryTools.map((tool) => (
                                                <button
                                                    aria-pressed={tool.isActive ? "true" : "false"}
                                                    className={tool.isActive ? "planner-tool-button planner-tool-button-board is-active" : "planner-tool-button planner-tool-button-board"}
                                                    key={tool.key}
                                                    onClick={tool.onClick}
                                                    type="button"
                                                >
                                                    <span className="planner-tool-button-icon" aria-hidden="true">{tool.badge}</span>
                                                    <span className="planner-tool-button-kicker">{tool.kicker}</span>
                                                    <strong>{tool.label}</strong>
                                                </button>
                                            ))}
                                        </div>
                                    </div>

                                    <div className="planner-board-toolbelt planner-board-toolbelt-right" aria-label={language === "en" ? "History tools" : "Outils historiques"}>
                                        <div className="planner-tool-dock planner-tool-dock-board planner-tool-dock-board-history">
                                            {plannerHistoryTools.map((tool) => (
                                                <button
                                                    className="planner-tool-button planner-tool-button-board planner-tool-button-secondary"
                                                    disabled={tool.disabled}
                                                    key={tool.key}
                                                    onClick={tool.onClick}
                                                    type="button"
                                                >
                                                    <span className="planner-tool-button-icon" aria-hidden="true">{tool.badge}</span>
                                                    <span className="planner-tool-button-kicker">{tool.kicker}</span>
                                                    <strong>{tool.label}</strong>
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
                                                    <div className="planner-catalog-tabs">
                                                        {CATALOG_ROOM_TABS.map((tab) => (
                                                            <button className={catalogActiveRoom === tab.id ? "planner-catalog-tab is-active" : "planner-catalog-tab"} key={tab.id} onClick={() => setCatalogActiveRoom(tab.id)} type="button">
                                                                <span className="planner-catalog-tab-icon">{tab.icon}</span>
                                                                <span className="planner-catalog-tab-label">{language === "en" ? tab.labelEn : tab.labelFr}</span>
                                                            </button>
                                                        ))}
                                                    </div>
                                                    <div className="planner-catalog-items">
                                                        {PLANNER_PROMPT_OBJECT_LIBRARY.filter((e) => e.room === catalogActiveRoom && e.kind !== "customObject").map((entry) => (
                                                            <button className="planner-catalog-item" key={entry.kind} onClick={() => handleQuickAddObject(entry)} title={language === "en" ? entry.labelEn : entry.labelFr} type="button">
                                                                {language === "en" ? entry.labelEn : entry.labelFr}
                                                            </button>
                                                        ))}
                                                    </div>
                                                </>
                                            ) : null}
                                        </div>
                                    </div>

                                    <div className="canvas-stage planner-canvas-stage" ref={canvasStageRef}>
                                        {viewMode === "3d" ? (
                                            <div className="planner-3d-panel">
                                                {planner3DPreview ? (
                                                    <>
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
                                                            >
                                                                <PlannerRoomScene3D additionalPlacementFixtures={additionalPlacementFixtures} className={plannerVisualMode === "schematic" ? "planner-room-scene-3d is-schematic" : "planner-room-scene-3d is-presentation"} hiddenFixtureIds={hiddenPlacementFixtureIds} onMultiViewSnapshotsChange={setMultiViewSnapshots} onSelectFixture={stableSelectFixture} onSnapshotChange={setPlanner3DSnapshot} onUpdateFixtureOverride={stableUpdateOverride} orbit={previewOrbit} photoGuidance={isPhotoGuidanceEnabled ? activePhotoGuidance : null} placementAssist={isPlacementEditorOpen ? selectedPlacementAssist : null} placementModeEnabled={isPlacementEditorOpen} placementOverrides={effectivePlacementOverrides} plan={planSnapshot} selectedFixtureId={isPlacementEditorOpen ? selectedPlacementFixtureId : null} visualMode={plannerVisualMode} />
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
                                                    </>
                                                ) : (
                                                    <div className="planner-3d-stage is-empty">
                                                        <div className="planner-3d-empty-state">
                                                            <strong>{language === "en" ? "No usable 3D shell yet" : "Pas encore de volume 3D exploitable"}</strong>
                                                            <p>{language === "en" ? "Return to the 2D plan to use Quick start or finish the shell, then come back here to inspect the volume." : "Reviens au plan 2D pour utiliser Démarrage rapide ou terminer le contour, puis reviens ici pour inspecter le volume."}</p>
                                                            <div className="planner-empty-board-actions planner-empty-board-actions-centered">
                                                                <button className="planner-empty-board-secondary" onClick={() => setViewMode("2d")} type="button">{language === "en" ? "Return to 2D" : "Retour au plan 2D"}</button>
                                                            </div>
                                                        </div>
                                                    </div>
                                                )}
                                            </div>
                                        ) : (
                                            <>
                                                <canvas
                                                    className={openingDragRef.current?.startedDragging ? "drawing-canvas is-dragging" : pendingPoint ? "drawing-canvas is-drawing" : hoveredItem ? "drawing-canvas is-hovering" : "drawing-canvas"}
                                                    height="600"
                                                    onClick={handleCanvasClick}
                                                    onMouseLeave={handleCanvasMouseLeave}
                                                    onMouseMove={handleCanvasMouseMove}
                                                    onPointerDown={handleCanvasPointerDown}
                                                    onPointerMove={handleCanvasPointerMove}
                                                    onPointerUp={handleCanvasPointerUp}
                                                    ref={canvasRef}
                                                    width="800"
                                                ></canvas>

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
                                                                placeholder={String(DEFAULT_LENGTH_FEET)}
                                                                type="text"
                                                                value={draftLengthFeet}
                                                            />
                                                        </label>
                                                        <p className="floating-length-hint">{formatLengthLabel(previewLengthFeet)}</p>
                                                        <p className="floating-length-subhint">{language === "en" ? "The dashed line shows the real scaled length." : "La ligne pointillée montre la longueur réelle à l'échelle."}</p>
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
        </section>
    );
}

export default RoomEditor;
