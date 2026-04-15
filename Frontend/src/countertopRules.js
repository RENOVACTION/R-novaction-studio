const MAX_COST_RANGE_INCREASE_RATIO = 0.5;

function normalizeForMatching(value) {
    return String(value || "")
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase();
}

function normalizeComparableText(value) {
    return String(value || "")
        .replace(/\s+/g, " ")
        .trim();
}

function buildComparableQuery(parts, fallback = "") {
    const flattenedParts = parts
        .flatMap((part) => Array.isArray(part) ? part : [part])
        .map((part) => normalizeComparableText(part))
        .filter(Boolean);

    const seenParts = new Set();
    const uniqueParts = flattenedParts.filter((part) => {
        const normalizedPart = normalizeForMatching(part);

        if (!normalizedPart || seenParts.has(normalizedPart)) {
            return false;
        }

        seenParts.add(normalizedPart);
        return true;
    });

    return uniqueParts.join(" ") || fallback;
}

function createDirectCountertopComparableEntry(title, supplierName, href, note = "", price = 0) {
    return {
        title,
        supplierName,
        href,
        price: Number(price || 0) || 0,
        note
    };
}

function createCostRange(low, high) {
    const normalizedLow = Math.round(low || 0);
    let normalizedHigh = Math.round(high || 0);

    if (normalizedLow > 0 && normalizedHigh > normalizedLow) {
        normalizedHigh = Math.min(normalizedHigh, Math.round(normalizedLow * (1 + MAX_COST_RANGE_INCREASE_RATIO)));
    }

    if (normalizedLow < 0 && normalizedHigh < normalizedLow) {
        normalizedHigh = Math.max(normalizedHigh, -Math.round(Math.abs(normalizedLow) * (1 + MAX_COST_RANGE_INCREASE_RATIO)));
    }

    return {
        low: normalizedLow,
        high: normalizedHigh
    };
}

function getAnalyzedMaterialBoardItem(analyzedMaterialBoard = [], categoryName) {
    const normalizedCategoryName = normalizeForMatching(categoryName);

    return Array.isArray(analyzedMaterialBoard)
        ? analyzedMaterialBoard.find((item) => normalizeForMatching(item?.categoryName) === normalizedCategoryName)
        : null;
}

function isAnalyzedMaterialItemReliableForPricing(item) {
    if (!item || typeof item !== "object") {
        return false;
    }

    if (String(item?.confidence || "").trim().toLowerCase() === "low") {
        return false;
    }

    const normalizedNotes = normalizeForMatching(item?.notes || "");

    return !normalizedNotes.includes("avant chiffrage") && !normalizedNotes.includes("a confirmer") && !normalizedNotes.includes("a valider");
}

export function getCountertopMaterialFamily(materialSelection = "") {
    const normalizedSelection = normalizeForMatching(materialSelection);

    if (normalizedSelection.includes("marbre")) {
        return "marble";
    }

    if (normalizedSelection.includes("granit") || normalizedSelection.includes("granite")) {
        return "granite";
    }

    if (normalizedSelection.includes("quartz")) {
        return "quartz";
    }

    if (normalizedSelection.includes("dekton")) {
        return "dekton";
    }

    if (normalizedSelection.includes("stratif")) {
        return "laminate";
    }

    if (normalizedSelection.includes("bois") || normalizedSelection.includes("noyer") || normalizedSelection.includes("chene") || normalizedSelection.includes("chêne")) {
        return "wood";
    }

    return "generic";
}

export function getDirectCountertopSupplierUrl(supplierId, materialSelection = "") {
    const family = getCountertopMaterialFamily(materialSelection);

    if (supplierId === "graniteAuSommet") {
        if (family === "marble") {
            return "https://www.graniteausommet.com/comptoir-cuisine-marbre";
        }

        if (family === "quartz") {
            return "https://www.graniteausommet.com/comptoir-quartz-silestone-montreal-laval";
        }

        if (family === "granite") {
            return "https://www.graniteausommet.com/comptoir-cuisine-granite-quartz-montreal-laval";
        }

        if (family === "dekton") {
            return "https://www.graniteausommet.com/dekton";
        }

        return "https://www.graniteausommet.com/comptoirs-de-cuisine";
    }

    if (supplierId === "graniteMirage") {
        return "https://www.granitemirage.com/galerie";
    }

    if (supplierId === "formica") {
        return "https://www.formica.com/en-ca/campaigns/specialty-2024-indepth";
    }

    if (supplierId === "wilsonart") {
        return family === "quartz"
            ? "https://www.wilsonart.com/quartz"
            : "https://www.wilsonart.com/laminate-surfaces";
    }

    if (supplierId === "arborite") {
        return "https://www.arborite.com/commercialstones";
    }

    if (supplierId === "uniboard") {
        return "https://www.uniboard.com/en/design360";
    }

    return "";
}

export function getCountertopComparableSearchProfile(materialSelection = "") {
    const normalizedSelection = normalizeForMatching(materialSelection);
    const isBlack = normalizedSelection.includes("noir") || normalizedSelection.includes("black");
    const isWhite = normalizedSelection.includes("blanc") || normalizedSelection.includes("white");
    const isGray = normalizedSelection.includes("gris") || normalizedSelection.includes("grey") || normalizedSelection.includes("gray");
    const hasVeining = normalizedSelection.includes("veine") || normalizedSelection.includes("veined") || normalizedSelection.includes("calacatta");

    if (normalizedSelection.includes("marbre")) {
        return {
            family: "marble",
            baseQuery: "comptoir marbre cuisine",
            supplierBaseQuery: {
                stoneCompany: buildComparableQuery(["marbre", isBlack ? "noir" : null, isWhite ? "blanc" : null, isGray ? "gris" : null, hasVeining ? "veiné" : null, "slab"], "marbre slab"),
                graniteMirage: buildComparableQuery(["marbre", isBlack ? "noir" : null, isWhite ? "blanc" : null, hasVeining ? "veiné" : null, "slab"], "marbre slab"),
                queenGranite: buildComparableQuery(["marbre", isBlack ? "noir" : null, isWhite ? "blanc" : null, hasVeining ? "veiné" : null], "marbre"),
                pierresDuMonde: buildComparableQuery(["marbre", isBlack ? "noir" : null, isWhite ? "blanc" : null, hasVeining ? "veiné" : null, "dalle"], "marbre dalle"),
                graniteAuSommet: buildComparableQuery(["marbre", isBlack ? "noir" : null, isWhite ? "blanc" : null, hasVeining ? "veiné" : null], "marbre"),
                quartzGraniteMontreal: buildComparableQuery(["marbre", isBlack ? "noir" : null, isWhite ? "blanc" : null, hasVeining ? "veiné" : null], "marbre"),
                ciot: buildComparableQuery([isBlack ? "black marble slab" : "marble slab", isWhite ? "white" : null, isGray ? "grey" : null, hasVeining ? "veined" : null], "marble slab"),
                homeDepot: buildComparableQuery(["marble countertop", isBlack ? "black" : null, isWhite ? "white" : null, isGray ? "grey" : null, hasVeining ? "veined" : null], "marble countertop"),
                rona: buildComparableQuery(["marble countertop", isBlack ? "black" : null, isWhite ? "white" : null, isGray ? "grey" : null, hasVeining ? "veined" : null], "marble countertop")
            },
            suppliers: ["graniteAuSommet", "graniteMirage"]
        };
    }

    if (normalizedSelection.includes("dekton")) {
        return {
            family: "dekton",
            baseQuery: "comptoir dekton cuisine",
            supplierBaseQuery: {
                ciot: "dekton slab",
                homeDepot: "dekton countertop",
                rona: "dekton countertop"
            },
            suppliers: ["ciot"]
        };
    }

    if (normalizedSelection.includes("granit") || normalizedSelection.includes("granite")) {
        return {
            family: "granite",
            baseQuery: "comptoir granit cuisine",
            supplierBaseQuery: {
                stoneCompany: buildComparableQuery(["granit", isBlack ? "noir" : null, isWhite ? "blanc" : null, isGray ? "gris" : null, "slab"], "granit slab"),
                graniteMirage: buildComparableQuery(["granit", isBlack ? "noir" : null, isWhite ? "blanc" : null, isGray ? "gris" : null, "slab"], "granit slab"),
                queenGranite: buildComparableQuery(["granit", isBlack ? "noir" : null, isWhite ? "blanc" : null, isGray ? "gris" : null], "granit"),
                pierresDuMonde: buildComparableQuery(["granit", isBlack ? "noir" : null, isWhite ? "blanc" : null, isGray ? "gris" : null, "dalle"], "granit dalle"),
                graniteAuSommet: buildComparableQuery(["granit", isBlack ? "noir" : null, isWhite ? "blanc" : null, isGray ? "gris" : null], "granit"),
                quartzGraniteMontreal: buildComparableQuery(["granit", isBlack ? "noir" : null, isWhite ? "blanc" : null, isGray ? "gris" : null], "granit"),
                ciot: buildComparableQuery([isBlack ? "black granite slab" : "granite slab", isWhite ? "white" : null, isGray ? "grey" : null], "granite slab"),
                homeDepot: buildComparableQuery(["granite countertop", isBlack ? "black" : null, isWhite ? "white" : null, isGray ? "grey" : null], "granite countertop"),
                rona: buildComparableQuery(["granite countertop", isBlack ? "black" : null, isWhite ? "white" : null, isGray ? "grey" : null], "granite countertop")
            },
            suppliers: ["graniteAuSommet", "graniteMirage"]
        };
    }

    if (normalizedSelection.includes("quartz")) {
        return {
            family: "quartz",
            baseQuery: "comptoir quartz cuisine",
            supplierBaseQuery: {
                stoneCompany: buildComparableQuery(["quartz", isBlack ? "noir" : null, isWhite ? "blanc" : null, isGray ? "gris" : null, hasVeining ? "veiné" : null, "slab"], "quartz slab"),
                graniteMirage: buildComparableQuery(["quartz", isBlack ? "noir" : null, isWhite ? "blanc" : null, isGray ? "gris" : null, hasVeining ? "veiné" : null, "slab"], "quartz slab"),
                queenGranite: buildComparableQuery(["quartz", isBlack ? "noir" : null, isWhite ? "blanc" : null, isGray ? "gris" : null, hasVeining ? "veiné" : null], "quartz"),
                pierresDuMonde: buildComparableQuery(["quartz", isBlack ? "noir" : null, isWhite ? "blanc" : null, isGray ? "gris" : null, hasVeining ? "veiné" : null, "dalle"], "quartz dalle"),
                graniteAuSommet: buildComparableQuery(["quartz", isBlack ? "noir" : null, isWhite ? "blanc" : null, isGray ? "gris" : null, hasVeining ? "veiné" : null], "quartz"),
                quartzGraniteMontreal: buildComparableQuery(["quartz", isBlack ? "noir" : null, isWhite ? "blanc" : null, isGray ? "gris" : null, hasVeining ? "veiné" : null], "quartz"),
                ciot: buildComparableQuery([isBlack ? "black quartz slab" : "quartz slab", isWhite ? "white" : null, isGray ? "grey" : null, hasVeining ? "veined" : null], "quartz slab"),
                homeDepot: buildComparableQuery(["quartz countertop", isBlack ? "black" : null, isWhite ? "white" : null, isGray ? "grey" : null, hasVeining ? "veined" : null], "quartz countertop"),
                rona: buildComparableQuery(["quartz countertop", isBlack ? "black" : null, isWhite ? "white" : null, isGray ? "grey" : null, hasVeining ? "veined" : null], "quartz countertop")
            },
            suppliers: ["graniteAuSommet", "graniteMirage"]
        };
    }

    if (normalizedSelection.includes("bois") || normalizedSelection.includes("noyer") || normalizedSelection.includes("chene") || normalizedSelection.includes("chêne")) {
        return {
            family: "wood",
            baseQuery: "comptoir bois massif cuisine",
            supplierBaseQuery: {
                ciot: "wood countertop",
                homeDepot: "butcher block countertop",
                rona: "comptoir bois massif"
            },
            suppliers: ["homeDepot", "rona"]
        };
    }

    if (normalizedSelection.includes("stratif")) {
        return {
            family: "laminate",
            baseQuery: "comptoir stratifie cuisine",
            supplierBaseQuery: {
                formica: buildComparableQuery(["laminate", "countertop", isBlack ? "black" : null, isWhite ? "white" : null, isGray ? "grey" : null, hasVeining ? "marble look" : null], "laminate countertop"),
                wilsonart: buildComparableQuery(["laminate", "countertop", isBlack ? "black" : null, isWhite ? "white" : null, isGray ? "grey" : null, hasVeining ? "marble look" : null], "laminate countertop"),
                arborite: buildComparableQuery(["laminate", "countertop", isBlack ? "black" : null, isWhite ? "white" : null, isGray ? "grey" : null, hasVeining ? "marble look" : null], "laminate countertop"),
                uniboard: buildComparableQuery(["TFL", "laminate", isBlack ? "black" : null, isWhite ? "white" : null, isGray ? "grey" : null], "TFL laminate"),
                homeDepot: "laminate countertop",
                rona: "laminate countertop",
                canac: "comptoir stratifié"
            },
            suppliers: ["homeDepot", "rona", "canac", "formica", "wilsonart", "arborite", "uniboard"]
        };
    }

    return {
        family: "generic",
        baseQuery: "comptoir cuisine",
        supplierBaseQuery: {
            ciot: "countertop slab",
            homeDepot: "kitchen countertop",
            rona: "comptoir cuisine"
        },
        suppliers: ["ciot", "homeDepot", "rona"]
    };
}

export function buildDirectCountertopComparableEntries(materialSelection = "") {
    const family = getCountertopMaterialFamily(materialSelection);

    if (family === "marble") {
        return [
            createDirectCountertopComparableEntry(
                "Comptoir marbre cuisine",
                "Granite au Sommet",
                "https://www.graniteausommet.com/comptoir-cuisine-marbre",
                "Page inspiration marbre cuisine sur mesure"
            ),
            createDirectCountertopComparableEntry(
                "Galerie marbre et pierre naturelle",
                "Granite Mirage",
                "https://www.granitemirage.com/galerie",
                "Réalisations locales granite, quartz et marbre"
            )
        ];
    }

    if (family === "quartz") {
        return [
            createDirectCountertopComparableEntry(
                "Quartz Silestone",
                "Granite au Sommet",
                "https://www.graniteausommet.com/comptoir-quartz-silestone-montreal-laval",
                "Collection quartz Silestone et finis cuisine"
            ),
            createDirectCountertopComparableEntry(
                "Wilsonart Quartz",
                "Wilsonart",
                "https://www.wilsonart.com/quartz",
                "Collection quartz et inspirations surfaces"
            ),
            createDirectCountertopComparableEntry(
                "Galerie quartz et pierre",
                "Granite Mirage",
                "https://www.granitemirage.com/galerie",
                "Installations locales quartz et pierre naturelle"
            )
        ];
    }

    if (family === "granite") {
        return [
            createDirectCountertopComparableEntry(
                "Comptoir granite",
                "Granite au Sommet",
                "https://www.graniteausommet.com/comptoir-cuisine-granite-quartz-montreal-laval",
                "Collection granite cuisine et slabs grand format"
            ),
            createDirectCountertopComparableEntry(
                "Galerie granite",
                "Granite Mirage",
                "https://www.granitemirage.com/galerie",
                "Réalisations locales comptoirs granite"
            )
        ];
    }

    if (family === "laminate") {
        return [
            createDirectCountertopComparableEntry(
                "Formica Specialty Surfaces",
                "Formica Canada",
                "https://www.formica.com/en-ca/campaigns/specialty-2024-indepth",
                "Décors stratifiés effet pierre et marbre"
            ),
            createDirectCountertopComparableEntry(
                "Wilsonart Laminate Surfaces",
                "Wilsonart",
                "https://www.wilsonart.com/laminate-surfaces",
                "Collection stratifié haute pression"
            ),
            createDirectCountertopComparableEntry(
                "Arborite Commercial Stones",
                "Arborite",
                "https://www.arborite.com/commercialstones",
                "Décors stratifiés look pierre"
            ),
            createDirectCountertopComparableEntry(
                "Uniboard Design 360",
                "Uniboard Canada",
                "https://www.uniboard.com/en/design360",
                "Bibliothèque panneaux et décors comptoir"
            )
        ];
    }

    if (family === "wood") {
        return [
            createDirectCountertopComparableEntry(
                "Butcher block countertops",
                "Home Depot Canada",
                "https://www.homedepot.ca/search?q=butcher%20block%20countertop",
                "Comptoirs bois massif et butcher block"
            ),
            createDirectCountertopComparableEntry(
                "Plans de travail cuisine",
                "IKEA Canada",
                "https://www.ikea.com/ca/fr/cat/plans-de-travail-24264/",
                "Plans de travail et looks bois cuisine"
            )
        ];
    }

    if (family === "dekton") {
        return [
            createDirectCountertopComparableEntry(
                "Dekton surfaces",
                "Granite au Sommet",
                "https://www.graniteausommet.com/dekton",
                "Surfaces Dekton et inspirations comptoir"
            )
        ];
    }

    return [
        createDirectCountertopComparableEntry(
            "Comptoirs de cuisine",
            "Granite au Sommet",
            "https://www.graniteausommet.com/comptoirs-de-cuisine",
            "Références cuisine quartz, granite et marbre"
        ),
        createDirectCountertopComparableEntry(
            "Kitchen countertops",
            "Home Depot Canada",
            "https://www.homedepot.ca/search?q=kitchen%20countertop",
            "Recherche comptoir cuisine prête à filtrer"
        )
    ];
}

export function buildDirectCountertopSupplierLinks(materialSelection = "") {
    const family = getCountertopMaterialFamily(materialSelection);
    const links = [];

    if (family === "marble") {
        links.push(
            {
                supplierId: "graniteAuSommet",
                supplierName: "Granite au Sommet",
                reasonLabel: "Page marbre cuisine",
                href: "https://www.graniteausommet.com/comptoir-cuisine-marbre"
            },
            {
                supplierId: "graniteMirage",
                supplierName: "Granite Mirage",
                reasonLabel: "Galerie pierre naturelle",
                href: "https://www.granitemirage.com/galerie"
            }
        );
    }

    if (family === "quartz") {
        links.push(
            {
                supplierId: "graniteAuSommet",
                supplierName: "Granite au Sommet",
                reasonLabel: "Quartz Silestone",
                href: "https://www.graniteausommet.com/comptoir-quartz-silestone-montreal-laval"
            },
            {
                supplierId: "wilsonart",
                supplierName: "Wilsonart",
                reasonLabel: "Collection quartz",
                href: "https://www.wilsonart.com/quartz"
            }
        );
    }

    if (family === "granite") {
        links.push(
            {
                supplierId: "graniteAuSommet",
                supplierName: "Granite au Sommet",
                reasonLabel: "Comptoir granite",
                href: "https://www.graniteausommet.com/comptoir-cuisine-granite-quartz-montreal-laval"
            },
            {
                supplierId: "graniteMirage",
                supplierName: "Granite Mirage",
                reasonLabel: "Galerie granite",
                href: "https://www.granitemirage.com/galerie"
            }
        );
    }

    if (family === "laminate") {
        links.push(
            {
                supplierId: "homeDepot",
                supplierName: "Home Depot Canada",
                reasonLabel: "Comptoirs stratifiés en stock",
                href: "https://www.homedepot.ca/search?q=laminate%20countertop"
            },
            {
                supplierId: "rona",
                supplierName: "RONA",
                reasonLabel: "Catégorie comptoirs stratifiés",
                href: "https://www.rona.ca/en/kitchen/countertops/laminate-countertops"
            },
            {
                supplierId: "canac",
                supplierName: "Canac Marquis",
                reasonLabel: "Recherche comptoirs stratifiés",
                href: "https://www.canac.ca/en/search?q=countertop"
            },
            {
                supplierId: "formica",
                supplierName: "Formica Canada",
                reasonLabel: "Collection effet pierre",
                href: "https://www.formica.com/en-ca/campaigns/specialty-2024-indepth"
            },
            {
                supplierId: "arborite",
                supplierName: "Arborite",
                reasonLabel: "Collection Stone Looks",
                href: "https://www.arborite.com/commercialstones"
            },
            {
                supplierId: "wilsonart",
                supplierName: "Wilsonart",
                reasonLabel: "Collection stratifié",
                href: "https://www.wilsonart.com/laminate-surfaces"
            },
            {
                supplierId: "uniboard",
                supplierName: "Uniboard Canada",
                reasonLabel: "Bibliothèque Design 360",
                href: "https://www.uniboard.com/en/design360"
            }
        );
    }

    return links.filter((link, index, currentLinks) => currentLinks.findIndex((candidate) => candidate.href === link.href) === index);
}

export function resolveCountertopMaterialSelectionFromText(sourceText = "") {
    const normalizedText = normalizeForMatching(sourceText);

    if (!normalizedText || !/(comptoir|counter|countertop|quartz|marbre|granit|granite|dekton|stratif|bois|noyer|chene|chêne)/.test(normalizedText)) {
        return "";
    }

    const hasVeining = /(veine|veinee|veined|calacatta)/.test(normalizedText);

    if (normalizedText.includes("stratif")) {
        if (normalizedText.includes("noyer")) {
            return "Stratifié effet bois noyer";
        }

        if (normalizedText.includes("bois") || normalizedText.includes("chene") || normalizedText.includes("chêne")) {
            return "Stratifié effet bois";
        }

        if (normalizedText.includes("noir")) {
            return hasVeining || normalizedText.includes("marbre") ? "Stratifié noir effet marbre" : "Stratifié noir";
        }

        if (normalizedText.includes("blanc")) {
            return hasVeining || normalizedText.includes("marbre") ? "Stratifié blanc effet marbre" : "Stratifié blanc";
        }

        if (normalizedText.includes("gris")) {
            return hasVeining || normalizedText.includes("marbre") ? "Stratifié gris effet marbre" : "Stratifié gris";
        }

        if (normalizedText.includes("beige") || normalizedText.includes("sable")) {
            return "Stratifié beige";
        }

        if (hasVeining || normalizedText.includes("marbre")) {
            return "Stratifié effet marbre";
        }

        return "Stratifié premium";
    }

    if (normalizedText.includes("marbre")) {
        if (normalizedText.includes("noir") && normalizedText.includes("blanc") && hasVeining) {
            return "Marbre noir veiné blanc";
        }

        if (normalizedText.includes("noir") && hasVeining) {
            return "Marbre noir veiné";
        }

        if (normalizedText.includes("blanc") && hasVeining) {
            return "Marbre blanc veiné";
        }

        if (normalizedText.includes("noir")) {
            return "Marbre noir";
        }

        if (normalizedText.includes("blanc")) {
            return "Marbre blanc";
        }

        if (normalizedText.includes("gris")) {
            return "Marbre gris";
        }

        return "Marbre";
    }

    if (normalizedText.includes("dekton")) {
        return "Dekton";
    }

    if (normalizedText.includes("granit") || normalizedText.includes("granite")) {
        if (normalizedText.includes("noir")) {
            return "Granit noir";
        }

        if (normalizedText.includes("blanc")) {
            return "Granit blanc";
        }

        return "Granit";
    }

    if (normalizedText.includes("quartz")) {
        if (normalizedText.includes("noir") && normalizedText.includes("blanc") && hasVeining) {
            return "Quartz noir veiné blanc";
        }

        if (normalizedText.includes("noir")) {
            return hasVeining ? "Quartz noir veiné" : "Quartz noir";
        }

        if (normalizedText.includes("gris")) {
            return "Quartz gris";
        }

        if (normalizedText.includes("blanc")) {
            return hasVeining ? "Quartz blanc veiné" : "Quartz blanc";
        }

        return hasVeining ? "Quartz blanc veiné" : "Quartz";
    }

    if (normalizedText.includes("bois") || normalizedText.includes("noyer") || normalizedText.includes("chene") || normalizedText.includes("chêne")) {
        return normalizedText.includes("noyer") ? "Bois massif noyer" : "Bois massif";
    }

    return "";
}

export function inferKitchenCountertopMaterialSelection(roomSelections, analyzedMaterialBoard = []) {
    const explicitSelection = String(roomSelections?.Comptoirs || "").trim();

    if (explicitSelection) {
        return explicitSelection;
    }

    const analyzedCountertopItem = getAnalyzedMaterialBoardItem(analyzedMaterialBoard, "Comptoirs");

    if (!isAnalyzedMaterialItemReliableForPricing(analyzedCountertopItem)) {
        return "";
    }

    const analyzedCountertopValue = normalizeForMatching(analyzedCountertopItem?.value || "");

    if (analyzedCountertopValue.includes("dekton")) {
        return "Dekton";
    }

    if (analyzedCountertopValue.includes("granit") || analyzedCountertopValue.includes("granite")) {
        return "Granit";
    }

    if (analyzedCountertopValue.includes("marbre")) {
        return resolveCountertopMaterialSelectionFromText(analyzedCountertopValue) || "Look marbre";
    }

    if (analyzedCountertopValue.includes("quartz noir")) {
        return "Quartz noir veiné";
    }

    if (analyzedCountertopValue.includes("quartz gris")) {
        return "Quartz gris";
    }

    if (analyzedCountertopValue.includes("quartz")) {
        return resolveCountertopMaterialSelectionFromText(analyzedCountertopValue) || "Quartz blanc veiné";
    }

    if (analyzedCountertopValue.includes("stratif")) {
        return resolveCountertopMaterialSelectionFromText(analyzedCountertopValue) || "Stratifié premium";
    }

    if (analyzedCountertopValue.includes("bois") || analyzedCountertopValue.includes("noyer") || analyzedCountertopValue.includes("chene") || analyzedCountertopValue.includes("chêne")) {
        return "Bois massif";
    }

    if (analyzedCountertopValue.includes("calacatta") || analyzedCountertopValue.includes("veine")) {
        return resolveCountertopMaterialSelectionFromText(analyzedCountertopValue) || "Quartz blanc veiné";
    }

    return "";
}

export function getCountertopPricingProfile(materialSelection = "") {
    const normalizedSelection = normalizeForMatching(materialSelection);

    if (!normalizedSelection || normalizedSelection.includes("confirmer") || normalizedSelection.includes("valider")) {
        return {
            family: "undetermined",
            materialRate: createCostRange(18, 92),
            installRate: createCostRange(10, 30),
            sinkCutoutRate: createCostRange(95, 310),
            cooktopCutoutRate: createCostRange(85, 250),
            faucetHoleRate: createCostRange(15, 36),
            seamRate: createCostRange(55, 190),
            standardAngleRate: createCostRange(40, 145),
            customAngleRate: createCostRange(85, 235),
            reinforcementRate: createCostRange(0, 120),
            billedAreaMultiplier: 1.11,
            supplierBlendWeight: 0.45
        };
    }

    if (normalizedSelection.includes("dekton")) {
        return {
            family: "dekton",
            materialRate: createCostRange(82, 138),
            installRate: createCostRange(26, 40),
            sinkCutoutRate: createCostRange(180, 320),
            cooktopCutoutRate: createCostRange(150, 260),
            faucetHoleRate: createCostRange(18, 40),
            seamRate: createCostRange(100, 210),
            standardAngleRate: createCostRange(60, 150),
            customAngleRate: createCostRange(110, 240),
            reinforcementRate: createCostRange(70, 150),
            billedAreaMultiplier: 1.14,
            supplierBlendWeight: 1
        };
    }

    if (normalizedSelection.includes("granit") || normalizedSelection.includes("granite")) {
        return {
            family: "granite",
            materialRate: createCostRange(58, 102),
            installRate: createCostRange(20, 32),
            sinkCutoutRate: createCostRange(165, 300),
            faucetHoleRate: createCostRange(18, 38),
            seamRate: createCostRange(90, 180),
            standardAngleRate: createCostRange(55, 140),
            customAngleRate: createCostRange(105, 225),
            reinforcementRate: createCostRange(60, 140),
            billedAreaMultiplier: 1.13,
            supplierBlendWeight: 1,
            cooktopCutoutRate: createCostRange(125, 230)
        };
    }

    if (normalizedSelection.includes("look marbre")) {
        return {
            family: "marble-look",
            materialRate: createCostRange(56, 96),
            installRate: createCostRange(18, 30),
            sinkCutoutRate: createCostRange(155, 280),
            cooktopCutoutRate: createCostRange(125, 230),
            faucetHoleRate: createCostRange(18, 38),
            seamRate: createCostRange(90, 180),
            standardAngleRate: createCostRange(55, 135),
            customAngleRate: createCostRange(100, 220),
            reinforcementRate: createCostRange(55, 125),
            billedAreaMultiplier: 1.12,
            supplierBlendWeight: 1
        };
    }

    if (normalizedSelection.includes("marbre")) {
        return {
            family: "marble",
            materialRate: createCostRange(72, 128),
            installRate: createCostRange(24, 38),
            sinkCutoutRate: createCostRange(190, 350),
            cooktopCutoutRate: createCostRange(150, 280),
            faucetHoleRate: createCostRange(18, 40),
            seamRate: createCostRange(100, 220),
            standardAngleRate: createCostRange(60, 150),
            customAngleRate: createCostRange(110, 250),
            reinforcementRate: createCostRange(70, 150),
            billedAreaMultiplier: 1.15,
            supplierBlendWeight: 1
        };
    }

    if (normalizedSelection.includes("stratif")) {
        return {
            family: "laminate",
            materialRate: createCostRange(14, 21),
            installRate: createCostRange(8, 12),
            sinkCutoutRate: createCostRange(80, 150),
            cooktopCutoutRate: createCostRange(80, 150),
            faucetHoleRate: createCostRange(15, 25),
            seamRate: createCostRange(50, 90),
            standardAngleRate: createCostRange(50, 90),
            customAngleRate: createCostRange(100, 160),
            reinforcementRate: createCostRange(0, 0),
            billedAreaMultiplier: 1.08,
            supplierBlendWeight: 1
        };
    }

    if (normalizedSelection.includes("bois")) {
        return {
            family: "wood",
            materialRate: createCostRange(38, 110),
            installRate: createCostRange(16, 28),
            sinkCutoutRate: createCostRange(100, 220),
            cooktopCutoutRate: createCostRange(90, 180),
            faucetHoleRate: createCostRange(15, 32),
            seamRate: createCostRange(60, 150),
            standardAngleRate: createCostRange(55, 140),
            customAngleRate: createCostRange(110, 220),
            reinforcementRate: createCostRange(40, 100),
            billedAreaMultiplier: 1.08,
            supplierBlendWeight: 0.72
        };
    }

    return {
        family: "quartz",
        materialRate: createCostRange(52, 84),
        installRate: createCostRange(18, 28),
        sinkCutoutRate: createCostRange(160, 290),
        cooktopCutoutRate: createCostRange(120, 220),
        faucetHoleRate: createCostRange(18, 36),
        seamRate: createCostRange(90, 190),
        standardAngleRate: createCostRange(55, 140),
        customAngleRate: createCostRange(100, 230),
        reinforcementRate: createCostRange(50, 120),
        billedAreaMultiplier: 1.12,
        supplierBlendWeight: 1
    };
}