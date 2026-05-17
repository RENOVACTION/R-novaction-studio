const ALL_ELEMENT_LABELS = [
    "Armoires",
    "Comptoirs",
    "Dosseret",
    "Évier",
    "Robinetterie",
    "Éclairage",
    "Plancher",
    "Tuiles murales",
    "Meuble lavabo",
    "Lavabo",
    "Comptoir lavabo",
    "Miroir",
    "Pharmacie",
    "Douche",
    "Bain",
    "Toilettes"
];

const ROOM_ELEMENT_LABELS = {
    kitchen: ["Armoires", "Comptoirs", "Dosseret", "Évier", "Robinetterie", "Éclairage", "Plancher"],
    bathroom: ["Meuble lavabo", "Lavabo", "Comptoir lavabo", "Miroir", "Pharmacie", "Douche", "Bain", "Toilettes", "Robinetterie", "Éclairage", "Tuiles murales", "Plancher"]
};

const ROOM_CONTRADICTION_LABELS = {
    kitchen: ["Meuble lavabo", "Lavabo", "Comptoir lavabo", "Douche", "Bain", "Toilettes"],
    bathroom: ["Armoires", "Comptoirs", "Dosseret", "Évier"]
};

const COST_SENSITIVE_LABELS = ["Armoires", "Comptoirs", "Comptoir lavabo", "Dosseret", "Plancher", "Tuiles murales", "Évier", "Lavabo", "Robinetterie", "Éclairage", "Meuble lavabo"];

const MATERIAL_EVIDENCE_KEYWORDS = {
    Armoires: ["melamine", "mélamine", "mdf", "laque", "laqué", "polyester", "thermoplastique", "bois", "placage", "shaker", "mat", "brillant", "blanc", "gris", "greige", "noyer", "chene", "chêne", "armoires hautes", "armoires basses"],
    Comptoirs: ["stratif", "lamine", "laminate", "quartz", "granit", "granite", "marbre", "dekton", "bois", "inox"],
    "Comptoir lavabo": ["stratif", "lamine", "laminate", "quartz", "granit", "granite", "marbre", "dekton", "bois", "porcelaine"],
    Dosseret: ["tuile", "ceramique", "céramique", "pierre", "quartz", "metro", "métro", "hex", "hexagon", "mosai", "mosaï", "grand format"],
    "Tuiles murales": ["tuile", "ceramique", "céramique", "porcelaine", "pierre", "metro", "métro", "hex", "hexagon", "mosai", "mosaï", "grand format", "12x24", "24x24", "mur", "douche", "wet wall"],
    Plancher: ["tuile", "ceramique", "céramique", "vinyle", "bois", "porcelaine", "beton", "béton", "24x24", "12x24", "hex", "grand format"],
    "Évier": ["inox", "stainless", "acier", "blanc", "composite", "simple", "double", "sous plan", "encastre"],
    Lavabo: ["porcelaine", "ceramique", "céramique", "blanc", "simple", "double", "vasque", "encastre", "sous plan"],
    "Meuble lavabo": ["melamine", "mélamine", "mdf", "bois", "noyer", "chene", "chêne", "laque", "laqué", "flottant", "vanite", "vanité", "2 tiroirs", "tiroirs", "portes"],
    Miroir: ["miroir", "oval", "ovale", "rond", "rectangulaire", "arche", "halo", "led", "del", "retro eclaire", "rétro éclairé", "cadre noir", "frameless"],
    Pharmacie: ["pharmacie", "medicine cabinet", "mirror cabinet", "armoire miroir", "colonne", "linen tower", "rangement", "cabinet", "bois", "led", "del"],
    Robinetterie: ["inox", "chrome", "laiton", "noir", "brosse", "brossé", "mat", "brillant", "moderne", "col de cygne"],
    "Éclairage": ["encastre", "encastré", "spot", "plafonnier", "suspension", "rail", "del", "led", "1", "2", "3", "4", "5", "6"]
};

const ELEMENT_ALIASES = {
    Armoires: ["armoires", "cabinets", "cabinetry", "caissons", "armoire"],
    Comptoirs: ["comptoirs", "comptoir", "countertop", "countertops", "plan de travail"],
    Dosseret: ["dosseret", "dosserets", "backsplash", "credence", "wall tile", "tuiles murales cuisine"],
    "Évier": ["evier", "eviers", "sink", "kitchen sink", "bac evier"],
    Robinetterie: ["robinetterie", "faucet", "faucets", "robinet", "robinets", "fixtures", "mitigeur"],
    "Éclairage": ["eclairage", "lighting", "luminaire", "luminaires", "encastres", "encastrés"],
    Plancher: ["plancher", "floor", "flooring", "sol", "revetement de sol", "tuiles de sol"],
    "Tuiles murales": ["tuile murale", "tuiles murales", "wall tile", "wall tiles", "ceramique murale", "carrelage mural", "revetement mural", "surround tuile", "tuile douche", "shower wall tile"],
    "Meuble lavabo": ["meuble lavabo", "vanity", "vanite", "vanité", "bath vanity"],
    Lavabo: ["lavabo", "bath sink", "vanity sink", "vasque"],
    "Comptoir lavabo": ["comptoir lavabo", "vanity top", "vanity countertop", "dessus vanite"],
    Miroir: ["miroir", "mirror", "led mirror", "mirror halo", "miroir led", "miroir del", "backlit mirror", "mirrored panel"],
    Pharmacie: ["pharmacie", "medicine cabinet", "mirror cabinet", "armoire miroir", "cabinet miroir", "linen tower", "storage tower", "tall cabinet", "side cabinet", "colonne", "colonne rangement", "colonne lingerie"],
    Douche: ["douche", "shower"],
    Bain: ["bain", "baignoire", "bathtub", "tub"],
    Toilettes: ["toilettes", "toilette", "toilet", "wc"]
};

const COMPARISON_STOPWORDS = new Set([
    "a", "au", "aux", "avec", "blanc", "blanche", "blanches", "de", "des", "du", "en", "et", "gris", "la", "le", "les",
    "mat", "mate", "moderne", "pour", "sur", "ton", "type", "une", "un", "visible", "visibles"
]);

const COMPARISON_SIGNATURE_GROUPS = {
    colors: ["blanc", "blanche", "blanches", "beige", "gris", "grege", "greige", "noir", "noire", "vert", "verte", "bleu", "bleue", "bois", "chene", "noyer"],
    materials: ["ceramique", "céramique", "porcelaine", "quartz", "granit", "granite", "stratifie", "stratifié", "lamine", "laminé", "melamine", "mélamine", "inox", "chrome", "nickel"],
    patterns: ["metro", "métro", "hex", "hexagone", "hexagonal", "mosaic", "mosaique", "mosaïque", "24x24", "12x24", "grand", "format", "carré", "carre", "chevron", "herringbone"],
    finishes: ["mat", "mate", "brillant", "lustre", "lisse", "brosse", "brossé", "texturé", "texture", "poli"]
};

function normalizeText(value) {
    return String(value || "")
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, " ")
        .trim();
}

function getRoomElementLabels(roomKind) {
    return ROOM_ELEMENT_LABELS[roomKind] || ROOM_ELEMENT_LABELS.kitchen;
}

function normalizeRoomType(value, fallbackRoomKind = "kitchen") {
    const normalizedValue = normalizeText(value);

    if (!normalizedValue) {
        return fallbackRoomKind;
    }

    if (normalizedValue.includes("bathroom") || normalizedValue.includes("salle de bain") || normalizedValue === "sdb") {
        return "bathroom";
    }

    if (normalizedValue.includes("kitchenette") || normalizedValue.includes("cuisinette")) {
        return "kitchenette";
    }

    if (normalizedValue.includes("kitchen") || normalizedValue.includes("cuisine")) {
        return "kitchen";
    }

    if (normalizedValue.includes("other") || normalizedValue.includes("autre")) {
        return "other";
    }

    return fallbackRoomKind;
}

function normalizeConfidence(value) {
    const normalizedValue = normalizeText(value);

    if (["high", "fort", "eleve", "élevé"].includes(normalizedValue)) {
        return "high";
    }

    if (["low", "faible"].includes(normalizedValue)) {
        return "low";
    }

    return "medium";
}

function findCanonicalElementLabel(value) {
    const normalizedValue = normalizeText(value);

    if (!normalizedValue) {
        return "";
    }

    const exactMatch = ALL_ELEMENT_LABELS.find((label) => normalizeText(label) === normalizedValue);

    if (exactMatch) {
        return exactMatch;
    }

    return ALL_ELEMENT_LABELS.find((label) => (ELEMENT_ALIASES[label] || []).some((alias) => normalizeText(alias) === normalizedValue)) || "";
}

function buildBaseVisionInstructions({ roomKind = "kitchen", note = "" } = {}) {
    const roomFocus = roomKind === "bathroom"
        ? [
            "Bathroom priority: identify only visible bathroom fixtures and fixed finishes.",
            "Explicitly check the vanity zone, mirror, medicine cabinet or side storage tower, shower or bath walls, wall tile, floor tile, faucets, and fixed lighting before concluding an element is absent.",
            "If a mirror has integrated LED or halo lighting, report both Miroir and Éclairage when the visual evidence supports both.",
            "Treat vanity-adjacent tall cabinets, mirrored medicine cabinets, and fixed storage towers as Pharmacie when visible.",
            "Do not invent hidden fixtures. Ignore decor, accessories, towels, countertop clutter, and movable furniture."
        ]
        : [
            "Kitchen priority: if the visible built program is a kitchen or kitchenette, classify it as cuisine or cuisinette even if the room may have been a former bathroom.",
            "Use kitchen vocabulary only for kitchen fixtures: Armoires, Comptoirs, Dosseret, Évier, Robinetterie, Éclairage, Plancher.",
            "Do not relabel kitchen cabinets as vanity or meuble lavabo. Do not relabel a kitchen sink as lavabo.",
            "Exclude appliances, electronics, decorations, accessories, dishes, and styling props.",
            "Movable furniture may be included only when it materially helps 3D spatial placement, such as a visible table or dining chairs."
        ];

    return [
        "You are a senior renovation material analyst.",
        "Return a strict JSON object only. No markdown. No prose outside JSON.",
        "Base every statement on visible evidence in the image. Never infer hidden fixtures.",
        ...roomFocus,
        note ? `User note to honor when compatible with the visible image: ${note}` : ""
    ].filter(Boolean).join(" ");
}

function buildStructuredPhotoAnalysisPrompt(payload) {
    const requestedRoomLabels = getRoomElementLabels(payload.roomKind).join(", ");

    return [
        buildBaseVisionInstructions(payload),
        "Analyze the image for renovation planning.",
        "Return this JSON shape exactly:",
        JSON.stringify({
            roomType: "kitchen|kitchenette|bathroom|other",
            roomTypeConfidence: "high|medium|low",
            summary: "short french sentence",
            cameraViewpoint: "short french sentence",
            visibleProgram: "short french sentence",
            spatialLayout: {
                placements: {
                    Armoires: {
                        wallRelation: "facing-entry|left-of-entry|right-of-entry|entry-wall|back-wall|center|unknown",
                        alignment: "left|center|right|unknown",
                        runLengthFeet: 5,
                        widthFeet: 5,
                        depthFeet: 2,
                        zone: "wall",
                        cabinetModules: [
                            {
                                type: "base|upper|tall|corner|open-shelf",
                                widthFeet: 2.5,
                                heightFeet: 3,
                                depthFeet: 2,
                                order: 1,
                                note: "module bas pres du coin gauche"
                            }
                        ]
                    },
                    Comptoirs: {
                        wallRelation: "facing-entry|left-of-entry|right-of-entry|entry-wall|back-wall|center|unknown",
                        alignment: "left|center|right|unknown",
                        runLengthFeet: 5,
                        widthFeet: 5,
                        depthFeet: 2,
                        zone: "wall"
                    },
                    Table: {
                        wallRelation: "center|left-of-entry|right-of-entry|facing-entry|back-wall|unknown",
                        alignment: "center|left|right|unknown",
                        widthFeet: 4,
                        depthFeet: 2.5,
                        zone: "free"
                    },
                    Chaises: {
                        count: 4,
                        wallRelation: "around-table|center|unknown",
                        zone: "free"
                    }
                }
            },
            excludedObjects: ["electromenagers", "table", "decorations"],
            absentElements: ["Douche", "Bain"],
            editableZones: ["Armoires", "Comptoirs"],
            elements: {
                Armoires: { present: true, description: "armoires blanches en melamine", confidence: "high" }
            }
        }),
        `Use these exact element labels when relevant: ${requestedRoomLabels}.`,
        `You may also populate cross-room labels from this global set when clearly visible: ${ALL_ELEMENT_LABELS.join(", ")}.`,
        "For kitchens, summary or visibleProgram must state where the main cabinet/counter run sits relative to the entry or door when that relationship is visible: for example mur face a la porte, mur du fond, mur de droite depuis l'entree, mur de gauche depuis l'entree.",
        "cameraViewpoint must describe the camera relation to the kitchen layout in French, for example vue depuis l'entree vers le mur des armoires or vue oblique sur le mur du comptoir.",
        "If a door or clear entry is visible, identify whether the fixed kitchen run is on the wall facing the door, on the left wall from the entry, or on the right wall from the entry.",
        "Populate spatialLayout.placements for visible fixed runs and furniture when you can estimate their relative wall, alignment, and approximate size from the image.",
        "For Armoires, when distinct cabinet bodies are visible, populate cabinetModules in left-to-right order as seen on the target wall. Distinguish base, upper, tall, corner, and open-shelf modules when inferable.",
        "For cabinetModules, use approximate planning dimensions in feet. If the exact size is unclear, provide only the fields you can support visually and keep a short French note.",
        "Use Armoires, Comptoirs, Table, Chaises, Meuble lavabo, Miroir, Pharmacie, Toilettes, Bain, Douche, Lavabo, Robinetterie, Tuiles murales, and Éclairage keys when those elements are visible and placeable.",
        "Bathroom detection rules: do not omit Tuiles murales when tiled vertical surfaces are visible behind the vanity, inside the shower, around the bath, or on a feature wall.",
        "Bathroom detection rules: do not omit Miroir when a reflective mirror plane is visible above or near the vanity.",
        "Bathroom detection rules: if a mirrored cabinet, medicine cabinet, side tower, linen tower, or fixed tall storage cabinet is visible near the vanity, classify it as Pharmacie with a French description.",
        "Bathroom detection rules for Douche vs Bain: use Douche ONLY for a standalone shower stall (walk-in, Italian, acrylic base, ceramic base, neo-angle, separate glass enclosure without a bathtub). If the fixture is a bathtub with a shower head, hand shower, or shower rod above it, classify it as Bain only and describe it as bain-douche or baignoire avec pommeau. Do NOT report both Douche and Bain when the shower component is part of the bathtub setup.",
        "runLengthFeet, widthFeet, and depthFeet must be approximate planning values in feet when visually inferable. If not inferable, omit them instead of inventing precise numbers.",
        "For each populated element, description must be in French and mention visible material, color, finish, style, count, or format when identifiable.",
        "For Comptoirs or Comptoir lavabo, do not default a white smooth counter to stratifie. Use quartz or surface minerale when the surface reads as a slab with subtle mineral veining, a straight or eased edge, a thicker profile, a waterfall return, or a sous plan sink. Use stratifie only when a postformed rounded edge, integrated backsplash, printed sheet pattern, laminate seam, or ABS edging is visible.",
        "If a bathroom fixture is absent in a kitchen conversion, include it in absentElements instead of inventing it in elements."
    ].join(" ");
}

function normalizeSpatialRelation(value) {
    const normalizedValue = normalizeText(value);

    if (!normalizedValue) {
        return "unknown";
    }

    if (/(face|facing|opposite|oppose|opposé|mur du fond|back)/.test(normalizedValue)) {
        return "facing-entry";
    }

    if (/(gauche|left)/.test(normalizedValue)) {
        return "left-of-entry";
    }

    if (/(droite|right)/.test(normalizedValue)) {
        return "right-of-entry";
    }

    if (/(entree|entry|door|porte|avant|front)/.test(normalizedValue)) {
        return "entry-wall";
    }

    if (/(centre|center|milieu)/.test(normalizedValue)) {
        return "center";
    }

    if (/(around table|autour de la table)/.test(normalizedValue)) {
        return "around-table";
    }

    return "unknown";
}

function normalizeSpatialAlignment(value) {
    const normalizedValue = normalizeText(value);

    if (!normalizedValue) {
        return "unknown";
    }

    if (/(left|gauche)/.test(normalizedValue)) {
        return "left";
    }

    if (/(right|droite)/.test(normalizedValue)) {
        return "right";
    }

    if (/(center|centre|milieu)/.test(normalizedValue)) {
        return "center";
    }

    return "unknown";
}

function normalizeOptionalFeetValue(value) {
    const parsedValue = Number(value);
    return Number.isFinite(parsedValue) && parsedValue > 0 ? parsedValue : null;
}

function normalizePositiveInteger(value) {
    const parsedValue = Number(value);
    return Number.isInteger(parsedValue) && parsedValue > 0 ? parsedValue : null;
}

function normalizeCabinetModuleType(value) {
    const normalizedValue = normalizeText(value);

    if (!normalizedValue) {
        return "";
    }

    if (/(upper|wall|haut|mur)/.test(normalizedValue)) {
        return "upper";
    }

    if (/(base|lower|bas)/.test(normalizedValue)) {
        return "base";
    }

    if (/(tall|pantry|colonne|garde manger)/.test(normalizedValue)) {
        return "tall";
    }

    if (/(corner|coin)/.test(normalizedValue)) {
        return "corner";
    }

    if (/(open|shelf|etagere|étagère)/.test(normalizedValue)) {
        return "open-shelf";
    }

    return "";
}

function normalizeCabinetModules(value) {
    if (!Array.isArray(value)) {
        return [];
    }

    return value
        .map((entry, index) => {
            if (!entry || typeof entry !== "object") {
                return null;
            }

            const type = normalizeCabinetModuleType(entry.type || entry.kind || entry.category);
            const widthFeet = normalizeOptionalFeetValue(entry.widthFeet || entry.width || entry.linearFeet);
            const heightFeet = normalizeOptionalFeetValue(entry.heightFeet || entry.height);
            const depthFeet = normalizeOptionalFeetValue(entry.depthFeet || entry.depth);
            const order = normalizePositiveInteger(entry.order) || (index + 1);
            const note = String(entry.note || entry.notes || entry.description || "").trim();

            if (!type && !widthFeet && !heightFeet && !depthFeet && !note) {
                return null;
            }

            return {
                type,
                widthFeet,
                heightFeet,
                depthFeet,
                order,
                note
            };
        })
        .filter(Boolean)
        .sort((entryA, entryB) => entryA.order - entryB.order);
}

function normalizeSpatialPlacements(value) {
    if (!value || typeof value !== "object" || Array.isArray(value)) {
        return {};
    }

    return Object.entries(value).reduce((accumulator, [key, placement]) => {
        if (!placement || typeof placement !== "object") {
            return accumulator;
        }

        const label = findCanonicalElementLabel(key) || String(key || "").trim();

        if (!label) {
            return accumulator;
        }

        accumulator[label] = {
            wallRelation: normalizeSpatialRelation(placement.wallRelation || placement.position || placement.side || ""),
            alignment: normalizeSpatialAlignment(placement.alignment || placement.anchor || ""),
            zone: String(placement.zone || "").trim() || "",
            runLengthFeet: normalizeOptionalFeetValue(placement.runLengthFeet || placement.linearFeet || placement.lengthFeet),
            widthFeet: normalizeOptionalFeetValue(placement.widthFeet),
            depthFeet: normalizeOptionalFeetValue(placement.depthFeet),
            heightFeet: normalizeOptionalFeetValue(placement.heightFeet),
            count: normalizePositiveInteger(placement.count),
            cabinetModules: normalizeCabinetModules(placement.cabinetModules),
            note: String(placement.note || placement.notes || "").trim()
        };
        return accumulator;
    }, {});
}

function buildStructuredMaterialBoardPrompt(payload) {
    const requestedRoomLabels = getRoomElementLabels(payload.roomKind).join(", ");

    return [
        buildBaseVisionInstructions(payload),
        "Analyze the image for a renovation material board.",
        "Return a strict JSON object only.",
        JSON.stringify({
            roomType: "kitchen|kitchenette|bathroom|other",
            roomTypeConfidence: "high|medium|low",
            boardScope: ["Armoires", "Comptoirs", "Dosseret"],
            excludedObjects: ["electromenagers", "decorations"],
            warnings: ["format exact a valider"],
            elements: {
                Comptoirs: {
                    present: true,
                    description: "quartz blanc a veinage leger",
                    confidence: "medium",
                    material: "quartz",
                    finish: "satin",
                    color: "blanc",
                    style: "contemporain",
                    count: "",
                    format: "",
                    pattern: "veine leger",
                    shape: "surface plane",
                    appearanceSignature: "surface blanche minerale a veinage leger",
                    finishReflectance: "lustre doux",
                    patternScale: "grand panneau",
                    surfaceVariation: "variation minerale legere",
                    edgeProfile: "arête droite",
                    searchKeywords: ["comptoir quartz blanc", "veinage leger", "arete droite"]
                }
            }
        }),
        `Use only these exact board labels when the room is ${payload.roomKind}: ${requestedRoomLabels}.`,
        "For kitchens, never output bathroom labels such as Meuble lavabo, Lavabo, Douche, Bain, or Toilettes unless those bathroom fixtures are truly visible in the final image.",
        "For Armoires in kitchens, always mention visible material, dominant color, finish, style, and whether upper/wall cabinets and lower/base cabinets are present when you can see them.",
        "For Armoires, mention handle color when visible. If upper and lower cabinets are visible but depth is not explicit, you may use standard planning cues: upper cabinets about 12 inches deep and base cabinets about 24 inches deep.",
        "If cabinet runs are visible, add approximate linear footage, module count, or a short dimensional cue in count or format instead of leaving them empty.",
        "For Comptoirs or Comptoir lavabo, do not default a white smooth surface to stratifie. Use quartz when slab cues such as subtle mineral veining, a straight or eased edge, a thicker profile, a waterfall return, or a sous plan sink are visible. Reserve stratifie for postformed rounded edges, integrated backsplash, printed laminate pattern, visible laminate seams, or ABS edging.",
        "For kitchens, prioritize precise descriptions such as evier simple en inox, robinet en inox moderne, quartz blanc a veinage leger, tuile murale hexagonale blanche, tuile de sol 24x24 ton de gris, 2 encastres au plafond.",
        "For finishes and surfaces, also capture visible pattern, shape, reflectance, scale, surface variation, edge profile, and a short appearanceSignature written from what the eye would use to compare similar products online.",
        "searchKeywords must stay short and directly reusable for merchant matching. Include material, color, finish, pattern, or format cues when they are clearly visible.",
        "For Évier or Lavabo, do not stop at simple or double. Always capture bowl count, material, mounting type such as sous plan or encastré, and any visible color or finish cue.",
        "For Robinetterie, Poignées, and Éclairage, capture the exact visible finish family such as noir mat, chrome, nickel brossé, laiton, or inox, plus the visible silhouette like col de cygne, barre, applique, suspension, or encastré.",
        "For Meuble lavabo, Miroir, and Pharmacie, capture whether the piece is flottant, sur pattes, colonne, armoire miroir, rétro éclairé, framed, or halo-lit, and keep drawer or door count when visible.",
        "For Dosseret, Tuiles murales, and Plancher, preserve the visible tile unit shape, exact format when readable, tone family, finish sheen, and whether the surface reads as métro, hex, mosaïque, or grand format.",
        "For Plancher specifically, you must explicitly identify the floor material family before anything else: bois massif, bois d'ingénierie, parquet, vinyle (LVP/LVT, lame vinyle imitation bois), stratifié / laminé, céramique / porcelaine (tuile), pierre naturelle, béton, ou marbre. Look at the plank length and seam pattern: long thin parallel boards with visible wood grain or a repeating wood-look pattern means bois, parquet, vinyle imitation bois, or stratifié — never céramique. Square or rectangular tiles with grout lines mean céramique, porcelaine, or pierre.",
        "For Plancher color, when the floor reads as wood-look, name the actual tone: chêne clair, chêne gris, bois gris, bois patiné, chêne foncé, noyer, noyer foncé, brun, blanchi, etc. Never collapse a grey-toned wood floor into a generic 'beige' or 'gris' — say 'bois gris' or 'chêne gris' explicitly. The color field and the material field must agree (e.g. material 'vinyle imitation bois', color 'gris', pattern 'lames').",
        "For Robinetterie, if the faucet appears stainless, chrome, brushed nickel, or metallic silver, describe it as inox, chrome, or nickel brosse. Never label it noir mat unless the faucet body is clearly black.",
        "If an item is not clearly visible, either omit it or mark present false with low confidence."
    ].join(" ");
}

function buildStructuredComparisonPrompt(payload) {
    return [
        buildBaseVisionInstructions(payload),
        "Analyze the image for before/after renovation comparison.",
        "Return a strict JSON object only.",
        JSON.stringify({
            roomType: "kitchen|kitchenette|bathroom|other",
            roomTypeConfidence: "high|medium|low",
            summary: "short french sentence",
            cameraViewpoint: "short french sentence",
            framing: "short french sentence",
            visibleProgram: "short french sentence",
            roomShell: "short french sentence",
            openings: {
                doors: ["porte d'entree blanche sur le mur de gauche"],
                windows: ["fenetre horizontale sur le mur du fond"]
            },
            excludedObjects: ["decorations"],
            elements: {
                Armoires: { present: true, description: "armoires blanches en melamine", confidence: "high" }
            }
        }),
        `You may populate any of these exact labels when visible: ${ALL_ELEMENT_LABELS.join(", ")}.`,
        "The goal is exact visible comparison. Do not infer hidden items. Ignore decor and movable objects.",
        "cameraViewpoint must describe the camera direction and angle in French.",
        "framing must describe the crop or zoom level in French and what fixed envelope is kept in frame.",
        "visibleProgram must describe the fixed layout visible in the shot.",
        "roomShell must describe the visible room envelope, proportions, wall extents, and any shell cues that structure the scene.",
        "For fixed renovation elements, each description must mention visible material, color, finish, style, count, or format when those cues are identifiable.",
        "For Armoires, Comptoirs, Dosseret, Tuiles murales, Plancher, Évier, Lavabo, Robinetterie, Poignées, Éclairage, Meuble lavabo, Miroir, and Pharmacie, also populate material, finish, color, style, count, format, pattern, shape, appearanceSignature, and searchKeywords whenever the image supports them.",
        "For Évier or Lavabo, do not stop at simple or double. Capture bowl count, material, mounting type such as sous plan or encastré, and any visible color or finish cue.",
        "For Robinetterie, Poignées, and Éclairage, capture the exact visible finish family such as noir mat, chrome, nickel brossé, laiton, or inox, plus the visible silhouette like col de cygne, barre, applique, suspension, or encastré.",
        "For Meuble lavabo, Miroir, and Pharmacie, capture whether the piece is flottant, sur pattes, colonne, armoire miroir, rétro éclairé, framed, or halo-lit, and keep drawer or door count when visible.",
        "For Dosseret, Tuiles murales, and Plancher, preserve the visible tile unit shape, exact format when readable, tone family, finish sheen, and whether the surface reads as métro, hex, mosaïque, or grand format.",
        "For Plancher specifically, you must explicitly identify the floor material family: bois massif, bois d'ingénierie, parquet, vinyle (LVP/LVT, lame vinyle imitation bois), stratifié / laminé, céramique / porcelaine (tuile), pierre naturelle, béton, ou marbre. Long thin parallel boards with wood grain or a repeating wood-look pattern means bois, parquet, vinyle imitation bois, or stratifié — never céramique. For wood-look floors, write the actual tone: chêne clair, chêne gris, bois gris, bois patiné, chêne foncé, noyer, blanchi. Never collapse a grey-toned wood floor into a plain 'gris' — say 'bois gris' or 'chêne gris' explicitly.",
        "searchKeywords must stay short and directly reusable for merchant matching.",
        "openings.doors and openings.windows must list every clearly visible fixed opening with position or wall cues. Never omit a visible entry door or visible window."
    ].join(" ");
}

function buildStructuredPrecisionAuditPrompt(payload, priorResult = null) {
    const roomLabels = getRoomElementLabels(payload.roomKind).join(", ");
    const priorDetectedElements = Object.values(priorResult?.elements || {})
        .filter((entry) => entry?.present && entry?.description)
        .map((entry) => `${entry.label}: ${entry.description}`)
        .slice(0, 8)
        .join("; ");

    return [
        buildBaseVisionInstructions(payload),
        "Perform a second-pass audit focused on fixed renovation elements that drive scope and pricing.",
        "Be stricter and more analytical than a general scene summary.",
        "Return a strict JSON object only.",
        JSON.stringify({
            roomType: "kitchen|kitchenette|bathroom|other",
            roomTypeConfidence: "high|medium|low",
            summary: "short french sentence",
            visibleProgram: "short french sentence",
            warnings: ["short french warning"],
            elements: {
                Armoires: { present: true, description: "armoires blanches en melamine", confidence: "high", material: "mélamine", finish: "mat", color: "blanc", style: "shaker", count: "armoires hautes et basses", format: "run mural" },
                Dosseret: { present: true, description: "tuile metro blanche", confidence: "medium", material: "céramique", finish: "lisse", color: "blanc", style: "métro", count: "zone entre comptoir et armoires", format: "petit format" },
                Robinetterie: { present: true, description: "robinet chrome moderne", confidence: "high", material: "chrome", finish: "brillant", color: "argent", style: "col de cygne", count: "1", format: "monotrou" }
            }
        }),
        `Use these exact labels when relevant for the room: ${roomLabels}.`,
        priorDetectedElements ? `First-pass cues to verify or correct, not to copy blindly: ${priorDetectedElements}.` : "",
        payload.roomKind === "kitchen"
            ? "Kitchen audit rules: never omit Armoires when cabinet doors, drawer fronts, wall units, base cabinets, pantry units, or continuous cabinet runs are visible."
            : "Bathroom audit rules: focus on fixed bathroom fixtures and finishes only. Re-check mirror, medicine cabinet or side storage tower, vanity lighting, wall tile, and floor tile before marking them absent.",
        payload.roomKind === "kitchen"
            ? "Kitchen audit rules: never omit Dosseret when a finished wall surface between countertop and upper cabinets or around the sink is visibly tiled or surfaced. Mark it absent only if the wall is clearly plain and exposed."
            : "",
        payload.roomKind === "bathroom"
            ? "Bathroom audit rules: never omit Tuiles murales when any vertical tiled surface is visible in the shower, bath surround, vanity wall, or feature wall. Use Tuiles murales instead of folding that evidence into Douche or Bain only."
            : "",
        payload.roomKind === "bathroom"
            ? "Bathroom audit rules: never omit Miroir when the vanity reflection plane, framed mirror, mirrored door, or illuminated LED mirror is visible."
            : "",
        payload.roomKind === "bathroom"
            ? "Bathroom audit rules: if a medicine cabinet, mirrored cabinet, linen tower, side cabinet, or tall storage unit is visible beside or above the vanity, classify it as Pharmacie."
            : "",
        payload.roomKind === "bathroom"
            ? "Bathroom audit rules for Douche vs Bain: report Douche ONLY for a standalone shower stall (walk-in, Italian, acrylic base, separate glass enclosure). A bathtub with a shower head or hand shower is Bain only (describe as bain-douche). Never report both Douche and Bain when the shower is part of the tub."
            : "",
        "Faucet audit rules: if a sink or basin is visible, re-check carefully for a faucet body, spout, neck, handle set, or wall-mounted trim before declaring Robinetterie absent.",
        "If the faucet is metallic silver, prefer inox, chrome, or nickel brosse over noir mat unless the body is clearly dark.",
        "Lighting audit rules: if you see a backlit mirror, LED strip, sconces, vanity bar, ceiling spots, or a luminous halo, keep Éclairage present with the most precise French description possible.",
        "Precision rules: when Évier, Lavabo, Meuble lavabo, Miroir, Pharmacie, Dosseret, Tuiles murales, Plancher, or Robinetterie are present, provide a merchant-reusable description with exact material, color, finish, geometry, mounting, format, and count cues whenever the image supports them.",
        "For each present critical element, provide a materially useful French description with visible material, color, finish, style, and count or dimensional cue when possible.",
        "If evidence is partial, keep the element present with medium confidence and write the uncertainty in warnings instead of dropping the element completely."
    ].filter(Boolean).join(" ");
}

function buildJointComparisonPrompt({ beforeInventory, afterInventory, roomKind }) {
    const elementLabels = getRoomElementLabels(roomKind).join(", ");
    return [
        "Tu es un expert en rénovation résidentielle québécoise.",
        "On te montre DEUX photos de la MÊME pièce: la première est la photo AVANT rénovation, la deuxième est la photo APRÈS rénovation.",
        "Tu reçois aussi l'inventaire structuré de chaque photo produit par une analyse préalable.",
        "",
        "=== INVENTAIRE AVANT ===",
        JSON.stringify(beforeInventory, null, 2),
        "",
        "=== INVENTAIRE APRÈS ===",
        JSON.stringify(afterInventory, null, 2),
        "",
        "=== TA TÂCHE ===",
        "En regardant les DEUX images côte à côte et en vérifiant les inventaires, détermine EXACTEMENT quels éléments de rénovation ont réellement changé.",
        "Ne te fie pas uniquement aux descriptions textuelles — compare visuellement les éléments dans les deux photos.",
        "Un élément est \"changé\" seulement si tu observes une différence réelle de matériau, couleur, finition, style, format, nombre, ou type de montage dans les images.",
        "Si les deux inventaires décrivent le même élément avec des mots différents mais que les photos montrent le même élément, ce n'est PAS un changement.",
        "",
        `Éléments pertinents pour ce type de pièce: ${elementLabels}.`,
        "",
        "=== ANALYSE ARCHITECTURALE ===",
        "Compare aussi ces aspects structurels entre les deux photos:",
        "1. camera-viewpoint: Le point de vue de la caméra a-t-il changé? (angle, direction, hauteur)",
        "2. framing: Le cadrage ou le zoom est-il différent?",
        "3. room-shell: La coque de la pièce (murs, proportions, enveloppe) a-t-elle changé?",
        "4. visible-doors: Les portes visibles sont-elles les mêmes? (nombre et position)",
        "5. visible-windows: Les fenêtres visibles sont-elles les mêmes? (nombre et position)",
        "",
        "=== FORMAT DE RÉPONSE (JSON strict) ===",
        JSON.stringify({
            changedElements: ["Armoires", "Comptoirs"],
            comparisons: [
                { element: "Armoires", before: "armoires blanches mélamine", after: "armoires grises laquées shaker", changed: true, confidence: "high" },
                { element: "Plancher", before: "tuiles céramiques beiges 12x24", after: "tuiles céramiques beiges 12x24", changed: false, confidence: "high" }
            ],
            architectureDrift: {
                detected: false,
                severity: "none",
                score: 0,
                retryRecommended: false,
                changedSignals: [],
                comparisons: [
                    { signal: "camera-viewpoint", label: "Point de vue caméra", changed: false, severity: "high", observed: true },
                    { signal: "framing", label: "Cadrage et zoom", changed: false, severity: "high", observed: true }
                ],
                summary: "Aucune dérive architecturale détectée."
            }
        }),
        "",
        "Règles strictes:",
        "- changedElements ne contient QUE les labels des éléments réellement changés visuellement.",
        "- comparisons doit inclure TOUS les éléments présents dans au moins une des deux photos.",
        "- Pour architectureDrift.score: chaque signal changé de severity 'high' vaut 2 pts, 'low' vaut 1 pt.",
        "- severity globale: score >= 4 → 'high', score >= 2 → 'medium', score > 0 → 'low', score == 0 → 'none'.",
        "- retryRecommended = true si score >= 2.",
        "- Si un élément est absent dans une photo et présent dans l'autre, c'est un changement.",
        "- Un élément 'absent' avant et 'absent' après n'est PAS inclus dans comparisons.",
        "- descriptions before/after doivent être en français, courtes et spécifiques aux matériaux/finitions visibles.",
        "- confidence: 'high' si clairement visible, 'medium' si partiellement visible, 'low' si incertain.",
        "Return valid JSON only."
    ].join("\n");
}

function normalizeProductRoomTypeFit(value, fallbackRoomKind = "kitchen") {
    const normalizedValue = normalizeText(value);

    if (!normalizedValue) {
        if (fallbackRoomKind === "bathroom") {
            return "bathroom";
        }

        if (fallbackRoomKind === "both") {
            return "both";
        }

        if (fallbackRoomKind === "other") {
            return "other";
        }

        return "kitchen";
    }

    if (normalizedValue === "both" || normalizedValue.includes("both") || normalizedValue.includes("les deux")) {
        return "both";
    }

    if (normalizedValue.includes("bathroom") || normalizedValue.includes("salle de bain")) {
        return "bathroom";
    }

    if (normalizedValue.includes("kitchen") || normalizedValue.includes("cuisine") || normalizedValue.includes("kitchenette") || normalizedValue.includes("cuisinette")) {
        return "kitchen";
    }

    return "other";
}

function getElementRoomAffinity(value) {
    const canonicalLabel = findCanonicalElementLabel(value);

    if (!canonicalLabel) {
        return "other";
    }

    const inKitchen = ROOM_ELEMENT_LABELS.kitchen.includes(canonicalLabel);
    const inBathroom = ROOM_ELEMENT_LABELS.bathroom.includes(canonicalLabel);

    if (inKitchen && inBathroom) {
        return "both";
    }

    if (inBathroom) {
        return "bathroom";
    }

    if (inKitchen) {
        return "kitchen";
    }

    return "other";
}

function inferProductReferenceRoomTypeFit({ productTitle = "", sourceTitle = "", category = "", summary = "", note = "", targetElement = "", preferredTargetElement = "", fallbackRoomKind = "kitchen" } = {}) {
    const normalizedProductValue = normalizeText([
        productTitle,
        sourceTitle,
        category,
        summary
    ].filter(Boolean).join(" "));
    const normalizedNoteValue = normalizeText(note);
    const targetAffinity = getElementRoomAffinity(targetElement);

    if (!normalizedProductValue && !normalizedNoteValue) {
        if (targetAffinity === "bathroom" || targetAffinity === "kitchen" || targetAffinity === "both") {
            return targetAffinity;
        }

        return fallbackRoomKind === "bathroom" ? "bathroom" : "kitchen";
    }

    const hasBathroomCue = /(bath vanity|bathroom vanity|vanity sink|bath sink|meuble lavabo|vanity|vanite|vanite murale|lavabo|vasque|salle de bain|bathroom|powder room|medicine cabinet|mirror cabinet|pharmacie|toilet|toilettes|wc|bathtub|bath tub|baignoire|bain|douche|shower)/.test(normalizedProductValue)
        || (!normalizedProductValue && /(bath vanity|bathroom vanity|vanity sink|bath sink|meuble lavabo|vanity|vanite|vanite murale|lavabo|vasque|salle de bain|bathroom|powder room|medicine cabinet|mirror cabinet|pharmacie|toilet|toilettes|wc|bathtub|bath tub|baignoire|bain|douche|shower)/.test(normalizedNoteValue));
    const hasKitchenCue = /(backsplash|dosseret|kitchen sink|evier|cuisine|kitchenette|cuisinette|kitchen|range hood|hotte|cooktop|cuisiniere|plaque|refrigerator|fridge|dishwasher|lave vaisselle)/.test(normalizedProductValue)
        || (!normalizedProductValue && /(backsplash|dosseret|kitchen sink|evier|cuisine|kitchenette|cuisinette|kitchen|range hood|hotte|cooktop|cuisiniere|plaque|refrigerator|fridge|dishwasher|lave vaisselle)/.test(normalizedNoteValue));

    if (hasBathroomCue && !hasKitchenCue) {
        return "bathroom";
    }

    if (hasKitchenCue && !hasBathroomCue) {
        return "kitchen";
    }

    if (hasBathroomCue && hasKitchenCue) {
        return "both";
    }

    if (targetAffinity === "bathroom" || targetAffinity === "kitchen" || targetAffinity === "both") {
        return targetAffinity;
    }

    const preferredAffinity = getElementRoomAffinity(preferredTargetElement);

    if (preferredAffinity === "bathroom" || preferredAffinity === "kitchen" || preferredAffinity === "both") {
        return preferredAffinity;
    }

    return fallbackRoomKind === "bathroom" ? "bathroom" : "kitchen";
}

function resolveProductRoomTypeFit({ rawRoomTypeFit = "", productTitle = "", sourceTitle = "", category = "", summary = "", note = "", targetElement = "", preferredTargetElement = "", fallbackRoomKind = "kitchen" } = {}) {
    const explicitRoomTypeFit = normalizeProductRoomTypeFit(rawRoomTypeFit, "other");
    const inferredRoomTypeFit = inferProductReferenceRoomTypeFit({
        productTitle,
        sourceTitle,
        category,
        summary,
        note,
        targetElement,
        preferredTargetElement,
        fallbackRoomKind
    });

    if (explicitRoomTypeFit === "both") {
        return "both";
    }

    if ((explicitRoomTypeFit === "bathroom" || explicitRoomTypeFit === "kitchen")
        && (inferredRoomTypeFit === "bathroom" || inferredRoomTypeFit === "kitchen")
        && explicitRoomTypeFit !== inferredRoomTypeFit) {
        return inferredRoomTypeFit;
    }

    if (explicitRoomTypeFit === "bathroom" || explicitRoomTypeFit === "kitchen") {
        return explicitRoomTypeFit;
    }

    if (inferredRoomTypeFit === "bathroom" || inferredRoomTypeFit === "kitchen" || inferredRoomTypeFit === "both") {
        return inferredRoomTypeFit;
    }

    return fallbackRoomKind === "bathroom" ? "bathroom" : "kitchen";
}

function isProductTargetCompatibleWithRoomType(targetElement, roomTypeFit = "other") {
    const targetAffinity = getElementRoomAffinity(targetElement);

    if (!targetElement || roomTypeFit === "other" || roomTypeFit === "both") {
        return Boolean(targetElement);
    }

    return targetAffinity === "both" || targetAffinity === "other" || targetAffinity === roomTypeFit;
}

function selectProductReferenceTargetElement({ explicitTargetElement = "", inferredTargetElement = "", preferredTargetElement = "", roomTypeFit = "other", fallbackRoomKind = "kitchen" } = {}) {
    const preferredLabel = findCanonicalElementLabel(preferredTargetElement);
    const explicitCompatible = isProductTargetCompatibleWithRoomType(explicitTargetElement, roomTypeFit);
    const inferredCompatible = isProductTargetCompatibleWithRoomType(inferredTargetElement, roomTypeFit);

    if (explicitTargetElement && inferredTargetElement && explicitTargetElement !== inferredTargetElement) {
        if (!explicitCompatible && inferredCompatible) {
            return inferredTargetElement;
        }

        if (preferredLabel && explicitTargetElement === preferredLabel && inferredCompatible) {
            return inferredTargetElement;
        }
    }

    if (explicitTargetElement && explicitCompatible) {
        return explicitTargetElement;
    }

    if (inferredTargetElement && inferredCompatible) {
        return inferredTargetElement;
    }

    if (preferredLabel && isProductTargetCompatibleWithRoomType(preferredLabel, roomTypeFit)) {
        return preferredLabel;
    }

    if (roomTypeFit === "bathroom") {
        return "Robinetterie";
    }

    if (roomTypeFit === "kitchen") {
        return "Dosseret";
    }

    return fallbackRoomKind === "bathroom" ? "Robinetterie" : "Dosseret";
}

function inferProductReferenceTargetElement({ productTitle = "", sourceTitle = "", category = "", summary = "", note = "", preferredTargetElement = "", roomKind = "kitchen" } = {}) {
    const preferredLabel = findCanonicalElementLabel(preferredTargetElement);
    const effectiveRoomKind = roomKind === "bathroom" ? "bathroom" : "kitchen";
    const normalizedProductValue = normalizeText([
        productTitle,
        sourceTitle,
        category,
        summary
    ].filter(Boolean).join(" "));
    const normalizedNoteValue = normalizeText(note);
    const normalizedValue = normalizedProductValue || normalizedNoteValue;

    if (!normalizedValue) {
        return preferredLabel || (effectiveRoomKind === "bathroom" ? "Robinetterie" : "Dosseret");
    }

    if (/(medicine cabinet|mirror cabinet|armoire miroir|cabinet miroir|pharmacie|linen tower|storage tower|colonne rangement|colonne lingerie)/.test(normalizedValue)) {
        return "Pharmacie";
    }

    if (/(led mirror|backlit mirror|mirror|miroir)/.test(normalizedValue)) {
        return "Miroir";
    }

    if (/(bath vanity|bathroom vanity|floating vanity|wall mounted vanity|vanity cabinet|single vanity|double vanity|meuble lavabo|bath cabinet|vanite murale|vanity)/.test(normalizedValue)) {
        return "Meuble lavabo";
    }

    if (/(vanity top|vanity countertop|comptoir lavabo|dessus vanite)/.test(normalizedValue)) {
        return "Comptoir lavabo";
    }

    if (/(faucet|robinet|robinetterie|shower trim|trim de douche)/.test(normalizedValue)) {
        return "Robinetterie";
    }

    if (/(backsplash|dosseret|wall tile|tuile murale|ceramique murale|tile mural|mosaic|mosaique|hex tile|subway tile)/.test(normalizedValue)) {
        return effectiveRoomKind === "bathroom" ? "Tuiles murales" : "Dosseret";
    }

    if (/(floor|flooring|plancher|tile de sol|tuile de sol|vinyle|hardwood|bois franc)/.test(normalizedValue)) {
        return "Plancher";
    }

    if (/(countertop|comptoir|quartz|granite|dekton|slab)/.test(normalizedValue)) {
        if (/(vanity|vanite|lavabo|vasque|bathroom|salle de bain)/.test(normalizedValue)) {
            return "Comptoir lavabo";
        }

        return effectiveRoomKind === "bathroom" ? "Comptoir lavabo" : "Comptoirs";
    }

    if (/(sink|evier|basin|lavabo|vasque)/.test(normalizedValue)) {
        if (/(vanity|vanite|lavabo|vasque|bathroom|salle de bain|bath sink)/.test(normalizedValue)) {
            return "Lavabo";
        }

        return effectiveRoomKind === "bathroom" ? "Lavabo" : "Évier";
    }

    if (/(vanity|meuble lavabo|bath cabinet)/.test(normalizedValue)) {
        return "Meuble lavabo";
    }

    if (/(cabinet|armoire|cabinetry|facade|door front)/.test(normalizedValue)) {
        if (/(vanity|vanite|lavabo|vasque|bathroom|salle de bain)/.test(normalizedValue)) {
            return "Meuble lavabo";
        }

        return "Armoires";
    }

    if (/(handle|hardware|poignee|knob|pull)/.test(normalizedValue)) {
        return effectiveRoomKind === "bathroom" ? "Meuble lavabo" : "Poignées";
    }

    if (/(light|lighting|luminaire|pendant|sconce|encastre|spot)/.test(normalizedValue)) {
        return "Éclairage";
    }

    if (/(toilet|wc|toilettes)/.test(normalizedValue)) {
        return "Toilettes";
    }

    if (/(bain.?douche|tub.?shower|bath.?shower|shower.?bath|baignoire.?douche)/.test(normalizedValue)) {
        return "Bain";
    }

    if (/(tub|bath|baignoire|bain)/.test(normalizedValue)) {
        return "Bain";
    }

    if (/(shower|douche|base de douche|glass panel)/.test(normalizedValue)) {
        return "Douche";
    }

    if (preferredLabel) {
        return preferredLabel;
    }

    return effectiveRoomKind === "bathroom" ? "Robinetterie" : "Dosseret";
}

function buildStructuredProductReferencePrompt(payload) {
    const roomLabels = getRoomElementLabels(payload.roomKind).join(", ");

    return [
        "You are a senior product-reference analyst for interior renovation editing.",
        "Return a strict JSON object only. No markdown. No prose outside JSON.",
        "Analyze the main product shown in the image or product visual.",
        "If the image is a screenshot of a merchant page, isolate the hero product and ignore browser chrome, page text, buttons, thumbnails, swatches, measurements tables, and decorative marketing layout unless they reveal the product itself.",
        "Describe only the visible product itself, not the room around it, and not the website UI.",
        "The goal is to reuse this product as a reference for a room image edit or inpaint request.",
        payload.sourceTitle ? `Source page title: ${payload.sourceTitle}.` : "",
        payload.merchantName ? `Merchant or source brand: ${payload.merchantName}.` : "",
        payload.sourceUrl ? `Source URL: ${payload.sourceUrl}.` : "",
        payload.note ? `User note: ${payload.note}.` : "",
        payload.preferredTargetElement ? `Preferred room target element from the UI: ${payload.preferredTargetElement}. Treat this only as a soft hint and override it when the product clearly belongs to another room element.` : "",
        `Use one of these exact room element labels when relevant for a ${payload.roomKind}: ${roomLabels}.`,
        "If the product can fit both kitchens and bathrooms, set roomTypeFit to both.",
        "If the product is a merchant render or isolated product shot, extract the dominant finish, color, shape, material, edge profile, surface variation, mounting style, and style cues that are visually evident.",
        "Prefer exact visible appearance over generic category labels.",
        "When the product is tile, stone, slab, faucet, sink, vanity, hardware, or lighting, describe the exact visible geometry, finish sheen, pattern scale, tone variation, and silhouette in enough detail for image editing.",
        "For tile, distinguish the tile unit shape from the installation layout. Do not invent herringbone, chevron, diagonal, or mosaic layouts unless the joints and repetition clearly prove that layout.",
        "If the visible product or title indicates a large square format such as 24x24, preserve that as a square large-format tile and do not reinterpret it as herringbone, chevron, subway, or hexagon.",
        "If layout is not clearly visible, leave mountingStyle empty or neutral and state uncertainty in warnings instead of guessing a decorative layout.",
        "If the screenshot is ambiguous, still identify the best visible product candidate and explain uncertainty in warnings.",
        "Be honest: if an exact SKU-level match cannot be inferred visually, say so in warnings rather than inventing details.",
        "Return this JSON shape exactly:",
        JSON.stringify({
            productTitle: "short product name",
            merchantName: "merchant or source name",
            roomTypeFit: "kitchen|bathroom|both|other",
            targetElement: "Dosseret",
            category: "backsplash tile",
            summary: "tuile hexagonale noire mate",
            material: "porcelaine",
            finish: "mat",
            dominantColor: "noir",
            secondaryColors: ["blanc"],
            style: "contemporain",
            shape: "hexagonal",
            pattern: "hexagone",
            appearanceSignature: "small matte black hexagonal porcelain tile with crisp edges, subtle tonal variation, and tight repeating geometry",
            silhouette: "petit hexagone régulier",
            finishReflectance: "faible reflet",
            patternScale: "petit format répétitif",
            surfaceVariation: "variation tonale légère",
            edgeProfile: "arêtes nettes",
            mountingStyle: "pose murale en répétition serrée",
            avoidTraits: ["pas de grand format", "pas de fini brillant", "pas de marbrure forte"],
            brand: "",
            collection: "",
            keyAttributes: ["petit format", "joint a valider"],
            installationNotes: ["poser en dosseret"],
            searchKeywords: ["tuile hexagonale noire", "porcelaine mate"],
            replacementInstruction: "replace the current backsplash with matte black hexagonal porcelain tile",
            confidence: "high|medium|low",
            warnings: ["L'image ne permet pas de confirmer la reference exacte."]
        })
    ].filter(Boolean).join(" ");
}

function parseExplicitTileFormatCue(value) {
    const normalizedValue = normalizeText(value);
    const match = normalizedValue.match(/\b(\d{1,2})\s*[x×]\s*(\d{1,2})\b/);

    if (!match) {
        return null;
    }

    const width = Number.parseInt(match[1], 10);
    const height = Number.parseInt(match[2], 10);

    if (!Number.isInteger(width) || !Number.isInteger(height) || width <= 0 || height <= 0) {
        return null;
    }

    return {
        width,
        height,
        label: `${width}x${height}`,
        isSquare: width === height,
        isLargeFormat: Math.max(width, height) >= 18
    };
}

function hasDecorativeLayoutCue(value) {
    return /(herringbone|herrington|chevron|basket ?weave|diagonal|opus|versailles)/i.test(String(value || ""));
}

function parseJsonObjectFromText(value) {
    if (value && typeof value === "object" && !Array.isArray(value)) {
        return value;
    }

    const text = String(value || "").trim();

    if (!text) {
        return null;
    }

    try {
        return JSON.parse(text);
    } catch {
        const firstBraceIndex = text.indexOf("{");
        const lastBraceIndex = text.lastIndexOf("}");

        if (firstBraceIndex >= 0 && lastBraceIndex > firstBraceIndex) {
            try {
                return JSON.parse(text.slice(firstBraceIndex, lastBraceIndex + 1));
            } catch {
                return null;
            }
        }
    }

    return null;
}

function normalizeElementPayload(rawElement, fallbackLabel = "") {
    const label = findCanonicalElementLabel(rawElement?.label || fallbackLabel || "");

    if (!label) {
        return null;
    }

    const present = typeof rawElement?.present === "boolean"
        ? rawElement.present
        : Boolean(String(rawElement?.description || "").trim());
    const description = String(rawElement?.description || "").trim();
    const confidence = normalizeConfidence(rawElement?.confidence);

    return {
        label,
        present,
        description,
        confidence,
        material: String(rawElement?.material || "").trim(),
        finish: String(rawElement?.finish || "").trim(),
        color: String(rawElement?.color || "").trim(),
        style: String(rawElement?.style || "").trim(),
        count: String(rawElement?.count || "").trim(),
        format: String(rawElement?.format || "").trim(),
        pattern: String(rawElement?.pattern || "").trim(),
        shape: String(rawElement?.shape || "").trim(),
        appearanceSignature: String(rawElement?.appearanceSignature || "").trim(),
        finishReflectance: String(rawElement?.finishReflectance || "").trim(),
        patternScale: String(rawElement?.patternScale || "").trim(),
        surfaceVariation: String(rawElement?.surfaceVariation || "").trim(),
        edgeProfile: String(rawElement?.edgeProfile || "").trim(),
        searchKeywords: normalizeStringArray(rawElement?.searchKeywords),
        notes: String(rawElement?.notes || rawElement?.reason || "").trim()
    };
}

function enrichKitchenCabinetEntry(entry) {
    if (!entry?.present || entry.label !== "Armoires") {
        return entry;
    }

    const description = String(entry.description || "").trim();
    const normalizedDescription = normalizeText(description);
    const resolvedMaterial = entry.material
        || (/(melamine|mélamine)/.test(normalizedDescription)
            ? "mélamine"
            : /(mdf)/.test(normalizedDescription)
                ? "mdf"
                : /(polyester)/.test(normalizedDescription)
                    ? "polyester"
                    : "");
    const resolvedColor = entry.color
        || (/(gris|gray|grey|greige)/.test(normalizedDescription)
            ? "gris"
            : /(blanc|white)/.test(normalizedDescription)
                ? "blanc"
                : /(noir|black)/.test(normalizedDescription)
                    ? "noir"
                    : "");
    const resolvedFinish = entry.finish
        || (/(mat|matte|ultra mat|ultra-mat)/.test(normalizedDescription)
            ? "mat"
            : /(brillant|lustre|gloss)/.test(normalizedDescription)
                ? "brillant"
                : "");
    const resolvedStyle = entry.style
        || (/(shaker)/.test(normalizedDescription)
            ? "shaker"
            : /(plat|slab|lisse)/.test(normalizedDescription)
                ? "plat"
                : "");
    const hasUpperCabinets = /(armoires? hautes?|armoires? murales?|upper cabinets?|wall cabinets?)/.test(normalizedDescription);
    const hasLowerCabinets = /(armoires? basses?|base cabinets?|lower cabinets?)/.test(normalizedDescription) || Boolean(description);
    const hasBlackHardware = /(poignee|poignée|hardware|handle)/.test(normalizedDescription) && /(noir|black)/.test(normalizedDescription);
    const explicitDepths = description.match(/\b(?:12|24)\s*(?:po|pouces|in)\b/gi) || [];
    const standardDepths = [
        hasUpperCabinets && !explicitDepths.some((value) => /12/i.test(value)) ? "hautes 12 po profondeur standard" : "",
        hasLowerCabinets && !explicitDepths.some((value) => /24/i.test(value)) ? "basses 24 po profondeur standard" : ""
    ].filter(Boolean);
    const resolvedCount = entry.count
        || [
            hasUpperCabinets ? "armoires hautes présentes" : "",
            hasLowerCabinets ? "armoires basses présentes" : ""
        ].filter(Boolean).join(" • ");
    const resolvedFormat = entry.format
        || [...explicitDepths, ...standardDepths].join(" • ");

    return {
        ...entry,
        material: resolvedMaterial,
        color: resolvedColor,
        finish: resolvedFinish,
        style: resolvedStyle,
        count: resolvedCount,
        format: resolvedFormat,
        notes: appendDistinctString(entry.notes, hasBlackHardware ? "Poignées noires visibles ou fortement suggérées." : "")
    };
}

function enrichCountertopEntry(entry) {
    if (!entry?.present || !["Comptoirs", "Comptoir lavabo"].includes(entry.label)) {
        return entry;
    }

    const sourceText = [
        buildEntrySourceText(entry),
        entry.finishReflectance,
        entry.patternScale,
        entry.surfaceVariation,
        entry.edgeProfile,
        ...normalizeStringArray(entry.searchKeywords)
    ].filter(Boolean).join(" ");
    const normalizedSourceText = normalizeText(sourceText);
    const laminateCueDetected = hasCountertopLaminateCue(normalizedSourceText);
    const quartzCueScore = getCountertopQuartzCueScore(normalizedSourceText);
    let resolvedMaterial = entry.material || resolveCountertopMaterialFromText(normalizedSourceText);

    if ((resolvedMaterial === "" || resolvedMaterial === "stratifie") && !laminateCueDetected && quartzCueScore >= (resolvedMaterial ? 3 : 2)) {
        resolvedMaterial = "quartz";
    }

    const resolvedColor = entry.color || resolveCanonicalColorFromText(normalizedSourceText);
    const resolvedFinish = entry.finish || resolveCanonicalFinishFromText(normalizedSourceText);
    const resolvedPattern = entry.pattern
        || (/(veinage|veine|veinee|veine leger|veine legere|marbrure|marbre leger)/.test(normalizedSourceText)
            ? "veiné"
            : /(uni|uniforme|plain)/.test(normalizedSourceText)
                ? "uni"
                : /(mouchet|speckl|granule)/.test(normalizedSourceText)
                    ? "moucheté"
                    : "");
    const resolvedShape = entry.shape || "surface plane";
    const resolvedAppearanceSignature = entry.appearanceSignature || [
        entry.label === "Comptoir lavabo" ? "comptoir lavabo" : "comptoir",
        resolvedMaterial,
        resolvedColor,
        resolvedFinish,
        resolvedPattern,
        entry.edgeProfile
    ].filter(Boolean).join(" ");
    const resolvedSurfaceVariation = entry.surfaceVariation
        || (resolvedPattern === "veiné"
            ? "variation minérale légère"
            : /(uniforme|uni|plain)/.test(normalizedSourceText)
                ? "variation faible"
                : "");
    const resolvedEdgeProfile = entry.edgeProfile || resolveCountertopEdgeProfileFromText(normalizedSourceText);

    let searchKeywords = normalizeStringArray(entry.searchKeywords);
    searchKeywords = appendKeywordFromParts(searchKeywords, [entry.label === "Comptoir lavabo" ? "comptoir lavabo" : "comptoir", resolvedMaterial, resolvedColor]);
    searchKeywords = appendKeywordFromParts(searchKeywords, [resolvedPattern]);
    searchKeywords = appendKeywordFromParts(searchKeywords, [resolvedEdgeProfile]);

    return {
        ...entry,
        material: resolvedMaterial,
        color: resolvedColor,
        finish: resolvedFinish,
        pattern: resolvedPattern,
        shape: resolvedShape,
        appearanceSignature: resolvedAppearanceSignature,
        surfaceVariation: resolvedSurfaceVariation,
        edgeProfile: resolvedEdgeProfile,
        searchKeywords
    };
}

function enrichTileLikeEntry(entry) {
    if (!entry?.present || !["Dosseret", "Tuiles murales", "Plancher"].includes(entry.label)) {
        return entry;
    }

    const sourceText = buildEntrySourceText(entry);
    const normalizedSourceText = normalizeText(sourceText);
    const formatCue = parseExplicitTileFormatCue(sourceText);
    const resolvedMaterial = entry.material || resolveTileMaterialFromText(normalizedSourceText);
    const resolvedColor = entry.color || resolveCanonicalColorFromText(normalizedSourceText);
    const resolvedFinish = entry.finish || resolveCanonicalFinishFromText(normalizedSourceText);
    const resolvedPattern = entry.pattern
        || (/(metro|subway)/.test(normalizedSourceText)
            ? "métro"
            : /(hex|hexagon)/.test(normalizedSourceText)
                ? "hex"
                : /(mosaic|mosaique)/.test(normalizedSourceText)
                    ? "mosaïque"
                    : formatCue?.isLargeFormat
                        ? "grand format"
                        : "");
    const resolvedShape = entry.shape
        || (/(hex|hexagon)/.test(normalizedSourceText)
            ? "hexagonale"
            : formatCue?.isSquare
                ? "carré"
                : formatCue
                    ? "rectangulaire"
                    : /(rectang)/.test(normalizedSourceText)
                        ? "rectangulaire"
                        : /(rond|round)/.test(normalizedSourceText)
                            ? "rond"
                            : "");
    const resolvedFormat = entry.format || (formatCue ? formatCue.label : (resolvedPattern === "grand format" ? "grand format" : ""));
    const resolvedPatternScale = entry.patternScale
        || (formatCue?.isLargeFormat
            ? "grand format"
            : (resolvedPattern === "mosaïque" || resolvedPattern === "hex" || resolvedPattern === "métro")
                ? "petit format"
                : "");
    const resolvedAppearanceSignature = entry.appearanceSignature || [
        entry.label === "Plancher" ? "tuile plancher" : (entry.label === "Dosseret" ? "dosseret" : "tuile murale"),
        resolvedMaterial,
        resolvedColor,
        resolvedFinish,
        resolvedPattern,
        resolvedShape,
        resolvedFormat
    ].filter(Boolean).join(" ");

    let searchKeywords = normalizeStringArray(entry.searchKeywords);
    searchKeywords = appendKeywordFromParts(searchKeywords, [entry.label === "Plancher" ? "tuile plancher" : (entry.label === "Dosseret" ? "dosseret" : "tuile murale"), resolvedPattern || resolvedShape, resolvedColor]);
    searchKeywords = appendKeywordFromParts(searchKeywords, [resolvedMaterial, resolvedFinish]);
    searchKeywords = appendKeywordFromParts(searchKeywords, [resolvedFormat]);

    return {
        ...entry,
        material: resolvedMaterial,
        color: resolvedColor,
        finish: resolvedFinish,
        pattern: resolvedPattern,
        shape: resolvedShape,
        format: resolvedFormat,
        patternScale: resolvedPatternScale,
        appearanceSignature: resolvedAppearanceSignature,
        searchKeywords
    };
}

function enrichSinkOrLavaboEntry(entry) {
    if (!entry?.present || !["Évier", "Lavabo"].includes(entry.label)) {
        return entry;
    }

    const sourceText = buildEntrySourceText(entry);
    const normalizedSourceText = normalizeText(sourceText);
    const resolvedMaterial = entry.material || resolveSinkMaterialFromText(normalizedSourceText);
    const resolvedColor = entry.color || resolveCanonicalColorFromText(normalizedSourceText) || (resolvedMaterial === "inox" ? "argent" : "");
    const resolvedFinish = entry.finish || resolveCanonicalFinishFromText(normalizedSourceText) || (resolvedMaterial === "inox" ? "brillant" : "");
    const resolvedCount = entry.count
        || (/(double|2 bacs|deux bacs|double lavabo|double basin)/.test(normalizedSourceText)
            ? (entry.label === "Évier" ? "double bac" : "double lavabo")
            : /(simple|single|1 bac|un bac)/.test(normalizedSourceText)
                ? (entry.label === "Évier" ? "simple bac" : "simple lavabo")
                : "");
    const resolvedFormat = entry.format
        || (/(sous plan|sous-plan|undermount)/.test(normalizedSourceText)
            ? "sous plan"
            : /(encastre|drop in|top mount)/.test(normalizedSourceText)
                ? "encastré"
                : /(farmhouse|tablier)/.test(normalizedSourceText)
                    ? "farmhouse"
                    : "");
    const resolvedShape = entry.shape
        || (/(farmhouse|tablier)/.test(normalizedSourceText)
            ? "farmhouse"
            : /(vasque|vessel|bol|bowl)/.test(normalizedSourceText)
                ? "vasque"
                : /(rond|round)/.test(normalizedSourceText)
                    ? "rond"
                    : /(ovale|oval)/.test(normalizedSourceText)
                        ? "ovale"
                        : "");
    const resolvedAppearanceSignature = entry.appearanceSignature || [
        entry.label === "Évier" ? "évier" : "lavabo",
        resolvedCount,
        resolvedMaterial,
        resolvedColor,
        resolvedFormat,
        resolvedShape
    ].filter(Boolean).join(" ");

    let searchKeywords = normalizeStringArray(entry.searchKeywords);
    searchKeywords = appendKeywordFromParts(searchKeywords, [entry.label === "Évier" ? "evier cuisine" : "lavabo salle de bain", resolvedCount, resolvedMaterial]);
    searchKeywords = appendKeywordFromParts(searchKeywords, [resolvedFormat]);
    searchKeywords = appendKeywordFromParts(searchKeywords, [resolvedColor]);

    return {
        ...entry,
        material: resolvedMaterial,
        color: resolvedColor,
        finish: resolvedFinish,
        count: resolvedCount,
        format: resolvedFormat,
        shape: resolvedShape,
        appearanceSignature: resolvedAppearanceSignature,
        searchKeywords
    };
}

function enrichFixtureMetalEntry(entry) {
    if (!entry?.present || !["Robinetterie", "Poignées"].includes(entry.label)) {
        return entry;
    }

    const sourceText = buildEntrySourceText(entry);
    const normalizedSourceText = normalizeText(sourceText);
    const resolvedMaterial = entry.material || resolveMetalMaterialFromText(normalizedSourceText);
    const resolvedColor = entry.color || resolveCanonicalColorFromText(normalizedSourceText) || (resolvedMaterial ? "argent" : "");
    const resolvedFinish = entry.finish || resolveCanonicalFinishFromText(normalizedSourceText);
    const resolvedStyle = entry.style
        || (entry.label === "Robinetterie"
            ? (/(col de cygne|gooseneck|high arc)/.test(normalizedSourceText)
                ? "col de cygne"
                : /(minimal|profil droit|straight spout)/.test(normalizedSourceText)
                    ? "minimal"
                    : "")
            : (/(barre|rail|pull)/.test(normalizedSourceText)
                ? "barre"
                : /(bouton|knob)/.test(normalizedSourceText)
                    ? "bouton"
                    : ""));
    const resolvedFormat = entry.format
        || (entry.label === "Robinetterie"
            ? (/(monotrou|single hole)/.test(normalizedSourceText)
                ? "monotrou"
                : /(murale|wall mount)/.test(normalizedSourceText)
                    ? "murale"
                    : /(double handle|deux poignees|2 poignees)/.test(normalizedSourceText)
                        ? "deux poignées"
                        : "")
            : "");
    const resolvedAppearanceSignature = entry.appearanceSignature || [
        entry.label === "Robinetterie" ? "robinet" : "poignée",
        resolvedMaterial,
        resolvedColor,
        resolvedFinish,
        resolvedStyle,
        resolvedFormat
    ].filter(Boolean).join(" ");

    let searchKeywords = normalizeStringArray(entry.searchKeywords);
    searchKeywords = appendKeywordFromParts(searchKeywords, [entry.label === "Robinetterie" ? "robinet" : "poignee", resolvedColor, resolvedFinish]);
    searchKeywords = appendKeywordFromParts(searchKeywords, [resolvedMaterial, resolvedStyle]);
    searchKeywords = appendKeywordFromParts(searchKeywords, [resolvedFormat]);

    return {
        ...entry,
        material: resolvedMaterial,
        color: resolvedColor,
        finish: resolvedFinish,
        style: resolvedStyle,
        format: resolvedFormat,
        appearanceSignature: resolvedAppearanceSignature,
        searchKeywords
    };
}

function enrichVanityEntry(entry) {
    if (!entry?.present || entry.label !== "Meuble lavabo") {
        return entry;
    }

    const sourceText = buildEntrySourceText(entry);
    const normalizedSourceText = normalizeText(sourceText);
    const resolvedMaterial = entry.material
        || (/(noyer|walnut|chene|oak|bois|wood)/.test(normalizedSourceText)
            ? "bois"
            : /(melamine|mdf|laque|laquee)/.test(normalizedSourceText)
                ? (/(melamine)/.test(normalizedSourceText)
                    ? "mélamine"
                    : /(mdf)/.test(normalizedSourceText)
                        ? "mdf"
                        : "laqué")
                : "");
    const resolvedColor = entry.color || resolveCanonicalColorFromText(normalizedSourceText);
    const resolvedFinish = entry.finish || resolveCanonicalFinishFromText(normalizedSourceText);
    const resolvedStyle = entry.style
        || (/(shaker)/.test(normalizedSourceText)
            ? "shaker"
            : /(plat|slab|flat panel)/.test(normalizedSourceText)
                ? "plat"
                : "");
    const resolvedCount = entry.count
        || [
            /(double lavabo|double vanity|2 lavabos)/.test(normalizedSourceText) ? "double lavabo" : (/(simple lavabo|single vanity)/.test(normalizedSourceText) ? "simple lavabo" : ""),
            /(2 tiroirs|deux tiroirs)/.test(normalizedSourceText) ? "2 tiroirs" : (/(3 tiroirs|trois tiroirs)/.test(normalizedSourceText) ? "3 tiroirs" : ""),
            /(portes)/.test(normalizedSourceText) ? "portes" : ""
        ].filter(Boolean).join(" • ");
    const resolvedFormat = entry.format
        || (/(flottant|suspendu|wall mounted)/.test(normalizedSourceText)
            ? "flottant"
            : /(sur pattes|freestanding|floor mounted)/.test(normalizedSourceText)
                ? "sur pattes"
                : "");
    const resolvedAppearanceSignature = entry.appearanceSignature || [
        "meuble lavabo",
        resolvedFormat,
        resolvedColor,
        resolvedMaterial,
        resolvedFinish,
        resolvedStyle,
        resolvedCount
    ].filter(Boolean).join(" ");

    let searchKeywords = normalizeStringArray(entry.searchKeywords);
    searchKeywords = appendKeywordFromParts(searchKeywords, ["meuble lavabo", resolvedFormat, resolvedColor]);
    searchKeywords = appendKeywordFromParts(searchKeywords, [resolvedMaterial, resolvedFinish, resolvedStyle]);
    searchKeywords = appendKeywordFromParts(searchKeywords, [resolvedCount]);

    return {
        ...entry,
        material: resolvedMaterial,
        color: resolvedColor,
        finish: resolvedFinish,
        style: resolvedStyle,
        count: resolvedCount,
        format: resolvedFormat,
        appearanceSignature: resolvedAppearanceSignature,
        searchKeywords
    };
}

function enrichMirrorEntry(entry) {
    if (!entry?.present || entry.label !== "Miroir") {
        return entry;
    }

    const sourceText = buildEntrySourceText(entry);
    const normalizedSourceText = normalizeText(sourceText);
    const resolvedColor = entry.color || resolveCanonicalColorFromText(normalizedSourceText);
    const resolvedFinish = entry.finish || resolveCanonicalFinishFromText(normalizedSourceText);
    const resolvedStyle = entry.style
        || (/(retro eclaire|backlit|halo|led)/.test(normalizedSourceText)
            ? "rétro éclairé"
            : /(cadre noir|black frame)/.test(normalizedSourceText)
                ? "cadre noir"
                : "");
    const resolvedShape = entry.shape
        || (/(ovale|oval)/.test(normalizedSourceText)
            ? "ovale"
            : /(rond|round)/.test(normalizedSourceText)
                ? "rond"
                : /(arche|arched)/.test(normalizedSourceText)
                    ? "arche"
                    : /(rectang)/.test(normalizedSourceText)
                        ? "rectangulaire"
                        : "");
    let searchKeywords = normalizeStringArray(entry.searchKeywords);
    searchKeywords = appendKeywordFromParts(searchKeywords, ["miroir", resolvedShape, resolvedStyle || resolvedColor]);

    return {
        ...entry,
        color: resolvedColor,
        finish: resolvedFinish,
        style: resolvedStyle,
        shape: resolvedShape,
        appearanceSignature: entry.appearanceSignature || ["miroir", resolvedShape, resolvedStyle, resolvedColor].filter(Boolean).join(" "),
        searchKeywords
    };
}

function enrichPharmacieEntry(entry) {
    if (!entry?.present || entry.label !== "Pharmacie") {
        return entry;
    }

    const sourceText = buildEntrySourceText(entry);
    const normalizedSourceText = normalizeText(sourceText);
    const resolvedMaterial = entry.material || (/(bois|wood|oak|walnut|chene|noyer)/.test(normalizedSourceText) ? "bois" : "");
    const resolvedColor = entry.color || resolveCanonicalColorFromText(normalizedSourceText);
    const resolvedFormat = entry.format
        || (/(colonne|tower|linen tower)/.test(normalizedSourceText)
            ? "colonne"
            : /(armoire miroir|medicine cabinet|mirror cabinet)/.test(normalizedSourceText)
                ? "armoire miroir"
                : "");
    let searchKeywords = normalizeStringArray(entry.searchKeywords);
    searchKeywords = appendKeywordFromParts(searchKeywords, ["pharmacie", resolvedFormat, resolvedColor]);

    return {
        ...entry,
        material: resolvedMaterial,
        color: resolvedColor,
        format: resolvedFormat,
        appearanceSignature: entry.appearanceSignature || ["pharmacie", resolvedFormat, resolvedMaterial, resolvedColor].filter(Boolean).join(" "),
        searchKeywords
    };
}

function enrichLightingEntry(entry) {
    if (!entry?.present || entry.label !== "Éclairage") {
        return entry;
    }

    const sourceText = buildEntrySourceText(entry);
    const normalizedSourceText = normalizeText(sourceText);
    const resolvedStyle = entry.style
        || (/(encastre|spot|recessed)/.test(normalizedSourceText)
            ? "encastré"
            : /(applique|sconce)/.test(normalizedSourceText)
                ? "applique"
                : /(suspension|pendant)/.test(normalizedSourceText)
                    ? "suspension"
                    : /(plafonnier|flush mount)/.test(normalizedSourceText)
                        ? "plafonnier"
                        : /(halo|led|del|retro eclaire|backlit)/.test(normalizedSourceText)
                            ? "DEL intégré"
                            : "");
    const resolvedCount = entry.count || ((sourceText.match(/\b([1-9])\b/g) || []).slice(0, 1)[0] || "");
    let searchKeywords = normalizeStringArray(entry.searchKeywords);
    searchKeywords = appendKeywordFromParts(searchKeywords, ["eclairage", resolvedStyle, resolvedCount]);

    return {
        ...entry,
        style: resolvedStyle,
        count: resolvedCount,
        appearanceSignature: entry.appearanceSignature || ["éclairage", resolvedStyle, resolvedCount].filter(Boolean).join(" "),
        searchKeywords
    };
}

function enrichStructuredElementEntry(entry) {
    if (!entry?.present) {
        return entry;
    }

    if (entry.label === "Armoires") {
        return enrichKitchenCabinetEntry(entry);
    }

    if (["Comptoirs", "Comptoir lavabo"].includes(entry.label)) {
        return enrichCountertopEntry(entry);
    }

    if (["Dosseret", "Tuiles murales", "Plancher"].includes(entry.label)) {
        return enrichTileLikeEntry(entry);
    }

    if (["Évier", "Lavabo"].includes(entry.label)) {
        return enrichSinkOrLavaboEntry(entry);
    }

    if (["Robinetterie", "Poignées"].includes(entry.label)) {
        return enrichFixtureMetalEntry(entry);
    }

    if (entry.label === "Meuble lavabo") {
        return enrichVanityEntry(entry);
    }

    if (entry.label === "Miroir") {
        return enrichMirrorEntry(entry);
    }

    if (entry.label === "Pharmacie") {
        return enrichPharmacieEntry(entry);
    }

    if (entry.label === "Éclairage") {
        return enrichLightingEntry(entry);
    }

    return entry;
}

function normalizeElements(rawElements) {
    const entries = [];

    if (Array.isArray(rawElements)) {
        rawElements.forEach((item) => {
            const normalizedItem = normalizeElementPayload(item, item?.label || "");

            if (normalizedItem) {
                entries.push(normalizedItem);
            }
        });
    } else if (rawElements && typeof rawElements === "object") {
        Object.entries(rawElements).forEach(([label, value]) => {
            const normalizedItem = normalizeElementPayload(value, label);

            if (normalizedItem) {
                entries.push(normalizedItem);
            }
        });
    }

    return ALL_ELEMENT_LABELS.reduce((accumulator, label) => {
        const existingEntry = entries.find((item) => item.label === label);
        accumulator[label] = existingEntry ? enrichStructuredElementEntry(existingEntry) : {
            label,
            present: false,
            description: "",
            confidence: "low",
            material: "",
            finish: "",
            color: "",
            style: "",
            count: "",
            format: "",
            pattern: "",
            shape: "",
            appearanceSignature: "",
            finishReflectance: "",
            patternScale: "",
            surfaceVariation: "",
            edgeProfile: "",
            searchKeywords: [],
            notes: ""
        };
        return accumulator;
    }, {});
}

function normalizeStringArray(value) {
    if (!Array.isArray(value)) {
        return [];
    }

    return value
        .map((entry) => String(entry || "").trim())
        .filter(Boolean);
}

function appendDistinctString(existingValue, nextValue) {
    const baseValue = String(existingValue || "").trim();
    const addition = String(nextValue || "").trim();

    if (!addition) {
        return baseValue;
    }

    const normalizedBaseValue = normalizeText(baseValue);
    const normalizedAddition = normalizeText(addition);

    if (!baseValue) {
        return addition;
    }

    if (normalizedBaseValue.includes(normalizedAddition)) {
        return baseValue;
    }

    return `${baseValue} ${addition}`.trim();
}

function appendDistinctArrayValue(values, nextValue) {
    const currentValues = Array.isArray(values) ? [...values] : [];
    const normalizedNextValue = normalizeText(nextValue);

    if (!normalizedNextValue) {
        return currentValues;
    }

    if (currentValues.some((value) => normalizeText(value) === normalizedNextValue)) {
        return currentValues;
    }

    currentValues.push(String(nextValue || "").trim());
    return currentValues;
}

function mergeDistinctStringArrays(baseValues = [], nextValues = []) {
    return normalizeStringArray([
        ...(Array.isArray(baseValues) ? baseValues : []),
        ...(Array.isArray(nextValues) ? nextValues : [])
    ]);
}

function extractNumericMatches(value, expression) {
    const text = String(value || "").replace(/,/g, ".");

    if (!text.trim()) {
        return [];
    }

    return Array.from(text.matchAll(expression))
        .map((match) => Number(match[1]))
        .filter((entry) => Number.isFinite(entry) && entry > 0);
}

function extractLinearFeetCandidatesFromText(value) {
    return extractNumericMatches(value, /(\d+(?:\.\d+)?)\s*(?:linear\s*)?(?:feet|foot|ft|pi(?:eds?)?|pi\s*lin(?:eaire|eaires)?|pi\s*lin\.?)/gi);
}

function buildEntrySourceText(entry) {
    return [
        entry?.description,
        entry?.count,
        entry?.format,
        entry?.pattern,
        entry?.shape,
        entry?.notes,
        entry?.appearanceSignature
    ].filter(Boolean).join(" ");
}

function resolveCanonicalColorFromText(normalizedValue) {
    if (!normalizedValue) {
        return "";
    }

    if (/(cachemire|cashmere)/.test(normalizedValue)) {
        return "cachemire";
    }

    if (/(greige|grege)/.test(normalizedValue)) {
        return "greige";
    }

    if (/(beige|taupe|sable|sand)/.test(normalizedValue)) {
        return "beige";
    }

    if (/(gris|gray|grey|graphite)/.test(normalizedValue)) {
        return "gris";
    }

    if (/(blanc|white|ivoire|ivory|creme|cream)/.test(normalizedValue)) {
        return "blanc";
    }

    if (/(noir|black)/.test(normalizedValue)) {
        return "noir";
    }

    if (/(dore|gold|champagne)/.test(normalizedValue)) {
        return "doré";
    }

    if (/(argent|silver|chrome|nickel|inox|stainless)/.test(normalizedValue)) {
        return "argent";
    }

    if (/(noyer|walnut)/.test(normalizedValue)) {
        return "noyer";
    }

    if (/(chene|oak)/.test(normalizedValue)) {
        return "chêne";
    }

    if (/(bois|wood)/.test(normalizedValue)) {
        return "bois";
    }

    return "";
}

function resolveCanonicalFinishFromText(normalizedValue) {
    if (!normalizedValue) {
        return "";
    }

    if (/(brosse|brossee|brossed|brushed)/.test(normalizedValue)) {
        return "brossé";
    }

    if (/(ultra mat|ultra-mat|matte|matt|mate|(^|\s)mat($|\s))/.test(normalizedValue)) {
        return "mat";
    }

    if (/(satin|satine)/.test(normalizedValue)) {
        return "satin";
    }

    if (/(brillant|gloss|glossy|lustre|poli|polished)/.test(normalizedValue)) {
        return "brillant";
    }

    if (/(texture|texturee|textured|textur)/.test(normalizedValue)) {
        return "texturé";
    }

    if (/(lisse|smooth)/.test(normalizedValue)) {
        return "lisse";
    }

    return "";
}

function hasCountertopLaminateCue(normalizedValue) {
    if (!normalizedValue) {
        return false;
    }

    return /(stratif|lamin|laminate|postform|postforme|chant abs|abs edge|dosseret integre|backsplash integre|bord arrondi|rolled edge|joint visible|imitation marbre imprimee?|printed marble)/.test(normalizedValue);
}

function getCountertopQuartzCueScore(normalizedValue) {
    if (!normalizedValue) {
        return 0;
    }

    let score = 0;

    if (/(quartz|engineered stone|pierre reconstituee|surface minerale|mineral slab|stone slab)/.test(normalizedValue)) {
        score += 3;
    }

    if (/(veinage|veine|veinee|veine leger|veine legere|marbrure subtile|moucheture minerale|mineral veining)/.test(normalizedValue)) {
        score += 1;
    }

    if (/(sous plan|undermount)/.test(normalizedValue)) {
        score += 1;
    }

    if (/(arete droite|bord droit|eased|chanfrein|waterfall|chute)/.test(normalizedValue)) {
        score += 1;
    }

    if (/(dalle|slab|epais|epaisse|thick)/.test(normalizedValue)) {
        score += 1;
    }

    return score;
}

function resolveCountertopMaterialFromText(normalizedValue) {
    if (!normalizedValue) {
        return "";
    }

    if (/(quartz|engineered stone|pierre reconstituee|surface minerale)/.test(normalizedValue)) {
        return "quartz";
    }

    if (/(granit|granite)/.test(normalizedValue)) {
        return "granit";
    }

    if (/(marbre|marble)/.test(normalizedValue)) {
        return "marbre";
    }

    if (/(dekton|sintered stone)/.test(normalizedValue)) {
        return "dekton";
    }

    if (/(porcelaine|porcelain)/.test(normalizedValue)) {
        return "porcelaine";
    }

    if (/(inox|stainless|acier inox)/.test(normalizedValue)) {
        return "inox";
    }

    if (/(butcher block|bois|wood|oak|chene|noyer)/.test(normalizedValue)) {
        return "bois";
    }

    if (hasCountertopLaminateCue(normalizedValue)) {
        return "stratifie";
    }

    return "";
}

function resolveCountertopEdgeProfileFromText(normalizedValue) {
    if (!normalizedValue) {
        return "";
    }

    if (/(postform|postforme|rolled edge|bord arrondi)/.test(normalizedValue)) {
        return "postformé";
    }

    if (/(arete droite|bord droit|straight edge)/.test(normalizedValue)) {
        return "arête droite";
    }

    if (/(eased|chanfrein)/.test(normalizedValue)) {
        return "chanfrein léger";
    }

    return "";
}

function appendKeywordFromParts(values, parts = []) {
    const keyword = (Array.isArray(parts) ? parts : [parts])
        .map((part) => String(part || "").trim())
        .filter(Boolean)
        .join(" ")
        .trim();

    return appendDistinctArrayValue(values, keyword);
}

function resolveTileMaterialFromText(normalizedValue) {
    if (!normalizedValue) {
        return "";
    }

    if (/(porcelaine|porcelain)/.test(normalizedValue)) {
        return "porcelaine";
    }

    if (/(ceramique|ceramic)/.test(normalizedValue)) {
        return "céramique";
    }

    if (/(pierre|stone|travertin)/.test(normalizedValue)) {
        return "pierre";
    }

    if (/(vinyle|vinyl)/.test(normalizedValue)) {
        return "vinyle";
    }

    if (/(bois|wood|oak|walnut|chene|noyer)/.test(normalizedValue)) {
        return "bois";
    }

    if (/(quartz)/.test(normalizedValue)) {
        return "quartz";
    }

    return "";
}

function resolveSinkMaterialFromText(normalizedValue) {
    if (!normalizedValue) {
        return "";
    }

    if (/(inox|stainless|acier inox)/.test(normalizedValue)) {
        return "inox";
    }

    if (/(composite|silgranit|granite composite)/.test(normalizedValue)) {
        return "composite";
    }

    if (/(porcelaine|ceramique|fireclay|argile refractaire)/.test(normalizedValue)) {
        return "porcelaine";
    }

    return "";
}

function resolveMetalMaterialFromText(normalizedValue) {
    if (!normalizedValue) {
        return "";
    }

    if (/(chrome)/.test(normalizedValue)) {
        return "chrome";
    }

    if (/(nickel)/.test(normalizedValue)) {
        return "nickel";
    }

    if (/(laiton|brass|champagne|gold|dore)/.test(normalizedValue)) {
        return "laiton";
    }

    if (/(inox|stainless|acier inox)/.test(normalizedValue)) {
        return "inox";
    }

    return "";
}

function inferPlacementRelationFromText(value) {
    const normalizedValue = normalizeText(value);

    if (!normalizedValue) {
        return "unknown";
    }

    if (/(face a la porte|face a l entree|mur face|mur du fond|mur en face|back wall|facing entry|facing door|opposite entry|opposite door)/.test(normalizedValue)) {
        return "facing-entry";
    }

    if (/(mur de gauche|gauche depuis l entree|left wall|left of entry|left side)/.test(normalizedValue)) {
        return "left-of-entry";
    }

    if (/(mur de droite|droite depuis l entree|right wall|right of entry|right side)/.test(normalizedValue)) {
        return "right-of-entry";
    }

    if (/(mur de l entree|entry wall|door wall|mur avant)/.test(normalizedValue)) {
        return "entry-wall";
    }

    if (/(centre|center|milieu)/.test(normalizedValue)) {
        return "center";
    }

    if (/(autour de la table|around table)/.test(normalizedValue)) {
        return "around-table";
    }

    return "unknown";
}

function inferPlacementAlignmentFromText(value) {
    const normalizedValue = normalizeText(value);

    if (!normalizedValue) {
        return "unknown";
    }

    if (/(a gauche|alignement gauche|left aligned|starts left)/.test(normalizedValue)) {
        return "left";
    }

    if (/(a droite|alignement droite|right aligned|starts right)/.test(normalizedValue)) {
        return "right";
    }

    if (/(centre|center|milieu|centered)/.test(normalizedValue)) {
        return "center";
    }

    return "unknown";
}

function inferCabinetModulesFromEntry(entry, placement = null) {
    if (!entry?.present || entry.label !== "Armoires") {
        return [];
    }

    const combinedText = [entry.description, entry.count, entry.format, entry.notes].filter(Boolean).join(" ");
    const normalizedText = normalizeText(combinedText);
    const runLengthFeet = placement?.runLengthFeet || placement?.widthFeet || extractLinearFeetCandidatesFromText(combinedText)[0] || null;
    const lowerRun = runLengthFeet || 5;
    const modules = [];

    if (/(armoires? basses?|base cabinets?|lower cabinets?)/.test(normalizedText) || combinedText) {
        modules.push({
            type: "base",
            widthFeet: lowerRun,
            heightFeet: 2.9,
            depthFeet: 2,
            order: 1,
            note: "run principal bas"
        });
    }

    if (/(armoires? hautes?|armoires? murales?|upper cabinets?|wall cabinets?)/.test(normalizedText)) {
        modules.push({
            type: "upper",
            widthFeet: lowerRun,
            heightFeet: 2.4,
            depthFeet: 1.1,
            order: modules.length + 1,
            note: "modules muraux visibles"
        });
    }

    if (/(colonne|pantry|tall cabinet|tall unit)/.test(normalizedText)) {
        modules.push({
            type: "tall",
            widthFeet: Math.min(2.5, lowerRun),
            heightFeet: 7,
            depthFeet: 2,
            order: modules.length + 1,
            note: "colonne ou garde-manger visible"
        });
    }

    return modules;
}

function deriveSpatialPlacementsFromAnalysis(result, effectiveRoomKind = "kitchen") {
    const existingPlacements = result?.spatialLayout?.placements && typeof result.spatialLayout.placements === "object"
        ? result.spatialLayout.placements
        : {};
    const combinedNarrative = [result?.summary, result?.visibleProgram, result?.cameraViewpoint].filter(Boolean).join(" ");
    const derivedPlacements = { ...existingPlacements };
    const relationFromNarrative = inferPlacementRelationFromText(combinedNarrative);
    const alignmentFromNarrative = inferPlacementAlignmentFromText(combinedNarrative);

    Object.values(result?.elements || {}).forEach((entry) => {
        if (!entry?.present || !entry.label) {
            return;
        }

        const existingPlacement = derivedPlacements[entry.label] && typeof derivedPlacements[entry.label] === "object"
            ? { ...derivedPlacements[entry.label] }
            : {};
        const elementText = [combinedNarrative, entry.description, entry.count, entry.format, entry.notes].filter(Boolean).join(" ");
        const elementRelation = inferPlacementRelationFromText(elementText);
        const elementAlignment = inferPlacementAlignmentFromText(elementText);
        const linearFeetCandidates = extractLinearFeetCandidatesFromText(elementText);
        const nextPlacement = {
            ...existingPlacement,
            wallRelation: existingPlacement.wallRelation || (entry.label === "Table" || entry.label === "Chaises" ? (elementRelation !== "unknown" ? elementRelation : "center") : (elementRelation !== "unknown" ? elementRelation : relationFromNarrative)),
            alignment: existingPlacement.alignment || (elementAlignment !== "unknown" ? elementAlignment : alignmentFromNarrative),
            zone: existingPlacement.zone || (entry.label === "Table" || entry.label === "Chaises" ? "free" : "wall"),
            runLengthFeet: existingPlacement.runLengthFeet || linearFeetCandidates[0] || null,
            widthFeet: existingPlacement.widthFeet || linearFeetCandidates[0] || null,
            depthFeet: existingPlacement.depthFeet || null,
            heightFeet: existingPlacement.heightFeet || null,
            count: existingPlacement.count || normalizePositiveInteger(entry.count),
            cabinetModules: Array.isArray(existingPlacement.cabinetModules) && existingPlacement.cabinetModules.length > 0
                ? existingPlacement.cabinetModules
                : inferCabinetModulesFromEntry(entry, existingPlacement),
            note: appendDistinctString(existingPlacement.note, entry.notes)
        };

        if (nextPlacement.wallRelation === "unknown" && effectiveRoomKind === "kitchen" && ["Armoires", "Comptoirs", "Évier", "Robinetterie"].includes(entry.label)) {
            nextPlacement.wallRelation = "facing-entry";
        }

        derivedPlacements[entry.label] = nextPlacement;
    });

    return Object.entries(derivedPlacements).reduce((accumulator, [label, placement]) => {
        if (!placement || typeof placement !== "object") {
            return accumulator;
        }

        accumulator[label] = {
            wallRelation: placement.wallRelation || "unknown",
            alignment: placement.alignment || "unknown",
            zone: placement.zone || "",
            runLengthFeet: placement.runLengthFeet || null,
            widthFeet: placement.widthFeet || null,
            depthFeet: placement.depthFeet || null,
            heightFeet: placement.heightFeet || null,
            count: placement.count || null,
            cabinetModules: Array.isArray(placement.cabinetModules) ? placement.cabinetModules : [],
            note: placement.note || ""
        };
        return accumulator;
    }, {});
}

function hasEvidenceKeyword(value, keywords = []) {
    const normalizedValue = normalizeText(value);

    if (!normalizedValue) {
        return false;
    }

    return keywords.some((keyword) => normalizedValue.includes(normalizeText(keyword)));
}

function countVisibleRoomElements(result, roomKind = "kitchen") {
    const labels = new Set(getRoomElementLabels(roomKind));

    return Object.values(result?.elements || {}).filter((entry) => labels.has(entry?.label) && entry?.present && entry?.description).length;
}

function resolveStructuredRoomKind(result, fallbackRoomKind = "kitchen") {
    const normalizedRoomType = normalizeRoomType(result?.roomType, fallbackRoomKind);
    const kitchenVisibleCount = countVisibleRoomElements(result, "kitchen");
    const bathroomVisibleCount = countVisibleRoomElements(result, "bathroom");
    const summaryText = normalizeText([result?.visibleProgram, result?.summary].filter(Boolean).join(" "));
    const kitchenProgramHint = /(kitchenette|cuisinette|kitchen|cuisine|armoires|comptoir|evier)/.test(summaryText);
    const bathroomProgramHint = /(bathroom|salle de bain|douche|bain|toilette|lavabo|vanite)/.test(summaryText);

    if ((normalizedRoomType === "bathroom" && kitchenVisibleCount >= Math.max(2, bathroomVisibleCount + 1))
        || (kitchenProgramHint && !bathroomProgramHint && kitchenVisibleCount >= 1)) {
        return "kitchen";
    }

    if ((normalizedRoomType !== "bathroom" && bathroomVisibleCount >= Math.max(2, kitchenVisibleCount + 1))
        || (bathroomProgramHint && !kitchenProgramHint && bathroomVisibleCount >= 1)) {
        return "bathroom";
    }

    return normalizedRoomType === "bathroom" ? "bathroom" : "kitchen";
}

function resolveStructuredRoomType(result, fallbackRoomKind = "kitchen") {
    const resolvedRoomKind = resolveStructuredRoomKind(result, fallbackRoomKind);
    const summaryText = normalizeText([result?.visibleProgram, result?.summary, result?.roomType].filter(Boolean).join(" "));

    if (resolvedRoomKind === "bathroom") {
        return "bathroom";
    }

    return /(kitchenette|cuisinette)/.test(summaryText) ? "kitchenette" : "kitchen";
}

function getValidationRoomKind(roomType, fallbackRoomKind = "kitchen") {
    return normalizeRoomType(roomType, fallbackRoomKind) === "bathroom" ? "bathroom" : "kitchen";
}

function createValidationIssue({ severity = "medium", label = "", message = "" }) {
    return {
        severity,
        label,
        message: String(message || "").trim()
    };
}

function buildValidationSummary(status, costReadiness, issues = [], costGuardrails = []) {
    if (status === "review") {
        return "Lecture visuelle à revoir avant de la considérer comme base fiable pour la portée et le coût.";
    }

    if (costReadiness === "manual-validation") {
        return "Lecture visuelle exploitable pour guider le dossier, mais validation manuelle requise avant chiffrage précis.";
    }

    if (costGuardrails.length > 0 || issues.length > 0) {
        return "Lecture visuelle cohérente, avec quelques points à confirmer avant verrouillage final.";
    }

    return "Lecture visuelle cohérente et suffisamment précise pour guider la suite du dossier.";
}

function applyBusinessValidationLayer(result, payload = {}, analysisKind = "photo") {
    const effectiveRoomKind = resolveStructuredRoomKind(result, payload.roomKind || "kitchen");
    const effectiveRoomType = resolveStructuredRoomType(result, payload.roomKind || "kitchen");
    const elements = Object.entries(result?.elements || {}).reduce((accumulator, [label, entry]) => {
        accumulator[label] = { ...entry };
        return accumulator;
    }, {});
    const issues = [];
    const costGuardrails = [];
    let warnings = Array.isArray(result?.warnings) ? [...result.warnings] : [];
    const derivedPlacements = deriveSpatialPlacementsFromAnalysis(result, effectiveRoomKind);

    (ROOM_CONTRADICTION_LABELS[effectiveRoomKind] || []).forEach((label) => {
        const entry = elements[label];

        if (!entry?.present || !entry.description) {
            return;
        }

        const severity = entry.confidence === "high" ? "high" : "medium";
        const message = effectiveRoomKind === "kitchen"
            ? `${label} semble contredire une lecture cuisine/cuisinette. Validation sur place recommandée.`
            : `${label} semble contredire une lecture salle de bain. Validation sur place recommandée.`;

        issues.push(createValidationIssue({ severity, label, message }));
        warnings = appendDistinctArrayValue(warnings, message);
        elements[label] = {
            ...entry,
            notes: appendDistinctString(entry.notes, "Lecture contradictoire avec le type de pièce détecté. À confirmer sur place.")
        };
    });

    COST_SENSITIVE_LABELS.forEach((label) => {
        const entry = elements[label];

        if (!entry?.present || !entry.description) {
            return;
        }

        const guardrailMessages = [];

        if (entry.confidence !== "high") {
            guardrailMessages.push("Lecture visuelle partielle. À confirmer avant chiffrage.");
        }

        if (!hasEvidenceKeyword(entry.description, MATERIAL_EVIDENCE_KEYWORDS[label] || [])) {
            if (label === "Armoires") {
                guardrailMessages.push("Configuration hautes/basses, matériau et finition exacts à confirmer avant chiffrage.");
            } else if (label === "Comptoirs" || label === "Comptoir lavabo") {
                guardrailMessages.push("Matériau exact du comptoir à confirmer avant chiffrage.");
            } else if (label === "Dosseret" || label === "Plancher") {
                guardrailMessages.push("Format et matériau exacts à confirmer avant chiffrage.");
            } else if (label === "Éclairage") {
                guardrailMessages.push("Nombre et type de luminaires à confirmer avant chiffrage.");
            } else {
                guardrailMessages.push("Finition exacte à confirmer avant chiffrage.");
            }
        }

        if (guardrailMessages.length === 0) {
            return;
        }

        const combinedMessage = `${label}: ${guardrailMessages.join(" ")}`.trim();
        costGuardrails.push(createValidationIssue({ severity: entry.confidence === "low" ? "high" : "medium", label, message: combinedMessage }));
        warnings = appendDistinctArrayValue(warnings, combinedMessage);
        elements[label] = {
            ...entry,
            notes: guardrailMessages.reduce((note, message) => appendDistinctString(note, message), entry.notes)
        };
    });

    if (effectiveRoomKind === "kitchen") {
        const sinkEntry = elements["Évier"];
        const faucetEntry = elements.Robinetterie;
        const cabinetEntry = elements.Armoires;
        const countertopEntry = elements.Comptoirs;
        const backsplashEntry = elements.Dosseret;

        if (sinkEntry?.present && sinkEntry.description && (!faucetEntry?.present || !faucetEntry?.description)) {
            const message = "Robinetterie absente ou trop faible alors qu'un évier visible suggère une seconde vérification ciblée.";
            costGuardrails.push(createValidationIssue({ severity: "high", label: "Robinetterie", message }));
            warnings = appendDistinctArrayValue(warnings, message);
            elements.Robinetterie = {
                ...(faucetEntry || {}),
                label: "Robinetterie",
                present: Boolean(faucetEntry?.present),
                description: faucetEntry?.description || "",
                confidence: faucetEntry?.confidence || "low",
                material: faucetEntry?.material || "",
                finish: faucetEntry?.finish || "",
                color: faucetEntry?.color || "",
                style: faucetEntry?.style || "",
                count: faucetEntry?.count || "",
                format: faucetEntry?.format || "",
                notes: appendDistinctString(faucetEntry?.notes, "Relecture ciblée requise: évier visible sans robinetterie fiable.")
            };
        }

        if (cabinetEntry?.present && cabinetEntry.description && !hasEvidenceKeyword(`${cabinetEntry.description} ${cabinetEntry.count} ${cabinetEntry.format}`, ["hautes", "basses", "upper", "base", "murales", "modules"])) {
            const message = "Armoires visibles, mais la lecture ne distingue pas assez clairement les modules hauts/bas ou le run principal.";
            costGuardrails.push(createValidationIssue({ severity: cabinetEntry.confidence === "low" ? "high" : "medium", label: "Armoires", message }));
            warnings = appendDistinctArrayValue(warnings, message);
            elements.Armoires = {
                ...cabinetEntry,
                notes: appendDistinctString(cabinetEntry.notes, "Préciser modules hauts/bas et longueur approximative du run pour fiabiliser le chiffrage.")
            };
        }

        if (countertopEntry?.present && countertopEntry.description && cabinetEntry?.present && cabinetEntry.description && (!backsplashEntry?.present || !backsplashEntry?.description)) {
            const message = "Dosseret non confirmé malgré un ensemble armoires + comptoir visible; la zone murale mérite une vérification analytique.";
            costGuardrails.push(createValidationIssue({ severity: "medium", label: "Dosseret", message }));
            warnings = appendDistinctArrayValue(warnings, message);
            elements.Dosseret = {
                ...(backsplashEntry || {}),
                label: "Dosseret",
                present: Boolean(backsplashEntry?.present),
                description: backsplashEntry?.description || "",
                confidence: backsplashEntry?.confidence || "low",
                material: backsplashEntry?.material || "",
                finish: backsplashEntry?.finish || "",
                color: backsplashEntry?.color || "",
                style: backsplashEntry?.style || "",
                count: backsplashEntry?.count || "",
                format: backsplashEntry?.format || "",
                notes: appendDistinctString(backsplashEntry?.notes, "Vérifier explicitement la présence et le format du dosseret.")
            };
        }
    }

    if (effectiveRoomKind === "bathroom") {
        const vanityEntry = elements["Meuble lavabo"];
        const sinkEntry = elements.Lavabo;
        const mirrorEntry = elements.Miroir;
        const medicineCabinetEntry = elements.Pharmacie;
        const wallTileEntry = elements["Tuiles murales"];
        const showerEntry = elements.Douche;
        const bathEntry = elements.Bain;
        const lightingEntry = elements["Éclairage"];

        if ((vanityEntry?.present && vanityEntry.description) || (sinkEntry?.present && sinkEntry.description)) {
            if (!mirrorEntry?.present || !mirrorEntry?.description) {
                const message = "Miroir non confirmé malgré une zone vanité visible; refaire une lecture ciblée du plan miroir et des surfaces réfléchissantes.";
                costGuardrails.push(createValidationIssue({ severity: "medium", label: "Miroir", message }));
                warnings = appendDistinctArrayValue(warnings, message);
                elements.Miroir = {
                    ...(mirrorEntry || {}),
                    label: "Miroir",
                    present: Boolean(mirrorEntry?.present),
                    description: mirrorEntry?.description || "",
                    confidence: mirrorEntry?.confidence || "low",
                    material: mirrorEntry?.material || "",
                    finish: mirrorEntry?.finish || "",
                    color: mirrorEntry?.color || "",
                    style: mirrorEntry?.style || "",
                    count: mirrorEntry?.count || "",
                    format: mirrorEntry?.format || "",
                    notes: appendDistinctString(mirrorEntry?.notes, "Vérifier explicitement le miroir et l'éclairage intégré autour de la vanité.")
                };
            }

            if (!lightingEntry?.present || !lightingEntry?.description) {
                const message = "Éclairage vanité non confirmé; vérifier miroir DEL, appliques ou barre lumineuse dans la zone lavabo.";
                costGuardrails.push(createValidationIssue({ severity: "medium", label: "Éclairage", message }));
                warnings = appendDistinctArrayValue(warnings, message);
                elements["Éclairage"] = {
                    ...(lightingEntry || {}),
                    label: "Éclairage",
                    present: Boolean(lightingEntry?.present),
                    description: lightingEntry?.description || "",
                    confidence: lightingEntry?.confidence || "low",
                    material: lightingEntry?.material || "",
                    finish: lightingEntry?.finish || "",
                    color: lightingEntry?.color || "",
                    style: lightingEntry?.style || "",
                    count: lightingEntry?.count || "",
                    format: lightingEntry?.format || "",
                    notes: appendDistinctString(lightingEntry?.notes, "Relecture ciblée requise pour l'éclairage miroir, les appliques ou les DEL intégrées.")
                };
            }
        }

        if ((showerEntry?.present && showerEntry.description) || (bathEntry?.present && bathEntry.description) || (vanityEntry?.present && vanityEntry.description)) {
            if (!wallTileEntry?.present || !wallTileEntry?.description) {
                const message = "Tuiles murales non confirmées malgré une zone humide ou vanité visible; vérifier les surfaces verticales carrelées et le contour bain/douche.";
                costGuardrails.push(createValidationIssue({ severity: "high", label: "Tuiles murales", message }));
                warnings = appendDistinctArrayValue(warnings, message);
                elements["Tuiles murales"] = {
                    ...(wallTileEntry || {}),
                    label: "Tuiles murales",
                    present: Boolean(wallTileEntry?.present),
                    description: wallTileEntry?.description || "",
                    confidence: wallTileEntry?.confidence || "low",
                    material: wallTileEntry?.material || "",
                    finish: wallTileEntry?.finish || "",
                    color: wallTileEntry?.color || "",
                    style: wallTileEntry?.style || "",
                    count: wallTileEntry?.count || "",
                    format: wallTileEntry?.format || "",
                    notes: appendDistinctString(wallTileEntry?.notes, "Vérifier explicitement les murs carrelés, le contour bain/douche et le mur derrière la vanité.")
                };
            }
        }

        if (wallTileEntry?.present && wallTileEntry.description && !hasEvidenceKeyword(`${wallTileEntry.description} ${wallTileEntry.count} ${wallTileEntry.format}`, MATERIAL_EVIDENCE_KEYWORDS["Tuiles murales"] || [])) {
            const message = "Tuiles murales visibles, mais matériau, format ou style insuffisamment décrits pour fiabiliser l'analyse.";
            costGuardrails.push(createValidationIssue({ severity: wallTileEntry.confidence === "low" ? "high" : "medium", label: "Tuiles murales", message }));
            warnings = appendDistinctArrayValue(warnings, message);
            elements["Tuiles murales"] = {
                ...wallTileEntry,
                notes: appendDistinctString(wallTileEntry.notes, "Préciser matériau, format et style de pose des tuiles murales.")
            };
        }

        if (mirrorEntry?.present && /led|del|halo|retro eclaire|rétro éclairé|backlit/i.test(`${mirrorEntry.description} ${mirrorEntry.notes}`) && (!lightingEntry?.present || !lightingEntry?.description)) {
            const message = "Miroir lumineux détecté sans entrée Éclairage fiable; conserver l'information LED aussi dans Éclairage.";
            costGuardrails.push(createValidationIssue({ severity: "medium", label: "Éclairage", message }));
            warnings = appendDistinctArrayValue(warnings, message);
        }

        if (!medicineCabinetEntry?.present && /(colonne|tower|storage|rangement|pharmacie|medicine cabinet|mirror cabinet)/i.test(`${vanityEntry?.description || ""} ${mirrorEntry?.description || ""} ${mirrorEntry?.notes || ""}`)) {
            const message = "Rangement fixe près de la vanité potentiellement sous-décrit; vérifier pharmacie, armoire miroir ou colonne latérale.";
            costGuardrails.push(createValidationIssue({ severity: "medium", label: "Pharmacie", message }));
            warnings = appendDistinctArrayValue(warnings, message);
            elements.Pharmacie = {
                ...(medicineCabinetEntry || {}),
                label: "Pharmacie",
                present: Boolean(medicineCabinetEntry?.present),
                description: medicineCabinetEntry?.description || "",
                confidence: medicineCabinetEntry?.confidence || "low",
                material: medicineCabinetEntry?.material || "",
                finish: medicineCabinetEntry?.finish || "",
                color: medicineCabinetEntry?.color || "",
                style: medicineCabinetEntry?.style || "",
                count: medicineCabinetEntry?.count || "",
                format: medicineCabinetEntry?.format || "",
                notes: appendDistinctString(medicineCabinetEntry?.notes, "Vérifier pharmacie, meuble miroir ou colonne de rangement fixe adjacente à la vanité.")
            };
        }

        if (showerEntry?.present && showerEntry.description && bathEntry?.present && bathEntry.description) {
            const showerDesc = normalizeText(showerEntry.description || "");
            const standaloneShowerCues = /(walk.?in|italienne|base acrylique|base ceramique|base de douche|receveur|douche autonome|standalone|separate shower|cabine|stall|neo.?angle|coin douche|douche d.?angle|sans bain)/;
            const isStandaloneShower = standaloneShowerCues.test(showerDesc);

            if (!isStandaloneShower) {
                const combinedDesc = `${bathEntry.description}, avec pommeau de douche`;
                elements.Bain = {
                    ...bathEntry,
                    description: combinedDesc,
                    notes: appendDistinctString(bathEntry.notes, "Bain-douche détecté: le bain inclut la robinetterie douche. Douche autonome retirée pour éviter le double comptage.")
                };
                elements.Douche = {
                    ...showerEntry,
                    present: false,
                    description: "",
                    confidence: "low",
                    notes: "Reclassé comme bain-douche. Pas de douche autonome détectée."
                };
                const message = "Douche et Bain détectés simultanément sans indice de douche autonome; reclassé comme bain-douche.";
                warnings = appendDistinctArrayValue(warnings, message);
            }
        }
    }

    const issueScore = issues.reduce((score, issue) => score + (issue.severity === "high" ? 2 : 1), 0);
    const guardrailScore = costGuardrails.reduce((score, issue) => score + (issue.severity === "high" ? 2 : 1), 0);
    const status = issueScore >= 2 ? "review" : (issueScore > 0 || guardrailScore >= 3 ? "caution" : "verified");
    const costReadiness = issueScore > 0 || guardrailScore >= 2
        ? "manual-validation"
        : guardrailScore === 1
            ? "review-before-pricing"
            : "ready";

    return {
        ...result,
        roomType: effectiveRoomType,
        warnings,
        elements,
        spatialLayout: {
            placements: derivedPlacements
        },
        validation: {
            status,
            costReadiness,
            effectiveRoomKind,
            analysisKind,
            issues,
            costGuardrails,
            summary: buildValidationSummary(status, costReadiness, issues, costGuardrails)
        }
    };
}

function normalizeStructuredVisionResult(rawValue, payload, analysisKind = "photo") {
    const parsedValue = parseJsonObjectFromText(rawValue) || {};
    const elements = normalizeElements(parsedValue.elements);

    return {
        roomType: normalizeRoomType(parsedValue.roomType, payload.roomKind),
        roomTypeConfidence: normalizeConfidence(parsedValue.roomTypeConfidence),
        summary: String(parsedValue.summary || "").trim(),
        cameraViewpoint: String(parsedValue.cameraViewpoint || "").trim(),
        framing: String(parsedValue.framing || "").trim(),
        visibleProgram: String(parsedValue.visibleProgram || "").trim(),
        roomShell: String(parsedValue.roomShell || "").trim(),
        openings: normalizeVisibleOpenings(parsedValue.openings),
        excludedObjects: normalizeStringArray(parsedValue.excludedObjects),
        absentElements: normalizeStringArray(parsedValue.absentElements).map((entry) => findCanonicalElementLabel(entry) || entry),
        editableZones: normalizeStringArray(parsedValue.editableZones).map((entry) => findCanonicalElementLabel(entry) || entry),
        boardScope: normalizeStringArray(parsedValue.boardScope).map((entry) => findCanonicalElementLabel(entry) || entry),
        warnings: normalizeStringArray(parsedValue.warnings),
        spatialLayout: {
            placements: normalizeSpatialPlacements(parsedValue?.spatialLayout?.placements)
        },
        elements,
        analysisKind
    };
}

function normalizeStructuredProductReferenceResult(rawValue, payload = {}) {
    const parsedValue = parseJsonObjectFromText(rawValue) || {};
    const explicitTargetElement = findCanonicalElementLabel(parsedValue.targetElement);
    const roomTypeFit = resolveProductRoomTypeFit({
        rawRoomTypeFit: parsedValue.roomTypeFit,
        productTitle: parsedValue.productTitle,
        sourceTitle: payload.sourceTitle,
        category: parsedValue.category,
        summary: parsedValue.summary,
        note: payload.note,
        targetElement: explicitTargetElement,
        preferredTargetElement: payload.preferredTargetElement,
        fallbackRoomKind: payload.roomKind
    });
    const summary = String(parsedValue.summary || "").trim();
    const category = String(parsedValue.category || "").trim();
    const inferredTargetElement = inferProductReferenceTargetElement({
        productTitle: parsedValue.productTitle,
        sourceTitle: payload.sourceTitle,
        category,
        summary,
        note: payload.note,
        preferredTargetElement: payload.preferredTargetElement,
        roomKind: roomTypeFit === "bathroom"
            ? "bathroom"
            : roomTypeFit === "kitchen"
                ? "kitchen"
                : payload.roomKind
    });
    const targetElement = selectProductReferenceTargetElement({
        explicitTargetElement,
        inferredTargetElement,
        preferredTargetElement: payload.preferredTargetElement,
        roomTypeFit,
        fallbackRoomKind: payload.roomKind
    });

    let shape = String(parsedValue.shape || "").trim();
    let pattern = String(parsedValue.pattern || "").trim();
    let appearanceSignature = String(parsedValue.appearanceSignature || "").trim();
    let silhouette = String(parsedValue.silhouette || "").trim();
    let patternScale = String(parsedValue.patternScale || "").trim();
    let mountingStyle = String(parsedValue.mountingStyle || "").trim();
    let replacementInstruction = String(parsedValue.replacementInstruction || "").trim();
    let warnings = normalizeStringArray(parsedValue.warnings);
    let avoidTraits = normalizeStringArray(parsedValue.avoidTraits);
    let keyAttributes = normalizeStringArray(parsedValue.keyAttributes);
    let searchKeywords = normalizeStringArray(parsedValue.searchKeywords);

    const formatCue = parseExplicitTileFormatCue([
        payload.sourceTitle,
        payload.note,
        parsedValue.productTitle,
        category,
        summary,
        appearanceSignature
    ].filter(Boolean).join(" "));

    if (formatCue?.isSquare && formatCue.isLargeFormat) {
        shape = "carré";

        if (!silhouette || hasDecorativeLayoutCue(silhouette)) {
            silhouette = `grand carré ${formatCue.label}`;
        }

        if (!patternScale || /(petit|mosaic|mosai|subway|hex|repetitif)/i.test(patternScale)) {
            patternScale = "grand format";
        }

        if (!pattern || hasDecorativeLayoutCue(pattern) || /(hex|mosaic|mosai|metro|subway)/i.test(pattern)) {
            pattern = `tuile carrée ${formatCue.label}`;
        }

        if (!appearanceSignature || hasDecorativeLayoutCue(appearanceSignature)) {
            appearanceSignature = `large ${formatCue.label} square tile with straight edges, broad face coverage, and a clean aligned grid`;
        }

        if (!mountingStyle || hasDecorativeLayoutCue(mountingStyle)) {
            mountingStyle = "pose droite";
        }

        if (hasDecorativeLayoutCue(`${pattern} ${mountingStyle} ${replacementInstruction}`)) {
            replacementInstruction = "";
            warnings = appendDistinctArrayValue(warnings, `La lecture a privilegié le format carré ${formatCue.label} plutôt qu'une pose décorative non confirmée.`);
        }

        avoidTraits = appendDistinctArrayValue(avoidTraits, "pas de pose chevron");
        avoidTraits = appendDistinctArrayValue(avoidTraits, "pas de pose herringbone");
        keyAttributes = appendDistinctArrayValue(keyAttributes, `format ${formatCue.label}`);
        keyAttributes = appendDistinctArrayValue(keyAttributes, "grand format carré");
        searchKeywords = appendDistinctArrayValue(searchKeywords, `tuile carrée ${formatCue.label}`);
    }

    return {
        productTitle: String(parsedValue.productTitle || payload.sourceTitle || "").trim(),
        merchantName: String(parsedValue.merchantName || payload.merchantName || "").trim(),
        brand: String(parsedValue.brand || "").trim(),
        collection: String(parsedValue.collection || "").trim(),
        roomTypeFit,
        targetElement,
        category,
        summary,
        material: String(parsedValue.material || "").trim(),
        finish: String(parsedValue.finish || "").trim(),
        dominantColor: String(parsedValue.dominantColor || parsedValue.color || "").trim(),
        secondaryColors: normalizeStringArray(parsedValue.secondaryColors),
        style: String(parsedValue.style || "").trim(),
        shape,
        pattern,
        appearanceSignature,
        silhouette,
        finishReflectance: String(parsedValue.finishReflectance || "").trim(),
        patternScale,
        surfaceVariation: String(parsedValue.surfaceVariation || "").trim(),
        edgeProfile: String(parsedValue.edgeProfile || "").trim(),
        mountingStyle,
        avoidTraits,
        keyAttributes,
        installationNotes: normalizeStringArray(parsedValue.installationNotes),
        searchKeywords,
        replacementInstruction,
        confidence: normalizeConfidence(parsedValue.confidence),
        warnings
    };
}

function normalizeVisibleOpeningEntries(value) {
    return normalizeStringArray(value)
        .map((entry) => String(entry || "").trim())
        .filter(Boolean)
        .slice(0, 6);
}

function normalizeVisibleOpenings(value) {
    return {
        doors: normalizeVisibleOpeningEntries(value?.doors),
        windows: normalizeVisibleOpeningEntries(value?.windows)
    };
}

function buildLegacyPhotoAnalysisText(result) {
    const cabinetPlacement = result?.spatialLayout?.placements?.Armoires;
    const cabinetModuleSummary = Array.isArray(cabinetPlacement?.cabinetModules) && cabinetPlacement.cabinetModules.length > 0
        ? cabinetPlacement.cabinetModules
            .map((module) => [module.type || "module", module.widthFeet ? `${module.widthFeet} pi` : "", module.note || ""]
                .filter(Boolean)
                .join(" "))
            .join("; ")
        : "";
    const visibleElements = Object.values(result.elements)
        .filter((entry) => entry.present && entry.description)
        .map((entry) => `${entry.label}: ${entry.description}`);
    const materials = Object.values(result.elements)
        .filter((entry) => entry.present && entry.description)
        .slice(0, 8)
        .map((entry) => `${entry.label}: ${entry.description}`);

    return [
        `Type de piece: ${result.roomType === "kitchenette" ? "cuisinette" : result.roomType === "kitchen" ? "cuisine" : result.roomType === "bathroom" ? "salle de bain" : "autre"}`,
        result.summary ? `Resume spatial: ${result.summary}` : "",
        result.cameraViewpoint ? `Point de vue: ${result.cameraViewpoint}` : "",
        result.framing ? `Cadrage: ${result.framing}` : "",
        result.visibleProgram ? `Organisation visible: ${result.visibleProgram}` : "",
        result.roomShell ? `Coque visible: ${result.roomShell}` : "",
        result?.openings?.doors?.length > 0 ? `Portes visibles: ${result.openings.doors.join("; ")}` : "",
        result?.openings?.windows?.length > 0 ? `Fenetres visibles: ${result.openings.windows.join("; ")}` : "",
        Object.keys(result?.spatialLayout?.placements || {}).length > 0 ? `Repères spatiaux: ${Object.entries(result.spatialLayout.placements).map(([label, placement]) => `${label} ${placement.wallRelation || "unknown"}${placement.runLengthFeet ? ` ${placement.runLengthFeet} pi` : ""}`).join("; ")}` : "",
        cabinetModuleSummary ? `Modules d'armoires: ${cabinetModuleSummary}` : "",
        visibleElements.length > 0 ? `Elements fixes visibles: ${visibleElements.join("; ")}` : "Elements fixes visibles: a valider",
        materials.length > 0 ? `Materiaux et finis visibles: ${materials.join("; ")}` : "Materiaux et finis visibles: a valider",
        result.excludedObjects.length > 0 ? `Elements absents ou exclus: ${result.excludedObjects.join(", ")}` : "",
        result.editableZones.length > 0 ? `Zones modifiables: ${result.editableZones.join(", ")}` : ""
    ].filter(Boolean).join("\n");
}

function isRelevantElementForRoom(label, roomKind) {
    if (roomKind === "bathroom") {
        return getRoomElementLabels("bathroom").includes(label);
    }

    return getRoomElementLabels("kitchen").includes(label);
}

function buildStructuredBoardEntryValue(entry) {
    const structuredDetails = [
        entry?.material,
        entry?.color,
        entry?.finish,
        entry?.style,
        entry?.pattern,
        entry?.shape,
        entry?.count,
        entry?.format
    ]
        .map((value) => String(value || "").trim())
        .filter(Boolean);
    const uniqueDetails = Array.from(new Set(structuredDetails));
    const description = String(entry?.description || "").trim();

    if (uniqueDetails.length === 0) {
        return description;
    }

    const normalizedDescription = normalizeText(description);
    const missingDetails = uniqueDetails.filter((detail) => !normalizedDescription.includes(normalizeText(detail)));

    return [description, ...missingDetails].filter(Boolean).join(" • ");
}

function buildMaterialBoardFromStructuredAnalysis(result, roomKind, options = {}) {
    const effectiveRoomKind = options?.detectedRoomKind || roomKind;
    const relevantLabels = getRoomElementLabels(effectiveRoomKind === "bathroom" ? "bathroom" : "kitchen");

    return relevantLabels
        .map((label) => enrichStructuredElementEntry(result.elements[label]))
        .filter((entry) => entry?.present && entry.description)
        .map((entry) => ({
            categoryName: entry.label === "Dosseret" && effectiveRoomKind !== "bathroom" ? "Dosseret" : entry.label,
            value: buildStructuredBoardEntryValue(entry),
            details: [entry.material, entry.color, entry.finish, entry.style, entry.pattern, entry.shape, entry.count, entry.format].filter(Boolean).join(" • "),
            confidence: entry.confidence,
            confidenceLabel: entry.confidence === "high" ? "Fiabilité élevée" : entry.confidence === "low" ? "À valider" : "Fiabilité moyenne",
            notes: entry.notes || "",
            material: entry.material || "",
            finish: entry.finish || "",
            color: entry.color || "",
            style: entry.style || "",
            count: entry.count || "",
            format: entry.format || "",
            pattern: entry.pattern || "",
            shape: entry.shape || "",
            appearanceSignature: entry.appearanceSignature || "",
            finishReflectance: entry.finishReflectance || "",
            patternScale: entry.patternScale || "",
            surfaceVariation: entry.surfaceVariation || "",
            edgeProfile: entry.edgeProfile || "",
            searchKeywords: normalizeStringArray(entry.searchKeywords)
        }));
}

function getElementDetailScore(entry, label = "") {
    if (!entry || typeof entry !== "object") {
        return 0;
    }

    const confidenceWeight = entry.confidence === "high" ? 6 : entry.confidence === "medium" ? 3 : 1;
    const detailFields = [
        entry.material,
        entry.finish,
        entry.color,
        entry.style,
        entry.count,
        entry.format,
        entry.pattern,
        entry.shape,
        entry.appearanceSignature,
        entry.finishReflectance,
        entry.patternScale,
        entry.surfaceVariation,
        entry.edgeProfile
    ]
        .filter((value) => String(value || "").trim()).length;
    const description = String(entry.description || "").trim();
    const descriptionTokens = tokenizeDescriptionForComparison(description).length;
    const evidenceWeight = hasEvidenceKeyword([description, entry.count, entry.format].filter(Boolean).join(" "), MATERIAL_EVIDENCE_KEYWORDS[label] || []) ? 3 : 0;
    return (entry.present ? 4 : 0) + confidenceWeight + detailFields + Math.min(descriptionTokens, 8) + evidenceWeight;
}

function mergeElementEntries(baseEntry, auditEntry, label = "") {
    const normalizedBaseEntry = baseEntry && typeof baseEntry === "object" ? baseEntry : {
        label,
        present: false,
        description: "",
        confidence: "low",
        material: "",
        finish: "",
        color: "",
        style: "",
        count: "",
        format: "",
        pattern: "",
        shape: "",
        appearanceSignature: "",
        finishReflectance: "",
        patternScale: "",
        surfaceVariation: "",
        edgeProfile: "",
        searchKeywords: [],
        notes: ""
    };
    const normalizedAuditEntry = auditEntry && typeof auditEntry === "object" ? auditEntry : null;

    if (!normalizedAuditEntry) {
        return normalizedBaseEntry;
    }

    if (normalizedAuditEntry.present && !normalizedBaseEntry.present) {
        return enrichStructuredElementEntry({ ...normalizedBaseEntry, ...normalizedAuditEntry, label });
    }

    const baseScore = getElementDetailScore(normalizedBaseEntry, label);
    const auditScore = getElementDetailScore(normalizedAuditEntry, label);
    const shouldPreferAuditDescription = normalizedAuditEntry.present
        && (auditScore > baseScore || (!normalizedBaseEntry.description && Boolean(normalizedAuditEntry.description)));

    return enrichStructuredElementEntry({
        ...normalizedBaseEntry,
        label,
        present: normalizedBaseEntry.present || normalizedAuditEntry.present,
        description: shouldPreferAuditDescription ? normalizedAuditEntry.description : (normalizedBaseEntry.description || normalizedAuditEntry.description || ""),
        confidence: auditScore >= baseScore ? (normalizedAuditEntry.confidence || normalizedBaseEntry.confidence) : (normalizedBaseEntry.confidence || normalizedAuditEntry.confidence),
        material: normalizedAuditEntry.material || normalizedBaseEntry.material || "",
        finish: normalizedAuditEntry.finish || normalizedBaseEntry.finish || "",
        color: normalizedAuditEntry.color || normalizedBaseEntry.color || "",
        style: normalizedAuditEntry.style || normalizedBaseEntry.style || "",
        count: normalizedAuditEntry.count || normalizedBaseEntry.count || "",
        format: normalizedAuditEntry.format || normalizedBaseEntry.format || "",
        pattern: normalizedAuditEntry.pattern || normalizedBaseEntry.pattern || "",
        shape: normalizedAuditEntry.shape || normalizedBaseEntry.shape || "",
        appearanceSignature: normalizedAuditEntry.appearanceSignature || normalizedBaseEntry.appearanceSignature || "",
        finishReflectance: normalizedAuditEntry.finishReflectance || normalizedBaseEntry.finishReflectance || "",
        patternScale: normalizedAuditEntry.patternScale || normalizedBaseEntry.patternScale || "",
        surfaceVariation: normalizedAuditEntry.surfaceVariation || normalizedBaseEntry.surfaceVariation || "",
        edgeProfile: normalizedAuditEntry.edgeProfile || normalizedBaseEntry.edgeProfile || "",
        searchKeywords: mergeDistinctStringArrays(normalizedBaseEntry.searchKeywords, normalizedAuditEntry.searchKeywords),
        notes: appendDistinctString(normalizedBaseEntry.notes, normalizedAuditEntry.notes)
    });
}

function mergeStructuredVisionResults(baseResult, auditResult, payload = {}, analysisKind = "photo") {
    if (!auditResult || typeof auditResult !== "object") {
        return applyBusinessValidationLayer(baseResult, payload, analysisKind);
    }

    const mergedElements = ALL_ELEMENT_LABELS.reduce((accumulator, label) => {
        accumulator[label] = mergeElementEntries(baseResult?.elements?.[label], auditResult?.elements?.[label], label);
        return accumulator;
    }, {});

    const mergedResult = {
        ...baseResult,
        roomType: auditResult.roomType || baseResult.roomType,
        roomTypeConfidence: auditResult.roomTypeConfidence === "high"
            ? "high"
            : (baseResult.roomTypeConfidence || auditResult.roomTypeConfidence || "medium"),
        summary: baseResult.summary || auditResult.summary || "",
        cameraViewpoint: baseResult.cameraViewpoint || auditResult.cameraViewpoint || "",
        visibleProgram: baseResult.visibleProgram || auditResult.visibleProgram || "",
        excludedObjects: Array.from(new Set([...(baseResult.excludedObjects || []), ...(auditResult.excludedObjects || [])])),
        absentElements: Array.from(new Set([...(baseResult.absentElements || []), ...(auditResult.absentElements || [])])),
        editableZones: Array.from(new Set([...(baseResult.editableZones || []), ...(auditResult.editableZones || [])])),
        boardScope: Array.from(new Set([...(baseResult.boardScope || []), ...(auditResult.boardScope || [])])),
        warnings: Array.from(new Set([...(baseResult.warnings || []), ...(auditResult.warnings || [])])),
        spatialLayout: {
            placements: {
                ...(baseResult?.spatialLayout?.placements || {}),
                ...(auditResult?.spatialLayout?.placements || {})
            }
        },
        elements: mergedElements,
        analysisKind
    };

    return applyBusinessValidationLayer(mergedResult, payload, analysisKind);
}

function normalizeDescriptionForComparison(value) {
    return normalizeText(value).replace(/\s+/g, " ").trim();
}

function tokenizeDescriptionForComparison(value) {
    return normalizeDescriptionForComparison(value)
        .split(" ")
        .map((token) => token.trim())
        .filter((token) => token && !COMPARISON_STOPWORDS.has(token));
}

function buildComparisonSignature(value) {
    const normalizedValue = normalizeDescriptionForComparison(value);

    return {
        tokens: tokenizeDescriptionForComparison(value),
        colors: COMPARISON_SIGNATURE_GROUPS.colors.filter((token) => normalizedValue.includes(normalizeText(token))),
        materials: COMPARISON_SIGNATURE_GROUPS.materials.filter((token) => normalizedValue.includes(normalizeText(token))),
        patterns: COMPARISON_SIGNATURE_GROUPS.patterns.filter((token) => normalizedValue.includes(normalizeText(token))),
        finishes: COMPARISON_SIGNATURE_GROUPS.finishes.filter((token) => normalizedValue.includes(normalizeText(token)))
    };
}

function computeTokenOverlapScore(leftTokens = [], rightTokens = []) {
    const leftSet = new Set(leftTokens);
    const rightSet = new Set(rightTokens);

    if (leftSet.size === 0 && rightSet.size === 0) {
        return 1;
    }

    const intersectionCount = Array.from(leftSet).filter((token) => rightSet.has(token)).length;
    const denominator = Math.max(leftSet.size, rightSet.size, 1);

    return intersectionCount / denominator;
}

function haveConflictingSignatureValues(beforeValues = [], afterValues = []) {
    if (beforeValues.length === 0 || afterValues.length === 0) {
        return false;
    }

    return beforeValues.every((value) => !afterValues.includes(value))
        && afterValues.every((value) => !beforeValues.includes(value));
}

function descriptionsShouldBeConsideredEquivalent(beforeEntry, afterEntry) {
    const beforeDescription = beforeEntry?.present && beforeEntry?.description ? beforeEntry.description : "";
    const afterDescription = afterEntry?.present && afterEntry?.description ? afterEntry.description : "";
    const normalizedBefore = normalizeDescriptionForComparison(beforeDescription);
    const normalizedAfter = normalizeDescriptionForComparison(afterDescription);

    if (normalizedBefore === normalizedAfter) {
        return true;
    }

    if (!normalizedBefore || !normalizedAfter) {
        return false;
    }

    if (normalizedBefore.includes(normalizedAfter) || normalizedAfter.includes(normalizedBefore)) {
        return true;
    }

    const beforeSignature = buildComparisonSignature(beforeDescription);
    const afterSignature = buildComparisonSignature(afterDescription);
    const overlapScore = computeTokenOverlapScore(beforeSignature.tokens, afterSignature.tokens);
    const hasConflictingSignals = ["colors", "materials", "patterns", "finishes"]
        .some((groupName) => haveConflictingSignatureValues(beforeSignature[groupName], afterSignature[groupName]));

    if (hasConflictingSignals) {
        return false;
    }

    const confidencePair = [String(beforeEntry?.confidence || ""), String(afterEntry?.confidence || "")];
    const hasHighConfidence = confidencePair.includes("high");
    const requiredScore = hasHighConfidence ? 0.6 : 0.45;

    return overlapScore >= requiredScore;
}

function createNarrativeComparisonEntry(value) {
    const description = String(value || "").trim();

    return {
        present: Boolean(description),
        description,
        confidence: "medium"
    };
}

function narrativeValuesShouldBeConsideredEquivalent(beforeValue, afterValue) {
    const beforeDescription = String(beforeValue || "").trim();
    const afterDescription = String(afterValue || "").trim();

    if (!beforeDescription && !afterDescription) {
        return true;
    }

    if (!beforeDescription || !afterDescription) {
        return false;
    }

    return descriptionsShouldBeConsideredEquivalent(
        createNarrativeComparisonEntry(beforeDescription),
        createNarrativeComparisonEntry(afterDescription)
    );
}

function inferVisibleOpeningsFromNarrative(result, openingType) {
    const openings = normalizeVisibleOpenings(result?.openings);
    const existingEntries = openingType === "doors" ? openings.doors : openings.windows;

    if (existingEntries.length > 0) {
        return existingEntries;
    }

    const narrative = normalizeText([
        result?.summary,
        result?.visibleProgram,
        result?.roomShell,
        result?.cameraViewpoint
    ].filter(Boolean).join(" "));

    if (!narrative) {
        return [];
    }

    if (openingType === "doors" && /(porte|portes|door|doors|entry|entree|entrée)/.test(narrative)) {
        return ["porte visible"];
    }

    if (openingType === "windows" && /(fenetre|fenetres|fenêtre|fenêtres|window|windows)/.test(narrative)) {
        return ["fenetre visible"];
    }

    return [];
}

function buildArchitectureSignalComparison({ signal, label, beforeValue = "", afterValue = "", severity = "medium" }) {
    const beforeDescription = String(beforeValue || "").trim();
    const afterDescription = String(afterValue || "").trim();
    const observed = Boolean(beforeDescription || afterDescription);

    return {
        signal,
        label,
        before: beforeDescription || "absent",
        after: afterDescription || "absent",
        changed: observed ? !narrativeValuesShouldBeConsideredEquivalent(beforeDescription, afterDescription) : false,
        severity,
        observed
    };
}

function buildArchitectureOpeningsComparison({ signal, label, beforeEntries = [], afterEntries = [], severity = "high" }) {
    const normalizedBeforeEntries = normalizeVisibleOpeningEntries(beforeEntries);
    const normalizedAfterEntries = normalizeVisibleOpeningEntries(afterEntries);
    const beforeDescription = normalizedBeforeEntries.join("; ");
    const afterDescription = normalizedAfterEntries.join("; ");
    const observed = normalizedBeforeEntries.length > 0 || normalizedAfterEntries.length > 0;
    const countsChanged = normalizedBeforeEntries.length !== normalizedAfterEntries.length;
    const descriptionsChanged = observed
        ? !narrativeValuesShouldBeConsideredEquivalent(beforeDescription, afterDescription)
        : false;

    return {
        signal,
        label,
        before: beforeDescription || "absent",
        after: afterDescription || "absent",
        changed: observed ? countsChanged || descriptionsChanged : false,
        severity,
        observed,
        beforeCount: normalizedBeforeEntries.length,
        afterCount: normalizedAfterEntries.length
    };
}

function buildArchitectureDrift(beforeResult, afterResult) {
    const comparisons = [
        buildArchitectureSignalComparison({
            signal: "camera-viewpoint",
            label: "Point de vue caméra",
            beforeValue: beforeResult?.cameraViewpoint,
            afterValue: afterResult?.cameraViewpoint,
            severity: "high"
        }),
        buildArchitectureSignalComparison({
            signal: "framing",
            label: "Cadrage et zoom",
            beforeValue: beforeResult?.framing,
            afterValue: afterResult?.framing,
            severity: "high"
        }),
        buildArchitectureSignalComparison({
            signal: "room-shell",
            label: "Coque et proportions de la piece",
            beforeValue: [beforeResult?.roomShell, beforeResult?.visibleProgram].filter(Boolean).join(" "),
            afterValue: [afterResult?.roomShell, afterResult?.visibleProgram].filter(Boolean).join(" "),
            severity: "high"
        }),
        buildArchitectureOpeningsComparison({
            signal: "visible-doors",
            label: "Portes visibles",
            beforeEntries: inferVisibleOpeningsFromNarrative(beforeResult, "doors"),
            afterEntries: inferVisibleOpeningsFromNarrative(afterResult, "doors"),
            severity: "high"
        }),
        buildArchitectureOpeningsComparison({
            signal: "visible-windows",
            label: "Fenetres visibles",
            beforeEntries: inferVisibleOpeningsFromNarrative(beforeResult, "windows"),
            afterEntries: inferVisibleOpeningsFromNarrative(afterResult, "windows"),
            severity: "high"
        })
    ].filter((entry) => entry.observed);
    const changedComparisons = comparisons.filter((entry) => entry.changed);
    const score = changedComparisons.reduce((total, entry) => total + (entry.severity === "high" ? 2 : 1), 0);
    const severity = score >= 4 ? "high" : score >= 2 ? "medium" : score > 0 ? "low" : "none";

    return {
        detected: changedComparisons.length > 0,
        severity,
        score,
        retryRecommended: score >= 2,
        changedSignals: changedComparisons.map((entry) => entry.signal),
        comparisons,
        summary: changedComparisons.length > 0
            ? `Derive architecturale detectee sur ${changedComparisons.map((entry) => entry.label.toLowerCase()).join(", ")}.`
            : "Aucune derive architecturale evidente detectee."
    };
}

function normalizePlacementSnapshot(placement = null) {
    if (!placement || typeof placement !== "object" || Array.isArray(placement)) {
        return {
            wallRelation: "unknown",
            alignment: "unknown",
            zone: ""
        };
    }

    return {
        wallRelation: String(placement.wallRelation || "").trim() || "unknown",
        alignment: String(placement.alignment || "").trim() || "unknown",
        zone: String(placement.zone || "").trim()
    };
}

function hasComparablePlacementCue(placement = null) {
    const normalizedPlacement = normalizePlacementSnapshot(placement);

    return normalizedPlacement.wallRelation !== "unknown"
        || normalizedPlacement.alignment !== "unknown"
        || Boolean(normalizedPlacement.zone);
}

function hasStructuredPlacementChange(beforePlacement = null, afterPlacement = null) {
    if (!hasComparablePlacementCue(beforePlacement) || !hasComparablePlacementCue(afterPlacement)) {
        return false;
    }

    const normalizedBefore = normalizePlacementSnapshot(beforePlacement);
    const normalizedAfter = normalizePlacementSnapshot(afterPlacement);

    if (
        normalizedBefore.wallRelation !== "unknown"
        && normalizedAfter.wallRelation !== "unknown"
        && normalizedBefore.wallRelation !== normalizedAfter.wallRelation
    ) {
        return true;
    }

    if (
        normalizedBefore.alignment !== "unknown"
        && normalizedAfter.alignment !== "unknown"
        && normalizedBefore.alignment !== normalizedAfter.alignment
    ) {
        return true;
    }

    return Boolean(normalizedBefore.zone && normalizedAfter.zone && normalizedBefore.zone !== normalizedAfter.zone);
}

function compareStructuredAnalyses(beforeResult, afterResult, roomKind) {
    const effectiveLabels = Array.from(new Set([
        ...getRoomElementLabels(roomKind),
        ...ALL_ELEMENT_LABELS.filter((label) => beforeResult.elements[label]?.present || afterResult.elements[label]?.present)
    ]));
    const comparisons = effectiveLabels
        .map((label) => {
            const beforeEntry = beforeResult.elements[label] || { present: false, description: "" };
            const afterEntry = afterResult.elements[label] || { present: false, description: "" };
            const beforeDescription = beforeEntry.present && beforeEntry.description ? beforeEntry.description : "absent";
            const afterDescription = afterEntry.present && afterEntry.description ? afterEntry.description : "absent";
            const beforePlacement = beforeResult?.spatialLayout?.placements?.[label] || null;
            const afterPlacement = afterResult?.spatialLayout?.placements?.[label] || null;
            const placementChanged = hasStructuredPlacementChange(beforePlacement, afterPlacement);
            const changed = beforeDescription === "absent" || afterDescription === "absent"
                ? normalizeDescriptionForComparison(beforeDescription) !== normalizeDescriptionForComparison(afterDescription)
                : (!descriptionsShouldBeConsideredEquivalent(beforeEntry, afterEntry) || placementChanged);

            return {
                element: label,
                before: beforeDescription,
                after: afterDescription,
                changed,
                placementChanged,
                confidence: beforeEntry.confidence === "low" && afterEntry.confidence === "low" ? "low" : afterEntry.confidence || beforeEntry.confidence || "medium"
            };
        })
        .filter((entry) => entry.before !== "absent" || entry.after !== "absent");
    const architectureDrift = buildArchitectureDrift(beforeResult, afterResult);

    return {
        changedElements: comparisons.filter((entry) => entry.changed).map((entry) => entry.element),
        comparisons,
        architectureDrift
    };
}

module.exports = {
    ALL_ELEMENT_LABELS,
    applyBusinessValidationLayer,
    buildJointComparisonPrompt,
    buildLegacyPhotoAnalysisText,
    buildMaterialBoardFromStructuredAnalysis,
    buildStructuredComparisonPrompt,
    buildStructuredPrecisionAuditPrompt,
    buildStructuredMaterialBoardPrompt,
    buildStructuredProductReferencePrompt,
    buildStructuredPhotoAnalysisPrompt,
    compareStructuredAnalyses,
    getRoomElementLabels,
    mergeStructuredVisionResults,
    normalizeRoomType,
    normalizeStructuredProductReferenceResult,
    normalizeStructuredVisionResult,
    parseJsonObjectFromText
};