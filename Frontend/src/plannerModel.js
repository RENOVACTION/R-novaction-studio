import { normalizePlannerVisualMode } from "./plannerVisualMode.js";

const DEFAULT_PIXELS_PER_FOOT = 20;
const DEFAULT_GRID_SIZE = 10;
const DEFAULT_ROOM_MARGIN_PIXELS = 80;
const DEFAULT_ROOM_HEIGHT_FEET = 8;

function normalizePlanner3DSnapshot(snapshot) {
    const normalizedSnapshot = typeof snapshot === "string" ? snapshot.trim() : "";

    return normalizedSnapshot.startsWith("data:image/") ? normalizedSnapshot : "";
}

function normalizePlacementFixtureCenter(center = {}) {
    return {
        x: Number.isFinite(Number(center.x)) ? Number(center.x) : 0,
        z: Number.isFinite(Number(center.z)) ? Number(center.z) : 0
    };
}

function normalizeAdditionalPlacementFixture(fixture = {}, index = 0) {
    const kind = String(fixture.kind || "customObject").trim() || "customObject";
    const width = Number(fixture.width);
    const depth = Number(fixture.depth);
    const height = Number(fixture.height);
    const baseY = Number(fixture.baseY);
    const yaw = Number(fixture.yaw);

    return {
        id: String(fixture.id || `${kind}-manual-${index + 1}`),
        kind,
        width: Number.isFinite(width) ? Math.max(0.25, width) : 2,
        depth: Number.isFinite(depth) ? Math.max(0.25, depth) : 2,
        height: Number.isFinite(height) ? Math.max(0.2, height) : 2,
        center: normalizePlacementFixtureCenter(fixture.center),
        baseY: Number.isFinite(baseY) ? Math.max(0, baseY) : 0,
        yaw: Number.isFinite(yaw) ? yaw : 0,
        materialVariant: String(fixture.materialVariant || "default").trim() || "default",
        promptLabel: String(fixture.promptLabel || "").trim(),
        sourcePrompt: String(fixture.sourcePrompt || "").trim(),
        isUserAdded: Boolean(fixture.isUserAdded)
    };
}

function normalizeAdditionalPlacementFixtures(fixtures = []) {
    if (!Array.isArray(fixtures)) {
        return [];
    }

    return fixtures
        .filter((fixture) => fixture && typeof fixture === "object")
        .map((fixture, index) => normalizeAdditionalPlacementFixture(fixture, index));
}

function normalizeManualPlacementOverrides(overrides = {}) {
    if (!overrides || typeof overrides !== "object" || Array.isArray(overrides)) {
        return {};
    }

    return Object.entries(overrides).reduce((accumulator, [fixtureId, override]) => {
        if (!override || typeof override !== "object" || Array.isArray(override)) {
            return accumulator;
        }

        const normalizedOverride = {
            ...(Number.isFinite(Number(override.x)) ? { x: Number(override.x) } : {}),
            ...(Number.isFinite(Number(override.z)) ? { z: Number(override.z) } : {}),
            ...(Number.isFinite(Number(override.width)) ? { width: Math.max(0.25, Number(override.width)) } : {}),
            ...(Number.isFinite(Number(override.depth)) ? { depth: Math.max(0.25, Number(override.depth)) } : {}),
            ...(Number.isFinite(Number(override.height)) ? { height: Math.max(0.2, Number(override.height)) } : {}),
            ...(Number.isFinite(Number(override.yaw)) ? { yaw: Number(override.yaw) } : {})
        };

        if (Object.keys(normalizedOverride).length > 0) {
            accumulator[String(fixtureId)] = normalizedOverride;
        }

        return accumulator;
    }, {});
}

export const PLANNER_SURFACE_ROLE_OPTIONS = [
    { id: "primary-wall", label: "Mur principal", appliesTo: ["wall"] },
    { id: "feature-wall", label: "Mur accent", appliesTo: ["wall"] },
    { id: "backsplash", label: "Dosseret", appliesTo: ["wall"] },
    { id: "wet-zone", label: "Zone humide", appliesTo: ["wall"] },
    { id: "circulation", label: "Passage", appliesTo: ["door"] },
    { id: "focal-opening", label: "Ouverture cadrée", appliesTo: ["door", "window"] }
];

function normalizeScale(scale = {}) {
    return {
        pixelsPerFoot: Number(scale.pixelsPerFoot) || DEFAULT_PIXELS_PER_FOOT,
        gridSizePixels: Number(scale.gridSizePixels) || DEFAULT_GRID_SIZE
    };
}

function normalizeRoomMeta(roomMeta = {}) {
    const widthFeet = Number(roomMeta.widthFeet);
    const depthFeet = Number(roomMeta.depthFeet);
    const heightFeet = Number(roomMeta.heightFeet);

    return {
        widthFeet: Number.isFinite(widthFeet) && widthFeet > 0 ? widthFeet : null,
        depthFeet: Number.isFinite(depthFeet) && depthFeet > 0 ? depthFeet : null,
        heightFeet: Number.isFinite(heightFeet) && heightFeet > 0 ? heightFeet : null
    };
}

/* Catalogue de types de pièce — sert au métré (BOM) pour appliquer les
   bonnes finitions par défaut (peinture lavable en SDB, dosseret en cuisine,
   foam 1" en sous-sol, etc.). Stocké par numéro de pièce (le même que le
   badge affiché sur le plan) pour que la persistance survive aux modifs de
   topologie tant que l’ordre des pièces ne change pas. */
export const ROOM_KIND_OPTIONS = [
    { id: "kitchen",     labelFr: "Cuisine",         labelEn: "Kitchen" },
    { id: "bathroom",    labelFr: "Salle de bain",   labelEn: "Bathroom" },
    { id: "powder",      labelFr: "Salle d’eau",     labelEn: "Powder room" },
    { id: "bedroom",     labelFr: "Chambre",         labelEn: "Bedroom" },
    { id: "living",      labelFr: "Salon",           labelEn: "Living room" },
    { id: "dining",      labelFr: "Salle à manger",  labelEn: "Dining room" },
    { id: "office",      labelFr: "Bureau",          labelEn: "Office" },
    { id: "laundry",     labelFr: "Buanderie",       labelEn: "Laundry" },
    { id: "hallway",     labelFr: "Couloir",         labelEn: "Hallway" },
    { id: "entry",       labelFr: "Entrée",          labelEn: "Entry" },
    { id: "closet",      labelFr: "Garde-robe",      labelEn: "Closet" },
    { id: "basement",    labelFr: "Sous-sol",        labelEn: "Basement" },
    { id: "garage",      labelFr: "Garage",          labelEn: "Garage" },
    { id: "mechanical",  labelFr: "Mécanique",       labelEn: "Mechanical" },
    { id: "storage",     labelFr: "Rangement",       labelEn: "Storage" },
    { id: "other",       labelFr: "Autre",           labelEn: "Other" }
];

export function getRoomKindMeta(roomKindId) {
    return ROOM_KIND_OPTIONS.find((entry) => entry.id === roomKindId) || null;
}

function normalizeRoomKinds(rawKinds) {
    if (!rawKinds || typeof rawKinds !== "object") return {};
    const validIds = new Set(ROOM_KIND_OPTIONS.map((entry) => entry.id));
    const out = {};
    Object.keys(rawKinds).forEach((key) => {
        const numericKey = Number(key);
        if (!Number.isFinite(numericKey) || numericKey < 1) return;
        const value = rawKinds[key];
        if (typeof value === "string" && validIds.has(value)) {
            out[String(numericKey)] = value;
        }
    });
    return out;
}

function normalizeWallExteriorOverrides(rawOverrides) {
    if (!rawOverrides || typeof rawOverrides !== "object") return {};
    const out = {};
    Object.keys(rawOverrides).forEach((key) => {
        const value = rawOverrides[key];
        if (value === true || value === false) {
            out[String(key)] = Boolean(value);
        }
    });
    return out;
}

function normalizeBomRoomSelections(rawSelections) {
    if (!rawSelections || typeof rawSelections !== "object") return {};
    const out = {};
    Object.keys(rawSelections).forEach((key) => {
        const numericKey = Number(key);
        if (!Number.isFinite(numericKey) || numericKey < 1) return;
        const value = rawSelections[key];
        if (value === false || value === true) {
            out[String(numericKey)] = Boolean(value);
        }
    });
    return out;
}

/* Overrides personnalisés sur les lignes du métré (BOM).
 * Clé = `${category}::${name}::${unit}` (l'item ORIGINAL avant override).
 * Valeur = { include?: boolean, displayName?: string, quantityOverride?: number, unitOverride?: string }.
 * Aucune valeur n'est obligatoire : un objet vide signifie « rien à changer ».
 */
function normalizeBomItemOverrides(rawMap) {
    if (!rawMap || typeof rawMap !== "object") return {};
    const out = {};
    Object.keys(rawMap).forEach((key) => {
        if (typeof key !== "string" || !key.includes("::")) return;
        const raw = rawMap[key];
        if (!raw || typeof raw !== "object") return;
        const entry = {};
        if (raw.include === false) entry.include = false;
        if (typeof raw.displayName === "string" && raw.displayName.trim().length > 0) {
            entry.displayName = raw.displayName.trim().slice(0, 200);
        }
        if (Number.isFinite(raw.quantityOverride) && raw.quantityOverride >= 0) {
            entry.quantityOverride = Math.round(raw.quantityOverride * 100) / 100;
        }
        if (typeof raw.unitOverride === "string" && raw.unitOverride.trim().length > 0) {
            entry.unitOverride = raw.unitOverride.trim().slice(0, 32);
        }
        if (Object.keys(entry).length > 0) {
            out[key] = entry;
        }
    });
    return out;
}

function normalizeBomCustomItems(rawList) {
    if (!Array.isArray(rawList)) return [];
    const out = [];
    rawList.forEach((raw) => {
        if (!raw || typeof raw !== "object") return;
        const category = typeof raw.category === "string" ? raw.category.trim().slice(0, 60) : "";
        const name = typeof raw.name === "string" ? raw.name.trim().slice(0, 200) : "";
        const unit = typeof raw.unit === "string" ? raw.unit.trim().slice(0, 32) : "u";
        const qty = Number(raw.quantity);
        if (!category || !name) return;
        if (!Number.isFinite(qty) || qty < 0) return;
        out.push({
            id: typeof raw.id === "string" && raw.id.trim().length > 0
                ? raw.id.trim().slice(0, 64)
                : `custom-${Date.now()}-${out.length}-${Math.random().toString(36).slice(2, 7)}`,
            category,
            name,
            unit,
            quantity: Math.round(qty * 100) / 100
        });
    });
    return out;
}

const ALLOWED_FLOOR_FINISH_IDS = new Set(["auto", "laminate", "vinyl", "hardwood", "tile", "concrete"]);
function normalizeRoomFloorFinishes(rawMap) {
    if (!rawMap || typeof rawMap !== "object") return {};
    const out = {};
    Object.keys(rawMap).forEach((key) => {
        const numericKey = Number(key);
        if (!Number.isFinite(numericKey) || numericKey < 1) return;
        const value = rawMap[key];
        if (typeof value === "string" && ALLOWED_FLOOR_FINISH_IDS.has(value) && value !== "auto") {
            out[String(numericKey)] = value;
        }
    });
    return out;
}

export function parseRoomDimensionsInput(rawValue) {
    if (typeof rawValue !== "string") {
        return null;
    }

    const normalizedValue = rawValue
        .trim()
        .toLowerCase()
        .replace(/,/g, ".")
        .replace(/[×*]/g, "x")
        .replace(/\s+/g, "");

    if (!normalizedValue) {
        return null;
    }

    const parts = normalizedValue
        .split("x")
        .map((part) => Number(part))
        .filter((part) => Number.isFinite(part) && part > 0);

    if (parts.length < 2 || parts.length > 3) {
        return null;
    }

    const [widthFeet, depthFeet, heightFeet = null] = parts;

    return {
        widthFeet,
        depthFeet,
        heightFeet
    };
}

function normalizeFootprintPoint(point = {}) {
    return {
        x: Number(point.x),
        y: Number(point.y)
    };
}

function calculateFootprintSegmentLengthFeet(pointA, pointB) {
    return Number(Math.hypot(pointB.x - pointA.x, pointB.y - pointA.y).toFixed(2));
}

export function buildFootprintRoomPlan(footprintDefinition, options = {}) {
    const rawPoints = Array.isArray(footprintDefinition)
        ? footprintDefinition
        : Array.isArray(footprintDefinition?.points)
            ? footprintDefinition.points
            : [];
    const normalizedPoints = rawPoints
        .map((point) => normalizeFootprintPoint(point))
        .filter((point) => Number.isFinite(point.x) && Number.isFinite(point.y));

    if (normalizedPoints.length < 3) {
        return {
            ok: false,
            reason: "invalid-footprint"
        };
    }

    const minX = Math.min(...normalizedPoints.map((point) => point.x));
    const maxX = Math.max(...normalizedPoints.map((point) => point.x));
    const minY = Math.min(...normalizedPoints.map((point) => point.y));
    const maxY = Math.max(...normalizedPoints.map((point) => point.y));
    const widthFeet = Number((maxX - minX).toFixed(2));
    const depthFeet = Number((maxY - minY).toFixed(2));

    if (!(widthFeet > 0) || !(depthFeet > 0)) {
        return {
            ok: false,
            reason: "invalid-footprint"
        };
    }

    const heightCandidate = Array.isArray(footprintDefinition)
        ? Number(options.heightFeet)
        : Number(footprintDefinition?.heightFeet ?? options.heightFeet);
    const pixelsPerFoot = Number(options.pixelsPerFoot) || DEFAULT_PIXELS_PER_FOOT;
    const gridSizePixels = Number(options.gridSizePixels) || DEFAULT_GRID_SIZE;
    const canvasWidth = Number(options.canvasWidth) || 800;
    const canvasHeight = Number(options.canvasHeight) || 600;
    const marginPixels = Number(options.marginPixels) || DEFAULT_ROOM_MARGIN_PIXELS;
    const roomWidthPixels = widthFeet * pixelsPerFoot;
    const roomDepthPixels = depthFeet * pixelsPerFoot;
    const availableWidth = canvasWidth - (marginPixels * 2);
    const availableHeight = canvasHeight - (marginPixels * 2);

    if (roomWidthPixels > availableWidth || roomDepthPixels > availableHeight) {
        return {
            ok: false,
            reason: "room-too-large",
            maxWidthFeet: Math.floor(availableWidth / pixelsPerFoot),
            maxDepthFeet: Math.floor(availableHeight / pixelsPerFoot)
        };
    }

    const offsetX = Math.round((canvasWidth - roomWidthPixels) / 2);
    const offsetY = Math.round((canvasHeight - roomDepthPixels) / 2);
    const walls = normalizedPoints.map((point, index) => {
        const nextPoint = normalizedPoints[(index + 1) % normalizedPoints.length];

        return {
            id: index + 1,
            type: "wall",
            x1: offsetX + Math.round((point.x - minX) * pixelsPerFoot),
            y1: offsetY + Math.round((point.y - minY) * pixelsPerFoot),
            x2: offsetX + Math.round((nextPoint.x - minX) * pixelsPerFoot),
            y2: offsetY + Math.round((nextPoint.y - minY) * pixelsPerFoot),
            lengthFeet: calculateFootprintSegmentLengthFeet(point, nextPoint)
        };
    });

    return {
        ok: true,
        dimensions: {
            widthFeet,
            depthFeet,
            heightFeet: Number.isFinite(heightCandidate) && heightCandidate > 0 ? heightCandidate : null
        },
        plan: normalizePlanState({
            scale: {
                pixelsPerFoot,
                gridSizePixels
            },
            walls,
            doors: [],
            windows: [],
            roomMeta: {
                widthFeet,
                depthFeet,
                heightFeet: Number.isFinite(heightCandidate) && heightCandidate > 0 ? heightCandidate : null
            },
            elementSemantics: {},
            cameras: []
        })
    };
}

export function buildRectangularRoomPlan(roomDimensions, options = {}) {
    const parsedDimensions = roomDimensions?.widthFeet && roomDimensions?.depthFeet
        ? roomDimensions
        : parseRoomDimensionsInput(roomDimensions);

    if (!parsedDimensions) {
        return {
            ok: false,
            reason: "invalid-dimensions"
        };
    }

    const pixelsPerFoot = Number(options.pixelsPerFoot) || DEFAULT_PIXELS_PER_FOOT;
    const gridSizePixels = Number(options.gridSizePixels) || DEFAULT_GRID_SIZE;
    const canvasWidth = Number(options.canvasWidth) || 800;
    const canvasHeight = Number(options.canvasHeight) || 600;
    const marginPixels = Number(options.marginPixels) || DEFAULT_ROOM_MARGIN_PIXELS;
    const roomWidthPixels = parsedDimensions.widthFeet * pixelsPerFoot;
    const roomDepthPixels = parsedDimensions.depthFeet * pixelsPerFoot;
    const availableWidth = canvasWidth - (marginPixels * 2);
    const availableHeight = canvasHeight - (marginPixels * 2);

    if (roomWidthPixels > availableWidth || roomDepthPixels > availableHeight) {
        return {
            ok: false,
            reason: "room-too-large",
            maxWidthFeet: Math.floor(availableWidth / pixelsPerFoot),
            maxDepthFeet: Math.floor(availableHeight / pixelsPerFoot)
        };
    }

    const startX = Math.round((canvasWidth - roomWidthPixels) / 2);
    const startY = Math.round((canvasHeight - roomDepthPixels) / 2);
    const endX = startX + roomWidthPixels;
    const endY = startY + roomDepthPixels;

    return {
        ok: true,
        dimensions: parsedDimensions,
        plan: normalizePlanState({
            scale: {
                pixelsPerFoot,
                gridSizePixels
            },
            walls: [
                { id: 1, type: "wall", x1: startX, y1: startY, x2: endX, y2: startY, lengthFeet: parsedDimensions.widthFeet },
                { id: 2, type: "wall", x1: endX, y1: startY, x2: endX, y2: endY, lengthFeet: parsedDimensions.depthFeet },
                { id: 3, type: "wall", x1: endX, y1: endY, x2: startX, y2: endY, lengthFeet: parsedDimensions.widthFeet },
                { id: 4, type: "wall", x1: startX, y1: endY, x2: startX, y2: startY, lengthFeet: parsedDimensions.depthFeet }
            ],
            doors: [],
            windows: [],
            roomMeta: parsedDimensions,
            elementSemantics: {},
            cameras: []
        })
    };
}

function normalizeSegment(segment = {}, fallbackType = "wall") {
    const normalizedSegment = {
        id: Number(segment.id) || 0,
        type: segment.type || fallbackType,
        x1: Number(segment.x1) || 0,
        y1: Number(segment.y1) || 0,
        x2: Number(segment.x2) || 0,
        y2: Number(segment.y2) || 0,
        lengthFeet: Number(segment.lengthFeet) || 0
    };

    if ((segment.type || fallbackType) === "door") {
        normalizedSegment.hingeSide = segment.hingeSide === "right" ? "right" : "left";
        normalizedSegment.swingDirection = segment.swingDirection === "outward" ? "outward" : "inward";
        /* doorStyle = type de vantail :
         *   - "swing"   : porte battante classique sur charnière (défaut)
         *   - "bifold"  : porte accordéon / pliante (garde-robes)
         *   - "sliding" : porte coulissante sur rail apparent
         *   - "pocket"  : porte coulissante dans la cloison */
        const allowedStyles = new Set(["swing", "bifold", "sliding", "pocket"]);
        normalizedSegment.doorStyle = allowedStyles.has(segment.doorStyle) ? segment.doorStyle : "swing";
    };

    return normalizedSegment;
}

function normalizeSegmentCollection(items, type) {
    return Array.isArray(items) ? items.map((item) => normalizeSegment(item, type)) : [];
}

function normalizeCamera(camera = {}, index = 0) {
    return {
        id: Number(camera.id) || (index + 1),
        label: String(camera.label || `Vue ${index + 1}`),
        x: Number(camera.x) || 0,
        y: Number(camera.y) || 0,
        lookAtX: Number(camera.lookAtX) || Number(camera.x) || 0,
        lookAtY: Number(camera.lookAtY) || Number(camera.y) || 0
    };
}

function normalizeElementSemantics(elementSemantics = {}) {
    return Object.entries(elementSemantics).reduce((accumulator, [key, value]) => {
        if (!value || typeof value !== "object") {
            return accumulator;
        }

        accumulator[key] = {
            roleId: String(value.roleId || ""),
            note: String(value.note || "")
        };

        return accumulator;
    }, {});
}

// Vertex snapping tolerance (pixels). Bumped 10 → 14 in May 2026 after
// instrumented runs found user-drawn plans regularly leave 20–22 px gaps
// (~2 ft) at small-closet corners that visually look closed because the
// wall stroke covers the void. 14 px (~1.2 ft) is still well below the
// smallest legitimate closet dimension.
const WALL_VERTEX_SNAP_TOLERANCE_PX = 14;
// Looser bridge tolerance used when chaining walls into a loop. Walls whose
// lengths were edited individually can drift several feet at the corners; we
// still want to extrude a 3D shell, so we accept the closest available endpoint
// within this radius and snap the gap shut on the fly. ~3 ft at 20 px/ft.
const WALL_LOOP_BRIDGE_TOLERANCE_PX = 60;

function pointsEqual(pointA, pointB) {
    if (!pointA || !pointB) {
        return false;
    }
    return Math.abs(pointA.x - pointB.x) <= WALL_VERTEX_SNAP_TOLERANCE_PX
        && Math.abs(pointA.y - pointB.y) <= WALL_VERTEX_SNAP_TOLERANCE_PX;
}

function pointDistance(pointA, pointB) {
    return Math.hypot(pointA.x - pointB.x, pointA.y - pointB.y);
}

/* Returns true when any two non-adjacent edges of a closed polygon cross.
   Used to validate the wall loop before handing it to Three.js, since a
   self-intersecting polygon triangulates incorrectly. */
function isPolygonSelfIntersecting(points) {
    if (!Array.isArray(points) || points.length < 4) {
        return false;
    }
    const n = points.length;
    const segmentsCross = (p1, p2, p3, p4) => {
        const orient = (a, b, c) => {
            const v = ((b.x - a.x) * (c.y - a.y)) - ((b.y - a.y) * (c.x - a.x));
            if (Math.abs(v) < 1e-6) return 0;
            return v > 0 ? 1 : -1;
        };
        const o1 = orient(p1, p2, p3);
        const o2 = orient(p1, p2, p4);
        const o3 = orient(p3, p4, p1);
        const o4 = orient(p3, p4, p2);
        return o1 !== o2 && o3 !== o4;
    };
    for (let i = 0; i < n; i += 1) {
        const a1 = points[i];
        const a2 = points[(i + 1) % n];
        for (let j = i + 2; j < n; j += 1) {
            // Skip the edge adjacent to i across the wrap-around seam.
            if (i === 0 && j === n - 1) continue;
            const b1 = points[j];
            const b2 = points[(j + 1) % n];
            if (segmentsCross(a1, a2, b1, b2)) {
                return true;
            }
        }
    }
    return false;
}

function snapWallEndpoints(walls) {
    /* Drop "phantom" walls — micro-segments shorter than the snap
       tolerance. These are typically misclicks (a 10px stub left by a
       slipped mouse-up). If we keep them, their dangling endpoint enters
       the union-find clustering and PULLS the legitimate corner toward
       it via the cluster centroid average, deforming the room. Drop them
       first so the geometry stays clean. */
    const PHANTOM_WALL_MIN_LENGTH_PX = WALL_VERTEX_SNAP_TOLERANCE_PX + 2;
    const filtered = (Array.isArray(walls) ? walls : []).filter((wall) => {
        const dx = (Number(wall.x2) || 0) - (Number(wall.x1) || 0);
        const dy = (Number(wall.y2) || 0) - (Number(wall.y1) || 0);
        return Math.hypot(dx, dy) >= PHANTOM_WALL_MIN_LENGTH_PX;
    });
    /* If filtering would leave fewer than 3 walls, keep the originals so
       we never break a partial draft early in the user's workflow. */
    const effectiveWalls = filtered.length >= 3 ? filtered : (Array.isArray(walls) ? walls : []);

    // Transitively cluster near-coincident endpoints with a union-find pass so
    // a chain of points within tolerance (A close to B, B close to C) collapses
    // to a single vertex even when A and C are slightly farther apart than the
    // raw tolerance. The naive greedy grouping previously used here split such
    // chains across two clusters and broke loop reconstruction.
    const points = [];
    effectiveWalls.forEach((wall) => {
        points.push({ x: Number(wall.x1) || 0, y: Number(wall.y1) || 0 });
        points.push({ x: Number(wall.x2) || 0, y: Number(wall.y2) || 0 });
    });

    const parent = points.map((_, index) => index);
    const find = (index) => {
        let root = index;
        while (parent[root] !== root) {
            root = parent[root];
        }
        let current = index;
        while (parent[current] !== root) {
            const next = parent[current];
            parent[current] = root;
            current = next;
        }
        return root;
    };
    const union = (a, b) => {
        const rootA = find(a);
        const rootB = find(b);
        if (rootA !== rootB) {
            parent[rootA] = rootB;
        }
    };

    for (let i = 0; i < points.length; i += 1) {
        for (let j = i + 1; j < points.length; j += 1) {
            if (
                Math.abs(points[i].x - points[j].x) <= WALL_VERTEX_SNAP_TOLERANCE_PX
                && Math.abs(points[i].y - points[j].y) <= WALL_VERTEX_SNAP_TOLERANCE_PX
            ) {
                union(i, j);
            }
        }
    }

    const groupSums = new Map();
    points.forEach((point, index) => {
        const root = find(index);
        const existing = groupSums.get(root);
        if (existing) {
            existing.x += point.x;
            existing.y += point.y;
            existing.count += 1;
        } else {
            groupSums.set(root, { x: point.x, y: point.y, count: 1 });
        }
    });

    const centroidByRoot = new Map();
    groupSums.forEach((sum, root) => {
        centroidByRoot.set(root, { x: sum.x / sum.count, y: sum.y / sum.count });
    });

    return effectiveWalls.map((wall, index) => {
        const startCentroid = centroidByRoot.get(find(index * 2));
        const endCentroid = centroidByRoot.get(find(index * 2 + 1));
        return {
            wall,
            start: { x: startCentroid.x, y: startCentroid.y },
            end: { x: endCentroid.x, y: endCentroid.y }
        };
    });
}

function vertexKey(point) {
    return `${Math.round(point.x)}:${Math.round(point.y)}`;
}

// Graph-based loop reconstruction: when every clustered vertex has exactly two
// incident walls, the walls form a single closed cycle and we can trace it
// regardless of insertion order. This handles user-drawn rooms where walls were
// added out of sequence (e.g., interrupted to fix a length, then resumed).
function tryTraceClosedCycle(snappedSegments) {
    if (!Array.isArray(snappedSegments) || snappedSegments.length < 3) {
        return null;
    }

    const adjacency = new Map();
    snappedSegments.forEach((segment, index) => {
        const startKey = vertexKey(segment.start);
        const endKey = vertexKey(segment.end);
        if (startKey === endKey) {
            return;
        }
        if (!adjacency.has(startKey)) {
            adjacency.set(startKey, []);
        }
        if (!adjacency.has(endKey)) {
            adjacency.set(endKey, []);
        }
        adjacency.get(startKey).push({ otherKey: endKey, segmentIndex: index, reversed: false });
        adjacency.get(endKey).push({ otherKey: startKey, segmentIndex: index, reversed: true });
    });

    let allDegreeTwo = true;
    adjacency.forEach((edges) => {
        if (edges.length !== 2) {
            allDegreeTwo = false;
        }
    });

    if (!allDegreeTwo || adjacency.size !== snappedSegments.length) {
        return null;
    }

    const usedSegments = new Set();
    const ordered = [];
    const startKey = adjacency.keys().next().value;
    let currentKey = startKey;

    for (let step = 0; step < snappedSegments.length; step += 1) {
        const edges = adjacency.get(currentKey);
        if (!edges) {
            return null;
        }
        const next = edges.find((edge) => !usedSegments.has(edge.segmentIndex));
        if (!next) {
            return null;
        }
        usedSegments.add(next.segmentIndex);
        const sourceSegment = snappedSegments[next.segmentIndex];
        const orientedSegment = next.reversed
            ? { ...sourceSegment, start: sourceSegment.end, end: sourceSegment.start }
            : sourceSegment;
        ordered.push(orientedSegment);
        currentKey = next.otherKey;
    }

    if (currentKey !== startKey) {
        return null;
    }

    return ordered;
}

// Drops segments that collapse to a single vertex after snapping (zero-length
// walls produced by accidental double-clicks) and dedupes duplicate walls that
// share both endpoints (in either direction). Without this, a stray duplicate
// or zero-length wall makes tryTraceClosedCycle bail because adjacency.size
// stops matching snappedSegments.length, which silently breaks 3D generation.
function cleanupSnappedSegments(snappedSegments) {
    if (!Array.isArray(snappedSegments) || snappedSegments.length === 0) {
        return [];
    }
    const seen = new Set();
    const cleaned = [];
    snappedSegments.forEach((segment) => {
        const startKey = vertexKey(segment.start);
        const endKey = vertexKey(segment.end);
        if (startKey === endKey) {
            return;
        }
        const canonicalKey = startKey < endKey ? `${startKey}|${endKey}` : `${endKey}|${startKey}`;
        if (seen.has(canonicalKey)) {
            return;
        }
        seen.add(canonicalKey);
        cleaned.push(segment);
    });
    return cleaned;
}

// Splits walls at T-junctions: when a wall endpoint lies on the interior of
// another wall, slice that wall in two so every shared point becomes an
// endpoint. Critical for L-shaped rooms where one wall ends at the midpoint of
// another — without this, the cycle tracer sees a dangling endpoint and bails.
// Bumped 6 → 14 (May 2026) to mirror the new vertex snap. A partition wall
// whose tip lands within ~1.2 ft of the main wall still cuts it, closing
// the small room enclosed on the other side.
const T_JUNCTION_TOLERANCE_PX = 14;

function splitWallsAtTJunctions(snappedSegments) {
    if (!Array.isArray(snappedSegments) || snappedSegments.length < 3) {
        return snappedSegments || [];
    }

    const allEndpoints = [];
    snappedSegments.forEach((segment) => {
        allEndpoints.push(segment.start);
        allEndpoints.push(segment.end);
    });

    let working = snappedSegments.slice();
    let didSplit = true;
    let safety = 0;

    while (didSplit && safety < 32) {
        didSplit = false;
        safety += 1;
        const next = [];
        working.forEach((segment) => {
            const splitPoints = [];
            allEndpoints.forEach((point) => {
                const startDist = pointDistance(point, segment.start);
                const endDist = pointDistance(point, segment.end);
                if (startDist <= T_JUNCTION_TOLERANCE_PX || endDist <= T_JUNCTION_TOLERANCE_PX) {
                    return;
                }
                const segLength = pointDistance(segment.start, segment.end);
                if (segLength <= 0) {
                    return;
                }
                const dx = segment.end.x - segment.start.x;
                const dy = segment.end.y - segment.start.y;
                const t = ((point.x - segment.start.x) * dx + (point.y - segment.start.y) * dy) / (segLength * segLength);
                if (t <= 0.001 || t >= 0.999) {
                    return;
                }
                const projX = segment.start.x + dx * t;
                const projY = segment.start.y + dy * t;
                const perpDist = Math.hypot(point.x - projX, point.y - projY);
                if (perpDist > T_JUNCTION_TOLERANCE_PX) {
                    return;
                }
                splitPoints.push({ t, point: { x: projX, y: projY } });
            });

            if (splitPoints.length === 0) {
                next.push(segment);
                return;
            }

            splitPoints.sort((a, b) => a.t - b.t);
            const dedupedSplits = [];
            splitPoints.forEach((entry) => {
                const last = dedupedSplits[dedupedSplits.length - 1];
                if (!last || Math.abs(entry.t - last.t) > 0.005) {
                    dedupedSplits.push(entry);
                }
            });

            didSplit = true;
            let cursor = segment.start;
            dedupedSplits.forEach((entry) => {
                next.push({ wall: segment.wall, start: cursor, end: entry.point });
                cursor = entry.point;
            });
            next.push({ wall: segment.wall, start: cursor, end: segment.end });
        });
        working = next;
    }

    return working;
}

// Builds a polygon footprint from drawn walls by walking the wall graph using
// the "rightmost turn" rule, which traces the outer boundary of any planar
// wall arrangement — including L, T, and U shapes with internal junctions.
// Returns null if the walls don't form a closable boundary.
function traceOuterPolygon(snappedSegments) {
    if (!Array.isArray(snappedSegments) || snappedSegments.length < 3) {
        return null;
    }

    const vertices = new Map();
    const edges = [];

    snappedSegments.forEach((segment) => {
        const aKey = vertexKey(segment.start);
        const bKey = vertexKey(segment.end);
        if (aKey === bKey) {
            return;
        }
        if (!vertices.has(aKey)) {
            vertices.set(aKey, { ...segment.start, edges: [] });
        }
        if (!vertices.has(bKey)) {
            vertices.set(bKey, { ...segment.end, edges: [] });
        }
        const edgeIndexA = edges.length;
        edges.push({ from: aKey, to: bKey, used: false });
        vertices.get(aKey).edges.push(edgeIndexA);
        const edgeIndexB = edges.length;
        edges.push({ from: bKey, to: aKey, used: false });
        vertices.get(bKey).edges.push(edgeIndexB);
    });

    if (edges.length < 6) {
        return null;
    }

    // Start from the topmost-leftmost vertex with the rightmost outgoing edge.
    // That vertex is guaranteed to be on the outer boundary.
    let startKey = null;
    let startVertex = null;
    vertices.forEach((vertex, key) => {
        if (!startVertex || vertex.y < startVertex.y || (vertex.y === startVertex.y && vertex.x < startVertex.x)) {
            startKey = key;
            startVertex = vertex;
        }
    });
    if (!startKey) {
        return null;
    }

    const angleOf = (fromVertex, toVertex) => Math.atan2(toVertex.y - fromVertex.y, toVertex.x - fromVertex.x);

    // First step: from start, take the edge with the smallest angle (most to
    // the right when looking down), which keeps us on the outer face.
    const startVertexEdges = startVertex.edges;
    if (startVertexEdges.length === 0) {
        return null;
    }

    let bestStartEdgeIndex = -1;
    let bestStartAngle = Infinity;
    startVertexEdges.forEach((edgeIndex) => {
        const edge = edges[edgeIndex];
        const toVertex = vertices.get(edge.to);
        const angle = angleOf(startVertex, toVertex);
        if (angle < bestStartAngle) {
            bestStartAngle = angle;
            bestStartEdgeIndex = edgeIndex;
        }
    });

    if (bestStartEdgeIndex === -1) {
        return null;
    }

    const polygon = [{ x: startVertex.x, y: startVertex.y }];
    let currentEdgeIndex = bestStartEdgeIndex;
    let currentVertexKey = startKey;
    const safetyLimit = edges.length * 4;
    let stepCount = 0;

    while (stepCount < safetyLimit) {
        const currentEdge = edges[currentEdgeIndex];
        currentEdge.used = true;
        // Mark the reverse edge used so we don't immediately backtrack.
        const reverseIndex = currentEdgeIndex % 2 === 0 ? currentEdgeIndex + 1 : currentEdgeIndex - 1;
        if (edges[reverseIndex]) {
            edges[reverseIndex].used = true;
        }
        const nextVertexKey = currentEdge.to;
        if (nextVertexKey === startKey) {
            break;
        }
        const nextVertex = vertices.get(nextVertexKey);
        polygon.push({ x: nextVertex.x, y: nextVertex.y });

        const incomingAngle = angleOf(vertices.get(currentEdge.from), nextVertex);
        // From the incoming direction, pick the next outgoing edge that turns
        // most clockwise (rightmost turn) — that traces the outer boundary.
        let bestNextIndex = -1;
        let bestTurn = -Infinity;
        nextVertex.edges.forEach((candidateIndex) => {
            const candidate = edges[candidateIndex];
            if (candidate.used) {
                return;
            }
            if (candidate.to === currentEdge.from && nextVertex.edges.length > 1) {
                return;
            }
            const candidateAngle = angleOf(nextVertex, vertices.get(candidate.to));
            // turn = signed angle from reverse-incoming to outgoing, normalized
            // to (-PI, PI]. Largest turn = most clockwise.
            let turn = candidateAngle - (incomingAngle + Math.PI);
            while (turn <= -Math.PI) turn += 2 * Math.PI;
            while (turn > Math.PI) turn -= 2 * Math.PI;
            if (turn > bestTurn) {
                bestTurn = turn;
                bestNextIndex = candidateIndex;
            }
        });

        if (bestNextIndex === -1) {
            // Dead end — try any unused outgoing edge.
            const fallbackIndex = nextVertex.edges.find((idx) => !edges[idx].used);
            if (fallbackIndex === undefined) {
                return null;
            }
            currentEdgeIndex = fallbackIndex;
        } else {
            currentEdgeIndex = bestNextIndex;
        }
        currentVertexKey = nextVertexKey;
        stepCount += 1;
    }

    if (polygon.length < 3) {
        return null;
    }

    return polygon;
}

// Aggressive fallback: chain the drawn walls by nearest-endpoint proximity
// regardless of whether the contour is technically closed. Returns the polygon
// of unique vertices in walk order. Critical when the user expects to see
// their L/T/U-shaped room in 3D even if there's a small gap or imperfect snap.
function chainWallsLoosely(snappedSegments) {
    if (!Array.isArray(snappedSegments) || snappedSegments.length < 2) {
        return null;
    }
    const remaining = snappedSegments.slice();
    const ordered = [remaining.shift()];
    while (remaining.length > 0) {
        const last = ordered[ordered.length - 1];
        let bestIndex = -1;
        let bestDistance = Infinity;
        let useReversed = false;
        remaining.forEach((candidate, index) => {
            const dStart = pointDistance(candidate.start, last.end);
            const dEnd = pointDistance(candidate.end, last.end);
            if (dStart < bestDistance) {
                bestDistance = dStart;
                bestIndex = index;
                useReversed = false;
            }
            if (dEnd < bestDistance) {
                bestDistance = dEnd;
                bestIndex = index;
                useReversed = true;
            }
        });
        if (bestIndex === -1) {
            break;
        }
        const next = remaining.splice(bestIndex, 1)[0];
        ordered.push(useReversed ? { ...next, start: next.end, end: next.start } : next);
    }

    // Extract unique vertices in walk order.
    const polygon = [];
    const seen = new Set();
    ordered.forEach((segment, index) => {
        if (index === 0) {
            const k = vertexKey(segment.start);
            seen.add(k);
            polygon.push({ x: segment.start.x, y: segment.start.y });
        }
        const k = vertexKey(segment.end);
        if (!seen.has(k)) {
            seen.add(k);
            polygon.push({ x: segment.end.x, y: segment.end.y });
        }
    });
    return polygon.length >= 3 ? polygon : null;
}

function buildOrderedWallLoop(walls = []) {
    if (!Array.isArray(walls) || walls.length < 3) {
        return null;
    }

    const snapped = snapWallEndpoints(walls);
    const cleanedSnapped = cleanupSnappedSegments(snapped);
    if (cleanedSnapped.length < 3) {
        return null;
    }
    const splitForJunctions = splitWallsAtTJunctions(cleanedSnapped);
    const tracedCycle = tryTraceClosedCycle(splitForJunctions);
    if (tracedCycle) {
        return tracedCycle;
    }

    const remainingSegments = splitForJunctions.slice();

    const orderedSegments = [remainingSegments.shift()];

    while (remainingSegments.length > 0) {
        const lastSegment = orderedSegments[orderedSegments.length - 1];
        /* Prefer a segment whose START matches lastSegment.end (forward
           continuation, no reversal). This disambiguates concave corners
           in L/U/T-shaped rooms where two segments share a vertex — picking
           the first match could produce a self-intersecting polygon, which
           Three.js triangulates with stray triangles outside the perimeter
           and missing patches inside. */
        let nextIndex = remainingSegments.findIndex((candidate) => (
            pointsEqual(candidate.start, lastSegment.end)
        ));
        if (nextIndex === -1) {
            nextIndex = remainingSegments.findIndex((candidate) => (
                pointsEqual(candidate.end, lastSegment.end)
            ));
        }
        let bridgeFromEnd = false;

        if (nextIndex === -1) {
            // No exact match within snap tolerance — fall back to the nearest
            // endpoint within the looser bridge tolerance and snap the gap shut.
            let bestDistance = Infinity;
            let bestIndex = -1;
            let bestUseEnd = false;

            remainingSegments.forEach((candidate, index) => {
                const startDistance = pointDistance(candidate.start, lastSegment.end);
                const endDistance = pointDistance(candidate.end, lastSegment.end);

                if (startDistance < bestDistance) {
                    bestDistance = startDistance;
                    bestIndex = index;
                    bestUseEnd = false;
                }

                if (endDistance < bestDistance) {
                    bestDistance = endDistance;
                    bestIndex = index;
                    bestUseEnd = true;
                }
            });

            if (bestIndex === -1 || bestDistance > WALL_LOOP_BRIDGE_TOLERANCE_PX) {
                return null;
            }

            nextIndex = bestIndex;
            bridgeFromEnd = bestUseEnd;
        }

        const nextSegment = remainingSegments.splice(nextIndex, 1)[0];

        if (bridgeFromEnd || pointsEqual(nextSegment.end, lastSegment.end)) {
            orderedSegments.push({
                ...nextSegment,
                start: { x: lastSegment.end.x, y: lastSegment.end.y },
                end: nextSegment.start
            });
        } else {
            orderedSegments.push({
                ...nextSegment,
                start: { x: lastSegment.end.x, y: lastSegment.end.y },
                end: nextSegment.end
            });
        }
    }

    const firstSegment = orderedSegments[0];
    const closingSegment = orderedSegments[orderedSegments.length - 1];
    const closureGap = pointDistance(firstSegment.start, closingSegment.end);

    if (closureGap > WALL_LOOP_BRIDGE_TOLERANCE_PX) {
        return null;
    }

    if (closureGap > 0) {
        // Snap the closing segment's end onto the loop's starting vertex so the
        // floor polygon closes cleanly even when the user-edited lengths leave
        // a small gap at the seam.
        orderedSegments[orderedSegments.length - 1] = {
            ...closingSegment,
            end: { x: firstSegment.start.x, y: firstSegment.start.y }
        };
    }

    return orderedSegments;
}

function computePolygonAreaSqFt(points, pixelsPerFoot) {
    if (!Array.isArray(points) || points.length < 4) {
        return 0;
    }

    const twiceArea = points.slice(0, -1).reduce((total, point, index) => {
        const nextPoint = points[index + 1];
        return total + ((point.x * nextPoint.y) - (nextPoint.x * point.y));
    }, 0);

    return (Math.abs(twiceArea) / 2) / (pixelsPerFoot ** 2);
}

function getSegmentLengthFeet(segment, pixelsPerFoot) {
    if (Number(segment.lengthFeet) > 0) {
        return Number(segment.lengthFeet);
    }

    return Math.hypot(segment.x2 - segment.x1, segment.y2 - segment.y1) / pixelsPerFoot;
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

function formatFeetLabel(value) {
    return Number(value.toFixed(1)).toString().replace(/\.0$/, "");
}

function classifyOpeningWallLabel(segment, bounds) {
    const deltaX = Math.abs(segment.end.x - segment.start.x);
    const deltaY = Math.abs(segment.end.y - segment.start.y);
    const tolerance = 1;

    if (deltaX >= deltaY) {
        if (Math.abs(segment.start.y - bounds.minY) <= tolerance && Math.abs(segment.end.y - bounds.minY) <= tolerance) {
            return "top wall";
        }

        if (Math.abs(segment.start.y - bounds.maxY) <= tolerance && Math.abs(segment.end.y - bounds.maxY) <= tolerance) {
            return "bottom wall";
        }

        return `horizontal wall ${segment.index + 1}`;
    }

    if (Math.abs(segment.start.x - bounds.minX) <= tolerance && Math.abs(segment.end.x - bounds.minX) <= tolerance) {
        return "left wall";
    }

    if (Math.abs(segment.start.x - bounds.maxX) <= tolerance && Math.abs(segment.end.x - bounds.maxX) <= tolerance) {
        return "right wall";
    }

    return `vertical wall ${segment.index + 1}`;
}

function classifyOpeningPlacement(segment, centerPoint) {
    const deltaX = Math.abs(segment.end.x - segment.start.x);
    const deltaY = Math.abs(segment.end.y - segment.start.y);

    if (deltaX >= deltaY) {
        const minX = Math.min(segment.start.x, segment.end.x);
        const ratio = deltaX === 0 ? 0.5 : (centerPoint.x - minX) / deltaX;

        if (ratio <= 1 / 3) {
            return "left third";
        }

        if (ratio >= 2 / 3) {
            return "right third";
        }

        return "middle third";
    }

    const minY = Math.min(segment.start.y, segment.end.y);
    const ratio = deltaY === 0 ? 0.5 : (centerPoint.y - minY) / deltaY;

    if (ratio <= 1 / 3) {
        return "upper third";
    }

    if (ratio >= 2 / 3) {
        return "lower third";
    }

    return "middle third";
}

function sumSegmentLengths(segments, pixelsPerFoot) {
    return (segments || []).reduce((total, segment) => total + getSegmentLengthFeet(segment, pixelsPerFoot), 0);
}

function getBoundingAreaSqFt(plan, pixelsPerFoot) {
    const segments = [
        ...(plan.walls || []),
        ...(plan.doors || []),
        ...(plan.windows || [])
    ];

    if (segments.length === 0) {
        return 0;
    }

    const points = segments.flatMap((segment) => ([
        { x: segment.x1, y: segment.y1 },
        { x: segment.x2, y: segment.y2 }
    ]));
    const xValues = points.map((point) => point.x);
    const yValues = points.map((point) => point.y);
    const widthFeet = Math.max(((Math.max(...xValues) - Math.min(...xValues)) / pixelsPerFoot), 0);
    const depthFeet = Math.max(((Math.max(...yValues) - Math.min(...yValues)) / pixelsPerFoot), 0);

    return widthFeet * depthFeet;
}

export function getPlannerElementKey(type, id) {
    return `${type}:${id}`;
}

export function getSurfaceRoleMeta(roleId) {
    return PLANNER_SURFACE_ROLE_OPTIONS.find((option) => option.id === roleId) || null;
}

export function getPlannerRoomHeightFeet(plan = {}, fallbackHeightFeet = DEFAULT_ROOM_HEIGHT_FEET) {
    const explicitHeight = Number(plan?.roomMeta?.heightFeet);
    return Number.isFinite(explicitHeight) && explicitHeight > 0 ? explicitHeight : fallbackHeightFeet;
}

/* Détermine si un mur est extérieur. Override manuel prioritaire ; sinon
   auto-détection : le segment du mur coïncide (dans la tolérance) avec
   une arête du polygone-enveloppe (footprint). Sert au métré pour
   appliquer R20 + foam 1" + pare-vapeur sur les murs ext. */
export function isWallExterior(wall, plan = {}, footprintOverride = null) {
    if (!wall || typeof wall !== "object") return false;
    const overrides = plan?.wallExteriorOverrides || {};
    if (Object.prototype.hasOwnProperty.call(overrides, wall.id)) {
        return Boolean(overrides[wall.id]);
    }
    const footprint = Array.isArray(footprintOverride) && footprintOverride.length >= 3
        ? footprintOverride
        : getClosedRoomFootprint(plan);
    if (!Array.isArray(footprint) || footprint.length < 3) return false;
    const tol = 8; // pixels — same scale as WALL_VERTEX_SNAP_TOLERANCE_PX
    // A wall is on the footprint if BOTH of its endpoints lie on (or very
    // close to) a segment of the footprint polygon. We check every edge
    // of the footprint and ask whether the wall's midpoint also projects
    // onto that edge — that catches walls whose endpoints sit on two
    // adjacent footprint edges (corner case).
    const midX = (wall.x1 + wall.x2) / 2;
    const midY = (wall.y1 + wall.y2) / 2;
    for (let i = 0; i < footprint.length; i += 1) {
        const a = footprint[i];
        const b = footprint[(i + 1) % footprint.length];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const len2 = (dx * dx) + (dy * dy);
        if (len2 < 1) continue;
        const projT = (ptX, ptY) => ((ptX - a.x) * dx + (ptY - a.y) * dy) / len2;
        const perp = (ptX, ptY) => {
            const t = Math.max(0, Math.min(1, projT(ptX, ptY)));
            const fx = a.x + t * dx;
            const fy = a.y + t * dy;
            return Math.hypot(ptX - fx, ptY - fy);
        };
        const d1 = perp(wall.x1, wall.y1);
        const d2 = perp(wall.x2, wall.y2);
        const dm = perp(midX, midY);
        if (d1 <= tol && d2 <= tol && dm <= tol) {
            return true;
        }
    }
    return false;
}

/* Enumerate every bounded face of the wall graph using a doubly-connected
   edge list (DCEL). Returns an array of polygons (each an array of {x,y})
   covering exactly the interior of the drawn walls — including all
   sub-rooms when interior partitions split the space. The unbounded outer
   face is filtered out by sign of signed area. This is the robust way to
   render the floor when the user draws partitions inside the room: the
   union of these polygons gives the full floor coverage with NO area
   outside the walls and NO missing patches inside.

   Algorithm:
   1. Snap & split walls so all crossings/T-junctions become vertices.
   2. Build half-edges (each undirected wall = 2 directed half-edges).
   3. At each vertex sort outgoing half-edges by angle (atan2).
   4. Define "next in face" for each half-edge: at its destination, take
      the half-edge that is just CW (in screen coords with Y down) of the
      twin half-edge. Walking these "next" links traces a single face.
   5. Walk every half-edge, grouping into faces. Compute signed area;
      faces with positive signed area in screen-Y-down coords are bounded
      (interior). The unique face with negative signed area is unbounded
      (outer boundary, covers infinity). */
export function getRoomFloorFaces(plan = {}) {
    const walls = plan?.walls || [];
    if (!Array.isArray(walls) || walls.length < 3) {
        return [];
    }

    const snapped = cleanupSnappedSegments(snapWallEndpoints(walls));
    const splitOnce = splitWallsAtTJunctions(snapped);
    /* Second snap+split pass: when T-junction splitting introduces a new
       vertex on a host wall, a nearby dangling endpoint of the cross wall
       (or of a sibling partition) may now be coincident with that new
       vertex within tolerance. Re-running the snap collapses them into a
       single graph node so DCEL can close the small face they enclose.
       Without this pass, plans with imperfect corners on tight closets
       leak through as a single merged face. */
    const splitRemap = snapped.length !== splitOnce.length;
    const split = splitRemap
        ? splitWallsAtTJunctions(cleanupSnappedSegments(snapWallEndpoints(
            splitOnce.map((s, idx) => ({
                id: `_split_${idx}`,
                type: "wall",
                x1: s.start.x, y1: s.start.y,
                x2: s.end.x,   y2: s.end.y
            }))
        )))
        : splitOnce;
    if (!Array.isArray(split) || split.length < 3) {
        return [];
    }

    /* --- Build vertex map and half-edge list --- */
    const vertices = new Map();
    const halfEdges = []; // { fromKey, toKey, twinIndex, nextIndex, used }

    split.forEach((segment) => {
        const aKey = vertexKey(segment.start);
        const bKey = vertexKey(segment.end);
        if (aKey === bKey) return;
        if (!vertices.has(aKey)) vertices.set(aKey, { x: segment.start.x, y: segment.start.y, outgoing: [] });
        if (!vertices.has(bKey)) vertices.set(bKey, { x: segment.end.x, y: segment.end.y, outgoing: [] });
        const i1 = halfEdges.length;
        const i2 = i1 + 1;
        halfEdges.push({ fromKey: aKey, toKey: bKey, twinIndex: i2, nextIndex: -1, used: false });
        halfEdges.push({ fromKey: bKey, toKey: aKey, twinIndex: i1, nextIndex: -1, used: false });
        vertices.get(aKey).outgoing.push(i1);
        vertices.get(bKey).outgoing.push(i2);
    });

    if (halfEdges.length === 0) {
        return [];
    }

    /* --- Sort outgoing half-edges by angle at each vertex --- */
    const angleOfHalfEdge = (heIndex) => {
        const he = halfEdges[heIndex];
        const fromVertex = vertices.get(he.fromKey);
        const toVertex = vertices.get(he.toKey);
        return Math.atan2(toVertex.y - fromVertex.y, toVertex.x - fromVertex.x);
    };
    vertices.forEach((vertex) => {
        vertex.outgoing.sort((a, b) => angleOfHalfEdge(a) - angleOfHalfEdge(b));
    });

    /* --- Define "next" pointer for each half-edge.
       When we arrive at the destination via `he`, its twin is the outgoing
       edge pointing back along `he`. The face traversal continues with the
       outgoing edge that is JUST CW of the twin in the angular order at
       this vertex (i.e., the previous entry in the sorted list). */
    halfEdges.forEach((he, i) => {
        const destVertex = vertices.get(he.toKey);
        const sortedOut = destVertex.outgoing;
        const twinIdxInSorted = sortedOut.indexOf(he.twinIndex);
        if (twinIdxInSorted === -1) {
            he.nextIndex = -1;
            return;
        }
        const prevIdx = (twinIdxInSorted - 1 + sortedOut.length) % sortedOut.length;
        he.nextIndex = sortedOut[prevIdx];
    });

    /* --- Walk every half-edge into a face --- */
    const faces = [];
    halfEdges.forEach((he, startIdx) => {
        if (he.used) return;
        const face = [];
        let cur = startIdx;
        let safetyCounter = 0;
        const safetyLimit = halfEdges.length * 2;
        while (cur !== -1 && !halfEdges[cur].used && safetyCounter < safetyLimit) {
            halfEdges[cur].used = true;
            const v = vertices.get(halfEdges[cur].fromKey);
            face.push({ x: v.x, y: v.y });
            cur = halfEdges[cur].nextIndex;
            safetyCounter += 1;
            if (cur === startIdx) break;
        }
        if (face.length >= 3) faces.push(face);
    });

    /* Filter to bounded (interior) faces.
       In screen-Y-down coords, walking with the "CW of twin" rule above
       traces interior faces with POSITIVE shoelace area (CW visual
       traversal in Y-down = positive shoelace). The unique outer/
       unbounded face wraps the wall graph the opposite way and has
       NEGATIVE area. Keep only positive-area faces. */
    const signedArea = (polygon) => {
        let area = 0;
        for (let i = 0; i < polygon.length; i += 1) {
            const a = polygon[i];
            const b = polygon[(i + 1) % polygon.length];
            area += (a.x * b.y) - (b.x * a.y);
        }
        return area / 2;
    };

    const interiorFaces = faces.filter((face) => signedArea(face) > 0);
    /* Three.js Shape expects CCW winding in its 2D plane. The face is
       already wound CW visually in screen coords, but after we map
       y → z and flip the geometry around X (rotateX(-π/2) in the scene),
       the orientation is preserved as-is for Three. Return as is — the
       caller renders with double-sided material so winding is forgiving. */
    return interiorFaces;
}

export function getClosedRoomFootprint(plan = {}) {
    const walls = plan?.walls || [];

    /* DIAGNOSTIC trace — captures exactly which algorithm produced the
       footprint, so we can debug why a non-square room ends up rectangular.
       Inspect via window.__plannerFootprintTrace in DevTools. */
    const trace = { wallCount: Array.isArray(walls) ? walls.length : 0, attempts: [], picked: null };
    const finishWith = (polygon, label) => {
        trace.picked = { label, vertexCount: polygon.length };
        if (typeof window !== "undefined") window.__plannerFootprintTrace = trace;
        return polygon;
    };

    /* PRIMARY PATH — DCEL face enumeration. */
    if (Array.isArray(walls) && walls.length >= 3) {
        const dcelFaces = getRoomFloorFaces(plan);
        trace.attempts.push({ label: "dcel", faceCount: dcelFaces ? dcelFaces.length : 0 });
        if (dcelFaces && dcelFaces.length === 1) {
            const face = dcelFaces[0];
            if (face.length >= 3 && !isPolygonSelfIntersecting(face)) {
                return finishWith(face, "dcel-single-face");
            }
            trace.attempts.push({ label: "dcel-single-face", reason: "self-intersecting or too-short" });
        }
        if (dcelFaces && dcelFaces.length >= 2) {
            let bestFace = null;
            let bestArea = -Infinity;
            dcelFaces.forEach((face) => {
                let area = 0;
                for (let i = 0; i < face.length; i += 1) {
                    const a = face[i];
                    const b = face[(i + 1) % face.length];
                    area += (a.x * b.y) - (b.x * a.y);
                }
                area = Math.abs(area) / 2;
                if (area > bestArea) {
                    bestArea = area;
                    bestFace = face;
                }
            });
            if (bestFace && bestFace.length >= 3 && !isPolygonSelfIntersecting(bestFace)) {
                return finishWith(bestFace, "dcel-largest-face");
            }
        }
    }

    /* Secondary: rightmost-turn outer trace. */
    if (Array.isArray(walls) && walls.length >= 3) {
        const snapped = cleanupSnappedSegments(snapWallEndpoints(walls));
        const split = splitWallsAtTJunctions(snapped);
        const outerPolygon = traceOuterPolygon(split);
        trace.attempts.push({ label: "trace-outer", produced: outerPolygon ? outerPolygon.length : 0 });
        if (outerPolygon && outerPolygon.length >= 3 && !isPolygonSelfIntersecting(outerPolygon)) {
            return finishWith(outerPolygon, "trace-outer");
        }
    }

    const orderedLoop = buildOrderedWallLoop(walls);
    trace.attempts.push({ label: "ordered-loop", produced: orderedLoop ? orderedLoop.length : 0 });

    if (orderedLoop && orderedLoop.length >= 3) {
        const polygon = orderedLoop.map((segment) => ({ x: segment.start.x, y: segment.start.y }));
        if (!isPolygonSelfIntersecting(polygon)) {
            return finishWith(polygon, "ordered-loop");
        }
    }

    if (Array.isArray(walls) && walls.length >= 3) {
        const snapped = cleanupSnappedSegments(snapWallEndpoints(walls));
        const split = splitWallsAtTJunctions(snapped);
        const loose = chainWallsLoosely(split);
        trace.attempts.push({ label: "chain-loose", produced: loose ? loose.length : 0 });
        if (loose && loose.length >= 3 && !isPolygonSelfIntersecting(loose)) {
            return finishWith(loose, "chain-loose");
        }
    }

    // Final fallback: rectangular bounding box from the drawn walls so the
    // 3D shell ALWAYS renders. Better a rectangle than nothing.
    if (Array.isArray(walls) && walls.length >= 1) {
        const xs = [];
        const ys = [];
        walls.forEach((wall) => {
            xs.push(Number(wall.x1) || 0, Number(wall.x2) || 0);
            ys.push(Number(wall.y1) || 0, Number(wall.y2) || 0);
        });
        if (xs.length >= 2) {
            const minX = Math.min(...xs);
            const maxX = Math.max(...xs);
            const minY = Math.min(...ys);
            const maxY = Math.max(...ys);
            if (maxX > minX && maxY > minY) {
                return finishWith([
                    { x: minX, y: minY },
                    { x: maxX, y: minY },
                    { x: maxX, y: maxY },
                    { x: minX, y: maxY }
                ], "bounding-box-fallback");
            }
        }
    }

    return finishWith([], "empty");
}

// Reports whether the walls already form a closed loop and, when they don't,
// returns the two endpoints that would need a closing segment. Used by the
// drawing UI to offer an "auto-close" affordance instead of blocking 3D.
export function describeWallLoopClosure(walls = []) {
    if (!Array.isArray(walls) || walls.length === 0) {
        return { walls: 0, closed: false, gap: null };
    }

    if (walls.length < 3) {
        return { walls: walls.length, closed: false, gap: null };
    }

    const orderedLoop = buildOrderedWallLoop(walls);

    if (orderedLoop && orderedLoop.length >= 3) {
        return { walls: walls.length, closed: true, gap: null };
    }

    // Find the two endpoints that appear only once across all walls — those are
    // the dangling ends of the open chain. Use the cleaned segment list so a
    // duplicate or zero-length wall doesn't hide the real gap from the user.
    const snapped = cleanupSnappedSegments(snapWallEndpoints(walls));
    const endpointKey = (point) => `${Math.round(point.x)}:${Math.round(point.y)}`;
    const endpointCounts = new Map();

    snapped.forEach((segment) => {
        const startKey = endpointKey(segment.start);
        const endKey = endpointKey(segment.end);
        endpointCounts.set(startKey, (endpointCounts.get(startKey) || 0) + 1);
        endpointCounts.set(endKey, (endpointCounts.get(endKey) || 0) + 1);
    });

    const danglingPoints = [];
    snapped.forEach((segment) => {
        if (endpointCounts.get(endpointKey(segment.start)) === 1) {
            danglingPoints.push(segment.start);
        }
        if (endpointCounts.get(endpointKey(segment.end)) === 1) {
            danglingPoints.push(segment.end);
        }
    });

    // If no dangling endpoints exist, every vertex is shared by ≥2 walls — the
    // contour is visually closed even though the strict cycle tracer couldn't
    // walk it (typical for T-junctions or stacked walls). Treat it as closed
    // and flag it as degenerate so callers can fall back to a bounding-box
    // footprint instead of blocking the user on a "not closed" message.
    if (danglingPoints.length === 0) {
        return { walls: walls.length, closed: true, gap: null, degenerate: true };
    }

    if (danglingPoints.length < 2) {
        return { walls: walls.length, closed: false, gap: null };
    }

    let bestPair = null;
    let bestDistance = Infinity;
    for (let i = 0; i < danglingPoints.length; i += 1) {
        for (let j = i + 1; j < danglingPoints.length; j += 1) {
            const distance = pointDistance(danglingPoints[i], danglingPoints[j]);
            if (distance > 0 && distance < bestDistance) {
                bestDistance = distance;
                bestPair = { from: danglingPoints[i], to: danglingPoints[j], distancePx: distance };
            }
        }
    }

    return { walls: walls.length, closed: false, gap: bestPair };
}

export function getDrawnWallsBoundingBox(walls = [], pixelsPerFoot = DEFAULT_PIXELS_PER_FOOT) {
    if (!Array.isArray(walls) || walls.length === 0) {
        return null;
    }

    const xs = [];
    const ys = [];
    walls.forEach((wall) => {
        xs.push(Number(wall.x1) || 0, Number(wall.x2) || 0);
        ys.push(Number(wall.y1) || 0, Number(wall.y2) || 0);
    });

    if (xs.length === 0) {
        return null;
    }

    const widthFeet = (Math.max(...xs) - Math.min(...xs)) / (pixelsPerFoot || DEFAULT_PIXELS_PER_FOOT);
    const depthFeet = (Math.max(...ys) - Math.min(...ys)) / (pixelsPerFoot || DEFAULT_PIXELS_PER_FOOT);

    return {
        widthFeet: Math.max(0, widthFeet),
        depthFeet: Math.max(0, depthFeet)
    };
}

export function buildPlannerOpeningLayoutSummary(plan = {}) {
    const orderedLoop = buildOrderedWallLoop(plan?.walls || []);
    const openings = [
        ...(Array.isArray(plan?.doors) ? plan.doors.map((opening) => ({ ...opening, type: "door" })) : []),
        ...(Array.isArray(plan?.windows) ? plan.windows.map((opening) => ({ ...opening, type: "window" })) : [])
    ];

    if (!orderedLoop || orderedLoop.length < 3 || openings.length === 0) {
        return "";
    }

    const orderedSegments = orderedLoop.map((segment, index) => ({
        index,
        start: segment.start,
        end: segment.end,
        x1: segment.start.x,
        y1: segment.start.y,
        x2: segment.end.x,
        y2: segment.end.y
    }));
    const footprint = orderedSegments.map((segment) => segment.start);
    const bounds = {
        minX: Math.min(...footprint.map((point) => point.x)),
        maxX: Math.max(...footprint.map((point) => point.x)),
        minY: Math.min(...footprint.map((point) => point.y)),
        maxY: Math.max(...footprint.map((point) => point.y))
    };
    const pixelsPerFoot = plan?.scale?.pixelsPerFoot || DEFAULT_PIXELS_PER_FOOT;
    const openingDescriptions = openings.map((opening, openingIndex) => {
        const matchingSegment = orderedSegments.find((segment) => {
            const startDistance = distanceToSegment({ x: opening.x1, y: opening.y1 }, segment);
            const endDistance = distanceToSegment({ x: opening.x2, y: opening.y2 }, segment);

            return startDistance <= 4 && endDistance <= 4;
        });

        if (!matchingSegment) {
            return null;
        }

        const centerPoint = {
            x: (opening.x1 + opening.x2) / 2,
            y: (opening.y1 + opening.y2) / 2
        };
        const openingLengthFeet = getSegmentLengthFeet(opening, pixelsPerFoot);

        return `${opening.type} ${openingIndex + 1} on the ${classifyOpeningWallLabel(matchingSegment, bounds)}, in the ${classifyOpeningPlacement(matchingSegment, centerPoint)}, spanning about ${formatFeetLabel(openingLengthFeet)} ft`;
    }).filter(Boolean);

    if (openingDescriptions.length === 0) {
        return "";
    }

    return `Opening layout: ${openingDescriptions.join("; ")}. Keep every opening on the referenced wall and side exactly as drawn. Do not mirror left/right placement.`;
}

export function buildPlannerInsights(plan = {}) {
    const pixelsPerFoot = plan?.scale?.pixelsPerFoot || DEFAULT_PIXELS_PER_FOOT;
    const wallCount = Array.isArray(plan?.walls) ? plan.walls.length : 0;
    const doorCount = Array.isArray(plan?.doors) ? plan.doors.length : 0;
    const windowCount = Array.isArray(plan?.windows) ? plan.windows.length : 0;
    const openingCount = doorCount + windowCount;
    const cameraCount = Array.isArray(plan?.cameras) ? plan.cameras.length : 0;
    const elementSemantics = plan?.elementSemantics || {};
    const surfaceAssignments = Object.values(elementSemantics).reduce((accumulator, entry) => {
        if (!entry?.roleId) {
            return accumulator;
        }

        accumulator[entry.roleId] = (accumulator[entry.roleId] || 0) + 1;
        return accumulator;
    }, {});
    const taggedSurfaceCount = Object.values(surfaceAssignments).reduce((total, value) => total + value, 0);
    const orderedLoop = buildOrderedWallLoop(plan?.walls || []);
    const isClosed = Boolean(orderedLoop && orderedLoop.length === wallCount && wallCount >= 3);
    const enclosedAreaSqFt = isClosed
        ? computePolygonAreaSqFt([...orderedLoop.map((segment) => segment.start), orderedLoop[0].start], pixelsPerFoot)
        : 0;
    const floorAreaSqFt = Math.round(isClosed && enclosedAreaSqFt > 0 ? enclosedAreaSqFt : getBoundingAreaSqFt(plan, pixelsPerFoot));
    const wallLinearFeet = Math.round(sumSegmentLengths(plan?.walls || [], pixelsPerFoot) * 10) / 10;
    const backsplashLinearFeet = Math.round(sumTaggedLengths(plan?.walls || [], elementSemantics, "wall", "backsplash", pixelsPerFoot) * 10) / 10;
    const wetZoneLinearFeet = Math.round(sumTaggedLengths(plan?.walls || [], elementSemantics, "wall", "wet-zone", pixelsPerFoot) * 10) / 10;
    const featureWallLinearFeet = Math.round(sumTaggedLengths(plan?.walls || [], elementSemantics, "wall", "feature-wall", pixelsPerFoot) * 10) / 10;
    let completenessScore = 0;

    completenessScore += Math.min(wallCount, 4) * 8;
    completenessScore += isClosed ? 20 : 0;
    completenessScore += openingCount > 0 ? 10 : 0;
    completenessScore += taggedSurfaceCount > 0 ? 16 : 0;
    completenessScore += cameraCount > 0 ? 16 : 0;
    completenessScore += floorAreaSqFt > 0 ? 10 : 0;
    completenessScore += featureWallLinearFeet > 0 || backsplashLinearFeet > 0 || wetZoneLinearFeet > 0 ? 10 : 0;
    completenessScore = Math.min(100, completenessScore);

    const warnings = [];

    if (wallCount === 0) {
        warnings.push({ id: "missing-shell", severity: "high" });
    } else if (!isClosed) {
        warnings.push({ id: "open-shell", severity: "medium" });
    }

    if (openingCount === 0) {
        warnings.push({ id: "missing-openings", severity: "low" });
    }

    if (taggedSurfaceCount === 0) {
        warnings.push({ id: "missing-surfaces", severity: "medium" });
    }

    if (cameraCount === 0) {
        warnings.push({ id: "missing-cameras", severity: "low" });
    }

    return {
        completenessScore,
        isClosed,
        wallCount,
        doorCount,
        windowCount,
        openingCount,
        cameraCount,
        taggedSurfaceCount,
        surfaceAssignments,
        quantities: {
            floorAreaSqFt,
            wallLinearFeet,
            backsplashLinearFeet,
            wetZoneLinearFeet,
            featureWallLinearFeet
        },
        warnings
    };
}

function sumTaggedLengths(segments, elementSemantics, type, roleId, pixelsPerFoot) {
    return (segments || []).reduce((total, segment) => {
        const semanticEntry = elementSemantics[getPlannerElementKey(type, segment.id)];
        return semanticEntry?.roleId === roleId
            ? total + getSegmentLengthFeet(segment, pixelsPerFoot)
            : total;
    }, 0);
}

/* Point-in-polygon ray cast (returns true if (x,y) lies inside the
   polygon described by an array of {x,y} vertices). Used to map a
   window's interior side back to a room face. */
function pointInPolygonLocal(x, y, polygon) {
    let inside = false;
    for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i, i += 1) {
        const xi = polygon[i].x, yi = polygon[i].y;
        const xj = polygon[j].x, yj = polygon[j].y;
        const intersect = ((yi > y) !== (yj > y))
            && (x < ((xj - xi) * (y - yi)) / ((yj - yi) || 1e-9) + xi);
        if (intersect) inside = !inside;
    }
    return inside;
}

/* Renvoie un Set des `window.id` qui appartiennent à une pièce dont le
 * `kindId` est "basement", en utilisant les faces du plancher pour
 * d\u00e9terminer la pi\u00e8ce de chaque fen\u00eatre. Une fen\u00eatre est associ\u00e9e \u00e0
 * la face qui contient un point l\u00e9g\u00e8rement d\u00e9cal\u00e9 vers l'int\u00e9rieur
 * depuis son milieu (la fen\u00eatre est sur le mur, donc on s'\u00e9carte de
 * quelques pixels perpendiculairement au segment).
 *
 * @param {object} plan         Plan normalis\u00e9 (contient `windows`, `roomKinds`).
 * @param {Array}  faces        R\u00e9sultat de `getRoomFloorFaces(plan)`.
 * @param {Array}  roomEntries  R\u00e9sultat de `computeRoomNumbering(...)`.
 * @returns {Set<number>}       IDs des fen\u00eatres en pi\u00e8ce de type sous-sol.
 */
export function computeBasementWindowIds(plan = {}, faces = [], roomEntries = []) {
    const result = new Set();
    const windows = Array.isArray(plan?.windows) ? plan.windows : [];
    const roomKinds = plan?.roomKinds || {};
    if (!windows.length || !Array.isArray(faces) || !faces.length) return result;
    // Map faceIndex → roomNumber via roomEntries
    const faceToRoom = new Array(faces.length).fill(null);
    for (let i = 0; i < faces.length; i += 1) {
        const entry = roomEntries?.[i];
        if (entry && Number.isFinite(entry.displayNumber)) {
            faceToRoom[i] = entry.displayNumber;
        }
    }
    const EPS = 4; // pixels — décalage perpendiculaire pour sortir du mur
    windows.forEach((win) => {
        const id = Number(win?.id);
        if (!id) return;
        const x1 = Number(win.x1), y1 = Number(win.y1);
        const x2 = Number(win.x2), y2 = Number(win.y2);
        const mx = (x1 + x2) / 2;
        const my = (y1 + y2) / 2;
        const dx = x2 - x1, dy = y2 - y1;
        const len = Math.hypot(dx, dy);
        if (len < 1e-3) return;
        const nx = -dy / len, ny = dx / len;
        const probes = [
            { x: mx + nx * EPS, y: my + ny * EPS },
            { x: mx - nx * EPS, y: my - ny * EPS }
        ];
        for (let p = 0; p < probes.length; p += 1) {
            for (let f = 0; f < faces.length; f += 1) {
                if (pointInPolygonLocal(probes[p].x, probes[p].y, faces[f])) {
                    const roomNumber = faceToRoom[f];
                    if (roomNumber != null && roomKinds[roomNumber] === "basement") {
                        result.add(id);
                        return; // déjà classé sous-sol, inutile de continuer
                    }
                    break; // face trouvée pour cette sonde, passe à la suivante
                }
            }
        }
    });
    return result;
}

export function normalizePlanState(plan = {}) {
    const normalizedPlan = {
        scale: normalizeScale(plan.scale),
        walls: normalizeSegmentCollection(plan.walls, "wall"),
        doors: normalizeSegmentCollection(plan.doors, "door"),
        windows: normalizeSegmentCollection(plan.windows, "window"),
        roomMeta: normalizeRoomMeta(plan.roomMeta),
        elementSemantics: normalizeElementSemantics(plan.elementSemantics),
        cameras: Array.isArray(plan.cameras) ? plan.cameras.map((camera, index) => normalizeCamera(camera, index)) : [],
        planner3DVisualMode: normalizePlannerVisualMode(plan.planner3DVisualMode),
        planner3DSnapshot: normalizePlanner3DSnapshot(plan.planner3DSnapshot),
        multiViewSnapshots: plan.multiViewSnapshots && typeof plan.multiViewSnapshots === "object" ? plan.multiViewSnapshots : null,
        additionalPlacementFixtures: normalizeAdditionalPlacementFixtures(plan.additionalPlacementFixtures),
        manualPlacementOverrides: normalizeManualPlacementOverrides(plan.manualPlacementOverrides),
        hiddenPlacementFixtureIds: Array.isArray(plan.hiddenPlacementFixtureIds) ? plan.hiddenPlacementFixtureIds.filter((id) => typeof id === "string" && id) : [],
        lockedPlacementFixtureIds: Array.isArray(plan.lockedPlacementFixtureIds) ? plan.lockedPlacementFixtureIds.filter((id) => typeof id === "string" && id) : [],
        // Planner symbols (outlets, switches, lights, thermostat, plumbing,
        // ventilation …) are user-placed and MUST round-trip through
        // normalization. Previously they were dropped here, so any plan
        // re-hydrated from the parent state lost them — see the May 2026
        // bug where HMR-triggered RoomEditor remounts wiped the catalog.
        //
        // IMPORTANT (May 2026 — autosave regression):
        // RoomEditor mints symbol ids as NUMBERS via `nextIdRef.current++`
        // (see RoomEditor.jsx around the `mode === "symbol"` click handler).
        // The previous `typeof sym.id === "string"` guard therefore wiped
        // EVERY user-placed light/outlet/drain during the normalize step,
        // which is why autosave + manual save persisted `plannerSymbols=[]`
        // even though the canvas visibly showed them. We now accept both
        // string and finite-number ids and coerce them to a string here so
        // downstream code (filters, selection, draw) keeps using strings.
        plannerSymbols: (() => {
            const raw = Array.isArray(plan.plannerSymbols)
                ? plan.plannerSymbols
                    .filter((sym) => sym && typeof sym === "object" && (typeof sym.id === "string" || Number.isFinite(sym.id)))
                    .map((sym) => (typeof sym.id === "string" ? sym : { ...sym, id: String(sym.id) }))
                : [];
            // De-duplicate ids. Historically the symbol id counter
            // (RoomEditor `nextIdRef`) was re-aligned to segments only on
            // reload, so newly-placed symbols could mint `sym-N` values
            // already used by previously-saved symbols. Two (or more) entries
            // would then share the same id, which made `selectedItem.item.id`
            // light up multiple badges at once when the user clicked one.
            // We rewrite collisions to `sym-${max+1+k}` so every entry is
            // guaranteed unique downstream.
            const seen = new Set();
            let maxNum = 0;
            raw.forEach((sym) => {
                const m = typeof sym.id === "string" ? sym.id.match(/(\d+)\s*$/) : null;
                if (m) maxNum = Math.max(maxNum, Number(m[1]) || 0);
            });
            return raw.map((sym) => {
                if (!seen.has(sym.id)) {
                    seen.add(sym.id);
                    return sym;
                }
                maxNum += 1;
                const newId = `sym-${maxNum}`;
                seen.add(newId);
                return { ...sym, id: newId };
            });
        })(),
        /* Métré (BOM) — fondations pour la liste de matériaux
           automatique. Voir docs/bom-feature.md. */
        roomKinds: normalizeRoomKinds(plan.roomKinds),
        wallExteriorOverrides: normalizeWallExteriorOverrides(plan.wallExteriorOverrides),
        bomExcludedRooms: normalizeBomRoomSelections(plan.bomExcludedRooms),
        /* Option par pièce sous-sol : refaire la dalle de béton
           existante (démo + reconstruction avec isolation sous dalle +
           treillis + béton coulé) avant la pose du sous-plancher. */
        basementSlabRedo: normalizeBomRoomSelections(plan.basementSlabRedo),
        /* Étage actif du plan (sous-sol / 1er / 2e / sous-toit).
           Drive l'isolation plafond + charpente et l'icone du picker. */
        plannerFloorLevel: typeof plan.plannerFloorLevel === "string" ? plan.plannerFloorLevel : "",
        roomFloorFinishes: normalizeRoomFloorFinishes(plan.roomFloorFinishes),
        bomItemOverrides: normalizeBomItemOverrides(plan.bomItemOverrides),
        bomCustomItems: normalizeBomCustomItems(plan.bomCustomItems)
    };

    return {
        ...normalizedPlan,
        insights: buildPlannerInsights(normalizedPlan)
    };
}