let _PRODUCT_IMAGE_BANK = null;
let _PRODUCT_IMAGE_BANK_TARGET_SUMMARY = null;
let _PRODUCT_IMAGE_BANK_TOTAL_COUNT = 0;
let _dataLoaded = false;
let _dataPromise = null;

function ensureDataLoaded() {
    if (_dataLoaded) { return Promise.resolve(); }
    if (_dataPromise) { return _dataPromise; }
    _dataPromise = import("./productImageBank.generated.js").then((mod) => {
        _PRODUCT_IMAGE_BANK = mod.PRODUCT_IMAGE_BANK;
        _PRODUCT_IMAGE_BANK_TARGET_SUMMARY = mod.PRODUCT_IMAGE_BANK_TARGET_SUMMARY;
        _PRODUCT_IMAGE_BANK_TOTAL_COUNT = mod.PRODUCT_IMAGE_BANK_TOTAL_COUNT;
        _dataLoaded = true;
    });
    return _dataPromise;
}

function getProductImageBank() {
    if (!_dataLoaded) { return []; }
    return _PRODUCT_IMAGE_BANK || [];
}

const COMMON_STOP_WORDS = new Set([
    "a",
    "au",
    "aux",
    "avec",
    "bathroom",
    "brushed",
    "cad",
    "cuisine",
    "de",
    "des",
    "du",
    "en",
    "et",
    "for",
    "fr",
    "in",
    "kitchen",
    "la",
    "le",
    "les",
    "pour",
    "the",
    "une",
    "with"
]);

const TARGET_ALIASES = {
    armoires: ["Armoires"],
    cabinets: ["Armoires"],
    cabinet: ["Armoires"],
    dosseret: ["Dosseret", "Tuiles murales"],
    "tuiles murales": ["Tuiles murales", "Dosseret"],
    plancher: ["Plancher"],
    robinetterie: ["Robinetterie"],
    comptoirs: ["Comptoirs", "Comptoir lavabo"],
    "comptoir lavabo": ["Comptoir lavabo", "Comptoirs"],
    "meuble lavabo": ["Meuble lavabo"],
    vanity: ["Meuble lavabo"],
    vanities: ["Meuble lavabo"],
    vanite: ["Meuble lavabo"],
    "vanité": ["Meuble lavabo"],
    évier: ["Évier", "Lavabo"],
    evier: ["Évier", "Lavabo"],
    lavabo: ["Lavabo", "Évier"],
    douche: ["Douche"],
    bain: ["Bain"],
    toilettes: ["Toilettes", "Toilette"],
    toilette: ["Toilettes", "Toilette"],
    miroir: ["Miroir"],
    éclairage: ["Éclairage"],
    eclairage: ["Éclairage"]
};

const TARGET_SELECTION_FIELDS = {
    kitchen: {
        Armoires: ["Armoires", "Palettes"],
        Dosseret: ["Dosserets", "Dosseret", "Couleur tuiles murales", "Tuiles murales - format"],
        Plancher: ["Plancher", "Tuiles de sol - format", "Couleur tuiles de sol"],
        Robinetterie: ["Robinetterie"],
        Comptoirs: ["Comptoirs"],
        Évier: ["Évier"],
        Éclairage: ["Éclairage", "Encastrés"]
    },
    bathroom: {
        "Meuble lavabo": ["Type de base", "Type de meuble lavabo", "Installation vanité", "Installation meuble lavabo", "Configuration lavabo", "Type de comptoir", "Meuble lavabo", "Palettes"],
        Toilettes: ["Toilettes", "Toilette"],
        Lavabo: ["Lavabo", "Type de lavabo", "Matériau lavabo", "Configuration lavabo"],
        Douche: ["Douche", "Type de douche"],
        Bain: ["Bain", "Type de bain"],
        Robinetterie: ["Robinetterie"],
        "Tuiles murales": ["Tuiles murales", "Couleur tuiles murales", "Tuiles murales - format"],
        Plancher: ["Plancher", "Tuiles de sol - format", "Couleur tuiles de sol"],
        "Comptoir lavabo": ["Type de comptoir", "Comptoir lavabo"],
        Miroir: ["Miroir", "Mirrors"],
        Éclairage: ["Éclairage", "Encastrés"]
    },
    shared: {
        Éclairage: ["Éclairage", "Encastrés"]
    }
};

const MATERIAL_HINTS = {
    quartz: ["quartz"],
    granite: ["granite", "granit"],
    marble: ["marble", "marbre", "calacatta", "marquina"],
    porcelain: ["porcelain", "porcelaine"],
    ceramic: ["ceramic", "ceramique", "céramique"],
    laminate: ["laminate", "stratifie", "stratifié"],
    melamine: ["melamine", "mélamine", "thermofoil", "tfl"],
    wood: ["wood", "bois", "oak", "chene", "chêne", "walnut", "noyer"],
    glass: ["glass", "verre"],
    acrylic: ["acrylic", "acrylique"],
    stainless: ["stainless", "inox"],
    brass: ["brass", "laiton"],
    nickel: ["nickel"],
    chrome: ["chrome"],
    composite: ["composite", "silgranit"]
};

const COLOR_HINTS = {
    noir: ["noir", "black", "graphite"],
    blanc: ["blanc", "white", "ivory"],
    gris: ["gris", "grey", "gray", "charcoal"],
    beige: ["beige", "sand", "taupe", "cream", "creme", "crème"],
    chene: ["oak", "chene", "chêne"],
    noyer: ["walnut", "noyer"],
    chrome: ["chrome"],
    nickel: ["nickel"],
    laiton: ["gold", "golden", "laiton", "brass", "champagne", "dore", "doré"]
};

const FINISH_HINTS = {
    mat: ["mat", "matte", "flat"],
    brillant: ["brillant", "gloss", "glossy", "lustre", "poli", "polished"],
    brosse: ["brushed", "brosse", "brossé"],
    satine: ["satin", "satine", "satiné"]
};

const STYLE_HINTS = {
    shaker: ["shaker"],
    contemporain: ["contemporary", "contemporain"],
    moderne: ["modern", "moderne"],
    farmhouse: ["farmhouse"],
    industriel: ["industrial", "industriel"],
    scandinave: ["scandinavian", "scandinave"],
    spa: ["spa"]
};

const PATTERN_HINTS = {
    veine: ["vein", "veine", "veined", "veiné"],
    metro: ["metro", "subway", "métro"],
    hexagonal: ["hex", "hexagon", "hexagonal", "hexagonale"],
    marbre: ["marble", "marbre"]
};

const SHAPE_HINTS = {
    rond: ["round", "rond"],
    ovale: ["oval", "ovale"],
    rectangulaire: ["rectangle", "rectangular", "rectangulaire"],
    carre: ["square", "carre", "carré"],
    lineaire: ["linear", "lineaire", "linéaire"],
    alcove: ["alcove"],
    autoportant: ["freestanding", "autoportant"],
    walkIn: ["walk in", "walk-in"],
    coulissante: ["sliding", "coulissante"]
};

const MOUNTING_STYLE_HINTS = {
    mural: ["wall", "wall-mount", "mural", "murale", "wall cabinet"],
    flottant: ["floating", "flottant", "flottante"],
    autoportant: ["freestanding", "autoportant"],
    alcove: ["alcove"],
    sousPlan: ["undermount", "sous plan", "sous-plan"],
    encastre: ["drop-in", "encastre", "encastré", "recessed", "encastre"],
    monotrou: ["single hole", "monotrou", "single-handle"],
    coulissante: ["sliding", "coulissante"],
    pivotante: ["pivot", "pivotante", "pivoting"]
};

function normalizeForMatching(value) {
    return String(value || "")
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()
        .trim();
}

function normalizeProductBankUrl(value = "") {
    const normalizedValue = String(value || "").trim();

    if (!normalizedValue) {
        return "";
    }

    try {
        const parsedUrl = new URL(normalizedValue);
        const pathname = parsedUrl.pathname.replace(/\/+$/, "");
        const search = parsedUrl.search ? parsedUrl.search : "";
        return `${parsedUrl.origin.toLowerCase()}${pathname.toLowerCase()}${search.toLowerCase()}`;
    } catch {
        return normalizeForMatching(normalizedValue).replace(/\/+$/, "");
    }
}

function extractProductBankId(value = "") {
    const normalizedValue = String(value || "").trim();

    if (!normalizedValue) {
        return "";
    }

    try {
        const parsedUrl = new URL(normalizedValue);
        return parsedUrl.pathname.match(/\/(\d{8,10})(?:[/?#]|$)/)?.[1]
            || parsedUrl.searchParams.get("productId")
            || parsedUrl.searchParams.get("sku")
            || "";
    } catch {
        return normalizedValue.match(/\/(\d{8,10})(?:[/?#]|$)/)?.[1] || "";
    }
}

function extractBankCoverageSqFt(...texts) {
    const combinedText = texts
        .map((value) => String(value || "").trim())
        .filter(Boolean)
        .join(" • ");

    if (!combinedText) {
        return 0;
    }

    const hasPackageContext = /\b(?:case|cases|box|boxes|bo[iî]te|bo[iî]tes)\b/i.test(combinedText);

    if (!hasPackageContext) {
        return 0;
    }

    const coverageMatch = combinedText.match(/(\d+(?:[.,]\d+)?)\s*(?:sq\.?\s*ft|sqft|square\s*feet?|ft²|pi²|pieds?\s*carr(?:é|e)s?|pieds?\s*carres?)/i);

    if (!coverageMatch) {
        return 0;
    }

    return Math.round(Number.parseFloat(String(coverageMatch[1] || "").replace(",", ".")) * 100) / 100;
}

function isPackagedSurfaceBankEntry(entry = {}, coverageSqFtPerUnit = 0) {
    if (!(coverageSqFtPerUnit > 0)) {
        return false;
    }

    const signalText = [
        entry?.title,
        ...(Array.isArray(entry?.targetElements) ? entry.targetElements : []),
        ...(Array.isArray(entry?.bankCategories) ? entry.bankCategories : []),
        ...(Array.isArray(entry?.tags) ? entry.tags : [])
    ].filter(Boolean).join(" ");

    return /tile|tuile|plancher|floor|wall|mur|backsplash|dosseret/i.test(signalText);
}

function tokenizeText(value = "") {
    return Array.from(new Set(normalizeForMatching(value)
        .replace(/[^a-z0-9]+/g, " ")
        .split(/\s+/)
        .map((token) => token.trim())
        .filter((token) => token.length >= 2 && !COMMON_STOP_WORDS.has(token))));
}

function resolveTargetAliases(targetElement = "") {
    const normalizedTarget = normalizeForMatching(targetElement);
    return TARGET_ALIASES[normalizedTarget] || [targetElement];
}

function buildSelectionSignalText({ roomKind = "", targetElement = "", selections = {} } = {}) {
    const roomSelectionFields = TARGET_SELECTION_FIELDS[roomKind] || {};
    const sharedSelectionFields = TARGET_SELECTION_FIELDS.shared || {};
    const fieldNames = [
        ...(roomSelectionFields[targetElement] || []),
        ...(sharedSelectionFields[targetElement] || [])
    ];

    const collectedValues = fieldNames.length > 0
        ? fieldNames.map((fieldName) => selections?.[fieldName]).filter(Boolean)
        : Object.values(selections || {}).filter((value) => typeof value === "string" && value.trim());

    return collectedValues.join(" ");
}

function buildEntrySignalText(entry = {}) {
    return [
        entry?.title,
        entry?.brand,
        entry?.modelNumber,
        entry?.supplierName,
        ...(Array.isArray(entry?.tags) ? entry.tags : []),
        ...(Array.isArray(entry?.searchQueries) ? entry.searchQueries : []),
        ...(Array.isArray(entry?.bankCategories) ? entry.bankCategories : []),
        ...(Array.isArray(entry?.targetElements) ? entry.targetElements : []),
        entry?.note
    ].filter(Boolean).join(" ");
}

function textIncludesDescriptor(sourceText = "", candidates = []) {
    const normalizedText = normalizeForMatching(sourceText);

    return (Array.isArray(candidates) ? candidates : [candidates]).some((candidate) => normalizedText.includes(normalizeForMatching(candidate)));
}

function pickStructuredDescriptor(sourceText = "", descriptorMap = {}) {
    return Object.entries(descriptorMap).find(([, candidates]) => textIncludesDescriptor(sourceText, candidates))?.[0] || "";
}

function collectStructuredDescriptorLabels(sourceText = "", descriptorMap = {}) {
    return Object.entries(descriptorMap)
        .filter(([, candidates]) => textIncludesDescriptor(sourceText, candidates))
        .map(([label]) => label);
}

function buildStructuredBankProductReference(entry = {}) {
    const sourceText = buildEntrySignalText(entry);
    const material = pickStructuredDescriptor(sourceText, MATERIAL_HINTS);
    const dominantColor = pickStructuredDescriptor(sourceText, COLOR_HINTS);
    const finish = pickStructuredDescriptor(sourceText, FINISH_HINTS);
    const style = pickStructuredDescriptor(sourceText, STYLE_HINTS);
    const pattern = pickStructuredDescriptor(sourceText, PATTERN_HINTS);
    const shape = pickStructuredDescriptor(sourceText, SHAPE_HINTS);
    const mountingStyle = pickStructuredDescriptor(sourceText, MOUNTING_STYLE_HINTS);
    const keyAttributes = Array.from(new Set([
        ...(Array.isArray(entry?.bankCategories) ? entry.bankCategories : []),
        ...(Array.isArray(entry?.searchQueries) ? entry.searchQueries : []),
        ...collectStructuredDescriptorLabels(sourceText, STYLE_HINTS),
        ...collectStructuredDescriptorLabels(sourceText, PATTERN_HINTS),
        ...collectStructuredDescriptorLabels(sourceText, SHAPE_HINTS),
        ...collectStructuredDescriptorLabels(sourceText, MOUNTING_STYLE_HINTS)
    ].map((value) => String(value || "").trim()).filter(Boolean))).slice(0, 12);
    const searchKeywords = Array.from(new Set([
        ...(Array.isArray(entry?.tags) ? entry.tags : []),
        ...(Array.isArray(entry?.searchQueries) ? entry.searchQueries : []),
        material,
        dominantColor,
        finish,
        style,
        pattern,
        shape,
        mountingStyle
    ].map((value) => String(value || "").trim()).filter(Boolean))).slice(0, 16);

    return {
        category: Array.isArray(entry?.targetElements) ? String(entry.targetElements[0] || "").trim() : "",
        productTitle: String(entry?.title || "").trim(),
        summary: [String(entry?.brand || "").trim(), String(entry?.title || "").trim()].filter(Boolean).join(" • ") || String(entry?.title || "").trim(),
        material,
        dominantColor,
        finish,
        style,
        pattern,
        shape,
        mountingStyle,
        appearanceSignature: [material, dominantColor, finish, style, pattern, shape, mountingStyle].filter(Boolean).join(" • "),
        keyAttributes,
        searchKeywords,
        secondaryColors: []
    };
}

function countOverlap(leftTokens = [], rightTokens = []) {
    const rightTokenSet = new Set(rightTokens);
    return leftTokens.reduce((count, token) => count + (rightTokenSet.has(token) ? 1 : 0), 0);
}

function scoreBankEntry(entry = {}, { roomKind = "", targetElement = "", signalTokens = [] } = {}) {
    const entryTargets = Array.isArray(entry?.targetElements) ? entry.targetElements.map((value) => normalizeForMatching(value)) : [];
    const entryRoomKinds = Array.isArray(entry?.roomKinds) ? entry.roomKinds.map((value) => normalizeForMatching(value)) : [];
    const targetAliases = resolveTargetAliases(targetElement).map((value) => normalizeForMatching(value));
    const matchesTarget = targetAliases.some((alias) => entryTargets.includes(alias));

    if (!matchesTarget) {
        return -1;
    }

    let score = 40;
    const normalizedRoomKind = normalizeForMatching(roomKind);

    if (normalizedRoomKind && entryRoomKinds.includes(normalizedRoomKind)) {
        score += 12;
    } else if (entryRoomKinds.includes("shared")) {
        score += 5;
    }

    const entryTokens = tokenizeText(buildEntrySignalText(entry));
    const overlapCount = countOverlap(signalTokens, entryTokens);

    if (signalTokens.length > 0) {
        score += overlapCount * 7;

        if (overlapCount === 0) {
            score -= 14;
        }
    }

    score += Math.min(Number(entry?.reviewCount || 0) || 0, 400) / 50;
    score += (Number(entry?.rating || 0) || 0) * 2;

    return score;
}

function toComparableCatalogEntry(entry = {}) {
    const productReference = buildStructuredBankProductReference(entry);

    return {
        title: String(entry?.title || "").trim(),
        supplierName: String(entry?.supplierName || "Home Depot Canada").trim(),
        supplierId: String(entry?.supplierId || "homeDepot").trim(),
        href: String(entry?.href || "").trim(),
        imageUrl: String(entry?.imageUrl || "").trim(),
        price: Number(entry?.price || 0) || 0,
        note: [
            String(entry?.note || "").trim(),
            Array.isArray(entry?.searchQueries) && entry.searchQueries.length > 0
                ? `Banque image • ${entry.searchQueries.slice(0, 2).join(" • ")}`
                : ""
        ].filter(Boolean).join(" • "),
        sourceKind: "catalog-product",
        productReference
    };
}

export function findComparableProductImageBankEntryByUrl(productUrl = "") {
    const normalizedUrl = normalizeProductBankUrl(productUrl);
    const productId = extractProductBankId(productUrl);

    if (!normalizedUrl && !productId) {
        return null;
    }

    return getProductImageBank().find((entry) => {
        const entryUrl = normalizeProductBankUrl(entry?.href || "");

        if (normalizedUrl && entryUrl === normalizedUrl) {
            return true;
        }

        return Boolean(productId) && extractProductBankId(entry?.href || "") === productId;
    }) || null;
}

export function buildComparableProductImageBankPreview(productUrl = "") {
    const entry = findComparableProductImageBankEntryByUrl(productUrl);

    if (!entry) {
        return null;
    }

    const priceValue = Number(entry?.price || 0) || 0;
    const coverageSqFtPerUnit = extractBankCoverageSqFt(entry?.title, entry?.note);
    const usesPackagedSurfacePricing = isPackagedSurfaceBankEntry(entry, coverageSqFtPerUnit);
    const packagePrice = usesPackagedSurfacePricing ? priceValue : 0;
    const derivedPricePerSqFt = packagePrice > 0 && coverageSqFtPerUnit > 0
        ? Math.round((packagePrice / coverageSqFtPerUnit) * 100) / 100
        : 0;
    const imageSource = String(entry?.imageUrl || "").trim();
    const merchantName = String(entry?.supplierName || "").trim().replace(/\s+Canada$/i, "");

    return {
        sourceUrl: String(entry?.href || "").trim(),
        productTitle: String(entry?.title || "").trim(),
        merchantName,
        description: String(entry?.note || "").trim(),
        imageSource,
        imageCandidates: imageSource ? [imageSource] : [],
        price: packagePrice > 0 ? "" : (priceValue > 0 ? String(Number(priceValue.toFixed(2))) : ""),
        priceCurrency: priceValue > 0 ? "CAD" : "",
        packagePrice,
        coverageSqFtPerUnit,
        derivedPricePerSqFt,
        pricingUnit: packagePrice > 0 ? "boîte" : "",
        pricingSourceText: packagePrice > 0 && coverageSqFtPerUnit > 0 ? `${coverageSqFtPerUnit} sq ft case` : "",
        availability: ""
    };
}

export function getComparableProductImageBankEntries({ roomKind = "", targetElement = "", selections = {}, limit = 72 } = {}) {
    const signalTokens = tokenizeText(buildSelectionSignalText({ roomKind, targetElement, selections }));
    const rankedEntries = getProductImageBank()
        .map((entry) => ({
            entry,
            score: scoreBankEntry(entry, {
                roomKind,
                targetElement,
                signalTokens
            })
        }))
        .filter((entry) => entry.score >= 0)
        .sort((left, right) => {
            if (right.score !== left.score) {
                return right.score - left.score;
            }

            return String(left.entry?.title || "").localeCompare(String(right.entry?.title || ""), undefined, { sensitivity: "base" });
        });
    const filteredEntries = signalTokens.length > 0 && rankedEntries.some((entry) => entry.score > 45)
        ? rankedEntries.filter((entry) => entry.score > 45)
        : rankedEntries;

    return filteredEntries
        .slice(0, Math.max(Number(limit) || 0, 0))
        .map((entry) => toComparableCatalogEntry(entry.entry));
}

export function getProductImageBankTargetSummary() {
    return _PRODUCT_IMAGE_BANK_TARGET_SUMMARY || {};
}

export function getProductImageBankTotalCount() {
    return _PRODUCT_IMAGE_BANK_TOTAL_COUNT || 0;
}

export { ensureDataLoaded as preloadProductImageBank };