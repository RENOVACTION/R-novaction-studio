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
 * - Chaque pièce comptabilise la SURFACE DE MUR VISIBLE DEPUIS L'INTÉRIEUR
 *   de la pièce : pour un mur mitoyen entre 2 pièces, chacune compte la
 *   pleine longueur (une face de gypse par côté).
 * - Les portes/fenêtres sont soustraites du seau (intérieur/extérieur) du
 *   mur qui les porte, avec une hauteur réaliste (6'8" portes, ~3'6"
 *   fenêtres).
 * - `floorSf` correspond à la somme des aires des faces (DCEL).
 */

import { getPlannerRoomHeightFeet, isWallExterior, getClosedRoomFootprint } from "../plannerModel.js";

const POINT_TOLERANCE_PX = 6;
/* Hauteurs « standard » d'ouvertures pour soustraire la bonne surface
 * du métré de gypse / peinture. Une porte intérieure préfabriquée mesure
 * 6'8" (≈ 6,83 pi) et une fenêtre courante de chambre mesure ~42" (3,5
 * pi) de haut. */
const DOOR_OPENING_HEIGHT_FT = 6.83;
const WINDOW_OPENING_HEIGHT_FT = 3.5;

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

/* Calcule la géométrie d'une pièce (groupe de faces).
   - faceIndexes : liste d'index dans le tableau `faces` correspondant à
     cette pièce.
   - displayNumber : numéro affiché par le badge sur le plan.
   - footprint : polygone-enveloppe du plan complet (pour la détection
     mur ext.). */
function computeRoomGeometry({ displayNumber, faceIndexes, faces, plan, footprint }) {
    const pxPerFt = getPixelsPerFoot(plan);
    const heightFt = getPlannerRoomHeightFeet(plan, 8);
    let floorPx = 0;

    const walls = Array.isArray(plan?.walls) ? plan.walls : [];
    const doors = Array.isArray(plan?.doors) ? plan.doors : [];
    const windows = Array.isArray(plan?.windows) ? plan.windows : [];

    faceIndexes.forEach((idx) => {
        const face = faces[idx];
        if (!Array.isArray(face) || face.length < 3) return;
        floorPx += polygonAreaPx(face);
    });

    /* Attribution par ARÊTE DE FACE (pas par mur complet) — un mur long
     * traversant plusieurs pièces (couloir, espace ouvert) sera découpé
     * par la DCEL en plusieurs arêtes de face. Pour chaque arête on
     * cherche le mur qui la couvre (endpoints de l'arête ≤ tolérance du
     * segment du mur). La longueur de l'arête est attribuée à la pièce,
     * pas la longueur du mur entier — sinon le mur n'est jamais
     * « possédé » par les pièces qu'il traverse. */
    let interiorPerimeterPx = 0;
    let exteriorPerimeterPx = 0;
    const findWallCoveringEdge = (a, b) => {
        for (let i = 0; i < walls.length; i += 1) {
            const w = walls[i];
            const dA = pointSegmentDistance(a.x, a.y, w.x1, w.y1, w.x2, w.y2);
            const dB = pointSegmentDistance(b.x, b.y, w.x1, w.y1, w.x2, w.y2);
            if (dA <= POINT_TOLERANCE_PX && dB <= POINT_TOLERANCE_PX) return w;
        }
        return null;
    };
    faceIndexes.forEach((idx) => {
        const face = faces[idx];
        if (!Array.isArray(face) || face.length < 2) return;
        for (let i = 0; i < face.length; i += 1) {
            const a = face[i];
            const b = face[(i + 1) % face.length];
            const edgeLenPx = Math.hypot(b.x - a.x, b.y - a.y);
            if (edgeLenPx < 1) continue;
            const hostWall = findWallCoveringEdge(a, b);
            if (!hostWall) continue; // arête sans mur : frontière virtuelle entre deux faces de la même pièce
            if (isWallExterior(hostWall, plan, footprint)) exteriorPerimeterPx += edgeLenPx;
            else interiorPerimeterPx += edgeLenPx;
        }
    });

    /* Comptage des coins de gypse — distinguer les coins INTÉRIEURS
     * (concaves vus de la pièce ; les feuilles de gypse se rejoignent
     * en « V » et reçoivent du ruban à joints papier) des coins
     * EXTÉRIEURS (convexes vus de la pièce, le gypse s'enroule autour
     * d'une arête saillante et reçoit une moulure métallique / corner
     * bead). Sans ce comptage on ne peut pas commander la bonne
     * quincaillerie : un L de pièce a 5 coins intérieurs et 1 coin
     * extérieur, pas « 6 coins métalliques ».
     *
     * Un coin n'est compté que lorsque ses deux arêtes adjacentes sont
     * de vrais murs (les arêtes virtuelles séparant deux sous-faces
     * d'une même pièce ne sont pas des coins de gypse). */
    let insideCornerCount = 0;
    let outsideCornerCount = 0;
    faceIndexes.forEach((idx) => {
        const face = faces[idx];
        if (!Array.isArray(face) || face.length < 3) return;
        // Aire signée — détermine l'orientation du polygone (CW vs CCW)
        // dans le repère canvas (y vers le bas). Le signe sert ensuite
        // à interpréter le cross-product à chaque sommet.
        let signedArea = 0;
        for (let i = 0; i < face.length; i += 1) {
            const a = face[i];
            const b = face[(i + 1) % face.length];
            signedArea += a.x * b.y - b.x * a.y;
        }
        if (signedArea === 0) return;
        const orientation = signedArea > 0 ? 1 : -1;
        for (let i = 0; i < face.length; i += 1) {
            const prev = face[(i - 1 + face.length) % face.length];
            const cur = face[i];
            const next = face[(i + 1) % face.length];
            const e1 = { x: cur.x - prev.x, y: cur.y - prev.y };
            const e2 = { x: next.x - cur.x, y: next.y - cur.y };
            const len1 = Math.hypot(e1.x, e1.y);
            const len2 = Math.hypot(e2.x, e2.y);
            if (len1 < 1 || len2 < 1) continue;
            // Deux arêtes adjacentes doivent être de vrais murs.
            const wallPrev = findWallCoveringEdge(prev, cur);
            const wallNext = findWallCoveringEdge(cur, next);
            if (!wallPrev || !wallNext) continue;
            const cross = e1.x * e2.y - e1.y * e2.x;
            // Sommet quasi-aligné — pas un coin réel.
            if (Math.abs(cross) < (len1 * len2) * 0.05) continue;
            // cross × orientation > 0 ⇒ angle convexe vu de l'intérieur
            // de la pièce ⇒ coin INTÉRIEUR de gypse (paper tape).
            // Sinon ⇒ coin EXTÉRIEUR (corner bead métallique).
            if (cross * orientation > 0) insideCornerCount += 1;
            else outsideCornerCount += 1;
        }
    });

    /* On classe chaque ouverture (porte/fenêtre) en fonction du mur qui la
     * porte, afin de soustraire sa surface au bon seau (intérieur vs
     * extérieur). Si on ne trouve pas de mur hôte, on retombe sur
     * "intérieur". */
    const findHostWall = (seg) => {
        let best = null;
        let bestDist = Infinity;
        const midX = (seg.x1 + seg.x2) / 2;
        const midY = (seg.y1 + seg.y2) / 2;
        for (let i = 0; i < walls.length; i += 1) {
            const w = walls[i];
            const d = pointSegmentDistance(midX, midY, w.x1, w.y1, w.x2, w.y2);
            if (d < bestDist) { bestDist = d; best = w; }
        }
        return bestDist <= POINT_TOLERANCE_PX ? best : null;
    };
    let openingsSfInterior = 0;
    let openingsSfExterior = 0;
    let openingDoorWidthPx = 0;
    let openingWindowWidthPx = 0;
    let interiorDoorCount = 0;
    let exteriorDoorCount = 0;
    let interiorWindowCount = 0;
    let exteriorWindowCount = 0;
    const doorIndexes = [];
    const windowIndexes = [];

    const openingTouchesRoom = (seg) => {
        for (let i = 0; i < faceIndexes.length; i += 1) {
            if (segmentLiesOnEdgeOfFace(seg, faces[faceIndexes[i]], POINT_TOLERANCE_PX)) return true;
        }
        return false;
    };
    doors.forEach((d, idx) => {
        if (!openingTouchesRoom(d)) return;
        doorIndexes.push(idx);
        const lenPx = Math.hypot(d.x2 - d.x1, d.y2 - d.y1);
        openingDoorWidthPx += lenPx;
        const wFt = lenPx / pxPerFt;
        const area = wFt * DOOR_OPENING_HEIGHT_FT;
        const host = findHostWall(d);
        if (host && isWallExterior(host, plan, footprint)) {
            openingsSfExterior += area;
            exteriorDoorCount += 1;
        } else {
            openingsSfInterior += area;
            interiorDoorCount += 1;
        }
    });
    windows.forEach((w, idx) => {
        if (!openingTouchesRoom(w)) return;
        windowIndexes.push(idx);
        const lenPx = Math.hypot(w.x2 - w.x1, w.y2 - w.y1);
        openingWindowWidthPx += lenPx;
        const wFt = lenPx / pxPerFt;
        const area = wFt * WINDOW_OPENING_HEIGHT_FT;
        const host = findHostWall(w);
        if (host && isWallExterior(host, plan, footprint)) {
            openingsSfExterior += area;
            exteriorWindowCount += 1;
        } else {
            openingsSfInterior += area;
            interiorWindowCount += 1;
        }
    });

    const sf = (px2) => px2 / (pxPerFt * pxPerFt);
    const ft = (px) => px / pxPerFt;
    const floorSf = sf(floorPx);
    const interiorWallFt = ft(interiorPerimeterPx);
    const exteriorWallFt = ft(exteriorPerimeterPx);
    const perimeterFt = interiorWallFt + exteriorWallFt;
    /* Périmètre de charpente : un mur mitoyen entre deux pièces n'a
     * qu'une seule rangée de montants (alors que chaque pièce reçoit
     * son propre gypse). On divise donc le côté intérieur par 2 pour
     * ne pas doubler les studs au global. */
    const framingPerimeterFt = exteriorWallFt + interiorWallFt / 2;
    const baseboardFt = Math.max(0, perimeterFt - ft(openingDoorWidthPx));
    /* Linéaires de moulures totales : plinthes au bas des murs +
     * cadrages de portes (≈17 pi par porte : 2 jambages 7 pi + tête 3 pi)
     * + cadrages de fenêtres (≈14 pi par fenêtre : périmètre ~2×(4+3)).
     * Reflète la demande utilisateur : « les plinthes doivent compter
     * tous les bas de murs, cadrages de porte et de fenêtres ». */
    const doorCasingFt = (interiorDoorCount + exteriorDoorCount) * 17;
    const windowCasingFt = (interiorWindowCount + exteriorWindowCount) * 14;
    const trimFt = baseboardFt + doorCasingFt + windowCasingFt;
    const wallSfInterior = Math.max(0, interiorWallFt * heightFt - openingsSfInterior);
    const wallSfExterior = Math.max(0, exteriorWallFt * heightFt - openingsSfExterior);
    /* Surface de cavité pour l'isolation des murs intérieurs : un mur
     * mitoyen reçoit UNE seule batte de laine, alors que chaque pièce
     * compte sa propre face de gypse dans `wallSfInterior` (double).
     * On divise donc par 2 pour ne pas doubler les sacs d'isolant. */
    const wallSfInteriorCavity = Math.max(0, (interiorWallFt / 2) * heightFt - openingsSfInterior / 2);

    return {
        number: displayNumber,
        faceIndexes,
        heightFt,
        floorSf: round(floorSf),
        ceilingSf: round(floorSf),
        perimeterFt: round(perimeterFt),
        framingPerimeterFt: round(framingPerimeterFt),
        baseboardFt: round(baseboardFt),
        doorCasingFt: round(doorCasingFt),
        windowCasingFt: round(windowCasingFt),
        trimFt: round(trimFt),
        exteriorWallFt: round(exteriorWallFt),
        interiorWallFt: round(interiorWallFt),
        wallSfInterior: round(wallSfInterior),
        wallSfInteriorCavity: round(wallSfInteriorCavity),
        wallSfExterior: round(wallSfExterior),
        wallSfTotal: round(wallSfInterior + wallSfExterior),
        doorCount: interiorDoorCount + exteriorDoorCount,
        windowCount: interiorWindowCount + exteriorWindowCount,
        doorIndexes,
        windowIndexes,
        insideCornerCount,
        outsideCornerCount
    };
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
            footprint
        }));
    });
    return result;
}
