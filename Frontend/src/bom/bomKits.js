/* Catalogue de kits de matériaux pour le métré (BOM) — version 1.
 *
 * Trois familles de règles :
 *
 *   1. "perRoom"    — appliqué à chaque pièce non exclue. Le multiplicateur
 *                     `qtyFrom` lit une mesure géométrique de la pièce
 *                     (floorSf, ceilingSf, wallSfTotal, wallSfExterior,
 *                     wallSfInterior, perimeterFt, baseboardFt,
 *                     exteriorWallFt, doorCount, windowCount).
 *                     Filtrable par `roomKinds` (array d'IDs) ou `excludeKinds`.
 *
 *   2. "perOpening" — appliqué par porte ou fenêtre détectée (au choix).
 *
 *   3. "perSymbol"  — appliqué à chaque symbole MEP du `kind` ciblé
 *                     (outlet, light, switch, faucet, tub, etc.).
 *
 * Le moteur (bomEngine.js) parcourt les kits, applique le facteur de
 * perte (`wasteFactor`), agrège par (catégorie, nom, unité) et garde la
 * trace des sources (pièce + qté contribuée). Les `ratio` multiplient la
 * quantité de base (ex. boîte de clous = 0.01 boîte par pied linéaire).
 *
 * Les règles sont conservatrices : MVP — à raffiner avec un pro plus tard.
 */

export const BOM_CATEGORIES = [
    "Démolition",
    "Plancher",
    "Murs & Gypse",
    "Plafond",
    "Isolation",
    "Pare-vapeur",
    "Peinture",
    "Plinthes & Moulures",
    "Portes",
    "Quincaillerie",
    "Électricité",
    "Plomberie",
    "Ventilation",
    "Chauffage",
    "Cuisine",
    "Salle de bain",
    "Divers"
];

/* Regroupement des catégories par PHASE de chantier — ordre logique
   d'exécution sur le terrain. Sert au PDF entrepreneur pour livrer la
   liste de matériaux dans l'ordre où il en a besoin (un voyage à la
   quincaillerie par phase, plutôt qu'un mélange aléatoire). */
export const BOM_PHASES = [
    {
        id: "demolition",
        labelFr: "Phase 1 — Démolition & préparation",
        labelEn: "Phase 1 — Demolition & prep",
        color: [178, 70, 60],
        categories: ["Démolition"]
    },
    {
        id: "rough-in",
        labelFr: "Phase 2 — Gros œuvre (rough-in mécanique)",
        labelEn: "Phase 2 — Rough-in (mechanical)",
        color: [60, 110, 170],
        categories: ["Électricité", "Plomberie", "Ventilation", "Chauffage"]
    },
    {
        id: "envelope",
        labelFr: "Phase 3 — Enveloppe & isolation",
        labelEn: "Phase 3 — Envelope & insulation",
        color: [70, 140, 150],
        categories: ["Isolation", "Pare-vapeur"]
    },
    {
        id: "closing",
        labelFr: "Phase 4 — Fermeture (gypse, murs, plafond)",
        labelEn: "Phase 4 — Drywall & ceiling close-up",
        color: [110, 90, 150],
        categories: ["Murs & Gypse", "Plafond"]
    },
    {
        id: "finishes",
        labelFr: "Phase 5 — Finitions (peinture, planchers, moulures)",
        labelEn: "Phase 5 — Finishes (paint, flooring, trim)",
        color: [50, 130, 100],
        categories: ["Peinture", "Plancher", "Plinthes & Moulures", "Portes", "Quincaillerie"]
    },
    {
        id: "specialty",
        labelFr: "Phase 6 — Pièces spécialisées",
        labelEn: "Phase 6 — Specialty rooms",
        color: [200, 130, 50],
        categories: ["Cuisine", "Salle de bain"]
    },
    {
        id: "misc",
        labelFr: "Phase 7 — Divers & extras",
        labelEn: "Phase 7 — Misc & extras",
        color: [110, 115, 130],
        categories: ["Divers"]
    }
];

/* Pièces "humides" — utilisé pour aiguiller cementboard, peinture
   lavable, etc. */
const WET_KINDS = new Set(["bathroom", "powder", "laundry"]);
const HEATED_KINDS = new Set(["bathroom", "powder", "kitchen", "bedroom", "living", "dining", "office", "hallway", "entry", "laundry"]);
const FINISHED_KINDS = new Set(["bathroom", "powder", "bedroom", "living", "dining", "office", "hallway", "entry", "kitchen", "laundry", "basement"]);

/* Finis de plancher disponibles (utilisé pour l'interface utilisateur
   et la résolution par défaut). */
export const FLOOR_FINISH_OPTIONS = [
    { id: "auto",     labelFr: "Auto (selon type)",   labelEn: "Auto (by type)" },
    { id: "laminate", labelFr: "Plancher flottant",   labelEn: "Laminate" },
    { id: "vinyl",    labelFr: "Vinyle de luxe (LVP)", labelEn: "Luxury vinyl" },
    { id: "hardwood", labelFr: "Bois franc",          labelEn: "Hardwood" },
    { id: "tile",     labelFr: "Céramique",           labelEn: "Tile" },
    { id: "concrete", labelFr: "Béton (aucun fini)",   labelEn: "Concrete (no finish)" }
];

/* Défaut : céramique UNIQUEMENT en salle de bain/eau, sinon plancher
   flottant (laminate) — l'utilisateur peut surcharger par pièce. */
export function resolveFloorFinish(room) {
    const explicit = room && room.floorFinish;
    if (explicit && explicit !== "auto") return explicit;
    const kind = room?.kindId;
    if (kind === "bathroom" || kind === "powder") return "tile";
    if (kind === "basement") return "laminate"; // surface de finition après foam/sous-plancher
    if (FINISHED_KINDS.has(kind)) return "laminate";
    return "none";
}

/* Tableau de conversion vers l'unité d'achat réelle.
 * Clé = nom exact de l'item (tel qu'il apparaît dans BOM_KITS).
 * `coverage` = quantité (dans l'unité de calcul, ex. pi² ou pi) couverte
 *              par UN emballage.
 * `packFr` / `packEn` = nom au singulier de l'emballage (panneau, rouleau,
 *                      boîte, longueur, etc.).
 * Le moteur calcule pack.count = Math.ceil(orderedQuantity / coverage) et
 * l'UI/PDF affiche cette valeur comme quantité à commander, avec la
 * couverture brute en parenthèses pour traçabilité. */
export const BOM_PACK_SIZES = {
    // Plancher
    "Plancher flottant 12 mm":                 { coverage: 20,  packFr: "boîte",   packEn: "box" },
    "Vinyle de luxe (LVP) 5 mm":               { coverage: 24,  packFr: "boîte",   packEn: "box" },
    "Bois franc ¾″ chêne sélect":              { coverage: 20,  packFr: "boîte",   packEn: "box" },
    "Céramique sol 12x24":                     { coverage: 16,  packFr: "boîte",   packEn: "box" },
    "Sous-couche mousse 2 mm":                 { coverage: 200, packFr: "rouleau", packEn: "roll" },
    "Sous-couche IXPE intégrée":               { coverage: 100, packFr: "rouleau", packEn: "roll" },
    "Papier feutre 15 lb":                     { coverage: 400, packFr: "rouleau", packEn: "roll" },
    "Membrane découplage Ditra":               { coverage: 175, packFr: "rouleau", packEn: "roll" },
    // Murs & Plafond
    "Gypse régulier ½″ (4x8)":                 { coverage: 32,  packFr: "panneau", packEn: "sheet" },
    "Gypse hydrofuge vert ½″ (4x8)":           { coverage: 32,  packFr: "panneau", packEn: "sheet" },
    "Gypse plafond ⅝″ (4x8)":                  { coverage: 32,  packFr: "panneau", packEn: "sheet" },
    "Cementboard ½″ zone humide":              { coverage: 15,  packFr: "panneau", packEn: "sheet" },
    // Isolation / Pare-vapeur
    "Laine R-20 (2x6) — sac":                  { coverage: 78,  packFr: "sac",     packEn: "bag" },
    "Laine R-12 acoustique (2x4)":             { coverage: 88,  packFr: "sac",     packEn: "bag" },
    "Laine R-31 plafond (natte)":              { coverage: 75,  packFr: "sac",     packEn: "bag" },
    "Laine R-40 plafond (natte)":              { coverage: 60,  packFr: "sac",     packEn: "bag" },
    "Laine R-14 acoustique plafond (natte)":   { coverage: 60,  packFr: "sac",     packEn: "bag" },
    "Panneau Iso-Clad 1″ (4x8 = 32 pi²)":      { coverage: 32,  packFr: "panneau", packEn: "panel" },
    "Foam rigide XPS 1″ (4x8 = 32 pi²)":       { coverage: 32,  packFr: "panneau", packEn: "panel" },
    "Foam rigide XPS 1″ contre béton (4x8)":   { coverage: 32,  packFr: "panneau", packEn: "panel" },
    "Foam rigide XPS 1″ (4x8)":                { coverage: 32,  packFr: "panneau", packEn: "sheet" },
    "Foam rigide XPS 2″ sous dalle (4x8)":     { coverage: 32,  packFr: "panneau", packEn: "panel" },
    "Sous-plancher contreplaqué 5/8″ (4x8)":   { coverage: 32,  packFr: "panneau", packEn: "sheet" },
    "Polythène 6 mil (10x100)":                { coverage: 1000, packFr: "rouleau", packEn: "roll" },
    // Dalle de béton — démo + reconstruction sous-sol
    "Treillis métallique 6×6 W1.4 (5×10 ft)":  { coverage: 50,   packFr: "panneau", packEn: "panel" },
    "Pierre concassée 0-¾ (sac 30 kg)":        { coverage: 0.5,  packFr: "sac",     packEn: "bag" },   // ~0.5 pi³ par sac
    "Béton préparé 30 MPa (sac 30 kg)":        { coverage: 0.5,  packFr: "sac",     packEn: "bag" },   // ~0.5 pi³ par sac
    "Disque coupe béton 14″ (paquet 2)":       { coverage: 200,  packFr: "paquet",  packEn: "pack" },
    // Plinthes & moulures (linéaires)
    "Plinthe MDF 4″ apprêtée":                 { coverage: 8,  packFr: "longueur 8 pi", packEn: "8 ft length" },
    "Cadrage porte 2¼″ apprêté":               { coverage: 7,  packFr: "longueur 7 pi", packEn: "7 ft length" },
    "Cadrage fenêtre 2¼″":                     { coverage: 7,  packFr: "longueur 7 pi", packEn: "7 ft length" },
    "Quart-de-rond MDF":                       { coverage: 8,  packFr: "longueur 8 pi", packEn: "8 ft length" },
    "Quart-de-rond bois assorti":              { coverage: 8,  packFr: "longueur 8 pi", packEn: "8 ft length" }
};

export const BOM_KITS = [
    /* ─── PLANCHER — fini résolu via resolveFloorFinish(room) ──── */
    {
        id: "floor-laminate",
        scope: "perRoom",
        when: (room) => resolveFloorFinish(room) === "laminate",
        items: [
            { cat: "Plancher", name: "Plancher flottant 12 mm", unit: "pi²",  qtyFrom: "floorSf", waste: 1.10 },
            { cat: "Plancher", name: "Sous-couche mousse 2 mm",  unit: "pi²",  qtyFrom: "floorSf", waste: 1.05 },
            { cat: "Plancher", name: "Quart-de-rond MDF",        unit: "pi",   qtyFrom: "baseboardFt", waste: 1.10 },
            { cat: "Plancher", name: "Seuil de transition",       unit: "u",    qtyFrom: "doorCount",  ratio: 1 }
        ]
    },
    {
        id: "floor-vinyl",
        scope: "perRoom",
        when: (room) => resolveFloorFinish(room) === "vinyl",
        items: [
            { cat: "Plancher", name: "Vinyle de luxe (LVP) 5 mm",      unit: "pi²",  qtyFrom: "floorSf", waste: 1.10 },
            { cat: "Plancher", name: "Sous-couche IXPE intégrée",       unit: "pi²",  qtyFrom: "floorSf", waste: 1.05 },
            { cat: "Plancher", name: "Quart-de-rond MDF",               unit: "pi",   qtyFrom: "baseboardFt", waste: 1.10 },
            { cat: "Plancher", name: "Seuil de transition",             unit: "u",    qtyFrom: "doorCount",  ratio: 1 }
        ]
    },
    {
        id: "floor-hardwood",
        scope: "perRoom",
        when: (room) => resolveFloorFinish(room) === "hardwood",
        items: [
            { cat: "Plancher", name: "Bois franc ¾″ chêne sélect",      unit: "pi²",  qtyFrom: "floorSf", waste: 1.10 },
            { cat: "Plancher", name: "Papier feutre 15 lb",              unit: "pi²",  qtyFrom: "floorSf", waste: 1.05 },
            { cat: "Plancher", name: "Clous T-cleat (boîte)",            unit: "boîte", qtyFrom: "floorSf", ratio: 1 / 250 },
            { cat: "Plancher", name: "Quart-de-rond bois assorti",      unit: "pi",   qtyFrom: "baseboardFt", waste: 1.10 },
            { cat: "Plancher", name: "Seuil de transition",             unit: "u",    qtyFrom: "doorCount",  ratio: 1 }
        ]
    },
    {
        id: "floor-tile",
        scope: "perRoom",
        when: (room) => resolveFloorFinish(room) === "tile",
        items: [
            { cat: "Plancher", name: "Céramique sol 12x24",         unit: "pi²", qtyFrom: "floorSf", waste: 1.15 },
            { cat: "Plancher", name: "Mortier polymère (sac 25 kg)",unit: "sac", qtyFrom: "floorSf", ratio: 1 / 90,  waste: 1.15 },
            { cat: "Plancher", name: "Coulis sablé (sac 10 lb)",     unit: "sac", qtyFrom: "floorSf", ratio: 1 / 120, waste: 1.15 },
            { cat: "Plancher", name: "Membrane découplage Ditra",    unit: "pi²", qtyFrom: "floorSf", waste: 1.05 },
            { cat: "Plancher", name: "Vis cementboard 1¼″",          unit: "boîte", qtyFrom: "floorSf", ratio: 1 / 200 }
        ]
    },
    /* ─── TUILE MURALE AUTOUR DU BAIN (salles de bain/eau) ──────
     * Indépendant des symboles bain/douche : on assume une surface
     * standard de 80 pi² de céramique murale (3 murs autour d'un bain
     * 60″, du sol au plafond ≈ 5×8 + 5×8 + 3×8). L'utilisateur peut
     * exclure la pièce pour retirer si pas applicable. Coulis/mortier
     * @ 15 % de perte. */
    {
        id: "bath-wall-tile",
        scope: "perRoom",
        when: (room) => {
            if (room.kindId === "bathroom" || room.kindId === "powder") return true;
            // Fire aussi si la pièce a un bain, une douche ou robinetterie associée
            const s = room.symbolKinds;
            if (!s || typeof s.has !== "function") return false;
            return ["bath", "bathtub", "shower", "shower-drain", "bath-drain",
                "shower-valve", "bath-faucet"].some((k) => s.has(k));
        },
        items: [
            { cat: "Salle de bain", name: "Céramique murale autour bain",     unit: "pi²", qty: 80, waste: 1.15 },
            { cat: "Salle de bain", name: "Cementboard murs douche (pi²)",    unit: "pi²", qty: 80, waste: 1.10 },
            { cat: "Salle de bain", name: "Mortier polymère (sac 25 kg)",     unit: "sac", qty: 80, ratio: 1 / 90,  waste: 1.15 },
            { cat: "Salle de bain", name: "Coulis sablé (sac 10 lb)",          unit: "sac", qty: 80, ratio: 1 / 120, waste: 1.15 },
            { cat: "Salle de bain", name: "Membrane RedGard (3,8 L)",          unit: "u",   qty: 80, ratio: 1 / 75 }
        ]
    },
    /* ─── DOSSERET CUISINE ───────────────────────────────────────
     * Surface standard de 30 pi² de tuile murale entre comptoir et
     * armoires hautes. Coulis/mortier @ 15 % de perte. */
    {
        id: "kitchen-backsplash",
        scope: "perRoom",
        when: (room) => {
            if (room.kindId === "kitchen") return true;
            // Fire aussi si la pièce a un évier de cuisine ou cuisinière/hotte
            const s = room.symbolKinds;
            if (!s || typeof s.has !== "function") return false;
            return ["sink-kitchen", "range-hood", "stove", "cooktop", "hob"].some((k) => s.has(k));
        },
        items: [
            { cat: "Cuisine", name: "Céramique dosseret cuisine",          unit: "pi²", qty: 30, waste: 1.15 },
            { cat: "Cuisine", name: "Mortier mince à céramique (sac 10 kg)", unit: "sac", qty: 30, ratio: 1 / 45,  waste: 1.15 },
            { cat: "Cuisine", name: "Coulis non sablé (sac 5 lb)",          unit: "sac", qty: 30, ratio: 1 / 50,  waste: 1.15 },
            { cat: "Cuisine", name: "Ruban à masquer + bâche de protection", unit: "u",   qty: 1 }
        ]
    },
    {
        id: "floor-basement-foam",
        scope: "perRoom",
        when: (room) => room.kindId === "basement",
        items: [
            { cat: "Isolation", name: "Foam rigide XPS 1″ (4x8)",   unit: "pi²", qtyFrom: "floorSf", waste: 1.05 },
            { cat: "Plancher",  name: "Sous-plancher contreplaqué 5/8″ (4x8)", unit: "pi²", qtyFrom: "floorSf", waste: 1.10 },
            { cat: "Plancher",  name: "Vis béton Tapcon 2¼″",        unit: "boîte", qtyFrom: "floorSf", ratio: 1 / 250 }
        ]
    },

    /* ─── Refaire la dalle de béton du sous-sol ────────────────────
     * Option opt-in (room.basementSlabRedo = true). Couvre :
     *   1. Démolition de la dalle existante (sciage + concassage + dépôt)
     *   2. Préparation du fond (granulaire 0-¾ compacté, ~4″ d'épaisseur)
     *   3. Pare-vapeur 6 mil
     *   4. Isolation rigide XPS 2″ sous dalle (R10)
     *   5. Treillis métallique 6×6 W1.4
     *   6. Béton coulé 4″ d'épaisseur (~0,33 pi³/pi²)
     *   7. Coupures de contrôle + cure
     * Le kit floor-basement-foam (foam 1″ + plywood) reste actif au-dessus
     * pour le sous-plancher fini. */
    {
        id: "floor-basement-slab-redo-demo",
        scope: "perRoom",
        when: (room) => room.kindId === "basement" && room.basementSlabRedo === true,
        items: [
            { cat: "Démolition", name: "Disque coupe béton 14″ (paquet 2)",     unit: "paquet", qtyFrom: "floorSf",   ratio: 1 / 200 },
            { cat: "Démolition", name: "Location marteau-piqueur électrique",   unit: "jour",   qtyFrom: "floorSf",   ratio: 1 / 250 },
            { cat: "Démolition", name: "Location mini-pelle / brouette à béton", unit: "jour",  qtyFrom: "floorSf",   ratio: 1 / 400 },
            { cat: "Démolition", name: "Conteneur déchets béton 10 vg³",         unit: "conteneur", qtyFrom: "floorSf", ratio: 1 / 500 },
            { cat: "Démolition", name: "Sacs robustes débris béton",             unit: "paquet 10", qtyFrom: "floorSf", ratio: 1 / 50 }
        ]
    },
    {
        id: "floor-basement-slab-redo-rebuild",
        scope: "perRoom",
        when: (room) => room.kindId === "basement" && room.basementSlabRedo === true,
        items: [
            // 1. Granulaire compacté ~4″ d'épaisseur → 0,333 pi³/pi² = 0,00944 m³/pi²
            //    Pour une dalle de sous-sol complète, le contractor livre la pierre en
            //    vrac par camion-benne (≈ 13 m³ pour 1 400 pi²) — pas en sacs.
            { cat: "Plancher", name: "Pierre concassée 0-¾ livrée vrac (m³)", unit: "m³",   qtyFrom: "floorSf", ratio: 0.00944, waste: 1.15 },
            // 2. Pare-vapeur 6 mil sous la dalle
            { cat: "Isolation", name: "Polythène 6 mil (10x100)",              unit: "pi²",  qtyFrom: "floorSf", waste: 1.15 },
            // 3. Isolation rigide XPS 2″ sous dalle (R10)
            { cat: "Isolation", name: "Foam rigide XPS 2″ sous dalle (4x8)",   unit: "pi²",  qtyFrom: "floorSf", waste: 1.05 },
            // 4. Treillis métallique 6×6 W1.4
            { cat: "Plancher", name: "Treillis métallique 6×6 W1.4 (5×10 ft)", unit: "pi²",  qtyFrom: "floorSf", waste: 1.10 },
            // 5. Béton 30 MPa coulé 4″ d'épaisseur → 0,333 pi³/pi² = 0,00944 m³/pi²
            //    Livraison camion-toupie ready-mix (la norme dès qu'on dépasse 3 m³)
            //    plutôt que sacs 30 kg : ~970 sacs à 8-12 $ vs ~13 m³ à 250-300 $.
            { cat: "Plancher", name: "Béton 30 MPa livré camion-toupie (m³)", unit: "m³",   qtyFrom: "floorSf", ratio: 0.00944, waste: 1.05 },
            // 6. Accessoires de coulée
            { cat: "Plancher", name: "Joints de contrôle + cordon scellement", unit: "u",    qtyFrom: "perimeterFt", ratio: 1 / 20 },
            { cat: "Plancher", name: "Membrane de cure béton (3,78 L)",        unit: "boîte", qtyFrom: "floorSf",   ratio: 1 / 350 },
            { cat: "Plancher", name: "Truelle / taloche + cordeau (kit)",      unit: "kit",  qtyFrom: "floorSf",    ratio: 1 / 500 },
            // 7. Service pompe à béton — requis dès qu'on coule plusieurs
            // verges dans un sous-sol (accès limité, hauteur). Forfait
            // unique pour une dalle typique (≤2 500 pi²), une 2e pompe
            // se déclenche au-delà via l'arrondi discret (ceil).
            { cat: "Plancher", name: "Pompe à béton (service forfait)",        unit: "forfait", qtyFrom: "floorSf", ratio: 1 / 2500, waste: 1.0 }
        ]
    },

    /* ─── MURS & GYPSE ─────────────────────────────────────────── */
    {
        id: "drywall-standard",
        scope: "perRoom",
        when: (room) => FINISHED_KINDS.has(room.kindId) && !WET_KINDS.has(room.kindId),
        items: [
            { cat: "Murs & Gypse", name: "Gypse régulier ½″ (4x8)", unit: "pi²", qtyFrom: "wallSfTotal", waste: 1.12 },
            { cat: "Murs & Gypse", name: "Vis à gypse 1¼″",          unit: "boîte", qtyFrom: "wallSfTotal", ratio: 1 / 320 },
            { cat: "Murs & Gypse", name: "Composé à joints (boîte 17L)", unit: "boîte", qtyFrom: "wallSfTotal", ratio: 1 / 200 },
            { cat: "Murs & Gypse", name: "Ruban à joints papier",     unit: "rouleau", qtyFrom: "wallSfTotal", ratio: 1 / 250 },
            // Coin EXTÉRIEUR (convexe vu de la pièce) → corner bead
            // métallique de 8 pi qui s'enroule autour de l'arête
            // saillante (ratio 1 / 1 : un par coin, hauteur de mur
            // couverte par une seule baguette de 8 pi).
            { cat: "Murs & Gypse", name: "Coin métallique extérieur (corner bead 8 pi)", unit: "u", qtyFrom: "outsideCornerCount", ratio: 1 },
            // Coin INTÉRIEUR (concave vu de la pièce) → baguette
            // métallique pliable / paper-faced metal inside corner
            // (No-Coat L) — même logique : une par coin intérieur.
            { cat: "Murs & Gypse", name: "Coin métallique intérieur (paper-faced 8 pi)", unit: "u", qtyFrom: "insideCornerCount", ratio: 1 }
        ]
    },
    {
        /* En zone humide, la portion céramique (≈ 40 % des murs, déjà
         * comptée dans `bath-wall-tile` / `shower-wall-tile` via
         * Cementboard + RedGard) NE reçoit PAS de gypse. Le reste des
         * murs (≈ 60 %) est en gypse hydrofuge vert, avec joints, ruban
         * et coins comme partout ailleurs. */
        id: "drywall-wet",
        scope: "perRoom",
        when: (room) => WET_KINDS.has(room.kindId),
        items: [
            { cat: "Murs & Gypse", name: "Gypse hydrofuge vert ½″ (4x8)", unit: "pi²", qtyFrom: "wallSfTotal", ratio: 0.6, waste: 1.12 },
            { cat: "Murs & Gypse", name: "Vis à gypse 1¼″",                unit: "boîte", qtyFrom: "wallSfTotal", ratio: 0.6 / 320 },
            { cat: "Murs & Gypse", name: "Composé à joints (boîte 17L)",   unit: "boîte", qtyFrom: "wallSfTotal", ratio: 0.6 / 200 },
            { cat: "Murs & Gypse", name: "Ruban à joints papier",          unit: "rouleau", qtyFrom: "wallSfTotal", ratio: 0.6 / 250 },
            // Même distinction qu'en zone sèche — la portion gypse
            // hydrofuge (≈60 %) reçoit les coins extérieurs/intérieurs
            // standards ; la portion céramique (≈40 %) est traitée par
            // les coulis / cementboard de bath-wall-tile.
            { cat: "Murs & Gypse", name: "Coin métallique extérieur (corner bead 8 pi)", unit: "u", qtyFrom: "outsideCornerCount", ratio: 1 },
            { cat: "Murs & Gypse", name: "Coin métallique intérieur (paper-faced 8 pi)", unit: "u", qtyFrom: "insideCornerCount", ratio: 1 }
        ]
    },
    {
        id: "plaster-finish",
        scope: "perRoom",
        when: (room) => FINISHED_KINDS.has(room.kindId),
        items: [
            { cat: "Murs & Gypse", name: "Plâtre de finition (boîte 17L)", unit: "boîte", qtyFrom: "wallSfTotal", ratio: 1 / 400 }
        ]
    },

    /* ─── PLAFOND ──────────────────────────────────────────────── */
    {
        id: "ceiling-drywall",
        scope: "perRoom",
        when: (room) => FINISHED_KINDS.has(room.kindId),
        items: [
            { cat: "Plafond", name: "Gypse plafond ⅝″ (4x8)",                 unit: "pi²", qtyFrom: "ceilingSf", waste: 1.12 },
            { cat: "Plafond", name: "Vis à gypse 1⅝″",                        unit: "boîte", qtyFrom: "ceilingSf", ratio: 1 / 320 },
            // Fourrure : 1 pi linéaire / 1,33 pi² de plafond, divisé par 8 pi par morceau
            // → quantité en nombre de pièces de 8 pi (arrondi sup via unité discrète « mcx »).
            { cat: "Plafond", name: "Fourrure 1x3 (8′)",                       unit: "mcx", qtyFrom: "ceilingSf", ratio: 1 / (1.33 * 8) },
            /* Plâtrage du plafond : composé à joints, ruban et plâtre
             * de finition au prorata de la surface du plafond. Sans
             * ces lignes, seul le panneau de gypse était commandé. */
            { cat: "Plafond", name: "Composé à joints plafond (boîte 17L)",    unit: "boîte", qtyFrom: "ceilingSf", ratio: 1 / 180 },
            { cat: "Plafond", name: "Ruban à joints papier (plafond)",         unit: "rouleau", qtyFrom: "ceilingSf", ratio: 1 / 250 },
            { cat: "Plafond", name: "Plâtre de finition plafond (boîte 17L)",  unit: "boîte", qtyFrom: "ceilingSf", ratio: 1 / 400 }
        ]
    },
    /* Fourrures (strapping 1x3) — perpendiculaires aux solives à 16″ o.c.
       Doivent être présentes AVANT de poser tout panneau de gypse au
       plafond, donc on les compte pour TOUTE pièce incluse ayant un
       plafond, peu importe son type (même garage, rangement, salle
       mécanique, ou pièces non classées « kindId=other »). Ce kit est
       distinct du « ceiling-drywall » qui ne s'applique qu'aux pièces
       finies, pour éviter de doubler le strapping. */
    {
        id: "ceiling-strapping",
        scope: "perRoom",
        when: (room) => !FINISHED_KINDS.has(room.kindId) && room.ceilingSf > 0,
        items: [
            // Fourrure : 1 pi linéaire / 1,33 pi² de plafond, divisé par 8 pi par morceau
            // → quantité en nombre de pièces de 8 pi (unité discrète « mcx »).
            { cat: "Plafond",       name: "Fourrure 1x3 (8′)",                       unit: "mcx", qtyFrom: "ceilingSf", ratio: 1 / (1.33 * 8), waste: 1.05 },
            { cat: "Quincaillerie", name: "Clous 2½″ galvanisés (boîte 2,5 kg)",      unit: "boîte", qtyFrom: "ceilingSf", ratio: 1 / 500 }
        ]
    },

    /* ─── CHARPENTE (FRAMING) ──────────────────────────────────────
     * Bois et quincaillerie pour ériger les cloisons et la structure
     * de plafond au 16″ centre-à-centre. Si la rénovation conserve la
     * structure existante, l'utilisateur peut exclure ces lignes via
     * le panneau d'exclusion (catégorie « Charpente »). */
    {
        id: "framing-walls",
        scope: "perRoom",
        when: (room) => FINISHED_KINDS.has(room.kindId),
        items: [
            // 1 montant par 1,33 pi (16″ o.c.), incluant doubles aux coins.
            // `framingPerimeterFt` = murs extérieurs complets + murs
            // intérieurs / 2 (mur mitoyen = une seule rangée de studs).
            { cat: "Charpente",     name: "2x4x8 SPF montants @ 16″ o.c.",            unit: "u", qtyFrom: "framingPerimeterFt", ratio: 1 / 1.33, waste: 1.10 },
            // 3 passes : 1 lisse basse + 2 sablières (top plates) → 3 × longueur / 8 pi
            { cat: "Charpente",     name: "2x4x8 SPF lisses + sablières",              unit: "u", qtyFrom: "framingPerimeterFt", ratio: 3 / 8,    waste: 1.05 },
            // Blocking 2x3 horizontal mi-hauteur / fond de clouage
            { cat: "Charpente",     name: "2x3x8 SPF entremises et fond de clouage",  unit: "u", qtyFrom: "framingPerimeterFt", ratio: 1 / 16,   waste: 1.05 },
            { cat: "Quincaillerie", name: "Clous charpente 3¼″ galvanisés (boîte 2,5 kg)", unit: "boîte", qtyFrom: "framingPerimeterFt", ratio: 1 / 100 },
            { cat: "Quincaillerie", name: "Vis structurelles GRK 3″ (boîte 100)",     unit: "boîte", qtyFrom: "framingPerimeterFt", ratio: 1 / 60 },
            { cat: "Quincaillerie", name: "Calfeutrant acoustique Tremco (tube 300mL)", unit: "tube", qtyFrom: "framingPerimeterFt", ratio: 1 / 30 }
        ]
    },
    /* NOTE : aucun kit de charpente de plafond — en rénovation
     * intérieure, les solives existantes sont conservées. Si un
     * projet inclut bel et bien la construction d'une nouvelle
     * structure de plafond, ajouter manuellement les solives 2x10
     * + étriers Simpson dans la soumission. */
    /* Encadrement des portes (linteau, montants principaux/d'appui, montants de tête) */
    {
        id: "framing-door-opening",
        scope: "perOpening",
        target: "door",
        items: [
            { cat: "Charpente",     name: "Linteau 2x10x6 (porte)",                  unit: "u", qty: 2 },
            { cat: "Charpente",     name: "Montants principaux 2x4x8 (porte)",       unit: "u", qty: 2 },
            { cat: "Charpente",     name: "Montants d'appui 2x4x8 (porte)",          unit: "u", qty: 2 },
            { cat: "Charpente",     name: "Montants de tête 2x4 (au-dessus linteau)", unit: "u", qty: 2 },
            { cat: "Quincaillerie", name: "Connecteurs Simpson H1 (anti-soulèvement)", unit: "u", qty: 2 }
        ]
    },
    /* Encadrement des fenêtres (linteau, allège, montants d'allège) */
    {
        id: "framing-window-opening",
        scope: "perOpening",
        target: "window",
        items: [
            { cat: "Charpente",     name: "Linteau 2x10x8 (fenêtre)",                unit: "u", qty: 2 },
            { cat: "Charpente",     name: "Montants principaux 2x4x8 (fenêtre)",     unit: "u", qty: 2 },
            { cat: "Charpente",     name: "Montants d'appui 2x4x8 (fenêtre)",        unit: "u", qty: 2 },
            { cat: "Charpente",     name: "Allège 2x4 (sill fenêtre)",                unit: "u", qty: 2 },
            { cat: "Charpente",     name: "Montants d'allège 2x4 (sous allège)",      unit: "u", qty: 3 },
            { cat: "Quincaillerie", name: "Connecteurs Simpson H1 (fenêtre)",        unit: "u", qty: 2 }
        ]
    },

    /* ─── DIVERS DE CHANTIER ───────────────────────────────────────
     * Consommables et fournitures de chantier répartis au prorata
     * du périmètre / plancher. Incluent bardeaux à pointer pour
     * réparations extérieures, bâches, sacs à débris, mèches. */
    {
        id: "site-misc",
        scope: "perRoom",
        when: (room) => FINISHED_KINDS.has(room.kindId),
        items: [
            { cat: "Divers chantier", name: "Bâche de protection 9x12",                    unit: "u",       qtyFrom: "floorSf",       ratio: 1 / 120 },
            { cat: "Divers chantier", name: "Sacs à débris contractor 42 gal (paquet 20)", unit: "paquet",  qtyFrom: "floorSf",       ratio: 1 / 400 },
            { cat: "Divers chantier", name: "Ruban à masquer 1,5″ × 60 m",                  unit: "u",       qtyFrom: "perimeterFt",   ratio: 1 / 50 },
            { cat: "Divers chantier", name: "Papier de protection plancher (rouleau)",     unit: "rouleau", qtyFrom: "floorSf",       ratio: 1 / 200 },
            { cat: "Divers chantier", name: "Mèches à béton + à bois Diablo (jeu assorti)", unit: "jeu",    qtyFrom: "perimeterFt",   ratio: 1 / 200 },
            // Clous à bardeau galvanisés : seulement si murs extérieurs (réparations parement)
            { cat: "Divers chantier", name: "Clous à bardeau galvanisés 1¼″ (boîte 1 lb)",  unit: "boîte",  qtyFrom: "exteriorWallFt", ratio: 1 / 40 }
        ]
    },

    /* ─── DÉMOLITION ───────────────────────────────────────────────
     * Consommables, lames spécialisées, EPI, conteneurs et disposition
     * des déchets pour la phase de démolition (strip-out intérieur,
     * dépose murs/plafonds/planchers existants). Quantités calibrées
     * sur la surface totale à démolir (plancher + plafond + murs),
     * indexées au prorata du `floorSf` de chaque pièce finie. Si le
     * projet ne comprend pas de démolition, l'utilisateur peut exclure
     * la catégorie via le panneau d'exclusion. */
    {
        id: "site-demolition",
        scope: "perRoom",
        when: (room) => FINISHED_KINDS.has(room.kindId),
        items: [
            /* Lames spécialisées — usure rapide en démolition (clous,
             * vis, plâtre, gypse, tuile). Diablo / Milwaukee Sawzall
             * sont les références terrain. */
            { cat: "Démolition", name: "Lames scie réciproque démolition 9″ bois+clous (paquet 5)",  unit: "paquet", qtyFrom: "floorSf", ratio: 1 / 300 },
            { cat: "Démolition", name: "Lames scie réciproque coupe métal 9″ (paquet 5)",            unit: "paquet", qtyFrom: "floorSf", ratio: 1 / 600 },
            { cat: "Démolition", name: "Lame scie circulaire démolition carbure 7¼″",                unit: "u",      qtyFrom: "floorSf", ratio: 1 / 800 },
            { cat: "Démolition", name: "Lame couteau utilitaire rétractable (paquet 10)",            unit: "paquet", qtyFrom: "floorSf", ratio: 1 / 600 },
            { cat: "Démolition", name: "Disque coupe béton/céramique 4½″ (paquet 5)",                unit: "paquet", qtyFrom: "floorSf", ratio: 1 / 500 },

            /* Sacs et conteneurs */
            { cat: "Démolition", name: "Sacs à débris contractor 3-mil 42 gal (paquet 20)",          unit: "paquet", qtyFrom: "floorSf", ratio: 1 / 150 },
            { cat: "Démolition", name: "Sacs à gravats renforcés 70 lb (paquet 10)",                  unit: "paquet", qtyFrom: "floorSf", ratio: 1 / 250 },
            { cat: "Démolition", name: "Big-bag à débris 1 vg³ (sac jumbo)",                          unit: "u",      qtyFrom: "floorSf", ratio: 1 / 400 },

            /* Protection chantier — confinement poussière + ventilation */
            { cat: "Démolition", name: "Bâche pare-poussière polyéthylène 6 mil 10x25",              unit: "u",      qtyFrom: "floorSf", ratio: 1 / 250 },
            { cat: "Démolition", name: "Ruban adhésif sheathing tape (zip wall)",                     unit: "rouleau",qtyFrom: "floorSf", ratio: 1 / 400 },
            { cat: "Démolition", name: "Filtre pré-moteur HEPA pour aspirateur chantier",             unit: "u",      qtyFrom: "floorSf", ratio: 1 / 500 },

            /* EPI démolition */
            { cat: "Démolition", name: "Masque N95 jetable (boîte 10)",                               unit: "boîte",  qtyFrom: "floorSf", ratio: 1 / 400 },
            { cat: "Démolition", name: "Lunettes de protection anti-impact",                          unit: "u",      qtyFrom: "floorSf", ratio: 1 / 800 },
            { cat: "Démolition", name: "Gants cuir démolition (paire)",                               unit: "paire",  qtyFrom: "floorSf", ratio: 1 / 400 },

            /* Transport + disposition (location de bin / écocentre) — le
             * forfait est exprimé à la fraction de bin pour qu'un petit
             * projet (~150 pi²) consomme ~0,25 bin et qu'un projet 1000 pi²
             * consomme ~1,5 bin (bin 12 vg³ ≈ 600 pi² de strip-out
             * intérieur complet). */
            { cat: "Démolition", name: "Location conteneur démolition 12 vg³ (livraison + retrait)", unit: "forfait", qtyFrom: "floorSf", ratio: 1 / 600 },
            { cat: "Démolition", name: "Transport supplémentaire au site (camion 5 vg)",              unit: "voyage",  qtyFrom: "floorSf", ratio: 1 / 800 },
            { cat: "Démolition", name: "Disposition à l'écocentre — débris construction (tonne)",     unit: "tonne",   qtyFrom: "floorSf", ratio: 0.005 },
            { cat: "Démolition", name: "Frais de tri matières recyclables (bois/métal/gypse)",        unit: "forfait", qtyFrom: "floorSf", ratio: 1 / 800 }
        ]
    },

    /* Démolition spécifique sous-sol — strip-out d'isolation moisie,
     * subfloor pourri, étanchéité à reprendre. Surcharge le forfait
     * disposition (matières plus volumineuses : laine humide + foam). */
    {
        id: "site-demolition-basement",
        scope: "perRoom",
        when: (room) => room.kindId === "basement",
        items: [
            { cat: "Démolition", name: "Sacs étanches matériaux moisis (paquet 10)",                  unit: "paquet", qtyFrom: "floorSf", ratio: 1 / 200 },
            { cat: "Démolition", name: "Disposition matières contaminées (tonne)",                    unit: "tonne",  qtyFrom: "floorSf", ratio: 0.003 }
        ]
    },

    /* ─── ISOLATION ────────────────────────────────────────────── */
    /* Tous les murs extérieurs des pièces chauffées (sauf sous-sol)
     * reçoivent : batte R-20 dans la cavité 2x6 + panneau Iso-Clad 1"
     * fixé à l'extérieur (continu, brise thermique) + pare-vapeur.
     * Les ouvertures (portes/fenêtres) sont déjà déduites de
     * `wallSfExterior` au niveau de la géométrie. */
    {
        id: "insulation-exterior-r20",
        scope: "perRoom",
        when: (room) => room.kindId !== "basement",
        items: [
            { cat: "Isolation",   name: "Laine R-20 (2x6) — sac",       unit: "pi²", qtyFrom: "wallSfExterior", waste: 1.08 },
            { cat: "Isolation",   name: "Panneau Iso-Clad 1″ (4x8 = 32 pi²)", unit: "pi²", qtyFrom: "wallSfExterior", waste: 1.05 },
            { cat: "Pare-vapeur", name: "Polythène 6 mil (10x100)",       unit: "pi²", qtyFrom: "wallSfExterior", waste: 1.10 },
            { cat: "Pare-vapeur", name: "Acoustical sealant Tremco (300mL)", unit: "tube", qtyFrom: "exteriorWallFt", ratio: 1 / 12 },
            { cat: "Pare-vapeur", name: "Ruban Tuck (sceau pare-vapeur)",   unit: "rouleau", qtyFrom: "wallSfExterior", ratio: 1 / 400 }
        ]
    },
    /* Sous-sol : on garde le foam XPS 1" contre le béton (anti-humidité)
     * + cavité 2x6 R-20 + Iso-Clad 1" sur la face intérieure du mur de
     * gypse (pour casser le pont thermique) + pare-vapeur. */
    {
        id: "insulation-basement-r20-foam",
        scope: "perRoom",
        when: (room) => room.kindId === "basement",
        items: [
            { cat: "Isolation",   name: "Foam rigide XPS 1″ contre béton (4x8)", unit: "pi²", qtyFrom: "wallSfExterior", waste: 1.05 },
            { cat: "Isolation",   name: "Laine R-20 (2x6) — sac",                  unit: "pi²", qtyFrom: "wallSfExterior", waste: 1.08 },
            { cat: "Isolation",   name: "Panneau Iso-Clad 1″ (4x8 = 32 pi²)",      unit: "pi²", qtyFrom: "wallSfExterior", waste: 1.05 },
            { cat: "Pare-vapeur", name: "Polythène 6 mil (10x100)",                 unit: "pi²", qtyFrom: "wallSfExterior", waste: 1.10 },
            { cat: "Pare-vapeur", name: "Ruban Tuck",                              unit: "rouleau", qtyFrom: "wallSfExterior", ratio: 1 / 400 }
        ]
    },
    /* Tous les murs intérieurs des pièces actives reçoivent une batte
     * acoustique R-12. On utilise `wallSfInteriorCavity` (= moitié de
     * la surface mitoyenne) pour ne pas compter la même cavité depuis
     * les deux pièces qui la partagent. */
    {
        id: "insulation-interior-r12-sound",
        scope: "perRoom",
        items: [
            { cat: "Isolation", name: "Laine R-12 acoustique (2x4)", unit: "pi²", qtyFrom: "wallSfInteriorCavity", waste: 1.08 }
        ]
    },
    /* Isolation du plafond — dépend de l'ÉTAGE du plan (sous-sol / 1er /
     * 2e / sous-toit), pas du « type de pièce » (qui sert uniquement au
     * nommage dans le PDF). Règle :
     *   - sous-sol  → R-14 acoustique (plafond = plancher du R-d-C, on
     *                isole pour le son, pas pour la chaleur)
     *   - 1er / 2e  → R-14 acoustique (assemblage inter-étages)
     *   - sous-toit → R-31 batte (plafond sous combles)
     *   - non défini → fallback historique sur kindId ("basement" →
     *                R-14, sinon R-31) pour ne pas casser les plans
     *                antérieurs qui n'avaient pas l'étage renseigné. */
    {
        id: "insulation-ceiling-r31",
        scope: "perRoom",
        when: (room) => {
            const lvl = room.planFloorLevel;
            if (lvl === "attic") return true;
            if (lvl === "basement" || lvl === "floor1" || lvl === "floor2") return false;
            // Pas d'étage choisi → ancien comportement basé sur le kindId.
            return room.kindId !== "basement";
        },
        items: [
            { cat: "Isolation", name: "Laine R-31 plafond (natte)", unit: "pi²", qtyFrom: "ceilingSf", waste: 1.08 }
        ]
    },
    {
        id: "insulation-ceiling-basement-acoustic",
        scope: "perRoom",
        when: (room) => {
            const lvl = room.planFloorLevel;
            if (lvl === "basement" || lvl === "floor1" || lvl === "floor2") return true;
            if (lvl === "attic") return false;
            return room.kindId === "basement";
        },
        items: [
            { cat: "Isolation", name: "Laine R-14 acoustique plafond (natte)", unit: "pi²", qtyFrom: "ceilingSf", waste: 1.08 }
        ]
    },

    /* ─── PEINTURE (type adapté à la pièce) ────────────────────── */
    {
        id: "paint-standard",
        scope: "perRoom",
        when: (room) => FINISHED_KINDS.has(room.kindId) && !WET_KINDS.has(room.kindId),
        items: [
            { cat: "Peinture", name: "Apprêt pour gypse neuf (3,78 L)",     unit: "boîte", qtyFrom: "wallSfTotal", ratio: 1 / 350 },
            { cat: "Peinture", name: "Peinture latex mat/satin (3,78 L)",   unit: "boîte", qtyFrom: "wallSfTotal", ratio: 2 / 350 },
            { cat: "Peinture", name: "Peinture plafond blanc mat (3,78 L)", unit: "boîte", qtyFrom: "ceilingSf",   ratio: 2 / 400 },
            { cat: "Peinture", name: "Rouleaux + plateaux + brosses (kit)", unit: "kit",   qtyFrom: "wallSfTotal", ratio: 1 / 600 },
            { cat: "Peinture", name: "Ruban à masquer FrogTape",            unit: "rouleau", qtyFrom: "perimeterFt", ratio: 1 / 90 }
        ]
    },
    {
        id: "paint-bathroom-washable",
        scope: "perRoom",
        when: (room) => WET_KINDS.has(room.kindId),
        items: [
            { cat: "Peinture", name: "Apprêt antimoisissure (3,78 L)",       unit: "boîte", qtyFrom: "wallSfTotal", ratio: 1 / 350 },
            { cat: "Peinture", name: "Peinture cuisine/SDB satin lavable (3,78 L)", unit: "boîte", qtyFrom: "wallSfTotal", ratio: 2 / 350 },
            { cat: "Peinture", name: "Peinture plafond antimoisissure",       unit: "boîte", qtyFrom: "ceilingSf",   ratio: 2 / 400 }
        ]
    },
    {
        id: "paint-kitchen-semigloss",
        scope: "perRoom",
        when: (room) => room.kindId === "kitchen",
        items: [
            { cat: "Peinture", name: "Apprêt pour gypse neuf (3,78 L)",       unit: "boîte", qtyFrom: "wallSfTotal", ratio: 1 / 350 },
            { cat: "Peinture", name: "Peinture cuisine semi-lustrée (3,78 L)", unit: "boîte", qtyFrom: "wallSfTotal", ratio: 2 / 350 }
        ]
    },

    /* ─── PLINTHES & MOULURES (toutes pièces finies) ───────────── */
    {
        id: "trim-baseboards",
        scope: "perRoom",
        when: (room) => FINISHED_KINDS.has(room.kindId),
        items: [
            /* Total moulures = plinthes (bas de murs) + cadrages portes + cadrages fenêtres.
             * Un seul linéaire MDF à commander, car même profil/famille de produit. */
            { cat: "Plinthes & Moulures", name: "Plinthe MDF 4″ apprêtée (incl. cadrages portes & fenêtres)",  unit: "pi",  qtyFrom: "trimFt", waste: 1.10 },
            { cat: "Plinthes & Moulures", name: "Clous finition 18 ga (boîte)", unit: "boîte", qtyFrom: "trimFt", ratio: 1 / 250 },
            { cat: "Plinthes & Moulures", name: "Calfeutrant peinturable (300mL)", unit: "tube", qtyFrom: "trimFt", ratio: 1 / 40 }
        ]
    },

    /* ─── PORTES (par ouverture) ───────────────────────────────────
     * Chaque ouverture de type `door` est ciblée par UN seul kit selon
     * son `doorStyle` (champ posé par le planner) :
     *   - "swing"   → porte battante prémontée (défaut)
     *   - "bifold"  → porte accordéon / pliante (garde-robes)
     *   - "sliding" → porte coulissante sur rail apparent
     *   - "pocket"  → porte coulissante à galandage (dans la cloison) */
    {
        id: "doors-interior-swing",
        scope: "perOpening",
        target: "door",
        when: (door) => !door?.doorStyle || door.doorStyle === "swing",
        items: [
            { cat: "Portes", name: "Porte intérieure 32″ prémontée",   unit: "u", qty: 1 },
            { cat: "Portes", name: "Poignée passage chromée",           unit: "u", qty: 1 },
            { cat: "Portes", name: "Charnières 3″ (paquet 3)",           unit: "u", qty: 1 },
            { cat: "Portes", name: "Butoir de porte",                    unit: "u", qty: 1 },
            { cat: "Portes", name: "Cale + mousse à isoler (canette)",  unit: "u", qty: 1 }
        ]
    },
    {
        id: "doors-interior-bifold",
        scope: "perOpening",
        target: "door",
        when: (door) => door?.doorStyle === "bifold",
        items: [
            { cat: "Portes", name: "Porte accordéon 4 panneaux 30″ (kit prémonté)", unit: "u", qty: 1 },
            { cat: "Portes", name: "Rail + quincaillerie accordéon",                 unit: "u", qty: 1 },
            { cat: "Portes", name: "Poignée encastrée bouton (paquet 2)",            unit: "u", qty: 1 },
            { cat: "Portes", name: "Cale + mousse à isoler (canette)",                unit: "u", qty: 1 }
        ]
    },
    {
        id: "doors-interior-sliding",
        scope: "perOpening",
        target: "door",
        when: (door) => door?.doorStyle === "sliding",
        items: [
            { cat: "Portes", name: "Porte coulissante grange 36″ (panneau)",  unit: "u", qty: 1 },
            { cat: "Portes", name: "Kit rail coulissant 6 pi noir mat",        unit: "u", qty: 1 },
            { cat: "Portes", name: "Poignée barre coulissante",                 unit: "u", qty: 1 },
            { cat: "Portes", name: "Butoirs de fin de course (paire)",          unit: "u", qty: 1 },
            { cat: "Portes", name: "Cale + mousse à isoler (canette)",          unit: "u", qty: 1 }
        ]
    },
    {
        id: "doors-interior-pocket",
        scope: "perOpening",
        target: "door",
        when: (door) => door?.doorStyle === "pocket",
        items: [
            { cat: "Portes", name: "Porte galandage 32″ (panneau)",            unit: "u", qty: 1 },
            { cat: "Portes", name: "Cadre galandage prémonté (pocket frame)",   unit: "u", qty: 1 },
            { cat: "Portes", name: "Poignée encastrée à cuvette",                unit: "u", qty: 1 },
            { cat: "Portes", name: "Cale + mousse à isoler (canette)",           unit: "u", qty: 1 }
        ]
    },

    /* ─── SYMBOLES MEP (un kit par type de symbole) ────────────── */
    {
        id: "sym-outlet",
        scope: "perSymbol",
        kinds: ["outlet", "outlet-220"],
        items: [
            { cat: "Électricité", name: "Boîte électrique encastrée 1G", unit: "u", qty: 1 },
            { cat: "Électricité", name: "Prise duplex 15A décor blanc",   unit: "u", qty: 1 },
            { cat: "Électricité", name: "Plaque 1G blanc",                 unit: "u", qty: 1 },
            { cat: "Électricité", name: "Fil 14/2 NMD-90 (pi)",            unit: "pi", qty: 15 },
            { cat: "Électricité", name: "Marrettes orange",                unit: "u", qty: 3 }
        ]
    },
    {
        id: "sym-outlet-gfci",
        scope: "perSymbol",
        kinds: ["outlet-gfci"],
        items: [
            { cat: "Électricité", name: "Boîte électrique encastrée 1G",   unit: "u", qty: 1 },
            { cat: "Électricité", name: "Prise GFCI 15A décor blanc",       unit: "u", qty: 1 },
            { cat: "Électricité", name: "Plaque 1G blanc",                   unit: "u", qty: 1 },
            { cat: "Électricité", name: "Fil 14/2 NMD-90 (pi)",              unit: "pi", qty: 15 }
        ]
    },
    {
        id: "sym-switch",
        scope: "perSymbol",
        kinds: ["switch", "switch-3way", "dimmer"],
        items: [
            { cat: "Électricité", name: "Boîte électrique encastrée 1G", unit: "u", qty: 1 },
            { cat: "Électricité", name: "Interrupteur décor blanc",       unit: "u", qty: 1 },
            { cat: "Électricité", name: "Plaque 1G blanc",                 unit: "u", qty: 1 },
            { cat: "Électricité", name: "Fil 14/2 NMD-90 (pi)",            unit: "pi", qty: 12 }
        ]
    },
    /* Plafonnier (flush mount) — un seul luminaire fixé à la boîte
     * octogonale, alimenté par un circuit dédié. */
    {
        id: "sym-light-ceiling",
        scope: "perSymbol",
        kinds: ["light", "light-ceiling"],
        items: [
            { cat: "Électricité", name: "Boîte octogonale plafond",        unit: "u", qty: 1 },
            { cat: "Électricité", name: "Plafonnier DEL 14″",               unit: "u", qty: 1 },
            { cat: "Électricité", name: "Fil 14/2 NMD-90 (pi)",              unit: "pi", qty: 12 },
            { cat: "Électricité", name: "Marrettes orange",                  unit: "u", qty: 2 }
        ]
    },
    /* Encastré (pot light / recessed) — boîtier IC-rated noyé dans le
     * plafond + garniture DEL. Pas de boîte octogonale apparente : le
     * boîtier inclut sa propre boîte de jonction. Câblage daisy-chain
     * typique → ~8 pi de fil par unité. */
    {
        id: "sym-light-pot",
        scope: "perSymbol",
        kinds: ["light-pot", "lightRecessed"],
        items: [
            { cat: "Électricité", name: "Encastré DEL 4″ gradable",          unit: "u", qty: 1 },
            { cat: "Électricité", name: "Fil 14/2 NMD-90 (pi)",              unit: "pi", qty: 8 },
            { cat: "Électricité", name: "Marrettes orange",                  unit: "u", qty: 2 }
        ]
    },
    {
        id: "sym-light-pendant",
        scope: "perSymbol",
        kinds: ["light-pendant"],
        items: [
            { cat: "Électricité", name: "Boîte octogonale plafond renforcée", unit: "u", qty: 1 },
            { cat: "Électricité", name: "Luminaire suspendu",                 unit: "u", qty: 1 }
        ]
    },
    {
        id: "sym-thermostat",
        scope: "perSymbol",
        kinds: ["thermostat"],
        items: [
            { cat: "Chauffage",   name: "Thermostat électronique programmable", unit: "u", qty: 1 },
            { cat: "Électricité", name: "Fil thermostat 18/5 (pi)",              unit: "pi", qty: 25 }
        ]
    },
    /* Plinthe chauffante électrique (1500W 240V) — kit posé +
     * raccordement au panneau (disjoncteur 20A 240V, fil 12/2). */
    {
        id: "sym-baseboard-heater",
        scope: "perSymbol",
        kinds: ["baseboard-heater"],
        items: [
            { cat: "Chauffage",   name: "Plinthe chauffante 1500W 240V 48″",     unit: "u", qty: 1 },
            { cat: "Électricité", name: "Disjoncteur 20A 240V double pôle",       unit: "u", qty: 1 },
            { cat: "Électricité", name: "Fil 12/2 NMD-90 (pi)",                    unit: "pi", qty: 35 },
            { cat: "Électricité", name: "Boîte électrique 4×4 (raccord plinthe)", unit: "u", qty: 1 },
            { cat: "Électricité", name: "Marrettes Wire Nut (paquet 10)",          unit: "u", qty: 1 }
        ]
    },
    /* Chaufferette murale (1500W 240V) — soufflerie murale encastrée */
    {
        id: "sym-wall-heater",
        scope: "perSymbol",
        kinds: ["wall-heater"],
        items: [
            { cat: "Chauffage",   name: "Chaufferette murale 1500W 240V soufflerie", unit: "u", qty: 1 },
            { cat: "Électricité", name: "Disjoncteur 20A 240V double pôle",          unit: "u", qty: 1 },
            { cat: "Électricité", name: "Fil 12/2 NMD-90 (pi)",                       unit: "pi", qty: 35 },
            { cat: "Électricité", name: "Marrettes Wire Nut (paquet 10)",             unit: "u", qty: 1 }
        ]
    },
    {
        id: "sym-smoke",
        scope: "perSymbol",
        kinds: ["smoke", "smoke-detector"],
        items: [
            { cat: "Électricité", name: "Détecteur fumée/CO câblé",   unit: "u", qty: 1 },
            { cat: "Électricité", name: "Fil 14/3 NMD-90 (pi)",        unit: "pi", qty: 20 }
        ]
    },
    {
        id: "sym-fan",
        scope: "perSymbol",
        kinds: ["fan-bath", "vent", "hrv"],
        items: [
            { cat: "Ventilation", name: "Ventilateur SDB 80 CFM silencieux", unit: "u", qty: 1 },
            { cat: "Ventilation", name: "Conduit flex isolé 4″ (pi)",         unit: "pi", qty: 12 },
            { cat: "Ventilation", name: "Capot mural extérieur 4″",            unit: "u", qty: 1 }
        ]
    },
    {
        id: "sym-sink",
        scope: "perSymbol",
        kinds: ["sink", "lavabo", "lavatory"],
        items: [
            { cat: "Plomberie",     name: "Robinet lavabo monocommande",    unit: "u", qty: 1 },
            { cat: "Plomberie",     name: "Valves d'arrêt ¼ tour (paire)",   unit: "u", qty: 1 },
            { cat: "Plomberie",     name: "Flexibles d'alimentation (paire)", unit: "u", qty: 1 },
            { cat: "Plomberie",     name: "Trousse drain P-trap chromé",      unit: "u", qty: 1 },
            { cat: "Salle de bain", name: "Lavabo céramique sur comptoir",    unit: "u", qty: 1 }
        ]
    },
    {
        id: "sym-toilet",
        scope: "perSymbol",
        kinds: ["toilet", "wc"],
        items: [
            { cat: "Plomberie",     name: "Toilette 2 pièces 1,28 GPF",      unit: "u", qty: 1 },
            /* Le beigne pop-up (joint d'étanchéité réutilisable type
             * Fluidmaster Better Than Wax / Korky Universal) remplace
             * la cire traditionnelle : pas de fonte, repositionnable. */
            { cat: "Plomberie",     name: "Beigne pop-up toilette (joint étanche) + boulons", unit: "u", qty: 1 },
            { cat: "Plomberie",     name: "Valve d'arrêt ¼ tour ⅜″",          unit: "u", qty: 1 },
            { cat: "Plomberie",     name: "Flexible d'alimentation 12″",      unit: "u", qty: 1 },
            { cat: "Salle de bain", name: "Siège de toilette à fermeture lente", unit: "u", qty: 1 }
        ]
    },
    {
        id: "sym-tub",
        scope: "perSymbol",
        kinds: ["tub", "bathtub", "bain"],
        items: [
            { cat: "Salle de bain", name: "Bain acrylique 60″",                unit: "u", qty: 1 },
            { cat: "Plomberie",     name: "Robinetterie bain/douche cartouche", unit: "u", qty: 1 },
            { cat: "Plomberie",     name: "Drain bain trousse complète",        unit: "u", qty: 1 },
            // Valves d'arrêt derrière trappe d'accès (eau chaude + froide)
            // — exigence sécurité/prévention dégâts d'eau.
            { cat: "Plomberie",     name: "Valves d'arrêt ½″ (paire, accès bain/douche)", unit: "u", qty: 1 }
            // La tuile murale (80 pi²), cementboard et RedGard sont déjà
            // prévus par le kit perRoom `bath-wall-tile`.
        ]
    },
    {
        id: "sym-shower",
        scope: "perSymbol",
        kinds: ["shower", "douche"],
        items: [
            { cat: "Salle de bain", name: "Base de douche 36x48",                unit: "u", qty: 1 },
            { cat: "Plomberie",     name: "Robinetterie douche cartouche",       unit: "u", qty: 1 },
            { cat: "Plomberie",     name: "Drain de douche linéaire",             unit: "u", qty: 1 },
            // Valves d'arrêt derrière trappe d'accès (sécurité)
            { cat: "Plomberie",     name: "Valves d'arrêt ½″ (paire, accès bain/douche)", unit: "u", qty: 1 },
            // Surplus de tuile spécifique à la douche (parois supplémentaires)
            // en plus des 80 pi² standard du kit `bath-wall-tile`.
            { cat: "Salle de bain", name: "Céramique murale (parois douche)",     unit: "pi²", qty: 40, waste: 1.15 },
            { cat: "Salle de bain", name: "Cementboard ½″ zone humide",          unit: "pi²", qty: 40, waste: 1.10 },
            { cat: "Salle de bain", name: "Porte de douche en verre 36″",         unit: "u", qty: 1 }
        ]
    },
    {
        id: "sym-vanity",
        scope: "perSymbol",
        kinds: ["vanity", "vanite"],
        items: [
            { cat: "Salle de bain", name: "Vanité 36″ avec comptoir quartz",   unit: "u", qty: 1 },
            { cat: "Salle de bain", name: "Miroir 30x36",                       unit: "u", qty: 1 },
            { cat: "Plomberie",     name: "Robinet lavabo monocommande",         unit: "u", qty: 1 },
            { cat: "Quincaillerie", name: "Poignée d'armoire (paquet 2)",        unit: "u", qty: 1 },
            { cat: "Plomberie",     name: "Valves d'arrêt + flexibles (set)",   unit: "u", qty: 1 }
        ]
    },
    {
        id: "sym-kitchen-cabinet",
        scope: "perSymbol",
        kinds: ["cabinet", "armoire"],
        items: [
            { cat: "Cuisine",       name: "Armoire de cuisine module 30″",   unit: "u", qty: 1 },
            { cat: "Quincaillerie", name: "Poignée d'armoire 5″",              unit: "u", qty: 2 },
            { cat: "Quincaillerie", name: "Charnières amorties (paire)",       unit: "u", qty: 1 },
            { cat: "Quincaillerie", name: "Vis montage armoire 2½″ (boîte)",   unit: "boîte", qty: 0.1 }
        ]
    },
    {
        id: "sym-kitchen-sink",
        scope: "perSymbol",
        kinds: ["sink-kitchen", "evier"],
        items: [
            { cat: "Cuisine",   name: "Évier cuisine sous-comptoir inox",   unit: "u", qty: 1 },
            { cat: "Plomberie", name: "Robinet cuisine col de cygne",        unit: "u", qty: 1 },
            { cat: "Plomberie", name: "Broyeur à déchets ½ HP",              unit: "u", qty: 1 },
            { cat: "Plomberie", name: "Valves d'arrêt + flexibles",          unit: "u", qty: 1 },
            { cat: "Plomberie", name: "Trousse drain double évier",          unit: "u", qty: 1 }
        ]
    },
    {
        id: "sym-stove",
        scope: "perSymbol",
        kinds: ["stove", "range", "cuisiniere"],
        items: [
            { cat: "Cuisine",     name: "Cuisinière électrique 30″",         unit: "u", qty: 1 },
            { cat: "Électricité", name: "Prise 240V 40A NEMA 14-50",          unit: "u", qty: 1 },
            { cat: "Électricité", name: "Fil 8/3 NMD-90 (pi)",                unit: "pi", qty: 25 }
        ]
    },
    {
        id: "sym-fridge",
        scope: "perSymbol",
        kinds: ["fridge", "frigo", "refrigerator"],
        items: [
            { cat: "Cuisine",   name: "Réfrigérateur encastrable 36″",  unit: "u", qty: 1 },
            { cat: "Plomberie", name: "Ligne d'eau frigo ¼″ (pi)",       unit: "pi", qty: 15 },
            { cat: "Plomberie", name: "Valve d'arrêt selle ¼″",          unit: "u", qty: 1 }
        ]
    },
    {
        id: "sym-dishwasher",
        scope: "perSymbol",
        kinds: ["dishwasher", "lave-vaisselle"],
        items: [
            { cat: "Cuisine",   name: "Lave-vaisselle 24″",        unit: "u", qty: 1 },
            { cat: "Plomberie", name: "Boucle anti-refoulement", unit: "u", qty: 1 },
            { cat: "Plomberie", name: "Connecteur drain LV 6′",   unit: "u", qty: 1 },
            // Valve d'arrêt dédiée sous l'évier pour le lave-vaisselle
            { cat: "Plomberie", name: "Valve d'arrêt ⅜″ lave-vaisselle",  unit: "u", qty: 1 }
        ]
    },
    {
        id: "sym-washer",
        scope: "perSymbol",
        kinds: ["washer", "laveuse"],
        items: [
            { cat: "Plomberie",   name: "Boîte de robinet laveuse encastrée", unit: "u", qty: 1 },
            { cat: "Plomberie",   name: "Boyaux laveuse renforcés (paire)",    unit: "u", qty: 1 },
            { cat: "Électricité", name: "Prise dédiée 15A",                     unit: "u", qty: 1 }
        ]
    },
    /* ── Escaliers ──
     * Chaque symbole d'escalier compte comme UN escalier complet.
     * Valeurs basées sur un escalier résidentiel typique de 9 pi de
     * hauteur (≈ 10 marches × 36″ de large, contremarches ≈ 10½-11″).
     * Note : ces kits restent comptés même si la cage d'escalier est
     * marquée comme « pièce exclue » (on ne refait pas le plancher/murs
     * mais l'escalier lui-même reste à fournir).
     */
    {
        id: "sym-stair-straight",
        scope: "perSymbol",
        kinds: ["stairStraight"],
        items: [
            { cat: "Charpente",     name: "Limon 2x12x16 SPF (escalier)",          unit: "u", qty: 2 },
            { cat: "Charpente",     name: "Marche pin/chêne 1x10x42″",             unit: "u", qty: 10, waste: 1.05 },
            { cat: "Charpente",     name: "Contremarche pin 1x8x42″",              unit: "u", qty: 10, waste: 1.05 },
            { cat: "Finition",      name: "Nez de marche chêne 42″",               unit: "u", qty: 10, waste: 1.05 },
            { cat: "Finition",      name: "Main courante chêne 12 pi",             unit: "u", qty: 1 },
            { cat: "Finition",      name: "Support de main courante mural",        unit: "u", qty: 3 },
            { cat: "Finition",      name: "Barreau métal noir 36″",                unit: "u", qty: 10 },
            { cat: "Finition",      name: "Poteau de départ 4x4 chêne",            unit: "u", qty: 2 },
            { cat: "Quincaillerie", name: "Vis structurelles GRK 3″ boîte 100",    unit: "boîte", qty: 0.3 },
            { cat: "Quincaillerie", name: "Adhésif construction PL Premium tube",  unit: "u", qty: 2 }
        ]
    },
    {
        id: "sym-stair-open",
        scope: "perSymbol",
        kinds: ["stairStraightOpen"],
        items: [
            /* Escalier flottant : marches épaisses sans contremarches,
             * souvent fixées à un limon central acier ou à des supports
             * cantilever ancrés dans la structure murale. */
            { cat: "Charpente",     name: "Limon central acier 8 pi (escalier flottant)", unit: "u", qty: 1 },
            { cat: "Finition",      name: "Marche pleine chêne 2″x11″x42″",         unit: "u", qty: 10, waste: 1.05 },
            { cat: "Finition",      name: "Support cantilever acier (paire)",       unit: "u", qty: 10 },
            { cat: "Finition",      name: "Main courante chêne 12 pi",              unit: "u", qty: 1 },
            { cat: "Finition",      name: "Barreau câble inox + tendeur",           unit: "u", qty: 10 },
            { cat: "Finition",      name: "Poteau acier noir poli 42″",             unit: "u", qty: 2 },
            { cat: "Quincaillerie", name: "Boulons d'ancrage structurels ½″x6″",    unit: "u", qty: 20 },
            { cat: "Quincaillerie", name: "Adhésif construction PL Premium tube",   unit: "u", qty: 2 }
        ]
    },
    {
        id: "sym-stair-landing",
        scope: "perSymbol",
        kinds: ["stairLanding"],
        items: [
            /* Escalier en L avec palier : double volée, donc plus de limons,
             * et un palier en contreplaqué 4x4 pi sur charpente. */
            { cat: "Charpente",     name: "Limon 2x12x16 SPF (escalier)",          unit: "u", qty: 4 },
            { cat: "Charpente",     name: "Marche pin/chêne 1x10x42″",             unit: "u", qty: 10, waste: 1.05 },
            { cat: "Charpente",     name: "Contremarche pin 1x8x42″",              unit: "u", qty: 10, waste: 1.05 },
            { cat: "Charpente",     name: "Solives palier 2x10x8 SPF",             unit: "u", qty: 4 },
            { cat: "Charpente",     name: "Contreplaqué ¾″ palier (feuille 4x8)",  unit: "feuille", qty: 1 },
            { cat: "Finition",      name: "Nez de marche chêne 42″",               unit: "u", qty: 10, waste: 1.05 },
            { cat: "Finition",      name: "Main courante chêne 12 pi",             unit: "u", qty: 2 },
            { cat: "Finition",      name: "Support de main courante mural",        unit: "u", qty: 5 },
            { cat: "Finition",      name: "Barreau métal noir 36″",                unit: "u", qty: 14 },
            { cat: "Finition",      name: "Poteau de départ 4x4 chêne",            unit: "u", qty: 3 },
            { cat: "Quincaillerie", name: "Vis structurelles GRK 3″ boîte 100",    unit: "boîte", qty: 0.5 },
            { cat: "Quincaillerie", name: "Étriers Simpson LUS28 (paire)",         unit: "u", qty: 6 },
            { cat: "Quincaillerie", name: "Adhésif construction PL Premium tube",  unit: "u", qty: 3 }
        ]
    },
    {
        id: "sym-stair-spiral",
        scope: "perSymbol",
        kinds: ["stairSpiral"],
        items: [
            /* Colimaçon : généralement livré comme kit préfabriqué acier
             * + marches bois. On compte 1 kit + finitions. */
            { cat: "Charpente",     name: "Kit escalier colimaçon préfabriqué 60″ (acier)", unit: "u", qty: 1 },
            { cat: "Finition",      name: "Marche bois pour colimaçon (paquet 10)",         unit: "u", qty: 1 },
            { cat: "Finition",      name: "Main courante intégrée (incluse au kit)",        unit: "u", qty: 1 },
            { cat: "Quincaillerie", name: "Boulons d'ancrage structurels ½″x6″",            unit: "u", qty: 12 },
            { cat: "Quincaillerie", name: "Adhésif construction PL Premium tube",            unit: "u", qty: 1 }
        ]
    },
    /* Réservoir d'eau chaude (60 gal électrique standard QC) — un kit
       par chauffe-eau placé dans le plan, incluant raccordement plomberie
       et électrique. Compté même si la pièce est exclue. */
    {
        id: "sym-water-heater",
        scope: "perSymbol",
        kinds: ["water-heater", "waterHeater", "water_heater"],
        items: [
            { cat: "Plomberie",   name: "Chauffe-eau électrique 60 gal (240V)",      unit: "u",  qty: 1 },
            { cat: "Plomberie",   name: "Bac de retenue chauffe-eau + drain",         unit: "u",  qty: 1 },
            { cat: "Plomberie",   name: "Soupape T&P + tuyau décharge ¾″",            unit: "u",  qty: 1 },
            { cat: "Plomberie",   name: "Valves d'arrêt ¾″ (paire)",                   unit: "u",  qty: 1 },
            { cat: "Plomberie",   name: "Connecteurs flexibles ¾″ (paire)",            unit: "u",  qty: 1 },
            { cat: "Plomberie",   name: "Tuyau cuivre type L ¾″ (pi)",                 unit: "pi", qty: 8 },
            { cat: "Électricité", name: "Disjoncteur 30A 240V double pôle",            unit: "u",  qty: 1 },
            { cat: "Électricité", name: "Fil 10/2 NMD-90 (pi)",                         unit: "pi", qty: 30 },
            { cat: "Électricité", name: "Boîte de jonction métal 4×4",                  unit: "u",  qty: 1 },
            { cat: "Quincaillerie", name: "Sangles sismiques pour chauffe-eau (paire)", unit: "u",  qty: 1 }
        ]
    },
    /* Alimentation eau (sortie murale) — 1 stub-out par pictogramme. */
    {
        id: "sym-water-supply",
        scope: "perSymbol",
        kinds: ["water-supply"],
        items: [
            { cat: "Plomberie", name: "Sortie murale PEX ½″ (stub-out)",   unit: "u",  qty: 1 },
            { cat: "Plomberie", name: "Tuyau PEX ½″ (pi)",                  unit: "pi", qty: 12 },
            { cat: "Plomberie", name: "Raccord PEX crimp ½″ (paquet 10)",   unit: "u",  qty: 1 }
        ]
    },
    /* Drain de douche / drain de plancher — base + raccord ABS. */
    {
        id: "sym-shower-drain",
        scope: "perSymbol",
        kinds: ["shower-drain", "floor-drain"],
        items: [
            { cat: "Plomberie", name: "Drain de douche ABS 2″ avec grille",  unit: "u",  qty: 1 },
            { cat: "Plomberie", name: "Tuyau ABS 2″ (pi)",                    unit: "pi", qty: 10 },
            { cat: "Plomberie", name: "Coudes/raccords ABS 2″ (lot)",         unit: "u",  qty: 1 },
            { cat: "Plomberie", name: "Colle ABS + apprêt (paire)",            unit: "u",  qty: 1 }
        ]
    },
    /* Robinet de douche (mitigeur encastré). */
    {
        id: "sym-shower-valve",
        scope: "perSymbol",
        kinds: ["shower-valve"],
        items: [
            { cat: "Plomberie", name: "Mitigeur encastré douche (rough-in)",  unit: "u", qty: 1 },
            { cat: "Plomberie", name: "Garniture douche (poignée + plaque)",  unit: "u", qty: 1 },
            { cat: "Plomberie", name: "Pomme de douche + bras",                unit: "u", qty: 1 }
        ]
    },
    /* Vanne de gaz murale. */
    {
        id: "sym-gas-valve",
        scope: "perSymbol",
        kinds: ["gas-valve"],
        items: [
            { cat: "Plomberie", name: "Vanne de gaz ½″ certifiée CSA",         unit: "u",  qty: 1 },
            { cat: "Plomberie", name: "Tuyau gaz noir ½″ (pi)",                 unit: "pi", qty: 12 },
            { cat: "Plomberie", name: "Raccords gaz + pâte d'étanchéité (lot)", unit: "u",  qty: 1 }
        ]
    },
    /* Renvoi laveuse (boîte murale). */
    {
        id: "sym-washer-box",
        scope: "perSymbol",
        kinds: ["washer-box"],
        items: [
            { cat: "Plomberie", name: "Boîte laveuse encastrée chaud/froid + drain", unit: "u",  qty: 1 },
            { cat: "Plomberie", name: "Tuyau PEX ½″ (pi)",                            unit: "pi", qty: 16 },
            { cat: "Plomberie", name: "Tuyau ABS 2″ (pi)",                            unit: "pi", qty: 6 }
        ]
    },
    /* Sortie de sécheuse. */
    {
        id: "sym-dryer-vent",
        scope: "perSymbol",
        kinds: ["dryer-vent"],
        items: [
            { cat: "Ventilation", name: "Capot mural sécheuse 4″ avec clapet", unit: "u",  qty: 1 },
            { cat: "Ventilation", name: "Conduit rigide aluminium 4″ (pi)",     unit: "pi", qty: 10 },
            { cat: "Ventilation", name: "Colliers serrage 4″ (lot 4)",          unit: "u",  qty: 1 }
        ]
    },
    /* Applique murale (sconce). */
    {
        id: "sym-light-wall",
        scope: "perSymbol",
        kinds: ["light-wall"],
        items: [
            { cat: "Électricité", name: "Applique murale décorative",            unit: "u",  qty: 1 },
            { cat: "Électricité", name: "Boîte octogonale 4″ encastrée",          unit: "u",  qty: 1 },
            { cat: "Électricité", name: "Fil 14/2 NMD-90 (pi)",                    unit: "pi", qty: 18 }
        ]
    }
];
