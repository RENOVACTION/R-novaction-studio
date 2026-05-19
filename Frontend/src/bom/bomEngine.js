/* Moteur de métré (BOM) — agrège les kits de matériaux selon la
 * géométrie de chaque pièce, les types de pièces choisis et les
 * symboles placés. Renvoie un tableau de matériaux groupés par
 * catégorie, plus la liste des pièces avec leurs métriques.
 */

import { BOM_KITS, BOM_CATEGORIES, BOM_PACK_SIZES } from "./bomKits.js";
import { computeBomRoomGeometry, findFaceForPoint } from "./bomGeometry.js";
import { ROOM_KIND_OPTIONS, getRoomKindMeta } from "../plannerModel.js";

function round(value, decimals = 1) {
    const f = 10 ** decimals;
    return Math.round(value * f) / f;
}

/* Unités CONTINUES — peuvent garder des décimales (mesures physiques :
 * longueurs, surfaces, volumes, poids).  Tout ce qui n'est PAS dans
 * cette liste est traité comme un matériel à l'unité (boîte, sac,
 * paquet, rouleau, kit, jeu, paire, forfait, voyage, conteneur, etc.)
 * et doit être arrondi vers le haut : on ne peut pas acheter une
 * fraction d'unité chez le fournisseur. */
const CONTINUOUS_UNITS = new Set([
    "pi", "pi²", "pi linéaire", "pi lin",
    "ft", "ft²", "sq ft", "sqft", "linear ft", "lin ft",
    "m", "m²", "cm", "mm", "lin m", "ml",
    "l", "litre", "litres", "gal", "gallon",
    "kg", "g", "lb", "lbs"
]);

export function isDiscreteUnit(unit) {
    if (unit == null) return true;
    const u = String(unit).trim().toLowerCase();
    if (!u) return true;
    return !CONTINUOUS_UNITS.has(u);
}

/* Arrondi commun pour les quantités à commander : ceil pour les
 * unités discrètes, 1 décimale pour les mesures continues. Utilisé
 * par BomPanel, le PDF métré, et le moteur d'estimation pour rester
 * cohérent entre l'affichage et le calcul du prix. */
export function roundOrderedQty(value, unit) {
    if (!Number.isFinite(value)) return value;
    if (isDiscreteUnit(unit)) return Math.ceil(value);
    return Math.round(value * 10) / 10;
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
    const floorFinishes = plan?.roomFloorFinishes || {};
    const basementSlabRedoMap = plan?.basementSlabRedo || {};
    /* Étage du plan (sous-sol / 1er / 2e / sous-toit). Détermine la
     * composition du plafond (isolation thermique vs acoustique) indé-
     * pendamment du « type de pièce » choisi pour le libellé PDF. */
    const planFloorLevel = typeof plan?.plannerFloorLevel === "string" ? plan.plannerFloorLevel : "";

    // Enrichir chaque pièce avec son kindId / libellé / excluded
    const rooms = baseRooms.map((r) => {
        const kindId = roomKinds[r.number] || "other";
        const meta = getRoomKindMeta(kindId);
        const excluded = !!excludedMap[r.number];
        const floorFinish = floorFinishes[r.number] || "auto";
        const basementSlabRedo = !!basementSlabRedoMap[r.number];
        return {
            ...r,
            kindId,
            kindLabel: meta ? meta[lang === "en" ? "labelEn" : "labelFr"] : kindId,
            excluded,
            floorFinish,
            basementSlabRedo,
            // Étage du plan propagé sur chaque pièce pour que les kits
            // (isolation plafond notamment) puissent s'y référer sans
            // dépendre du kindId choisi pour le nommage.
            planFloorLevel
        };
    });

    const activeRooms = rooms.filter((r) => !r.excluded);
    const excludedNumbers = rooms.filter((r) => r.excluded).map((r) => r.number);

    /* Indexer les symboles par pièce pour que les kits perRoom puissent
     * réagir à leur présence (ex. dosseret cuisine si sink-kitchen
     * détecté, tuile murale autour bain si bath/shower présent), même
     * quand le kindId de la pièce n'est pas explicitement "kitchen"
     * ou "bathroom". */
    const plannerSymbolsArr = Array.isArray(plan?.plannerSymbols) ? plan.plannerSymbols : [];
    const additionalFixturesArr = Array.isArray(plan?.additionalFixtures) ? plan.additionalFixtures : [];
    const symbolKindsByRoom = new Map();
    [...plannerSymbolsArr, ...additionalFixturesArr].forEach((sym) => {
        const roomNumber = locateSymbol(sym, faces, rooms);
        if (roomNumber == null) return;
        const set = symbolKindsByRoom.get(roomNumber) || new Set();
        if (sym?.kind) set.add(sym.kind);
        symbolKindsByRoom.set(roomNumber, set);
    });
    rooms.forEach((r) => {
        r.symbolKinds = symbolKindsByRoom.get(r.number) || new Set();
    });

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
    /* Une ouverture intérieure borde 2 pièces : si on additionne
     * `r.doorCount` de chaque pièce active, les portes intérieures
     * sont comptées deux fois. On déduplique via les index d'ouverture
     * collectés par la géométrie. */
    const countedDoorIdx = new Set();
    const countedWindowIdx = new Set();
    activeRooms.forEach((r) => {
        totals.floorSf += r.floorSf;
        totals.ceilingSf += r.ceilingSf;
        totals.wallSfTotal += r.wallSfTotal;
        totals.wallSfExterior += r.wallSfExterior;
        totals.wallSfInterior += r.wallSfInterior;
        totals.perimeterFt += r.perimeterFt;
        totals.baseboardFt += r.baseboardFt;
        totals.exteriorWallFt += r.exteriorWallFt;
        (r.doorIndexes || []).forEach((i) => countedDoorIdx.add(i));
        (r.windowIndexes || []).forEach((i) => countedWindowIdx.add(i));
    });
    totals.doorCount = countedDoorIdx.size;
    totals.windowCount = countedWindowIdx.size;

    // 1) Kits perRoom
    BOM_KITS.filter((k) => k.scope === "perRoom").forEach((kit) => {
        activeRooms.forEach((room) => {
            if (typeof kit.when === "function" && !kit.when(room)) return;
            if (Array.isArray(kit.roomKinds) && !kit.roomKinds.includes(room.kindId)) return;
            kit.items.forEach((item) => {
                /* Deux modes :
                 *   - `qtyFrom` lit une mesure géométrique du room.
                 *   - `qty` (statique) : valeur fixe par pièce (ex. 30 pi²
                 *     de dosseret cuisine, 80 pi² de tuile autour du bain). */
                let qty;
                if (item.qtyFrom) {
                    const base = readMultiplier(room, item.qtyFrom);
                    if (base <= 0) return;
                    qty = base * (item.ratio != null ? item.ratio : 1);
                } else if (Number.isFinite(item.qty)) {
                    qty = item.qty * (item.ratio != null ? item.ratio : 1);
                } else {
                    return;
                }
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
        /* Note : on NE saute PAS les pièces exclues.
         * Une pièce exclue (ex. cage d'escalier non rénovée) signifie
         * « on ne refait pas les surfaces (plancher/murs/plafond) », mais
         * les symboles posés par l'utilisateur (escalier, équipement, etc.)
         * doivent quand même être comptabilisés dans le métré. */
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
            if (typeof kit.when === "function" && !kit.when(op)) return;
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
        // Quantité commandée = quantité × facteur de perte. Pour les
        // unités discrètes (boîte, sac, kit, paquet, jeu, u, etc.) on
        // arrondit immédiatement vers le haut : on ne peut pas acheter
        // 5,2 boîtes — il faut en commander 6. Pour les unités
        // continues (pi², pi, m, kg, L) on garde une décimale.
        const ordered = roundOrderedQty(quantity * (m.wasteFactor || 1), m.unit);
        const packMeta = BOM_PACK_SIZES[m.name];
        let pack = null;
        if (packMeta && packMeta.coverage > 0) {
            /* Si l'unité du kit correspond déjà au pack (ex: "sac" ↔ "sac"),
               la quantité est déjà comptée en unités d'emballage : on ne
               redivise pas par la couverture (sinon on double le nombre
               de sacs). On arrondit simplement au sup. */
            const itemUnit = (m.unit || "").toLowerCase();
            const packUnitFr = (packMeta.packFr || "").toLowerCase();
            const packUnitEn = (packMeta.packEn || "").toLowerCase();
            const alreadyInPackUnit = itemUnit && (itemUnit === packUnitFr || itemUnit === packUnitEn);
            const count = alreadyInPackUnit
                ? Math.max(1, Math.ceil(ordered))
                : Math.max(1, Math.ceil(ordered / packMeta.coverage));
            pack = {
                count,
                coverage: packMeta.coverage,
                labelFr: packMeta.packFr,
                labelEn: packMeta.packEn
            };
        }
        return {
            category: m.category,
            name: m.name,
            unit: m.unit,
            quantity,
            wasteFactor: m.wasteFactor,
            orderedQuantity: ordered,
            pack,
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

    /* Applique les overrides personnalisés (BomCustomizerModal) :
     *  - include === false  → la ligne est retirée du métré
     *  - displayName        → renomme la ligne pour le PDF
     *  - quantityOverride   → force la quantité (recalcule orderedQuantity)
     *  - unitOverride       → change l'unité affichée
     * La clé d'override est figée sur l'item ORIGINAL (cat::name::unit) pour
     * survivre aux renommages. */
    const overrides = plan?.bomItemOverrides || {};
    const customizedMaterials = [];
    materials.forEach((m) => {
        const key = `${m.category}::${m.name}::${m.unit}`;
        const ov = overrides[key];
        m.originalName = m.name;
        m.overrideKey = key;
        if (!ov) {
            customizedMaterials.push(m);
            return;
        }
        if (ov.include === false) return; // retiré
        const next = { ...m };
        if (typeof ov.displayName === "string" && ov.displayName.length > 0) {
            next.name = ov.displayName;
        }
        if (typeof ov.unitOverride === "string" && ov.unitOverride.length > 0) {
            next.unit = ov.unitOverride;
        }
        if (Number.isFinite(ov.quantityOverride) && ov.quantityOverride >= 0) {
            next.quantity = ov.quantityOverride;
            next.orderedQuantity = roundOrderedQty(ov.quantityOverride * (next.wasteFactor || 1), next.unit);
            // Si la quantité est forcée, on neutralise le pack par défaut
            // (le pack repose sur le nom original ; un renommage rendrait
            // l'estimation trompeuse).
            if (next.pack && Number.isFinite(ov.quantityOverride)) {
                const cov = next.pack.coverage;
                if (cov > 0) {
                    next.pack = {
                        ...next.pack,
                        count: Math.max(1, Math.ceil(next.orderedQuantity / cov))
                    };
                }
            }
        }
        customizedMaterials.push(next);
    });
    materials.length = 0;
    customizedMaterials.forEach((m) => materials.push(m));

    /* Custom items added by the user via the BOM customizer modal.
     * Each entry: { id, category, name, unit, quantity }. */
    const customItems = Array.isArray(plan?.bomCustomItems) ? plan.bomCustomItems : [];
    customItems.forEach((ci) => {
        if (!ci || typeof ci !== "object") return;
        const qty = Number(ci.quantity);
        if (!Number.isFinite(qty) || qty <= 0) return;
        const customKey = `${ci.category}::${ci.name}::${ci.unit}::custom::${ci.id}`;
        materials.push({
            category: ci.category,
            name: ci.name,
            unit: ci.unit,
            quantity: qty,
            wasteFactor: 1,
            orderedQuantity: roundOrderedQty(qty, ci.unit),
            sources: [],
            originalName: ci.name,
            overrideKey: customKey,
            isCustom: true,
            customId: ci.id
        });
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
