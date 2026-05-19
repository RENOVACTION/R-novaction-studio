/* ────────────────────────────────────────────────────────────────
 * Estimer depuis le plan
 *
 * Convertit le BOM (matériaux + quantités, calculé depuis le plan
 * normalisé) en lignes d'estimé compatibles avec le pipeline existant
 * (`materialItems` / `laborItems`, chaque ligne = { label, low, high,
 * note, source }). Le résultat est ensuite injecté dans `activeEstimate`
 * pour que l'UI Édition poste par poste et la Soumission puissent
 * éditer chaque ligne (ajout/retrait/quantité).
 *
 * Approches :
 *  • Matériaux : qty (avec perte) × prix unitaire (BOM_PRICE_BOOK ou
 *    fallback unité). Range low/high = qty × (lowUnit / highUnit).
 *  • Main d'oeuvre : heures par catégorie d'ouvrage (démolition,
 *    framing, gypse, peinture, plancher, tuile, etc.) × taux horaire
 *    Québec 2026, modulé par les totaux géométriques du BOM.
 *
 * Tout est ÉDITABLE en aval — ces chiffres ne sont qu'un point de
 * départ.
 * ─────────────────────────────────────────────────────────────── */

import { computeBom } from "./bomEngine.js";
import { getRoomFloorFaces } from "../plannerModel.js";
import {
    BOM_PRICE_BOOK,
    getBomItemPriceRange,
    LABOR_RATE_RANGES,
    LABOR_PRODUCTIVITY
} from "./bomPricing.js";

/* ─── Pourcentages QC 2026 — frais de chantier et marge entreprise ──
 * Ces deux postes s'ajoutent EN FIN d'estimé pour reconstituer le prix
 * client réel. Sont calculés sur le coût direct (matériaux + main
 * d'œuvre directe). Valeurs réalistes pour un entrepreneur résidentiel
 * québécois licencié RBQ. Éditables par l'utilisateur dans le futur via
 * une page « Paramètres entreprise ».
 *
 * • Frais de chantier (10-14 %)  : conteneurs, permis, déplacements,
 *   transport, gestion de projet, supervision, achats, coordination.
 * • Marge entreprise  (13-19 %)  : garantie GCR, assurances, profit,
 *   risque chantier, contingence, reprises mineures. */
export const CONTRACTOR_MARGINS_QC = {
    chantierOverhead: { low: 0.10, high: 0.14 },
    entrepriseMargin: { low: 0.13, high: 0.19 }
};

function roundCurrency(value) {
    return Math.max(0, Math.round(Number(value) || 0));
}

function createRange(low, high) {
    const l = roundCurrency(low);
    const h = Math.max(l, roundCurrency(high));
    return { low: l, high: h };
}

function sumRanges(items = []) {
    return (Array.isArray(items) ? items : []).reduce((acc, item) => createRange(
        acc.low + (item?.low || 0),
        acc.high + (item?.high || 0)
    ), createRange(0, 0));
}

function buildLine(label, source, range, note = "") {
    const r = createRange(range?.low, range?.high);
    return {
        label,
        source: String(source || ""),
        note: String(note || ""),
        low: r.low,
        high: r.high
    };
}

/* Compte un BOM en repliant chaque face sur sa propre pièce — sans le
 * regroupement multi-polygones que RoomEditor maintient en local. Pour
 * les totaux (matériaux), le résultat est équivalent. */
export function computeBomFromPlan(plan, language = "fr") {
    if (!plan) return null;
    try {
        const faces = getRoomFloorFaces(plan);
        if (!Array.isArray(faces) || faces.length === 0) return null;
        const roomEntries = faces.map((_, idx) => ({
            displayNumber: idx + 1,
            isGroupAnchor: true,
            groupKey: `p${idx}`
        }));
        return computeBom({ plan, faces, roomEntries, language });
    } catch (err) {
        console.warn("[estimateFromPlan] computeBomFromPlan failed", err);
        return null;
    }
}

/* Catégorise un item BOM en bucket main d'oeuvre. */
function categorizeForLabor(item) {
    const cat = String(item?.category || "").toLowerCase();
    const name = String(item?.name || "").toLowerCase();
    if (cat.includes("démolition") || cat.includes("demolition")) return "demolition";
    if (cat.includes("charpente") || cat.includes("framing")) return "framing";
    if (cat.includes("gypse") || cat.includes("plafond") || name.includes("gypse") || name.includes("plâtre")) return "drywall";
    if (cat.includes("isolation") || cat.includes("pare-vapeur")) return "insulation";
    if (cat.includes("plancher") && !name.includes("céramique") && !name.includes("tuile")) return "flooring";
    if (name.includes("céramique") || name.includes("tuile") || name.includes("mortier") || name.includes("coulis")) return "tile";
    if (cat.includes("peinture")) return "painting";
    if (cat.includes("électricité")) return "electrical";
    if (cat.includes("plomberie")) return "plumbing";
    return "general";
}

/* Convertit le BOM en lignes matériaux priced. Une ligne par item. */
function buildMaterialItemsFromBom(bomResult, lang) {
    const materials = Array.isArray(bomResult?.materials) ? bomResult.materials : [];
    return materials.map((mat) => {
        const range = getBomItemPriceRange(mat.name, mat.unit);
        const qty = Number(mat.orderedQuantity || mat.quantity || 0);
        if (qty <= 0) return null;
        const low = qty * Number(range.low || 0);
        const high = qty * Number(range.high || 0);
        const qtyDisplay = Number.isInteger(qty) ? `${qty}` : qty.toFixed(2);
        const hasBookPrice = Boolean(BOM_PRICE_BOOK[mat.name]);
        const priceTag = hasBookPrice
            ? (lang === "en" ? "QC price book 2026" : "Prix QC 2026")
            : (lang === "en" ? "Generic unit price — VERIFY" : "Prix générique unité — À CONFIRMER");
        const sources = Array.isArray(mat.sources) ? mat.sources : [];
        const sourceNote = sources.length
            ? sources.map((s) => `P${s.room}: ${typeof s.qty === "number" ? s.qty.toFixed(1) : s.qty}`).join(", ")
            : "";
        const note = [
            `${qtyDisplay} ${mat.unit}`,
            `${range.low.toFixed(2)}-${range.high.toFixed(2)} $/${mat.unit}`,
            priceTag,
            mat.category,
            sourceNote && `Pièces: ${sourceNote}`
        ].filter(Boolean).join(" • ");
        const line = buildLine(mat.name, "Métré du plan", { low, high }, note);
        // Structured BOM fields preserved through the estimate → submission
        // pipeline so the UI can show qty/unit/category as real columns
        // instead of parsing them out of the free-text note.
        line.bomQty = qty;
        line.bomQtyDisplay = qtyDisplay;
        line.bomUnit = mat.unit;
        line.bomCategory = mat.category || "";
        line.bomUnitPriceLow = Number(range.low || 0);
        line.bomUnitPriceHigh = Number(range.high || 0);
        line.bomSources = sources;
        line.bomName = mat.name;
        return line;
    }).filter(Boolean);
}

/* Construit les lignes main d'oeuvre depuis le BOM lui-même. Chaque
 * surface de main d'oeuvre = somme des pi² de l'item correspondant
 * commandé au BOM. Garantit une cohérence parfaite entre matériaux
 * commandés et heures facturées (pas de double-comptage gypse / tuile
 * / plancher / isolant). */
function buildLaborItemsFromBom(plan, bomResult, lang) {
    const materials = Array.isArray(bomResult?.materials) ? bomResult.materials : [];
    const totals = bomResult?.totals || {};
    const lines = [];

    const sumQty = (pred) => materials.filter(pred).reduce((acc, m) => acc + Number(m.quantity || 0), 0);

    /* Critères stricts pour éviter le chevauchement entre catégories. */
    const isWallGypsumPi2 = (m) => /^Gypse (régulier|hydrofuge)/i.test(m.name) && m.unit === "pi²";
    const isCeilingGypsumPi2 = (m) => /^Gypse plafond/i.test(m.name) && m.unit === "pi²";
    const isWallTilePi2 = (m) => /céramique (murale|dosseret)/i.test(m.name) && m.unit === "pi²";
    const isFloorTilePi2 = (m) => /céramique sol/i.test(m.name) && m.unit === "pi²";
    const isCementboardWallPi2 = (m) => /cementboard.*(zone humide|douche)/i.test(m.name) && m.unit === "pi²";
    const isNonTileFlooringPi2 = (m) => /(plancher (flottant|à clous|d.ingénierie)|vinyle de luxe|bois franc|sous-plancher)/i.test(m.name) && m.unit === "pi²";
    const isInsulationPi2 = (m) => /(laine|iso-clad|foam rigide|polythène)/i.test(m.name) && m.unit === "pi²";
    const isFramingStud = (m) => /(montants|lisses|sabli|blocking|king studs|jack studs|linteau|cripples|sill|allège|tête)/i.test(m.name);

    const wallGypsumSf = sumQty(isWallGypsumPi2);
    const ceilingGypsumSf = sumQty(isCeilingGypsumPi2);
    const wallTileSf = sumQty(isWallTilePi2);
    const floorTileSf = sumQty(isFloorTilePi2);
    const cementboardWallSf = sumQty(isCementboardWallPi2);
    const nonTileFloorSf = sumQty(isNonTileFlooringPi2);
    const insulationSf = sumQty(isInsulationPi2);
    const framingPieces = sumQty(isFramingStud);

    const floorSf = Number(totals.floorSf || 0);
    const ceilingSf = Number(totals.ceilingSf || 0);
    const wallSfTotal = Number(totals.wallSfTotal || 0);
    const demoSf = floorSf + ceilingSf + wallSfTotal;

    const pushLabor = (key, ratesKey, hoursLow, hoursHigh, frLabel, enLabel, note) => {
        if (!(hoursLow > 0 || hoursHigh > 0)) return;
        const rate = LABOR_RATE_RANGES[ratesKey];
        lines.push(buildLine(
            lang === "en" ? enLabel : frLabel,
            "Productivité chantier QC",
            { low: hoursLow * rate.low, high: hoursHigh * rate.high },
            note
        ));
    };

    /* ─── Démolition (strip-out global) ─────────────────────────── */
    if (demoSf > 0) {
        const hLow = demoSf * LABOR_PRODUCTIVITY.demolitionPerSqFt.low;
        const hHigh = demoSf * LABOR_PRODUCTIVITY.demolitionPerSqFt.high;
        pushLabor("demolition", "demolition", hLow, hHigh,
            "Démolition (main d'oeuvre)",
            "Demolition labor",
            `${Math.round(demoSf)} pi² démoli • ${Math.round(hLow)}-${Math.round(hHigh)} h`
        );
    }

    /* ─── Charpente — par nombre de pièces 2x4/2x6 commandées ─── */
    if (framingPieces > 0) {
        // Productivité : ~6 pieds linéaires de mur érigé par heure
        const lfEquivalent = framingPieces * 8;
        const hLow = lfEquivalent / 12; // 12 lf/h fast
        const hHigh = lfEquivalent / 6; // 6 lf/h conservateur
        pushLabor("framing", "framing", hLow, hHigh,
            "Charpente (main d'oeuvre)",
            "Framing labor",
            `${framingPieces} pièces de bois • ${Math.round(hLow)}-${Math.round(hHigh)} h`
        );
    }

    /* ─── Gypse murs + plafond — UNIQUEMENT là où il y a du gypse ─ */
    const drywallSf = wallGypsumSf + ceilingGypsumSf;
    if (drywallSf > 0) {
        const hLow = drywallSf * LABOR_PRODUCTIVITY.drywallPerSqFt.low;
        const hHigh = drywallSf * LABOR_PRODUCTIVITY.drywallPerSqFt.high;
        pushLabor("drywall", "drywall", hLow, hHigh,
            "Gypse + joints (main d'oeuvre)",
            "Drywall + joints labor",
            `${Math.round(wallGypsumSf)} pi² murs + ${Math.round(ceilingGypsumSf)} pi² plafond • ${Math.round(hLow)}-${Math.round(hHigh)} h`
        );
    }

    /* ─── Cementboard zone humide (pose seulement, joints inclus) ── */
    if (cementboardWallSf > 0) {
        // Productivité similaire au gypse (légèrement plus lourd)
        const hLow = cementboardWallSf * LABOR_PRODUCTIVITY.drywallPerSqFt.low * 1.2;
        const hHigh = cementboardWallSf * LABOR_PRODUCTIVITY.drywallPerSqFt.high * 1.2;
        pushLabor("cementboard", "drywall", hLow, hHigh,
            "Pose cementboard + RedGard (main d'oeuvre)",
            "Cementboard + RedGard labor",
            `${Math.round(cementboardWallSf)} pi² zone humide • ${Math.round(hLow)}-${Math.round(hHigh)} h`
        );
    }

    /* ─── Isolation ──────────────────────────────────────────── */
    if (insulationSf > 0) {
        const hLow = insulationSf * LABOR_PRODUCTIVITY.insulationPerSqFt.low;
        const hHigh = insulationSf * LABOR_PRODUCTIVITY.insulationPerSqFt.high;
        pushLabor("insulation", "insulation", hLow, hHigh,
            "Isolation + pare-vapeur (main d'oeuvre)",
            "Insulation + vapor barrier labor",
            `${Math.round(insulationSf)} pi² isolé • ${Math.round(hLow)}-${Math.round(hHigh)} h`
        );
    }

    /* ─── Plancher (hors céramique) ───────────────────────────── */
    if (nonTileFloorSf > 0) {
        const hLow = nonTileFloorSf * LABOR_PRODUCTIVITY.flooringPerSqFt.low;
        const hHigh = nonTileFloorSf * LABOR_PRODUCTIVITY.flooringPerSqFt.high;
        pushLabor("flooring", "flooring", hLow, hHigh,
            "Pose plancher (main d'oeuvre)",
            "Flooring install labor",
            `${Math.round(nonTileFloorSf)} pi² • ${Math.round(hLow)}-${Math.round(hHigh)} h`
        );
    }

    /* ─── Pose céramique (mur + sol, ventilée) ────────────────── */
    const totalTileSf = wallTileSf + floorTileSf;
    if (totalTileSf > 0) {
        const hLow = totalTileSf * LABOR_PRODUCTIVITY.tilePerSqFt.low;
        const hHigh = totalTileSf * LABOR_PRODUCTIVITY.tilePerSqFt.high;
        const parts = [];
        if (wallTileSf > 0) parts.push(`${Math.round(wallTileSf)} pi² murale`);
        if (floorTileSf > 0) parts.push(`${Math.round(floorTileSf)} pi² sol`);
        pushLabor("tile", "tile", hLow, hHigh,
            "Pose céramique (main d'oeuvre)",
            "Tile install labor",
            `${parts.join(" + ")} • ${Math.round(hLow)}-${Math.round(hHigh)} h`
        );
    }
    /* ─── Dalle de béton sous-sol (refaire) ───────────
     * Trigger : présence des matériaux signature du kit
     * floor-basement-slab-redo-* (treillis 6×6 OU béton 30 MPa).
     * Surface = quantité commande du treillis (pi², déjà incluse waste
     * 1.10) ramenée à la surface réelle. Si pas de treillis (cas
     * limite), on retombe sur la qty du béton convertie via le ratio
     * 0.66 sac/pi². Aucun chevauchement avec demolitionPerSqFt ni
     * flooringPerSqFt : ces buckets ne touchent QUE le strip-out gypse
     * et la pose du revêtement final au-dessus. */
    const slabMeshQty = sumQty((m) => /Treillis métallique 6×6/i.test(m.name) && m.unit === "pi²");
    // Fallback : on reconnait à la fois la version sacs (petits patchs) et la
    // version camion-toupie (m³) — utilisée dès qu'on coule une dalle complète.
    const slabConcreteSacQty = sumQty((m) => /Béton préparé 30 MPa/i.test(m.name) && m.unit === "sac");
    const slabConcreteM3Qty  = sumQty((m) => /Béton 30 MPa livré camion-toupie/i.test(m.name) && m.unit === "m³");
    // Surface réelle de dalle (avant waste) — priorité treillis (waste 1.10),
    // sinon béton sacs (0.66 sac/pi² × waste 1.05), sinon béton camion
    // (0.00944 m³/pi² × waste 1.05).
    let slabSf = 0;
    if (slabMeshQty > 0) slabSf = slabMeshQty / 1.10;
    else if (slabConcreteSacQty > 0) slabSf = slabConcreteSacQty / 0.66 / 1.05;
    else if (slabConcreteM3Qty > 0) slabSf = slabConcreteM3Qty / 0.00944 / 1.05;
    if (slabSf > 0) {
        // 1) Démolition de la dalle existante (sciage + jackhammer + sortie)
        const dLow = slabSf * LABOR_PRODUCTIVITY.slabDemoPerSqFt.low;
        const dHigh = slabSf * LABOR_PRODUCTIVITY.slabDemoPerSqFt.high;
        pushLabor("slab-demo", "concrete", dLow, dHigh,
            "Démolition dalle béton (main d'oeuvre)",
            "Concrete slab demolition labor",
            `${Math.round(slabSf)} pi² dalle démolie • ${Math.round(dLow)}-${Math.round(dHigh)} h`
        );
        // 2) Reconstruction de la dalle (granulaire + treillis + coulée + finition)
        const rLow = slabSf * LABOR_PRODUCTIVITY.slabRebuildPerSqFt.low;
        const rHigh = slabSf * LABOR_PRODUCTIVITY.slabRebuildPerSqFt.high;
        pushLabor("slab-rebuild", "concrete", rLow, rHigh,
            "Coulée + finition dalle béton (main d'oeuvre)",
            "Concrete slab pour + finish labor",
            `${Math.round(slabSf)} pi² dalle coulée (granulaire + treillis + 4″ béton + truellage + joints + cure) • ${Math.round(rLow)}-${Math.round(rHigh)} h`
        );
    }
    /* ─── Peinture — UNIQUEMENT sur les surfaces en gypse ───────
     * (le cementboard reçoit RedGard, pas de peinture) */
    if (drywallSf > 0) {
        const hLow = drywallSf * LABOR_PRODUCTIVITY.paintingPerSqFt.low;
        const hHigh = drywallSf * LABOR_PRODUCTIVITY.paintingPerSqFt.high;
        pushLabor("painting", "painting", hLow, hHigh,
            "Peinture (main d'oeuvre)",
            "Painting labor",
            `${Math.round(drywallSf)} pi² × 3 couches (1 apprêt + 2 finition) • ${Math.round(hLow)}-${Math.round(hHigh)} h`
        );
    }

    /* ─── Comptage des symboles par corps de métier ─────────────
     * Le planner DesIAgn utilise DEUX catalogues de symboles :
     *  1. PLANNER_SYMBOL_CATALOG (RoomEditor) — kinds kebab-case avec
     *     champ `category` ∈ {elec, chauff, vent, plomb}.
     *     Ex: outlet, outlet-gfci, outlet-220, switch, switch-3way,
     *     light-ceiling, light-pot, light-wall, smoke-detector,
     *     ethernet, thermostat, baseboard-heater, wall-heater,
     *     heated-floor, wall-ac, mini-split, bath-fan, range-hood, hrv,
     *     sink, sink-kitchen, toilet, shower-drain, bath-faucet, etc.
     *  2. Fixtures 3D — kinds camelCase (lightRecessed, sinkVessel,
     *     bath, vanity, baseboardHeater, exhaustFan, hood, etc.).
     *
     * On supporte les DEUX en classant chaque `kind` par regex/lookup.
     * Tout symbole du plan déclenche un poste de main d'œuvre dans la
     * bonne catégorie — c'est la garantie que l'entrepreneur voit
     * UNE ligne par corps de métier qui reflète CHAQUE symbole posé. */
    const symbols = [
        ...(Array.isArray(plan?.plannerSymbols) ? plan.plannerSymbols : []),
        ...(Array.isArray(plan?.additionalFixtures) ? plan.additionalFixtures : [])
    ];

    /* Classification par corps de métier — couvre les 2 formats. */
    function classifySymbolTrade(kind) {
        if (!kind || typeof kind !== "string") return null;
        const k = String(kind).toLowerCase();
        // PLOMBERIE — sanitaires, drains, valves, robinetterie eau
        if (
            /sink|toilet|bath(?!-fan|room)|shower(?!head)|drain|faucet|valve|water|washer-box|tap|bidet|urinal|vanity/.test(k)
            && !/fan|hood|vent|heater/.test(k)
        ) return "plumbing";
        // VENTILATION — extracteurs, hottes, conduits, VRC, AC, dryer-vent
        if (/fan|hood|vent|hrv|erv|wall-ac|mini-split|dryer-vent|exhaust/.test(k)) return "ventilation";
        // CHAUFFAGE — plinthes, radiateurs, convectairs, thermostats, planchers chauffants
        if (/heater|radiator|convector|thermostat|heated-floor|baseboard-heater/.test(k)) return "heating";
        // ÉLECTRICITÉ — prises, interrupteurs, lumières, détecteurs, RJ45, appareils 240V
        if (
            /outlet|switch|light|smoke-detector|ethernet|rj45|stove|microwave|fridge|dishwasher|dryer(?!-vent)|washer(?!-box)|range(?!-hood)|oven|hob|cooktop/.test(k)
        ) return "electrical";
        return null;
    }

    const tradeCounts = { electrical: 0, plumbing: 0, ventilation: 0, heating: 0 };
    const tradeKinds = { electrical: [], plumbing: [], ventilation: [], heating: [] };
    for (const s of symbols) {
        const trade = classifySymbolTrade(s?.kind);
        if (trade) {
            tradeCounts[trade] += 1;
            tradeKinds[trade].push(s.kind);
        }
    }

    const summarizeKinds = (kinds) => {
        const counts = kinds.reduce((acc, k) => { acc[k] = (acc[k] || 0) + 1; return acc; }, {});
        return Object.entries(counts)
            .sort((a, b) => b[1] - a[1])
            .map(([k, n]) => `${n}× ${k}`)
            .join(", ");
    };

    if (tradeCounts.electrical > 0) {
        const n = tradeCounts.electrical;
        const hLow = n * LABOR_PRODUCTIVITY.perElectricalSymbol.low;
        const hHigh = n * LABOR_PRODUCTIVITY.perElectricalSymbol.high;
        pushLabor("electrical", "electrical", hLow, hHigh,
            "Électricité (main d'oeuvre)",
            "Electrical labor",
            `${n} point(s) électrique(s) • ${Math.round(hLow)}-${Math.round(hHigh)} h • tarif RBQ • ${summarizeKinds(tradeKinds.electrical)}`
        );
    }
    if (tradeCounts.plumbing > 0) {
        const n = tradeCounts.plumbing;
        const hLow = n * LABOR_PRODUCTIVITY.perPlumbingSymbol.low;
        const hHigh = n * LABOR_PRODUCTIVITY.perPlumbingSymbol.high;
        pushLabor("plumbing", "plumbing", hLow, hHigh,
            "Plomberie (main d'oeuvre)",
            "Plumbing labor",
            `${n} point(s) plomberie • ${Math.round(hLow)}-${Math.round(hHigh)} h • tarif RBQ • ${summarizeKinds(tradeKinds.plumbing)}`
        );
    }
    if (tradeCounts.ventilation > 0) {
        const n = tradeCounts.ventilation;
        const hLow = n * LABOR_PRODUCTIVITY.perVentilationSymbol.low;
        const hHigh = n * LABOR_PRODUCTIVITY.perVentilationSymbol.high;
        pushLabor("ventilation", "electrical", hLow, hHigh,
            "Ventilation (main d'oeuvre)",
            "Ventilation labor",
            `${n} appareil(s) ventilation • conduit + raccord • ${Math.round(hLow)}-${Math.round(hHigh)} h • ${summarizeKinds(tradeKinds.ventilation)}`
        );
    }
    if (tradeCounts.heating > 0) {
        const n = tradeCounts.heating;
        const hLow = n * LABOR_PRODUCTIVITY.perHeatingSymbol.low;
        const hHigh = n * LABOR_PRODUCTIVITY.perHeatingSymbol.high;
        pushLabor("heating", "electrical", hLow, hHigh,
            "Chauffage (main d'oeuvre)",
            "Heating labor",
            `${n} appareil(s) chauffage • support + raccord + thermostat • ${Math.round(hLow)}-${Math.round(hHigh)} h • ${summarizeKinds(tradeKinds.heating)}`
        );
    }

    return lines;
}

/* Construit l'estimé complet depuis un plan : matériaux + main d'oeuvre
 * + totaux. Le retour s'aligne sur la forme `activeEstimate` (low, high,
 * mid, materialItems, laborItems) consommée par l'UI Édition / Soumission.
 *
 * `bomResult` (OPTIONNEL) : si fourni, on saute le re-calcul et on
 * transpose directement ce métré-là. Ça garantit que l'estimé est aligné
 * EXACTEMENT sur la liste matériaux du PDF du plan (mêmes pièces, mêmes
 * regroupements, mêmes quantités). Si null, on calcule depuis le plan
 * normalisé (chaque face = pièce indépendante). */
export function buildEstimateFromPlan({ plan, language = "fr", includeLabor = true, bomResult: providedBom = null }) {
    if (!plan && !providedBom) return null;
    const bomResult = providedBom || computeBomFromPlan(plan, language);
    if (!bomResult) return null;
    const lang = language === "en" ? "en" : "fr";

    const materialItems = buildMaterialItemsFromBom(bomResult, lang);
    const laborItems = includeLabor ? buildLaborItemsFromBom(plan, bomResult, lang) : [];
    const materialTotals = sumRanges(materialItems);
    const directLaborTotals = sumRanges(laborItems);

    /* ─── Frais de chantier + marge entreprise ──────────────────
     * Calculés sur le coût direct (matériaux + main d'œuvre directe).
     * Ajoutés comme 2 postes ÉDITABLES dans laborItems (catégorie
     * "labor") pour qu'ils apparaissent automatiquement dans
     * l'Éditeur de prix poste par poste. */
    const directLow = materialTotals.low + directLaborTotals.low;
    const directHigh = materialTotals.high + directLaborTotals.high;
    const chantierPct = CONTRACTOR_MARGINS_QC.chantierOverhead;
    const chantierLow = directLow * chantierPct.low;
    const chantierHigh = directHigh * chantierPct.high;
    if (chantierLow > 0 || chantierHigh > 0) {
        laborItems.push(buildLine(
            lang === "en" ? "Site overhead (project management)" : "Frais de chantier (gestion de projet)",
            "Pourcentage sur coût direct",
            { low: chantierLow, high: chantierHigh },
            lang === "en"
                ? `${Math.round(chantierPct.low * 100)}-${Math.round(chantierPct.high * 100)} % of direct cost • dumpsters, permits, travel, supervision, purchasing, coordination`
                : `${Math.round(chantierPct.low * 100)}-${Math.round(chantierPct.high * 100)} % du coût direct • conteneurs, permis, déplacements, supervision, achats, coordination`
        ));
    }

    /* Marge entreprise calculée sur (direct + chantier) — c'est ainsi
     * que les entrepreneurs résidentiels QC composent leur prix client. */
    const subtotalLow = directLow + chantierLow;
    const subtotalHigh = directHigh + chantierHigh;
    const marginPct = CONTRACTOR_MARGINS_QC.entrepriseMargin;
    const marginLow = subtotalLow * marginPct.low;
    const marginHigh = subtotalHigh * marginPct.high;
    if (marginLow > 0 || marginHigh > 0) {
        laborItems.push(buildLine(
            lang === "en" ? "Contractor margin (warranty + profit + risk)" : "Marge entreprise (garantie + profit + risque)",
            "Pourcentage sur sous-total (direct + chantier)",
            { low: marginLow, high: marginHigh },
            lang === "en"
                ? `${Math.round(marginPct.low * 100)}-${Math.round(marginPct.high * 100)} % of subtotal • GCR warranty, insurance, profit, contingency, site risk`
                : `${Math.round(marginPct.low * 100)}-${Math.round(marginPct.high * 100)} % du sous-total • garantie GCR, assurances, profit, contingence, risque chantier`
        ));
    }

    const laborTotals = sumRanges(laborItems);
    const range = createRange(
        materialTotals.low + laborTotals.low,
        materialTotals.high + laborTotals.high
    );

    // Diagnostic — visible dans la console une seule fois par génération
    try {
        const elecLine = laborItems.find((l) => /électricité|electrical labor/i.test(l?.label || ""));
        const margeLine = laborItems.find((l) => /marge entreprise|contractor margin/i.test(l?.label || ""));
        const chantierLine = laborItems.find((l) => /frais de chantier|site overhead/i.test(l?.label || ""));
        // eslint-disable-next-line no-console
        console.info("[buildEstimateFromPlan]", {
            materialLines: materialItems.length,
            laborLines: laborItems.length,
            electrician: elecLine ? `${elecLine.low}-${elecLine.high} $` : "ABSENT",
            chantier: chantierLine ? `${chantierLine.low}-${chantierLine.high} $` : "ABSENT",
            marge: margeLine ? `${margeLine.low}-${margeLine.high} $` : "ABSENT",
            total: `${range.low}-${range.high} $`
        });
    } catch (err) { /* ignore */ }

    return {
        materialItems,
        laborItems,
        materialTotals,
        laborTotals,
        low: range.low,
        high: range.high,
        mid: Math.round((range.low + range.high) / 2),
        bomResult,
        bomSource: providedBom ? "planner" : "derived",
        summary: lang === "en"
            ? `Estimate built directly from the plan: ${materialItems.length} material line(s) and ${laborItems.length} labor line(s). Every line is editable.`
            : `Estimé construit directement depuis le plan : ${materialItems.length} ligne(s) matériaux et ${laborItems.length} ligne(s) main d'oeuvre. Chaque ligne est éditable.`
    };
}

/* Compteur d'items pour affichage rapide dans le bouton, sans construire
 * tout l'estimé. */
export function previewBomFromPlanStats(plan) {
    const bomResult = computeBomFromPlan(plan, "fr");
    if (!bomResult) return { materialCount: 0, roomCount: 0, totalFloorSf: 0 };
    return {
        materialCount: Array.isArray(bomResult.materials) ? bomResult.materials.length : 0,
        roomCount: Array.isArray(bomResult.rooms) ? bomResult.rooms.length : 0,
        totalFloorSf: Math.round(Number(bomResult?.totals?.floorSf || 0))
    };
}
