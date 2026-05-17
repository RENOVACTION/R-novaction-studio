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

/* Pièces "humides" — utilisé pour aiguiller cementboard, peinture
   lavable, etc. */
const WET_KINDS = new Set(["bathroom", "powder", "laundry"]);
const HEATED_KINDS = new Set(["bathroom", "powder", "kitchen", "bedroom", "living", "dining", "office", "hallway", "entry", "laundry"]);
const FINISHED_KINDS = new Set(["bathroom", "powder", "bedroom", "living", "dining", "office", "hallway", "entry", "kitchen", "laundry", "basement"]);

export const BOM_KITS = [
    /* ─── PLANCHER ─────────────────────────────────────────────── */
    {
        id: "floor-laminate",
        scope: "perRoom",
        when: (room) => FINISHED_KINDS.has(room.kindId) && !WET_KINDS.has(room.kindId) && room.kindId !== "kitchen",
        items: [
            { cat: "Plancher", name: "Plancher flottant 12 mm", unit: "pi²",  qtyFrom: "floorSf", waste: 1.10 },
            { cat: "Plancher", name: "Sous-couche mousse 2 mm",  unit: "pi²",  qtyFrom: "floorSf", waste: 1.05 },
            { cat: "Plancher", name: "Quart-de-rond MDF",        unit: "pi",   qtyFrom: "baseboardFt", waste: 1.10 },
            { cat: "Plancher", name: "Seuil de transition",       unit: "u",    qtyFrom: "doorCount",  ratio: 1 }
        ]
    },
    {
        id: "floor-tile-wet",
        scope: "perRoom",
        when: (room) => WET_KINDS.has(room.kindId) || room.kindId === "kitchen" || room.kindId === "entry",
        items: [
            { cat: "Plancher", name: "Céramique sol 12x24",         unit: "pi²", qtyFrom: "floorSf", waste: 1.15 },
            { cat: "Plancher", name: "Mortier polymère (sac 25 kg)",unit: "sac", qtyFrom: "floorSf", ratio: 1 / 90 },
            { cat: "Plancher", name: "Coulis sablé (sac 10 lb)",     unit: "sac", qtyFrom: "floorSf", ratio: 1 / 120 },
            { cat: "Plancher", name: "Membrane découplage Ditra",    unit: "pi²", qtyFrom: "floorSf", waste: 1.05 },
            { cat: "Plancher", name: "Vis cementboard 1¼″",          unit: "boîte", qtyFrom: "floorSf", ratio: 1 / 200 }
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
            { cat: "Murs & Gypse", name: "Coins métalliques",         unit: "u", qtyFrom: "perimeterFt", ratio: 1 / 8 }
        ]
    },
    {
        id: "drywall-wet",
        scope: "perRoom",
        when: (room) => WET_KINDS.has(room.kindId),
        items: [
            { cat: "Murs & Gypse", name: "Gypse hydrofuge vert ½″ (4x8)", unit: "pi²", qtyFrom: "wallSfTotal", waste: 1.12 },
            { cat: "Murs & Gypse", name: "Cementboard ½″ zone humide",     unit: "pi²", qtyFrom: "wallSfTotal", ratio: 0.4, waste: 1.10 },
            { cat: "Murs & Gypse", name: "Vis à gypse 1¼″",                unit: "boîte", qtyFrom: "wallSfTotal", ratio: 1 / 320 },
            { cat: "Murs & Gypse", name: "Membrane RedGard (3,8 L)",        unit: "u", qtyFrom: "wallSfTotal", ratio: 1 / 75 }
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
            { cat: "Plafond", name: "Gypse plafond ⅝″ (4x8)", unit: "pi²", qtyFrom: "ceilingSf", waste: 1.12 },
            { cat: "Plafond", name: "Vis à gypse 1⅝″",         unit: "boîte", qtyFrom: "ceilingSf", ratio: 1 / 320 },
            { cat: "Plafond", name: "Strapping 1x3 (8′)",       unit: "pi", qtyFrom: "ceilingSf", ratio: 1 / 1.33 }
        ]
    },

    /* ─── ISOLATION ────────────────────────────────────────────── */
    {
        id: "insulation-exterior-r20",
        scope: "perRoom",
        when: (room) => HEATED_KINDS.has(room.kindId) && room.kindId !== "basement",
        items: [
            { cat: "Isolation",   name: "Laine R-20 (2x6) — sac",       unit: "pi²", qtyFrom: "wallSfExterior", waste: 1.08 },
            { cat: "Pare-vapeur", name: "Polythène 6 mil (10x100)",       unit: "pi²", qtyFrom: "wallSfExterior", waste: 1.10 },
            { cat: "Pare-vapeur", name: "Acoustical sealant Tremco (300mL)", unit: "tube", qtyFrom: "exteriorWallFt", ratio: 1 / 12 },
            { cat: "Pare-vapeur", name: "Ruban Tuck (sceau pare-vapeur)",   unit: "rouleau", qtyFrom: "wallSfExterior", ratio: 1 / 400 }
        ]
    },
    {
        id: "insulation-basement-r20-foam",
        scope: "perRoom",
        when: (room) => room.kindId === "basement",
        items: [
            { cat: "Isolation",   name: "Foam rigide XPS 1″ contre béton (4x8)", unit: "pi²", qtyFrom: "wallSfExterior", waste: 1.05 },
            { cat: "Isolation",   name: "Laine R-20 (2x6) — sac",                  unit: "pi²", qtyFrom: "wallSfExterior", waste: 1.08 },
            { cat: "Pare-vapeur", name: "Polythène 6 mil (10x100)",                 unit: "pi²", qtyFrom: "wallSfExterior", waste: 1.10 },
            { cat: "Pare-vapeur", name: "Ruban Tuck",                              unit: "rouleau", qtyFrom: "wallSfExterior", ratio: 1 / 400 }
        ]
    },
    {
        id: "insulation-interior-r12-sound",
        scope: "perRoom",
        when: (room) => WET_KINDS.has(room.kindId) || room.kindId === "bedroom" || room.kindId === "office",
        items: [
            { cat: "Isolation", name: "Laine R-12 acoustique (2x4)", unit: "pi²", qtyFrom: "wallSfInterior", waste: 1.08 }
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
            { cat: "Plinthes & Moulures", name: "Plinthe MDF 4″ apprêtée",  unit: "pi",  qtyFrom: "baseboardFt", waste: 1.10 },
            { cat: "Plinthes & Moulures", name: "Cadrage porte 2¼″ apprêté", unit: "pi",  qtyFrom: "doorCount",   ratio: 17 },
            { cat: "Plinthes & Moulures", name: "Cadrage fenêtre 2¼″",       unit: "pi",  qtyFrom: "windowCount", ratio: 14 },
            { cat: "Plinthes & Moulures", name: "Clous finition 18 ga (boîte)", unit: "boîte", qtyFrom: "baseboardFt", ratio: 1 / 250 },
            { cat: "Plinthes & Moulures", name: "Calfeutrant peinturable (300mL)", unit: "tube", qtyFrom: "baseboardFt", ratio: 1 / 40 }
        ]
    },

    /* ─── PORTES (par ouverture) ───────────────────────────────── */
    {
        id: "doors-interior",
        scope: "perOpening",
        target: "door",
        items: [
            { cat: "Portes", name: "Porte intérieure 32″ prémontée",   unit: "u", qty: 1 },
            { cat: "Portes", name: "Poignée passage chromée",           unit: "u", qty: 1 },
            { cat: "Portes", name: "Charnières 3″ (paquet 3)",           unit: "u", qty: 1 },
            { cat: "Portes", name: "Butoir de porte",                    unit: "u", qty: 1 },
            { cat: "Portes", name: "Cale + mousse à isoler (canette)",  unit: "u", qty: 1 }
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
    {
        id: "sym-light-ceiling",
        scope: "perSymbol",
        kinds: ["light", "light-ceiling", "light-pot"],
        items: [
            { cat: "Électricité", name: "Boîte octogonale plafond",        unit: "u", qty: 1 },
            { cat: "Électricité", name: "Luminaire DEL plafonnier",         unit: "u", qty: 1 },
            { cat: "Électricité", name: "Fil 14/2 NMD-90 (pi)",              unit: "pi", qty: 12 }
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
            { cat: "Plomberie",     name: "Cire d'étanchéité + boulons",      unit: "u", qty: 1 },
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
            { cat: "Salle de bain", name: "Cementboard murs douche (pi²)",     unit: "pi²", qty: 60 },
            { cat: "Salle de bain", name: "Céramique murale (pi²)",             unit: "pi²", qty: 80 },
            { cat: "Salle de bain", name: "Membrane RedGard 3,8 L",             unit: "u", qty: 1 }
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
            { cat: "Salle de bain", name: "Cementboard murs douche (pi²)",       unit: "pi²", qty: 90 },
            { cat: "Salle de bain", name: "Céramique murale (pi²)",               unit: "pi²", qty: 120 },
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
            { cat: "Plomberie", name: "Connecteur drain LV 6′",   unit: "u", qty: 1 }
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
    }
];
