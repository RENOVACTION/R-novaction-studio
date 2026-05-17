/* Calculs géométriques pour le métré (BOM).
 *
 * Entrées : plan normalisé (`normalizePlanState`), faces de pièces issues
 * de `getRoomFloorFaces`, et la numérotation produite par
 * `computeRoomNumbering` (anchor + displayNumber par face).
 *
 * Sorties : pour chaque pièce (numéro de badge) un objet
 *   { number, faces, floorSf, ceilingSf, perimeterFt, perimeterNetFt,
 *     wallSfInterior, wallSfExterior, wallSfTotal, exteriorWallFt }
 *
 * Conventions :
 * - "Pièce" = groupe d'une ou plusieurs faces (cf. roomGroups dans
 *   RoomEditor) qui partagent le même numéro de badge.
 * - `perimeterNetFt` retire la largeur des portes/fenêtres (estimée à
 *   partir de la longueur du segment d'ouverture).
 * - `floorSf` correspond à la somme des aires des faces (DCEL).
 * - `wallSfInterior/Exterior` répartit la surface de murs de la pièce
 *   selon le drapeau `isWallExterior`. Un mur partagé par DEUX pièces
 *   contribue à 50 % pour chacune (surface comptée une seule fois).
 */

import { getPlannerRoomHeightFeet, isWallExterior, getClosedRoomFootprint } from "../plannerModel.js";

const POINT_TOLERANCE_PX = 6;

function getPixelsPerFoot(plan) {
    const px = Number(plan?.scale?.pixelsPerFoot);
    return Number.isFinite(px) && px > 0 ? px : 20;
}

function polygonAreaPx(polygon) {
    if (!Array.isArray(polygon) || polygon.length < 3) return 0;
    let sum = 0;
    for (let i = 0; i < polygon.length; i += 1) {
        const a = polygon[i];
        const b = polygon[(i + 1) % polygon.length];
        sum += (a.x * b.y) - (b.x * a.y);
    }
    return Math.abs(sum) / 2;
}

function polygonPerimeterPx(polygon) {
    if (!Array.isArray(polygon) || polygon.length < 2) return 0;
    let total = 0;
    for (let i = 0; i < polygon.length; i += 1) {
        const a = polygon[i];
        const b = polygon[(i + 1) % polygon.length];
        total += Math.hypot(b.x - a.x, b.y - a.y);
    }
    return total;
}

function pointInPolygon(pt, polygon) {
    if (!Array.isArray(polygon) || polygon.length < 3) return false;
    let inside = false;
    for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i, i += 1) {
        const xi = polygon[i].x, yi = polygon[i].y;
        const xj = polygon[j].x, yj = polygon[j].y;
        const intersect = ((yi > pt.y) !== (yj > pt.y)) &&
            (pt.x < ((xj - xi) * (pt.y - yi)) / ((yj - yi) || 1e-9) + xi);
        if (intersect) inside = !inside;
    }
    return inside;
}

/* Renvoie l'index de la face DCEL qui contient le point (centre d'un
   symbole ou d'une ouverture). Utile pour assigner symbol → pièce. */
export function findFaceForPoint(point, faces) {
    if (!point || !Array.isArray(faces)) return -1;
    for (let i = 0; i < faces.length; i += 1) {
        if (pointInPolygon(point, faces[i])) return i;
    }
    return -1;
}

/* Distance d'un segment au point — sert à savoir si une porte/fenêtre
   appartient à un mur de la pièce et combien d'embrasure soustraire au
   périmètre. */
function pointSegmentDistance(px, py, x1, y1, x2, y2) {
    const dx = x2 - x1, dy = y2 - y1;
    const len2 = dx * dx + dy * dy;
    if (len2 < 1e-6) return Math.hypot(px - x1, py - y1);
    const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / len2));
    const fx = x1 + t * dx;
    const fy = y1 + t * dy;
    return Math.hypot(px - fx, py - fy);
}

function segmentLiesOnEdgeOfFace(seg, face, tolerance) {
    if (!Array.isArray(face) || face.length < 3) return false;
    const midX = (seg.x1 + seg.x2) / 2;
    const midY = (seg.y1 + seg.y2) / 2;
    for (let i = 0; i < face.length; i += 1) {
        const a = face[i];
        const b = face[(i + 1) % face.length];
        const d1 = pointSegmentDistance(seg.x1, seg.y1, a.x, a.y, b.x, b.y);
        const d2 = pointSegmentDistance(seg.x2, seg.y2, a.x, a.y, b.x, b.y);
        const dm = pointSegmentDistance(midX, midY, a.x, a.y, b.x, b.y);
        if (d1 <= tolerance && d2 <= tolerance && dm <= tolerance) return true;
    }
    return false;
}

/* Détermine combien de pièces partagent un mur donné. Sert à diviser la
   surface de mur intérieur 50/50 entre voisins. */
function countFacesSharingWall(wall, faces) {
    let count = 0;
    for (let i = 0; i < faces.length; i += 1) {
        if (segmentLiesOnEdgeOfFace(wall, faces[i], POINT_TOLERANCE_PX)) count += 1;
    }
    return count;
}

/* Calcule la géométrie d'une pièce (groupe de faces).
   - faceIndexes : liste d'index dans le tableau `faces` correspondant à
     cette pièce.
   - displayNumber : numéro affiché par le badge sur le plan.
   - footprint : polygone-enveloppe du plan complet (pour la détection
     mur ext.).
   - sharedWallFaceCounts : map wallId → nb de faces qui touchent ce mur
     (calculée 1 fois pour tout le plan). */
function computeRoomGeometry({ displayNumber, faceIndexes, faces, plan, footprint, sharedWallFaceCounts }) {
    const pxPerFt = getPixelsPerFoot(plan);
    const heightFt = getPlannerRoomHeightFeet(plan, 8);
    let floorPx = 0;
    let perimeterPx = 0;
    let exteriorPerimeterPx = 0;
    let interiorPerimeterPx = 0;

    const walls = Array.isArray(plan?.walls) ? plan.walls : [];
    const doors = Array.isArray(plan?.doors) ? plan.doors : [];
    const windows = Array.isArray(plan?.windows) ? plan.windows : [];

    faceIndexes.forEach((idx) => {
        const face = faces[idx];
        if (!Array.isArray(face) || face.length < 3) return;
        floorPx += polygonAreaPx(face);
        perimeterPx += polygonPerimeterPx(face);
    });

    // Pour chaque mur du plan, vérifie s'il borde une face de cette pièce.
    // Si oui : contribue à exterior ou interior perimeter selon le drapeau,
    // et la part attribuée à la pièce dépend du nombre de faces partagées.
    walls.forEach((wall) => {
        let touchesRoom = false;
        for (let i = 0; i < faceIndexes.length; i += 1) {
            if (segmentLiesOnEdgeOfFace(wall, faces[faceIndexes[i]], POINT_TOLERANCE_PX)) {
                touchesRoom = true; break;
            }
        }
        if (!touchesRoom) return;
        const shared = Math.max(1, sharedWallFaceCounts.get(wall.id) || 1);
        const wallLenPx = Math.hypot(wall.x2 - wall.x1, wall.y2 - wall.y1);
        const sharePx = wallLenPx / shared; // surface comptée 1 seule fois côté pièce
        if (isWallExterior(wall, plan, footprint)) {
            exteriorPerimeterPx += sharePx;
        } else {
            interiorPerimeterPx += sharePx;
        }
    });

    // Net perimeter : retire les ouvertures (portes + fenêtres) qui sont
    // sur un mur de la pièce. La plinthe occupe le périmètre - portes
    // (pas - fenêtres, qui démarrent au-dessus de la plinthe).
    let openingDoorWidthPx = 0;
    let openingWindowWidthPx = 0;
    const openingTouchesRoom = (seg) => {
        for (let i = 0; i < faceIndexes.length; i += 1) {
            if (segmentLiesOnEdgeOfFace(seg, faces[faceIndexes[i]], POINT_TOLERANCE_PX)) return true;
        }
        return false;
    };
    doors.forEach((d) => {
        if (openingTouchesRoom(d)) {
            openingDoorWidthPx += Math.hypot(d.x2 - d.x1, d.y2 - d.y1);
        }
    });
    windows.forEach((w) => {
        if (openingTouchesRoom(w)) {
            openingWindowWidthPx += Math.hypot(w.x2 - w.x1, w.y2 - w.y1);
        }
    });

    const sf = (px2) => px2 / (pxPerFt * pxPerFt);
    const ft = (px) => px / pxPerFt;
    const floorSf = sf(floorPx);
    const perimeterFt = ft(exteriorPerimeterPx + interiorPerimeterPx);
    const exteriorWallFt = ft(exteriorPerimeterPx);
    const interiorWallFt = ft(interiorPerimeterPx);
    const baseboardFt = Math.max(0, perimeterFt - ft(openingDoorWidthPx));
    const openingsAreaSfTotal = (ft(openingDoorWidthPx) * (heightFt * 0.75)) +
                                 (ft(openingWindowWidthPx) * (heightFt * 0.4));
    const wallSfInterior = Math.max(0, interiorWallFt * heightFt - openingsAreaSfTotal * 0.5);
    const wallSfExterior = Math.max(0, exteriorWallFt * heightFt - openingsAreaSfTotal * 0.5);

    return {
        number: displayNumber,
        faceIndexes,
        heightFt,
        floorSf: round(floorSf),
        ceilingSf: round(floorSf),
        perimeterFt: round(perimeterFt),
        baseboardFt: round(baseboardFt),
        exteriorWallFt: round(exteriorWallFt),
        interiorWallFt: round(interiorWallFt),
        wallSfInterior: round(wallSfInterior),
        wallSfExterior: round(wallSfExterior),
        wallSfTotal: round(wallSfInterior + wallSfExterior),
        doorCount: countOpenings(doors, openingTouchesRoom),
        windowCount: countOpenings(windows, openingTouchesRoom)
    };
}

function countOpenings(openings, predicate) {
    let n = 0;
    openings.forEach((o) => { if (predicate(o)) n += 1; });
    return n;
}

function round(value) {
    return Math.round(value * 10) / 10;
}

/* Compute geometry for every room.
   `roomEntries` is an array shaped like the result of
   `computeRoomNumbering` from RoomEditor — one entry per face with
   `{ displayNumber, isGroupAnchor, groupKey }`. */
export function computeBomRoomGeometry({ plan, faces, roomEntries }) {
    if (!plan || !Array.isArray(faces) || faces.length === 0) return [];
    const footprint = getClosedRoomFootprint(plan);
    const walls = Array.isArray(plan?.walls) ? plan.walls : [];
    // Pre-compute shared-wall counts once
    const sharedWallFaceCounts = new Map();
    walls.forEach((wall) => {
        sharedWallFaceCounts.set(wall.id, countFacesSharingWall(wall, faces));
    });
    // Group face indexes by displayNumber
    const groups = new Map();
    faces.forEach((_, idx) => {
        const entry = roomEntries?.[idx];
        if (!entry) return;
        const num = entry.displayNumber;
        if (!groups.has(num)) groups.set(num, []);
        groups.get(num).push(idx);
    });
    const result = [];
    Array.from(groups.keys()).sort((a, b) => a - b).forEach((num) => {
        const faceIndexes = groups.get(num);
        result.push(computeRoomGeometry({
            displayNumber: num,
            faceIndexes,
            faces,
            plan,
            footprint,
            sharedWallFaceCounts
        }));
    });
    return result;
}
