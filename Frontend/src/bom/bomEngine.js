/* Moteur de métré (BOM) — agrège les kits de matériaux selon la
 * géométrie de chaque pièce, les types de pièces choisis et les
 * symboles placés. Renvoie un tableau de matériaux groupés par
 * catégorie, plus la liste des pièces avec leurs métriques.
 */

import { BOM_KITS, BOM_CATEGORIES } from "./bomKits.js";
import { computeBomRoomGeometry, findFaceForPoint } from "./bomGeometry.js";
import { ROOM_KIND_OPTIONS, getRoomKindMeta } from "../plannerModel.js";

function round(value, decimals = 1) {
    const f = 10 ** decimals;
    return Math.round(value * f) / f;
}

function readMultiplier(room, field) {
    if (!field) return 0;
    const val = room?.[field];
    return Number.isFinite(val) ? val : 0;
}

/* Clé d'agrégation : catégorie + nom + unité. */
function aggregateItem(map, key, payload, contribution) {
    if (!map.has(key)) {
        map.set(key, {
            category: payload.category,
            name: payload.name,
            unit: payload.unit,
            quantity: 0,
            wasteFactor: payload.wasteFactor || 1,
            sources: []
        });
    }
    const acc = map.get(key);
    acc.quantity += contribution.qty;
    // garde le pire wasteFactor rencontré (le plus prudent)
    if (payload.wasteFactor && payload.wasteFactor > acc.wasteFactor) {
        acc.wasteFactor = payload.wasteFactor;
    }
    if (contribution.source) {
        acc.sources.push(contribution.source);
    }
}

/* Quelle pièce contient ce symbole ? Renvoie le numéro de pièce ou null. */
function locateSymbol(sym, faces, rooms) {
    const faceIdx = findFaceForPoint({ x: sym.x, y: sym.y }, faces);
    if (faceIdx < 0) return null;
    for (let i = 0; i < rooms.length; i += 1) {
        if (rooms[i].faceIndexes.includes(faceIdx)) return rooms[i].number;
    }
    return null;
}

/*
 * Calcule la liste de matériaux pour un plan.
 *
 * @param {object} args
 * @param {object} args.plan        Plan normalisé.
 * @param {Array}  args.faces       Faces issues de getRoomFloorFaces.
 * @param {Array}  args.roomEntries Résultat de computeRoomNumbering.
 * @param {string} [args.language]  'fr' (défaut) — réservé pour l'i18n.
 * @returns {{ rooms, materials, byCategory, totals, excluded }}
 */
export function computeBom({ plan, faces, roomEntries, language }) {
    const lang = language === "en" ? "en" : "fr";
    const baseRooms = computeBomRoomGeometry({ plan, faces, roomEntries });
    const roomKinds = plan?.roomKinds || {};
    const excludedMap = plan?.bomExcludedRooms || {};

    // Enrichir chaque pièce avec son kindId / libellé / excluded
    const rooms = baseRooms.map((r) => {
        const kindId = roomKinds[r.number] || "other";
        const meta = getRoomKindMeta(kindId);
        const excluded = !!excludedMap[r.number];
        return {
            ...r,
            kindId,
            kindLabel: meta ? meta[lang === "en" ? "labelEn" : "labelFr"] : kindId,
            excluded
        };
    });

    const activeRooms = rooms.filter((r) => !r.excluded);
    const excludedNumbers = rooms.filter((r) => r.excluded).map((r) => r.number);

    const aggregate = new Map();
    const totals = {
        floorSf: 0,
        ceilingSf: 0,
        wallSfTotal: 0,
        wallSfExterior: 0,
        wallSfInterior: 0,
        perimeterFt: 0,
        baseboardFt: 0,
        exteriorWallFt: 0,
        doorCount: 0,
        windowCount: 0
    };
    activeRooms.forEach((r) => {
        totals.floorSf += r.floorSf;
        totals.ceilingSf += r.ceilingSf;
        totals.wallSfTotal += r.wallSfTotal;
        totals.wallSfExterior += r.wallSfExterior;
        totals.wallSfInterior += r.wallSfInterior;
        totals.perimeterFt += r.perimeterFt;
        totals.baseboardFt += r.baseboardFt;
        totals.exteriorWallFt += r.exteriorWallFt;
        totals.doorCount += r.doorCount;
        totals.windowCount += r.windowCount;
    });

    // 1) Kits perRoom
    BOM_KITS.filter((k) => k.scope === "perRoom").forEach((kit) => {
        activeRooms.forEach((room) => {
            if (typeof kit.when === "function" && !kit.when(room)) return;
            if (Array.isArray(kit.roomKinds) && !kit.roomKinds.includes(room.kindId)) return;
            kit.items.forEach((item) => {
                const base = readMultiplier(room, item.qtyFrom);
                if (base <= 0) return;
                const qty = base * (item.ratio != null ? item.ratio : 1);
                if (qty <= 0) return;
                const key = `${item.cat}::${item.name}::${item.unit}`;
                aggregateItem(aggregate, key, {
                    category: item.cat, name: item.name, unit: item.unit,
                    wasteFactor: item.waste || 1
                }, { qty, source: { room: room.number, kind: room.kindLabel, qty: round(qty, 2) } });
            });
        });
    });

    // 2) Kits perSymbol — assigne chaque symbole à une pièce non-exclue
    const symbols = Array.isArray(plan?.plannerSymbols) ? plan.plannerSymbols : [];
    const kitBySymbolKind = new Map();
    BOM_KITS.filter((k) => k.scope === "perSymbol").forEach((kit) => {
        (kit.kinds || []).forEach((kind) => {
            if (!kitBySymbolKind.has(kind)) kitBySymbolKind.set(kind, []);
            kitBySymbolKind.get(kind).push(kit);
        });
    });
    symbols.forEach((sym) => {
        const matchingKits = kitBySymbolKind.get(sym.kind);
        if (!matchingKits || matchingKits.length === 0) return;
        const roomNumber = locateSymbol(sym, faces, rooms);
        if (roomNumber == null) return;
        // ignore si pièce exclue
        if (excludedNumbers.includes(roomNumber)) return;
        const roomMeta = rooms.find((r) => r.number === roomNumber);
        matchingKits.forEach((kit) => {
            kit.items.forEach((item) => {
                const qty = Number(item.qty) || 0;
                if (qty <= 0) return;
                const key = `${item.cat}::${item.name}::${item.unit}`;
                aggregateItem(aggregate, key, {
                    category: item.cat, name: item.name, unit: item.unit,
                    wasteFactor: item.waste || 1
                }, { qty, source: { room: roomNumber, kind: roomMeta?.kindLabel || "", qty, symbol: sym.kind } });
            });
        });
    });

    // 3) Kits perOpening — portes/fenêtres
    BOM_KITS.filter((k) => k.scope === "perOpening").forEach((kit) => {
        const list = kit.target === "window" ? (plan?.windows || []) : (plan?.doors || []);
        list.forEach((op) => {
            // attribue à la pièce dont une face borde l'ouverture
            let roomNumber = null;
            for (let i = 0; i < activeRooms.length; i += 1) {
                const r = activeRooms[i];
                // si l'une des faces de cette pièce a déjà compté l'ouverture, on l'utilise
                if (r.doorCount > 0 || r.windowCount > 0) {
                    // teste géométriquement
                    const mid = { x: (op.x1 + op.x2) / 2, y: (op.y1 + op.y2) / 2 };
                    const faceIdx = findFaceForPoint(mid, faces);
                    if (faceIdx >= 0 && r.faceIndexes.includes(faceIdx)) {
                        roomNumber = r.number; break;
                    }
                }
            }
            if (roomNumber == null) {
                // fallback : premier room actif
                roomNumber = activeRooms[0]?.number ?? null;
                if (roomNumber == null) return;
            }
            kit.items.forEach((item) => {
                const qty = Number(item.qty) || 0;
                if (qty <= 0) return;
                const key = `${item.cat}::${item.name}::${item.unit}`;
                aggregateItem(aggregate, key, {
                    category: item.cat, name: item.name, unit: item.unit,
                    wasteFactor: item.waste || 1
                }, { qty, source: { room: roomNumber, qty } });
            });
        });
    });

    // Finalise les matériaux : arrondi + orderedQuantity (avec perte)
    const materials = Array.from(aggregate.values()).map((m) => {
        const quantity = round(m.quantity, 2);
        const ordered = round(quantity * (m.wasteFactor || 1), 2);
        return {
            category: m.category,
            name: m.name,
            unit: m.unit,
            quantity,
            wasteFactor: m.wasteFactor,
            orderedQuantity: ordered,
            sources: m.sources
        };
    });

    // Tri par catégorie (selon ordre BOM_CATEGORIES) puis par nom
    const catOrder = new Map(BOM_CATEGORIES.map((c, i) => [c, i]));
    materials.sort((a, b) => {
        const ca = catOrder.has(a.category) ? catOrder.get(a.category) : 999;
        const cb = catOrder.has(b.category) ? catOrder.get(b.category) : 999;
        if (ca !== cb) return ca - cb;
        return a.name.localeCompare(b.name, "fr");
    });

    // Regroupe par catégorie pour affichage
    const byCategory = new Map();
    materials.forEach((m) => {
        if (!byCategory.has(m.category)) byCategory.set(m.category, []);
        byCategory.get(m.category).push(m);
    });

    return {
        rooms,
        activeRooms,
        excludedRooms: excludedNumbers,
        materials,
        byCategory: Array.from(byCategory.entries()).map(([category, items]) => ({ category, items })),
        totals: {
            floorSf: round(totals.floorSf, 1),
            ceilingSf: round(totals.ceilingSf, 1),
            wallSfTotal: round(totals.wallSfTotal, 1),
            wallSfExterior: round(totals.wallSfExterior, 1),
            wallSfInterior: round(totals.wallSfInterior, 1),
            perimeterFt: round(totals.perimeterFt, 1),
            baseboardFt: round(totals.baseboardFt, 1),
            exteriorWallFt: round(totals.exteriorWallFt, 1),
            doorCount: totals.doorCount,
            windowCount: totals.windowCount,
            roomCount: activeRooms.length
        },
        roomKindOptions: ROOM_KIND_OPTIONS
    };
}
