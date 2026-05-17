import { buildEstimatePhotoCoverageAssessment } from "./generationQualityPolicy.js";
import { buildMaterialBoardItemVisualProfile } from "./materialBoardRules.js";
import { filterProductLikeMerchantReferences, scoreMerchantReferenceProductConfidence } from "./merchantReferenceQuality.js";
import { buildEstimatePricingCoverageDetail, buildEstimatePricingLocationCardDetail } from "./pricingLocationSummary.js";
import { normalizeEstimateRoomKind } from "./roomKindMetadata.js";
import { SUPPORTED_PROJECT_ROOM_KINDS } from "./roomKindRegistry.js";

function normalizeRoomKind(roomKind) {
    return normalizeEstimateRoomKind(roomKind);
}

function normalizeStudioDossierKey(value = "") {
    return String(value || "")
        .trim()
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/(^-|-$)/g, "");
}

function clampNumber(value, min, max) {
    return Math.min(Math.max(value, min), max);
}

function resolveLatestTimestamp(candidates = []) {
    const normalizedCandidates = (Array.isArray(candidates) ? candidates : [])
        .map((candidate) => String(candidate || "").trim())
        .filter(Boolean);

    const parsedCandidates = normalizedCandidates
        .map((candidate) => ({
            candidate,
            timestamp: Date.parse(candidate)
        }))
        .filter((entry) => Number.isFinite(entry.timestamp))
        .sort((left, right) => right.timestamp - left.timestamp);

    return parsedCandidates[0]?.candidate || normalizedCandidates[0] || "";
}

function normalizeRange(range) {
    const low = Number(range?.low || 0) || 0;
    const high = Number(range?.high || 0) || 0;

    if (low <= 0 && high <= 0) {
        return null;
    }

    return {
        low: Math.min(low || high, high || low),
        high: Math.max(high || low, low || high)
    };
}

function normalizeTextList(items = []) {
    return (Array.isArray(items) ? items : [])
        .map((item) => String(item || "").trim())
        .filter(Boolean)
        .filter((item, index, values) => values.findIndex((candidate) => normalizeStudioDossierKey(candidate) === normalizeStudioDossierKey(item)) === index);
}

const VISUAL_SIGNAL_GROUPS = {
    material: [
        ["quartz", ["quartz"]],
        ["marbre", ["marbre", "marble"]],
        ["granit", ["granit", "granite"]],
        ["dekton", ["dekton"]],
        ["melamine", ["melamine", "mélamine"]],
        ["mdf", ["mdf"]],
        ["laque", ["laque", "laqué", "laquee", "lacquer", "lacquered"]],
        ["polyester", ["polyester"]],
        ["thermoplastique", ["thermoplastique", "thermofoil", "thermoplastic"]],
        ["stratifie", ["stratifie", "stratifiee", "stratifié", "stratifié", "laminate", "lamine", "laminé"]],
        ["ceramique", ["ceramique", "céramique", "porcelaine", "porcelain"]],
        ["bois", ["bois", "wood", "chene", "chêne", "oak", "noyer", "walnut"]],
        ["inox", ["inox", "stainless", "acier inox"]],
        ["chrome", ["chrome"]],
        ["nickel", ["nickel", "brushed nickel", "nickel brosse", "nickel brossé"]],
        ["laiton", ["laiton", "brass", "gold", "doré", "dore", "champagne"]]
    ],
    color: [
        ["blanc", ["blanc", "blanche", "white", "ivoire", "ivory", "creme", "crème"]],
        ["gris", ["gris", "grise", "gray", "grey", "greige", "graphite"]],
        ["noir", ["noir", "noire", "black"]],
        ["beige", ["beige", "sable", "taupe", "grege", "grège"]],
        ["bois", ["bois", "wood", "chene", "chêne", "oak", "noyer", "walnut"]],
        ["argent", ["argent", "silver", "inox", "chrome", "nickel"]]
    ],
    finish: [
        ["mat", ["mat", "matte", "ultra mat", "ultra-mat"]],
        ["brillant", ["brillant", "lustre", "gloss", "glossy", "poli", "polished"]],
        ["brosse", ["brosse", "brossé", "brushed"]],
        ["satin", ["satin", "satiné", "satine"]],
        ["lisse", ["lisse", "smooth"]],
        ["texture", ["texture", "texturé", "texturee", "textured"]]
    ],
    pattern: [
        ["metro", ["metro", "métro", "subway"]],
        ["hex", ["hex", "hexagon", "hexagonal", "hexagonale"]],
        ["mosaique", ["mosaique", "mosaïque", "mosaic"]],
        ["grand format", ["grand format", "large format", "24x24", "12x24"]],
        ["veine", ["veine", "veinee", "veiné", "veinee", "veined", "veinage"]],
        ["uni", ["uni", "solid", "plain"]]
    ],
    style: [
        ["shaker", ["shaker"]],
        ["moderne", ["moderne", "modern", "contemporain", "contemporary"]],
        ["minimal", ["minimal", "minimaliste"]],
        ["farmhouse", ["farmhouse"]],
        ["plat", ["plat", "slab", "flat panel"]]
    ],
    shape: [
        ["rectangulaire", ["rectangulaire", "rectangular"]],
        ["carre", ["carré", "carre", "square"]],
        ["rond", ["rond", "round"]],
        ["ovale", ["ovale", "oval"]],
        ["surface plane", ["surface plane", "slab", "panel", "panneau"]]
    ],
    configuration: [
        ["upper-cabinets", ["armoires hautes", "armoire haute", "armoires murales", "armoire murale", "upper cabinets", "upper cabinet", "wall cabinets", "wall cabinet"]],
        ["lower-cabinets", ["armoires basses", "armoire basse", "base cabinets", "base cabinet", "lower cabinets", "lower cabinet"]],
        ["tall-cabinets", ["armoire pleine hauteur", "armoires pleine hauteur", "colonne", "colonnes", "tall cabinet", "tall cabinets", "pantry cabinet", "pantry cabinets", "full height"]],
        ["corner-cabinets", ["armoire de coin", "armoires de coin", "armoire d angle", "armoires d angle", "corner cabinet", "corner cabinets"]],
        ["open-shelves", ["tablette ouverte", "tablettes ouvertes", "etagere ouverte", "etageres ouvertes", "open shelf", "open shelves", "open shelving"]]
    ]
};

const VISUAL_STOPWORDS = new Set([
    "avec", "dans", "des", "pour", "sur", "the", "and", "avec", "une", "un", "les", "this", "that", "look", "style",
    "product", "produit", "material", "materiau", "matériau", "page", "merchant", "marchand", "surface", "zone", "piece", "pièce"
]);

function normalizeVisualText(value = "") {
    return String(value || "")
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, " ")
        .trim();
}

function getVisualSignalVariants(value = "", groupKey = "") {
    const normalizedValue = normalizeVisualText(value);

    if (!normalizedValue) {
        return [];
    }

    const groupEntries = VISUAL_SIGNAL_GROUPS[groupKey] || [];
    const matchedGroup = groupEntries.find(([canonical, variants]) => [canonical, ...variants]
        .some((candidate) => {
            const normalizedCandidate = normalizeVisualText(candidate);
            return normalizedCandidate === normalizedValue
                || normalizedValue.includes(normalizedCandidate)
                || normalizedCandidate.includes(normalizedValue);
        }));

    if (!matchedGroup) {
        return [value];
    }

    return normalizeTextList([matchedGroup[0], ...matchedGroup[1]]);
}

function resolveVisualSignal(value = "", groupKey = "") {
    const normalizedValue = normalizeVisualText(value);

    if (!normalizedValue) {
        return "";
    }

    const groupEntries = VISUAL_SIGNAL_GROUPS[groupKey] || [];
    return groupEntries.find(([canonical, variants]) => [canonical, ...variants]
        .some((candidate) => {
            const normalizedCandidate = normalizeVisualText(candidate);
            return normalizedValue === normalizedCandidate
                || normalizedValue.includes(normalizedCandidate)
                || normalizedCandidate.includes(normalizedValue);
        }))?.[0] || "";
}

function extractVisualSignalSet(values = [], groupKey = "") {
    const normalizedValues = (Array.isArray(values) ? values : [values])
        .map((value) => normalizeVisualText(value))
        .filter(Boolean);

    if (normalizedValues.length === 0) {
        return [];
    }

    return (VISUAL_SIGNAL_GROUPS[groupKey] || []).reduce((entries, [canonical, variants]) => {
        const normalizedVariants = [canonical, ...variants]
            .map((candidate) => normalizeVisualText(candidate))
            .filter(Boolean);

        if (normalizedVariants.some((candidate) => normalizedValues.some((value) => value.includes(candidate)))) {
            entries.push(canonical);
        }

        return entries;
    }, []);
}

function countSignalOverlap(leftSignals = [], rightSignals = []) {
    if (!Array.isArray(leftSignals) || !Array.isArray(rightSignals) || leftSignals.length === 0 || rightSignals.length === 0) {
        return 0;
    }

    const rightSet = new Set(rightSignals);

    return leftSignals.reduce((count, signal) => count + (rightSet.has(signal) ? 1 : 0), 0);
}

function textMatchesVisualSignal(text = "", value = "", groupKey = "") {
    const normalizedText = normalizeVisualText(text);

    if (!normalizedText) {
        return false;
    }

    return getVisualSignalVariants(value, groupKey)
        .some((candidate) => normalizedText.includes(normalizeVisualText(candidate)));
}

function extractVisualTokenSet(values = []) {
    return new Set((Array.isArray(values) ? values : [values])
        .flatMap((value) => normalizeVisualText(value).split(/\s+/g))
        .map((token) => token.trim())
        .filter((token) => token.length >= 3 && !VISUAL_STOPWORDS.has(token)));
}

function countTokenOverlap(leftSet = new Set(), rightSet = new Set()) {
    let overlapCount = 0;

    leftSet.forEach((token) => {
        if (rightSet.has(token)) {
            overlapCount += 1;
        }
    });

    return overlapCount;
}

function buildCandidateVisualProfile(candidate = {}) {
    const productReference = candidate?.productReference && typeof candidate.productReference === "object"
        ? candidate.productReference
        : null;
    const searchKeywords = normalizeTextList(productReference?.searchKeywords || []);
    const keyAttributes = normalizeTextList(productReference?.keyAttributes || []);
    const secondaryColors = normalizeTextList(productReference?.secondaryColors || []);
    const text = normalizeTextList([
        candidate?.appearanceText,
        candidate?.title,
        candidate?.reasonLabel,
        candidate?.supplierName,
        productReference?.summary,
        productReference?.category,
        productReference?.material,
        productReference?.dominantColor,
        ...secondaryColors,
        productReference?.finish,
        productReference?.style,
        productReference?.pattern,
        productReference?.shape,
        productReference?.appearanceSignature,
        productReference?.silhouette,
        productReference?.finishReflectance,
        productReference?.patternScale,
        productReference?.surfaceVariation,
        productReference?.edgeProfile,
        productReference?.mountingStyle,
        ...keyAttributes,
        ...searchKeywords
    ]).join(" • ");

    return {
        material: String(productReference?.material || "").trim(),
        color: String(productReference?.dominantColor || "").trim(),
        finish: String(productReference?.finish || "").trim(),
        style: String(productReference?.style || "").trim(),
        pattern: String(productReference?.pattern || "").trim(),
        shape: String(productReference?.shape || productReference?.silhouette || "").trim(),
        appearanceSignature: String(productReference?.appearanceSignature || "").trim(),
        text,
        keywords: normalizeTextList([...searchKeywords, ...keyAttributes, ...secondaryColors]),
        hasStructuredReference: Boolean(productReference)
    };
}

function buildVisualMatchMeta(score, matchedSignals = [], language = "fr") {
    const isEnglish = language === "en";

    if (score >= 84) {
        return {
            label: isEnglish ? "Strong visual fit" : "Match visuel fort",
            tone: "strong",
            summary: matchedSignals.length > 0
                ? (isEnglish
                    ? `Aligned on ${matchedSignals.slice(0, 3).join(" • ")}.`
                    : `Aligné sur ${matchedSignals.slice(0, 3).join(" • ")}.`)
                : (isEnglish ? "Closest to the current material look." : "Le plus proche du look matériau actuel.")
        };
    }

    if (score >= 68) {
        return {
            label: isEnglish ? "Solid visual fit" : "Match visuel solide",
            tone: "good",
            summary: matchedSignals.length > 0
                ? (isEnglish
                    ? `Covers ${matchedSignals.slice(0, 2).join(" • ")}.`
                    : `Couvre ${matchedSignals.slice(0, 2).join(" • ")}.`)
                : (isEnglish ? "Matches several visible cues." : "Recoupe plusieurs indices visibles.")
        };
    }

    return {
        label: isEnglish ? "Partial visual fit" : "Match visuel partiel",
        tone: "watch",
        summary: matchedSignals.length > 0
            ? (isEnglish
                ? `Keeps ${matchedSignals.slice(0, 2).join(" • ")} but still needs review.`
                : `Garde ${matchedSignals.slice(0, 2).join(" • ")} mais demande encore vérification.`)
            : (isEnglish ? "Useful lead, but still confirm against the active visual." : "Piste utile, mais à confirmer contre le visuel actif.")
    };
}

function scoreVisualCandidateAgainstBoard(boardItem = {}, candidate = {}, language = "fr") {
    const boardProfile = buildMaterialBoardItemVisualProfile(boardItem);
    const candidateProfile = buildCandidateVisualProfile(candidate);
    const boardText = boardProfile.text;
    const candidateText = candidateProfile.text;

    if (!boardText || !candidateText) {
        return {
            score: 0,
            ...buildVisualMatchMeta(0, [], language),
            matchedSignals: []
        };
    }

    const signalConfigs = [
        { key: "material", weight: 26, label: language === "en" ? "material" : "matière", group: "material" },
        { key: "color", weight: 21, label: language === "en" ? "color" : "couleur", group: "color" },
        { key: "finish", weight: 15, label: language === "en" ? "finish" : "fini", group: "finish" },
        { key: "style", weight: 10, label: language === "en" ? "style" : "style", group: "style" },
        { key: "pattern", weight: 14, label: language === "en" ? "pattern" : "motif", group: "pattern" },
        { key: "shape", weight: 8, label: language === "en" ? "shape" : "forme", group: "shape" }
    ];
    const matchedSignals = [];
    let score = 18;

    signalConfigs.forEach((signal) => {
        const boardSignalSource = String(boardProfile[signal.key] || "").trim() || boardText;
        const expectedSignal = resolveVisualSignal(boardSignalSource, signal.group);

        if (!expectedSignal) {
            return;
        }

        const candidateSignal = resolveVisualSignal(candidateProfile[signal.key] || candidateText, signal.group);

        if (textMatchesVisualSignal(candidateText, expectedSignal, signal.group)) {
            score += signal.weight;
            matchedSignals.push(signal.label);
            return;
        }

        if (candidateSignal && expectedSignal && candidateSignal !== expectedSignal) {
            score -= Math.round(signal.weight * 0.5);
        }
    });

    if (String(boardItem?.key || "") === "armoires") {
        const boardConfigurations = extractVisualSignalSet([
            boardText,
            boardItem?.value,
            boardItem?.details,
            ...(Array.isArray(boardItem?.searchKeywords) ? boardItem.searchKeywords : [])
        ], "configuration");
        const candidateConfigurations = extractVisualSignalSet([
            candidateText,
            ...(Array.isArray(candidateProfile.keywords) ? candidateProfile.keywords : [])
        ], "configuration");

        if (boardConfigurations.length > 0) {
            const overlapCount = countSignalOverlap(boardConfigurations, candidateConfigurations);

            if (overlapCount > 0) {
                score += Math.round((overlapCount / boardConfigurations.length) * 18);
                matchedSignals.push(language === "en" ? "cabinet configuration" : "configuration armoires");
            } else if (candidateConfigurations.length > 0) {
                score -= 10;
            } else {
                score -= 4;
            }
        }
    }

    const boardTokenSet = extractVisualTokenSet([boardText, ...(Array.isArray(boardProfile.keywords) ? boardProfile.keywords : [])]);
    const candidateTokenSet = extractVisualTokenSet([candidateText, ...(Array.isArray(candidateProfile.keywords) ? candidateProfile.keywords : [])]);
    const overlapCount = countTokenOverlap(boardTokenSet, candidateTokenSet);
    const overlapRatio = boardTokenSet.size > 0 ? overlapCount / boardTokenSet.size : 0;

    score += Math.round(overlapRatio * 24);

    if (candidateProfile.hasStructuredReference) {
        score += 8;
    }

    if (String(candidate?.sourceKind || "").trim() === "tracked-product") {
        score += 6;
    }

    const clampedScore = clampNumber(score, 0, 100);

    return {
        score: clampedScore,
        ...buildVisualMatchMeta(clampedScore, matchedSignals, language),
        matchedSignals
    };
}

function normalizeEvidenceLine(item = {}) {
    const label = String(item?.label || "").trim();
    const source = String(item?.source || item?.note || "").trim();

    if (!label && !source) {
        return null;
    }

    return {
        label,
        source,
        value: label && source ? `${label} - ${source}` : (label || source)
    };
}

function normalizeTrackedEntry(entry = {}) {
    const categoryName = String(entry?.categoryName || "").trim();
    const href = String(entry?.sourceUrl || entry?.url || "").trim();

    if (!categoryName || !href) {
        return null;
    }

    return {
        id: String(entry?.id || "").trim(),
        categoryName,
        key: normalizeStudioDossierKey(categoryName),
        href,
        status: String(entry?.status || "pending").trim().toLowerCase() || "pending",
        sourceKind: String(entry?.sourceKind || "manual").trim() || "manual",
        productTitle: String(entry?.productTitle || "").trim(),
        merchantName: String(entry?.merchantName || "").trim(),
        price: String(entry?.price || "").trim(),
        exactPrice: Number(entry?.exactPrice || 0) || 0,
        priceCurrency: String(entry?.priceCurrency || "").trim().toUpperCase(),
        derivedPricePerSqFt: Number(entry?.derivedPricePerSqFt || 0) || 0,
        summary: String(entry?.summary || "").trim(),
        productReference: entry?.productReference && typeof entry.productReference === "object" ? entry.productReference : null,
        lastAnalyzedAt: String(entry?.lastAnalyzedAt || "").trim(),
        addedAt: String(entry?.addedAt || "").trim()
    };
}

function normalizeBoardItem(item = {}) {
    const categoryName = String(item?.categoryName || "").trim();
    const value = String(item?.value || "").trim();

    if (!categoryName || !value) {
        return null;
    }

    return {
        categoryName,
        key: normalizeStudioDossierKey(categoryName),
        value,
        confidence: String(item?.confidence || "").trim().toLowerCase() || "medium",
        source: String(item?.source || "").trim(),
        details: String(item?.details || "").trim(),
        material: String(item?.material || "").trim(),
        color: String(item?.color || "").trim(),
        finish: String(item?.finish || "").trim(),
        style: String(item?.style || "").trim(),
        count: String(item?.count || "").trim(),
        format: String(item?.format || "").trim(),
        pattern: String(item?.pattern || "").trim(),
        shape: String(item?.shape || "").trim(),
        appearanceSignature: String(item?.appearanceSignature || "").trim(),
        finishReflectance: String(item?.finishReflectance || "").trim(),
        patternScale: String(item?.patternScale || "").trim(),
        surfaceVariation: String(item?.surfaceVariation || "").trim(),
        edgeProfile: String(item?.edgeProfile || "").trim(),
        searchKeywords: normalizeTextList(item?.searchKeywords || [])
    };
}

function resolveStudioDossierUpdatedAt({ estimate = null, trackedEntries = [] }) {
    const trackedTimestamps = (Array.isArray(trackedEntries) ? trackedEntries : []).flatMap((entry) => [
        entry?.lastAnalyzedAt,
        entry?.addedAt
    ]);

    return resolveLatestTimestamp([
        estimate?.updatedAt,
        estimate?.createdAt,
        ...trackedTimestamps
    ]);
}

function buildComparablePriceAlignment(product, language = "fr") {
    const observedRange = normalizeRange(product?.observedPriceRange);
    const suggestedRange = normalizeRange(product?.suggestedMaterialPriceRange);

    if (!observedRange || !suggestedRange) {
        return null;
    }

    const overlapLow = Math.max(observedRange.low, suggestedRange.low);
    const overlapHigh = Math.min(observedRange.high, suggestedRange.high);

    if (overlapHigh >= overlapLow) {
        return {
            tone: "aligned",
            label: language === "en" ? "Aligned" : "Aligné",
            detail: language === "en"
                ? "Observed products overlap the current material allowance."
                : "Les produits observés recoupent la provision matière actuelle."
        };
    }

    if (observedRange.high < suggestedRange.low * 0.88) {
        return {
            tone: "below",
            label: language === "en" ? "Below" : "Sous",
            detail: language === "en"
                ? "Observed products sit below the current allowance."
                : "Les produits observés passent sous la provision actuelle."
        };
    }

    if (observedRange.low > suggestedRange.high * 1.12) {
        return {
            tone: "above",
            label: language === "en" ? "Above" : "Au-dessus",
            detail: language === "en"
                ? "Observed products sit above the current allowance."
                : "Les produits observés dépassent la provision actuelle."
        };
    }

    return {
        tone: "watch",
        label: language === "en" ? "Review" : "A revoir",
        detail: language === "en"
            ? "Observed products and allowance do not clearly meet yet."
            : "Les produits observés et la provision ne se croisent pas clairement."
    };
}

function buildReferenceCandidate(reference = {}, product = {}, language = "fr") {
    const href = String(reference?.href || "").trim();

    if (!href) {
        return null;
    }

    const priceValue = Number(reference?.priceValue || reference?.price || 0) || 0;
    const title = String(reference?.title || reference?.supplierName || product?.title || "").trim();
    const referenceProductReference = reference?.productReference && typeof reference.productReference === "object"
        ? reference.productReference
        : null;

    const sourceKind = String(reference?.sourceKind || (reference?.supplierId ? "supplier-link" : "sample-entry")).trim() || "sample-entry";
    const baseCandidate = {
        title,
        supplierName: String(reference?.supplierName || "").trim(),
        href,
        imageUrl: String(reference?.imageUrl || "").trim(),
        priceValue,
        priceLabel: priceValue > 0 ? `${Math.round(priceValue)} CAD` : "",
        reasonLabel: String(reference?.note || reference?.reasonLabel || "").trim(),
        sourceKind,
        appearanceText: normalizeTextList([
            reference?.title,
            reference?.note,
            reference?.reasonLabel,
            referenceProductReference?.summary,
            referenceProductReference?.appearanceSignature,
            referenceProductReference?.material,
            referenceProductReference?.dominantColor,
            referenceProductReference?.finish,
            referenceProductReference?.style,
            referenceProductReference?.pattern,
            referenceProductReference?.shape,
            referenceProductReference?.mountingStyle,
            ...(Array.isArray(referenceProductReference?.searchKeywords) ? referenceProductReference.searchKeywords : []),
            ...(Array.isArray(referenceProductReference?.keyAttributes) ? referenceProductReference.keyAttributes : []),
            product?.detectedSelection,
            product?.generatedSearchQuery,
            product?.title,
            product?.linkedMaterialCategory
        ]).join(" • "),
        productReference: referenceProductReference
    };

    return {
        ...baseCandidate,
        referenceQualityScore: scoreMerchantReferenceProductConfidence(baseCandidate, product),
        isProductLikeReference: filterProductLikeMerchantReferences([baseCandidate], product).length > 0
    };
}

function buildTrackedReferenceCandidate(trackedEntry = {}, language = "fr") {
    const href = String(trackedEntry?.href || "").trim();

    if (!href) {
        return null;
    }

    const exactPrice = Number(trackedEntry?.exactPrice || 0) || 0;
    const priceLabel = exactPrice > 0
        ? `${Math.round(exactPrice)} ${String(trackedEntry?.priceCurrency || "CAD").trim().toUpperCase() || "CAD"}`
        : String(trackedEntry?.price || "").trim();

    const baseCandidate = {
        title: String(trackedEntry?.productTitle || trackedEntry?.categoryName || "").trim(),
        supplierName: String(trackedEntry?.merchantName || "").trim(),
        href,
        imageUrl: String(trackedEntry?.sourceImage || trackedEntry?.imageUrl || "").trim(),
        priceValue: exactPrice,
        priceLabel,
        reasonLabel: language === "en" ? "Tracked merchant proof" : "Preuve marchande liée",
        sourceKind: "tracked-product",
        appearanceText: normalizeTextList([
            trackedEntry?.productTitle,
            trackedEntry?.summary,
            trackedEntry?.merchantName,
            trackedEntry?.productReference?.summary,
            trackedEntry?.productReference?.appearanceSignature,
            ...(Array.isArray(trackedEntry?.productReference?.searchKeywords) ? trackedEntry.productReference.searchKeywords : []),
            ...(Array.isArray(trackedEntry?.productReference?.keyAttributes) ? trackedEntry.productReference.keyAttributes : [])
        ]).join(" • "),
        productReference: trackedEntry?.productReference && typeof trackedEntry.productReference === "object"
            ? trackedEntry.productReference
            : null
    };

    return {
        ...baseCandidate,
        referenceQualityScore: scoreMerchantReferenceProductConfidence(baseCandidate),
        isProductLikeReference: true
    };
}

function scoreComparableProduct(product, alignment) {
    const sampleEntries = Array.isArray(product?.sampleEntries) ? product.sampleEntries : [];
    const supplierLinks = Array.isArray(product?.links) ? product.links : [];
    const alignmentScore = {
        aligned: 40,
        watch: 28,
        below: 24,
        above: 18
    }[alignment?.tone || ""] || 12;

    return alignmentScore
        + (Math.min(sampleEntries.length, 3) * 10)
        + (Math.min(supplierLinks.length, 2) * 3)
        + (normalizeRange(product?.observedPriceRange) ? 4 : 0)
        + (normalizeRange(product?.suggestedMaterialPriceRange) ? 8 : 0)
        + (String(product?.estimateMaterialLineLabel || "").trim() ? 6 : 0)
        + (String(product?.localSupplierSummary || "").trim() ? 2 : 0);
}

function getReferenceSupplierKey(candidate = {}, index = 0) {
    if (candidate?.sourceKind === "tracked-product") {
        return `tracked-${String(candidate?.href || index).trim()}`;
    }

    const normalizedSupplierName = normalizeTextList([candidate?.supplierName]).join(" ")
        .replace(/\bcanada\b/g, "")
        .trim();

    return normalizedSupplierName || String(candidate?.href || index).trim();
}

function filterReferenceCandidatesByVisualFit(candidates = []) {
    if (!Array.isArray(candidates) || candidates.length === 0) {
        return [];
    }

    const topVisualScore = Number(candidates[0]?.visualMatch?.score || 0) || 0;

    if (topVisualScore < 68) {
        return candidates;
    }

    const minimumVisualScore = topVisualScore >= 84
        ? Math.max(60, topVisualScore - 22)
        : Math.max(54, topVisualScore - 18);
    const filteredCandidates = candidates.filter((candidate, index) => index === 0
        || candidate?.sourceKind === "tracked-product"
        || (Number(candidate?.visualMatch?.score || 0) || 0) >= minimumVisualScore);

    return filteredCandidates.length > 0 ? filteredCandidates : candidates;
}

function diversifyReferenceCandidates(candidates = [], limit = 8) {
    const supplierBuckets = [];
    const bucketsBySupplier = new Map();

    (Array.isArray(candidates) ? candidates : []).forEach((candidate, index) => {
        const supplierKey = getReferenceSupplierKey(candidate, index);

        if (!bucketsBySupplier.has(supplierKey)) {
            const nextBucket = [];
            bucketsBySupplier.set(supplierKey, nextBucket);
            supplierBuckets.push(nextBucket);
        }

        bucketsBySupplier.get(supplierKey).push(candidate);
    });

    const diversifiedCandidates = [];
    let roundIndex = 0;

    while (diversifiedCandidates.length < limit) {
        let addedCandidate = false;

        supplierBuckets.forEach((bucket) => {
            if (diversifiedCandidates.length >= limit) {
                return;
            }

            if (bucket.length <= roundIndex) {
                return;
            }

            diversifiedCandidates.push(bucket[roundIndex]);
            addedCandidate = true;
        });

        if (!addedCandidate) {
            break;
        }

        roundIndex += 1;
    }

    return diversifiedCandidates;
}

function buildPrimaryProductRecommendation({ boardItem, products = [], trackedEntry = null, language = "fr" }) {
    if (!boardItem) {
        return null;
    }

    // Resolve the board's expected color (e.g. "gris" for analyzed gray
    // cabinets). Search-suggestion fallbacks must not surface candidates whose
    // text explicitly contradicts this color, otherwise gray cabinets would be
    // illustrated by a white cabinet supplier link.
    const expectedBoardColor = resolveVisualSignal(
        [boardItem?.color, boardItem?.value, boardItem?.details, boardItem?.appearanceSignature]
            .filter(Boolean)
            .join(" "),
        "color"
    );
    const candidateColorIsCompatible = (candidate) => {
        if (!expectedBoardColor) {
            return true;
        }

        const candidateText = [
            candidate?.title,
            candidate?.supplierName,
            candidate?.reasonLabel,
            candidate?.appearanceText,
            candidate?.href
        ].filter(Boolean).join(" ");
        const candidateColors = extractVisualSignalSet([candidateText], "color");

        if (candidateColors.length === 0) {
            return true;
        }

        return candidateColors.includes(expectedBoardColor);
    };

    const rankedProducts = (Array.isArray(products) ? products : [])
        .map((product) => {
            const alignment = buildComparablePriceAlignment(product, language);
            const candidates = [
                ...(Array.isArray(product?.sampleEntries) ? product.sampleEntries : []).map((entry) => buildReferenceCandidate(entry, product, language)),
                ...(Array.isArray(product?.links) ? product.links : []).map((entry) => buildReferenceCandidate(entry, product, language))
            ].filter(Boolean);
            const colorCompatibleCandidates = candidates.filter(candidateColorIsCompatible);
            const productLikeCandidates = filterProductLikeMerchantReferences(colorCompatibleCandidates, product);
            // Fallback: if no direct product pages were found, surface the best supplier
            // search link so each tracked board card still gets a recommendation pointing
            // to similar products. The card UI will treat these as search suggestions.
            const fallbackCandidates = productLikeCandidates.length === 0 && colorCompatibleCandidates.length > 0
                ? [...colorCompatibleCandidates]
                    .sort((left, right) => (Number(right?.referenceQualityScore || 0) || 0) - (Number(left?.referenceQualityScore || 0) || 0))
                    .slice(0, 3)
                    .map((candidate) => ({ ...candidate, isSearchSuggestion: true }))
                : [];
            const usableCandidates = productLikeCandidates.length > 0 ? productLikeCandidates : fallbackCandidates;

            if (usableCandidates.length === 0) {
                return null;
            }

            return {
                product,
                alignment,
                candidates: usableCandidates.filter((candidate, index, values) => values.findIndex((entry) => entry.href === candidate.href) === index),
                score: scoreComparableProduct(product, alignment)
            };
        })
        .filter(Boolean)
        .sort((left, right) => {
            if (right.score !== left.score) {
                return right.score - left.score;
            }

            return String(left.product?.title || "").localeCompare(String(right.product?.title || ""), undefined, { sensitivity: "base" });
        });
    const trackedCandidate = trackedEntry?.status === "analyzed"
        ? buildTrackedReferenceCandidate(trackedEntry, language)
        : null;
    const candidatePool = [
        trackedCandidate
            ? {
                ...trackedCandidate,
                product: rankedProducts[0]?.product || null,
                alignment: rankedProducts[0]?.alignment || null,
                groupScore: rankedProducts[0]?.score || 12
            }
            : null,
        ...rankedProducts.flatMap(({ product, alignment, candidates, score }) => candidates.map((candidate) => ({
            ...candidate,
            product,
            alignment,
            groupScore: score
        })))
    ]
        .filter(Boolean)
        .map((candidate) => {
            const visualMatch = scoreVisualCandidateAgainstBoard(boardItem, candidate, language);

            return {
                ...candidate,
                visualMatch,
                referenceQualityScore: Number(candidate.referenceQualityScore || 0) || 0,
                candidateScore: (candidate.groupScore || 0)
                    + visualMatch.score
                    + ((Number(candidate.referenceQualityScore || 0) || 0) * 5)
                    + (candidate.productReference ? 10 : 0)
            };
        })
        .sort((left, right) => {
            if (right.candidateScore !== left.candidateScore) {
                return right.candidateScore - left.candidateScore;
            }

            if ((right.visualMatch?.score || 0) !== (left.visualMatch?.score || 0)) {
                return (right.visualMatch?.score || 0) - (left.visualMatch?.score || 0);
            }

            return String(left.title || "").localeCompare(String(right.title || ""), undefined, { sensitivity: "base" });
        })
        .reduce((entries, candidate) => {
            if (entries.some((entry) => entry.href === candidate.href)) {
                return entries;
            }

            entries.push(candidate);
            return entries;
        }, []);
    const curatedCandidatePool = diversifyReferenceCandidates(filterReferenceCandidatesByVisualFit(candidatePool));

    if (curatedCandidatePool.length === 0) {
        return null;
    }

    const primaryReference = curatedCandidatePool[0];
    const alternateReferences = curatedCandidatePool.slice(1).filter((entry) => entry.isProductLikeReference);
    const selectedProduct = primaryReference.product
        ? {
            product: primaryReference.product,
            alignment: primaryReference.alignment
        }
        : (rankedProducts[0] || null);
    const trackedHref = String(trackedEntry?.href || "").trim();

    if (!primaryReference) {
        return null;
    }

    return {
        categoryName: boardItem.categoryName,
        categoryKey: boardItem.key,
        boardValue: boardItem.value,
        title: primaryReference.title || selectedProduct?.product?.title || boardItem.categoryName,
        supplierName: primaryReference.supplierName,
        href: primaryReference.href,
        priceValue: primaryReference.priceValue,
        priceLabel: primaryReference.priceLabel,
        reasonLabel: primaryReference.reasonLabel,
        sourceKind: primaryReference.sourceKind,
        isSearchSuggestion: Boolean(primaryReference.isSearchSuggestion),
        alignmentTone: selectedProduct?.alignment?.tone || "watch",
        alignmentLabel: selectedProduct?.alignment?.label || (language === "en" ? "Review" : "A revoir"),
        alignmentDetail: selectedProduct?.alignment?.detail || "",
        estimateMaterialLineLabel: String(selectedProduct?.product?.estimateMaterialLineLabel || "").trim(),
        observedPriceRange: normalizeRange(selectedProduct?.product?.observedPriceRange),
        suggestedMaterialPriceRange: normalizeRange(selectedProduct?.product?.suggestedMaterialPriceRange),
        suggestedMaterialPriceContext: String(selectedProduct?.product?.suggestedMaterialPriceContext || "").trim(),
        alternateCount: alternateReferences.length,
        alternateReferences: alternateReferences.slice(0, 4).map((entry) => ({
            title: entry.title,
            supplierName: entry.supplierName,
            href: entry.href,
            priceValue: entry.priceValue,
            priceLabel: entry.priceLabel,
            reasonLabel: entry.reasonLabel,
            sourceKind: entry.sourceKind,
            appearanceText: normalizeTextList([
                entry.title,
                entry.reasonLabel
            ]).join(" • "),
            productReference: entry?.productReference && typeof entry.productReference === "object"
                ? entry.productReference
                : null
        })),
        isAlreadyLinked: Boolean(trackedHref) && trackedHref === primaryReference.href,
        merchantCueCount: (Array.isArray(selectedProduct?.product?.sampleEntries) ? selectedProduct.product.sampleEntries.length : 0)
            + (Array.isArray(selectedProduct?.product?.links) ? selectedProduct.product.links.length : 0),
        localSupplierSummary: String(selectedProduct?.product?.localSupplierSummary || "").trim(),
        detectedSelection: String(selectedProduct?.product?.detectedSelection || "").trim(),
        generatedSearchQuery: String(selectedProduct?.product?.generatedSearchQuery || "").trim(),
        visualMatchScore: Number(primaryReference?.visualMatch?.score || 0) || 0,
        visualMatchLabel: String(primaryReference?.visualMatch?.label || "").trim(),
        visualMatchSummary: String(primaryReference?.visualMatch?.summary || "").trim(),
        visualMatchTone: String(primaryReference?.visualMatch?.tone || "watch").trim() || "watch"
    };
}

function resolveBaseConfidenceSignalScore(estimate = null) {
    const estimateConfidenceScore = Number(estimate?.estimateConfidence?.score) || 0;
    const decisionConfidenceScore = Number(estimate?.estimateDecisionContext?.decisionConfidence?.score) || 0;

    return estimateConfidenceScore || decisionConfidenceScore || 0;
}

function resolveBaseConfidenceScore(estimate = null) {
    return resolveBaseConfidenceSignalScore(estimate) || 34;
}

function normalizeStudioSourceMediaEntries(sourceMediaEntries = [], sourceMedia = null) {
    const entries = [];
    const seenSources = new Set();

    const addEntry = (photo) => {
        if (!photo || typeof photo !== "object") {
            return;
        }

        const source = String(photo?.dataUrl || photo?.url || photo?.imageUrl || "").trim();

        if (!source || seenSources.has(source)) {
            return;
        }

        seenSources.add(source);
        entries.push(photo);
    };

    (Array.isArray(sourceMediaEntries) ? sourceMediaEntries : []).forEach((photo) => addEntry(photo));
    addEntry(sourceMedia);

    return entries;
}

function hasStudioSourceMediaSignal(sourceMedia = null, sourceMediaEntries = []) {
    if (normalizeStudioSourceMediaEntries(sourceMediaEntries, sourceMedia).length > 0) {
        return true;
    }

    if (!sourceMedia || typeof sourceMedia !== "object") {
        return false;
    }

    return Boolean(
        String(sourceMedia?.dataUrl || "").trim()
        || String(sourceMedia?.url || "").trim()
        || String(sourceMedia?.imageUrl || "").trim()
    );
}

function getStudioSourceMediaQualityAssessment(sourceMedia = null) {
    const assessment = sourceMedia?.estimatePhotoQualityAssessment;

    if (!assessment || typeof assessment !== "object" || Array.isArray(assessment)) {
        return null;
    }

    return {
        score: Number(assessment.score || 0) || 0,
        label: String(assessment.label || "").trim(),
        summary: String(assessment.summary || "").trim(),
        nextActionLabel: String(assessment.nextActionLabel || "").trim(),
        recommendedAction: String(assessment.recommendedAction || "review").trim().toLowerCase() || "review"
    };
}

function getStudioSourceMediaCoverageAssessment({ sourceMedia = null, sourceMediaEntries = [], roomKind = "kitchen", language = "fr" } = {}) {
    const normalizedEntries = normalizeStudioSourceMediaEntries(sourceMediaEntries, sourceMedia);

    if (normalizedEntries.length === 0) {
        return null;
    }

    return buildEstimatePhotoCoverageAssessment({
        photos: normalizedEntries,
        roomKind,
        language
    });
}

function buildSourceMediaQualityPendingLine(assessment = null, language = "fr") {
    if (!assessment || assessment.recommendedAction === "accept") {
        return "";
    }

    if (assessment.nextActionLabel && assessment.summary) {
        return `${assessment.nextActionLabel}: ${assessment.summary}`;
    }

    if (assessment.summary) {
        return assessment.summary;
    }

    return language === "en"
        ? "Review the source photo quality before treating it as estimate evidence."
        : "Vérifier la qualité de la photo source avant de la traiter comme preuve estimate.";
}

function buildSourceMediaQualityHighlightLine(assessment = null, language = "fr") {
    if (!assessment || assessment.recommendedAction !== "accept") {
        return "";
    }

    return assessment.summary || (language === "en"
        ? "The source photo is stable enough to support visual estimate evidence."
        : "La photo source est assez stable pour soutenir la preuve visuelle estimate.");
}

function buildSourceMediaCoveragePendingLine(assessment = null, language = "fr") {
    if (!assessment || assessment.recommendedAction === "accept") {
        return "";
    }

    if (assessment.nextActionLabel && assessment.summary) {
        return `${assessment.nextActionLabel}: ${assessment.summary}`;
    }

    if (assessment.summary) {
        return assessment.summary;
    }

    return language === "en"
        ? "Add another room angle before treating photo evidence as complete."
        : "Ajouter un angle de pièce avant de traiter la preuve photo comme complète.";
}

function buildSourceMediaCoverageHighlightLine(assessment = null, language = "fr") {
    if (!assessment || assessment.recommendedAction !== "accept") {
        return "";
    }

    return assessment.summary || (language === "en"
        ? "Multiple room angles now support the visible estimate evidence."
        : "Des angles multiples soutiennent maintenant la preuve visuelle estimate.");
}

function buildSourceMediaReviewerRoutingLine({ qualityAssessment = null, coverageAssessment = null, language = "fr" } = {}) {
    const qualityAction = String(qualityAssessment?.recommendedAction || "").trim().toLowerCase();
    const coverageAction = String(coverageAssessment?.recommendedAction || "").trim().toLowerCase();

    if ((!qualityAction || qualityAction === "accept") && (!coverageAction || coverageAction === "accept")) {
        return "";
    }

    return language === "en"
        ? "Route this estimate through reviewer validation until the source-photo evidence is complete."
        : "Route cette estimation en validation reviewer tant que la preuve photo source n'est pas complète.";
}

function hasPlannerSnapshotSignal(plannerSnapshot = null) {
    if (!plannerSnapshot || typeof plannerSnapshot !== "object") {
        return false;
    }

    return Boolean(
        (Array.isArray(plannerSnapshot?.walls) ? plannerSnapshot.walls.length : 0)
        || (Array.isArray(plannerSnapshot?.doors) ? plannerSnapshot.doors.length : 0)
        || (Array.isArray(plannerSnapshot?.windows) ? plannerSnapshot.windows.length : 0)
    );
}

function buildStudioDossierMeasurementDetail(dossier = null, language = "fr") {
    const hasRequiredMeasurements = Boolean(dossier?.coverage?.hasRequiredMeasurements);
    const hasDetailedMeasurements = Boolean(dossier?.coverage?.hasDetailedMeasurements);

    if (!hasRequiredMeasurements) {
        return language === "en"
            ? "Room measurements still need confirmation for tighter pricing."
            : "Les mesures pièce restent à confirmer pour resserrer le chiffrage.";
    }

    return hasDetailedMeasurements
        ? (language === "en"
            ? "Detailed room dimensions are packaged for pricing."
            : "Les dimensions détaillées de la pièce sont intégrées au chiffrage.")
        : (language === "en"
            ? "Room envelope is already anchored for pricing."
            : "L'enveloppe pièce est déjà ancrée pour le chiffrage.");
}

function buildPriceCoherenceScore({
    hasEstimateConfidenceSignal,
    baseConfidenceScore,
    hasRequiredMeasurements,
    hasDetailedMeasurements,
    pricedCoverageRatio,
    anchorCount,
    estimateEvidenceCount,
    boardCount,
    pricingFreshnessStatus,
    plumbingStatus,
    lowConfidenceBoardCount,
    hasSourceMedia,
    sourceMediaQualityRecommendedAction,
    sourceMediaCoverageRecommendedAction,
    hasPlannerSnapshot
}) {
    let score = (hasEstimateConfidenceSignal ? baseConfidenceScore : 34)
        + (hasRequiredMeasurements ? (hasDetailedMeasurements ? 6 : 3) : -8)
        + (pricedCoverageRatio * 6)
        + Math.min(10, anchorCount * 3)
        + (estimateEvidenceCount > 0 ? Math.min(6, estimateEvidenceCount * 2) : (boardCount > 0 ? -4 : 0))
        + (hasPlannerSnapshot ? 2 : 0);

    if (pricingFreshnessStatus === "fresh") {
        score += 4;
    } else if (pricingFreshnessStatus === "expired") {
        score -= 6;
    } else if (pricingFreshnessStatus === "mixed") {
        score -= 2;
    }

    if (plumbingStatus === "maintained") {
        score += 3;
    } else if (plumbingStatus === "relocated") {
        score -= 7;
    } else if (plumbingStatus === "uncertain") {
        score -= 4;
    }

    if (hasSourceMedia) {
        if (sourceMediaQualityRecommendedAction === "accept") {
            score += 2;
        } else if (sourceMediaQualityRecommendedAction === "retake") {
            score -= 5;
        }

        if (sourceMediaCoverageRecommendedAction === "accept") {
            score += 2;
        } else if (sourceMediaCoverageRecommendedAction === "add-angle") {
            score -= 2;
        }
    }

    score -= lowConfidenceBoardCount * 2;

    const clampedScore = clampNumber(Math.round(score), hasEstimateConfidenceSignal ? 28 : 18, 96);

    return hasEstimateConfidenceSignal ? clampedScore : Math.min(clampedScore, 49);
}

function buildDossierStrengthScore({
    merchantCoverageRatio,
    recommendationCoverageRatio,
    hasRequiredMeasurements,
    hasDetailedMeasurements,
    hasSourceMedia,
    sourceMediaQualityRecommendedAction,
    sourceMediaCoverageRecommendedAction,
    hasPlannerSnapshot,
    isMaterialBoardLocked,
    estimateEvidenceCount,
    lowConfidenceBoardCount,
    pendingItemCount
}) {
    let score = 20
        + (merchantCoverageRatio * 24)
        + (recommendationCoverageRatio * 18)
        + (hasRequiredMeasurements ? (hasDetailedMeasurements ? 16 : 10) : 0)
        + (hasPlannerSnapshot ? 6 : 0)
        + (isMaterialBoardLocked ? 12 : 0)
        + Math.min(8, estimateEvidenceCount * 2);

    if (hasSourceMedia) {
        if (sourceMediaQualityRecommendedAction === "accept") {
            score += 8;
        } else if (sourceMediaQualityRecommendedAction === "review") {
            score += 4;
        } else if (sourceMediaQualityRecommendedAction === "retake") {
            score -= 6;
        }

        if (sourceMediaCoverageRecommendedAction === "accept") {
            score += 6;
        } else if (sourceMediaCoverageRecommendedAction === "add-angle") {
            score -= 3;
        }
    }

    score -= lowConfidenceBoardCount * 4;
    score -= Math.min(12, pendingItemCount * 2);

    return clampNumber(Math.round(score), 18, 96);
}

export function buildStudioDossierConfidenceCards(dossier = null, language = "fr") {
    if (!dossier || typeof dossier !== "object") {
        return [];
    }

    const summary = dossier.summary && typeof dossier.summary === "object" ? dossier.summary : {};
    const plumbingLayout = dossier.plumbingLayout && typeof dossier.plumbingLayout === "object"
        ? dossier.plumbingLayout
        : null;
    const pricingReference = dossier.pricingReference && typeof dossier.pricingReference === "object"
        ? dossier.pricingReference
        : null;
    const marketContext = dossier.marketContext && typeof dossier.marketContext === "object"
        ? dossier.marketContext
        : null;
    const scoreLabel = String(summary.label || "").trim()
        || (language === "en" ? "Price coherence building" : "Cohérence prix en consolidation");
    const dossierScore = clampNumber(Number(summary.dossierScore || summary.score || 0) || 0, 0, 100);
    const dossierLabel = String(summary.dossierLabel || summary.label || "").trim()
        || (language === "en" ? "Dossier still needs reinforcement" : "Dossier à renforcer");
    const measurementLabel = String(summary.measurementLabel || "").trim()
        || (language === "en" ? "Missing" : "Manquantes");

    return [
        {
            kind: "score",
            label: language === "en" ? "Price coherence" : "Cohérence prix",
            value: `${Number(summary.score || 0)}/100`,
            detail: scoreLabel
        },
        {
            kind: "dossier-strength",
            label: language === "en" ? "Dossier strength" : "Solidité dossier",
            value: `${dossierScore}/100`,
            detail: dossierLabel
        },
        {
            kind: "measurement-baseline",
            label: language === "en" ? "Measurement baseline" : "Base de mesure",
            value: measurementLabel,
            detail: buildStudioDossierMeasurementDetail(dossier, language)
        },
        ...(plumbingLayout ? [{
            kind: "plumbing-layout",
            label: language === "en" ? "Plumbing layout" : "Implantation plomberie",
            value: String(plumbingLayout.statusValue || "").trim() || (language === "en" ? "To confirm" : "À confirmer"),
            detail: String(plumbingLayout.detail || "").trim() || (language === "en"
                ? "Plumbing position still needs confirmation."
                : "La position plomberie reste à confirmer.")
        }] : []),
        ...(pricingReference ? [{
            kind: "pricing-references",
            label: language === "en" ? "Pricing references" : "Repères prix",
            value: String(pricingReference.statusValue || "").trim() || String((Number(pricingReference.tradeRateCount || 0) || 0) + (Number(pricingReference.materialBasketCount || 0) || 0)),
            detail: String(pricingReference.detail || "").trim() || (language === "en"
                ? "Labor and material pricing references support the current scope."
                : "Des repères prix main-d'oeuvre et matériaux soutiennent la portée actuelle.")
        }] : []),
        ...(marketContext ? [{
            kind: "market-context",
            label: language === "en" ? "Market context" : "Contexte marché",
            value: String(marketContext.statusValue || "").trim() || (language === "en" ? "Active" : "Actif"),
            detail: String(marketContext.detail || "").trim() || (language === "en"
                ? "Quebec market context frames the current scope."
                : "Le contexte marché Québec cadre la portée actuelle.")
        }] : []),
        {
            kind: "merchant-proof",
            label: language === "en" ? "Merchant proof" : "Preuve marchande",
            value: String(summary.merchantProofLabel || "").trim() || "0",
            detail: language === "en"
                ? "Board categories already backed by merchant validation."
                : "Catégories de planche déjà soutenues par une validation marchande."
        },
        {
            kind: "estimate-evidence",
            label: language === "en" ? "Estimate evidence" : "Preuve estimé",
            value: String(summary.estimateEvidenceLabel || "").trim() || "0",
            detail: String(summary.dossierDetail || summary.detail || "").trim() || (language === "en"
                ? "The active estimate is still accumulating proof."
                : "L'estimation active continue d'accumuler des preuves.")
        }
    ];
}

export function buildStudioDossierReinforcementItems(dossier = null, language = "fr") {
    if (!dossier || typeof dossier !== "object") {
        return [];
    }

    return normalizeTextList([
        dossier.coverage?.hasSourceMedia
            ? (language === "en" ? "Source room media is attached for visual grounding." : "Le média source de la pièce est joint pour l'ancrage visuel.")
            : "",
        dossier.coverage?.hasPlannerSnapshot
            ? (language === "en" ? "Planner snapshot captures the current shell and openings." : "Le snapshot planner capte l'enveloppe actuelle et les ouvertures.")
            : "",
        ...(Array.isArray(dossier?.highlights) ? dossier.highlights : [])
    ]).slice(0, 3);
}

function buildPriceCoherenceDescriptor(score, language = "fr") {
    if (score >= 84) {
        return {
            tone: "strong",
            label: language === "en" ? "Strong price coherence" : "Prix très cohérent"
        };
    }

    if (score >= 68) {
        return {
            tone: "good",
            label: language === "en" ? "Solid price coherence" : "Prix cohérent"
        };
    }

    if (score >= 52) {
        return {
            tone: "watch",
            label: language === "en" ? "Plausible price band" : "Prix plausible"
        };
    }

    return {
        tone: "weak",
        label: language === "en" ? "Price band needs tightening" : "Prix à resserrer"
    };
}

function buildDossierStrengthDescriptor(score, language = "fr") {
    if (score >= 84) {
        return {
            tone: "strong",
            label: language === "en" ? "Dossier is strong" : "Dossier solide"
        };
    }

    if (score >= 68) {
        return {
            tone: "good",
            label: language === "en" ? "Dossier is credible" : "Dossier crédible"
        };
    }

    if (score >= 52) {
        return {
            tone: "watch",
            label: language === "en" ? "Dossier is consolidating" : "Dossier en consolidation"
        };
    }

    return {
        tone: "weak",
        label: language === "en" ? "Dossier needs reinforcement" : "Dossier à renforcer"
    };
}

function buildOverallConfidenceSummary({
    score,
    boardCount,
    analyzedTrackedCount,
    primaryProductCount,
    estimateEvidenceCount,
    hasRequiredMeasurements,
    hasSourceMedia,
    sourceMediaQualityRecommendedAction,
    sourceMediaCoverageRecommendedAction,
    sourceMediaCoverageNextActionLabel,
    hasPlannerSnapshot,
    isMaterialBoardLocked,
    pendingItems = [],
    language = "fr"
}) {
    if (pendingItems.length === 0 && boardCount > 0 && hasRequiredMeasurements && isMaterialBoardLocked) {
        const reinforcingSignals = normalizeTextList([
            hasSourceMedia ? (language === "en" ? "source media" : "média source") : "",
            hasPlannerSnapshot ? (language === "en" ? "planner snapshot" : "snapshot planner") : ""
        ]);

        if (reinforcingSignals.length === 0) {
            return language === "en"
                ? "Locked finishes, measured scope, and merchant proof support the current estimate."
                : "Finis verrouillés, portée mesurée et preuves marchandes soutiennent l'estimation actuelle.";
        }

        return language === "en"
            ? `Locked finishes, measured scope, merchant proof, and ${reinforcingSignals.join(" • ")} support the current estimate.`
            : `Finis verrouillés, portée mesurée, preuves marchandes et ${reinforcingSignals.join(" • ")} soutiennent l'estimation actuelle.`;
    }

    const missingSignals = [];

    if (!isMaterialBoardLocked && boardCount > 0) {
        missingSignals.push(language === "en" ? "lock the material board" : "verrouiller la planche matériaux");
    }

    if (!hasRequiredMeasurements) {
        missingSignals.push(language === "en" ? "capture room measurements" : "capter les mesures pièce");
    }

    if (hasSourceMedia && sourceMediaQualityRecommendedAction && sourceMediaQualityRecommendedAction !== "accept") {
        missingSignals.push(language === "en" ? "stabilize the source photo" : "stabiliser la photo source");
    }

    if (hasSourceMedia && sourceMediaCoverageRecommendedAction && sourceMediaCoverageRecommendedAction !== "accept") {
        missingSignals.push(String(sourceMediaCoverageNextActionLabel || (language === "en" ? "capture the missing room angle" : "ajouter l'angle manquant de la pièce"))
            .trim()
            .replace(/[\s.:]+$/, ""));
    }

    if (boardCount > 0 && analyzedTrackedCount < boardCount) {
        missingSignals.push(language === "en" ? "add merchant proof" : "ajouter la preuve marchande");
    }

    if (boardCount > 0 && primaryProductCount < boardCount) {
        missingSignals.push(language === "en" ? "cover the remaining finish cards" : "couvrir les cartes finitions restantes");
    }

    if (boardCount > 0 && estimateEvidenceCount === 0) {
        missingSignals.push(language === "en" ? "package estimate evidence" : "ajouter les preuves d'estimation");
    }

    if (missingSignals.length === 0) {
        return language === "en"
            ? `The file is usable, with a confidence score of ${score}/100.`
            : `Le dossier reste exploitable, avec un score de confiance de ${score}/100.`;
    }

    return language === "en"
        ? `Next leverage points: ${missingSignals.slice(0, 3).join(" • ")}.`
        : `Prochains leviers: ${missingSignals.slice(0, 3).join(" • ")}.`;
}

function buildPendingItems({
    boardItems = [],
    trackedEntriesByCategory,
    primaryProducts = [],
    estimateEvidenceCount = 0,
    hasRequiredMeasurements,
    isMaterialBoardLocked,
    sourceMediaQualityPendingLine = "",
    sourceMediaCoveragePendingLine = "",
    sourceMediaReviewerRoutingLine = "",
    externalPendingItems = [],
    language = "fr"
}) {
    const pendingItems = [];

    if (!hasRequiredMeasurements) {
        pendingItems.push(language === "en"
            ? "Room measurements are still incomplete for a tighter estimate."
            : "Les mesures pièce sont encore incomplètes pour resserrer l'estimation.");
    }

    if (!isMaterialBoardLocked && boardItems.length > 0) {
        pendingItems.push(language === "en"
            ? "The material board should be locked before final submission."
            : "La planche matériaux devrait être verrouillée avant la soumission finale.");
    }

    if (boardItems.length > 0 && estimateEvidenceCount === 0) {
        pendingItems.push(language === "en"
            ? "Estimate evidence is still missing for the current finish scope."
            : "Les preuves d'estimation manquent encore pour la portée de finis actuelle.");
    }

    if (sourceMediaQualityPendingLine) {
        pendingItems.push(sourceMediaQualityPendingLine);
    }

    if (sourceMediaCoveragePendingLine) {
        pendingItems.push(sourceMediaCoveragePendingLine);
    }

    if (sourceMediaReviewerRoutingLine) {
        pendingItems.push(sourceMediaReviewerRoutingLine);
    }

    pendingItems.push(...normalizeTextList(externalPendingItems).slice(0, 2));

    const missingMerchantCategories = boardItems
        .filter((item) => {
            const trackedEntry = trackedEntriesByCategory.get(item.key);
            return !trackedEntry || trackedEntry.status !== "analyzed";
        })
        .map((item) => item.categoryName);

    if (missingMerchantCategories.length > 0) {
        pendingItems.push(language === "en"
            ? `Merchant proof still missing for ${missingMerchantCategories.slice(0, 4).join(", ")}.`
            : `Preuve marchande encore absente pour ${missingMerchantCategories.slice(0, 4).join(", ")}.`);
    }

    const recommendationKeys = new Set(primaryProducts.map((item) => item.categoryKey));
    const uncoveredCategories = boardItems
        .filter((item) => !recommendationKeys.has(item.key))
        .map((item) => item.categoryName);

    if (uncoveredCategories.length > 0) {
        pendingItems.push(language === "en"
            ? `No primary recommended product yet for ${uncoveredCategories.slice(0, 4).join(", ")}.`
            : `Pas encore de produit principal recommandé pour ${uncoveredCategories.slice(0, 4).join(", ")}.`);
    }

    const lowConfidenceCategories = boardItems
        .filter((item) => item.confidence === "low")
        .map((item) => item.categoryName);

    if (lowConfidenceCategories.length > 0) {
        pendingItems.push(language === "en"
            ? `Visual reading remains low-confidence for ${lowConfidenceCategories.slice(0, 4).join(", ")}.`
            : `La lecture visuelle reste peu confiante pour ${lowConfidenceCategories.slice(0, 4).join(", ")}.`);
    }

    return normalizeTextList(pendingItems);
}

function getEstimateQuebecKnowledge(estimate = null) {
    const quebecKnowledge = estimate?.estimateDecisionContext?.quebecKnowledge;

    if (!quebecKnowledge || typeof quebecKnowledge !== "object" || Array.isArray(quebecKnowledge)) {
        return {
            playbookSteps: [],
            codeRules: []
        };
    }

    return {
        playbookSteps: Array.isArray(quebecKnowledge.playbookSteps) ? quebecKnowledge.playbookSteps : [],
        codeRules: Array.isArray(quebecKnowledge.codeRules) ? quebecKnowledge.codeRules : []
    };
}

function buildQuebecPlaybookHighlights(estimate = null) {
    const { playbookSteps } = getEstimateQuebecKnowledge(estimate);

    return normalizeTextList(playbookSteps
        .map((entry) => String(entry?.dossierHighlight || entry?.actionLabel || entry?.summary || "").trim())
        .filter(Boolean))
        .slice(0, 2);
}

function buildQuebecCodePendingItems(estimate = null) {
    const { codeRules } = getEstimateQuebecKnowledge(estimate);

    return normalizeTextList(codeRules
        .map((entry) => String(entry?.dossierPending || entry?.actionLabel || entry?.summary || "").trim())
        .filter(Boolean))
        .slice(0, 2);
}

function getEstimateRiskContext(estimate = null) {
    const decisionContext = estimate?.estimateDecisionContext;

    if (!decisionContext || typeof decisionContext !== "object" || Array.isArray(decisionContext)) {
        return {
            hiddenWorkTriggers: [],
            permitAndLogisticsRules: [],
            municipalPermitProfiles: []
        };
    }

    return {
        hiddenWorkTriggers: Array.isArray(decisionContext.hiddenWorkTriggers) ? decisionContext.hiddenWorkTriggers : [],
        permitAndLogisticsRules: Array.isArray(decisionContext.permitAndLogisticsRules) ? decisionContext.permitAndLogisticsRules : [],
        municipalPermitProfiles: Array.isArray(decisionContext?.municipalPermitContext?.profiles) ? decisionContext.municipalPermitContext.profiles : []
    };
}

function getEstimateReserveGuidance(estimate = null) {
    const reserveGuidance = estimate?.estimateDecisionContext?.reserveGuidance;

    if (!reserveGuidance || typeof reserveGuidance !== "object" || Array.isArray(reserveGuidance)) {
        return {
            pendingLine: "",
            highlightLine: ""
        };
    }

    return {
        pendingLine: String(reserveGuidance?.dossierPending || "").trim(),
        highlightLine: String(reserveGuidance?.highlightLine || reserveGuidance?.summaryLine || "").trim()
    };
}

function getEstimateExecutionGuidance(estimate = null) {
    const executionGuidance = estimate?.estimateDecisionContext?.executionGuidance;

    if (!executionGuidance || typeof executionGuidance !== "object" || Array.isArray(executionGuidance)) {
        return {
            pendingLine: "",
            highlightLine: "",
            profileLines: [],
            phaseLines: []
        };
    }

    return {
        pendingLine: String(executionGuidance?.dossierPending || "").trim(),
        highlightLine: String(executionGuidance?.highlightLine || executionGuidance?.summaryLine || "").trim(),
        profileLines: normalizeTextList(executionGuidance?.profileLines || []).slice(0, 3),
        phaseLines: normalizeTextList(executionGuidance?.phaseLines || []).slice(0, 2)
    };
}

function getEstimatePricingFreshness(estimate = null) {
    const pricingFreshness = estimate?.estimateDecisionContext?.pricingFreshness;

    if (!pricingFreshness || typeof pricingFreshness !== "object" || Array.isArray(pricingFreshness)) {
        return {
            pendingLine: "",
            highlightLine: ""
        };
    }

    return {
        pendingLine: String(pricingFreshness?.dossierPending || "").trim(),
        highlightLine: String(pricingFreshness?.highlightLine || pricingFreshness?.summaryLine || "").trim()
    };
}

function getEstimatePricingReferenceCardValue(pricingFreshness = null, totalReferenceCount = 0, language = "fr") {
    const overallStatus = String(pricingFreshness?.overallStatus || "").trim().toLowerCase();

    if (overallStatus === "fresh") {
        return language === "en" ? "Active" : "Actifs";
    }

    if (overallStatus === "aging") {
        return language === "en" ? "To confirm" : "À confirmer";
    }

    if (overallStatus === "expired") {
        return language === "en" ? "Revalidate" : "À revalider";
    }

    return totalReferenceCount > 0 ? String(totalReferenceCount) : "0";
}

function buildEstimatePricingReferenceSummary(estimate = null, language = "fr") {
    const laborRateReference = estimate?.estimateDecisionContext?.laborRateReference;
    const materialPriceBaskets = Array.isArray(estimate?.estimateDecisionContext?.materialPriceBaskets)
        ? estimate.estimateDecisionContext.materialPriceBaskets
        : [];
    const pricingFreshness = estimate?.estimateDecisionContext?.pricingFreshness;
    const pricingFreshnessStatus = String(pricingFreshness?.overallStatus || "").trim().toLowerCase();
    const pricingFreshnessDetail = String(pricingFreshness?.statusDetail || "").trim();
    const pricingCoverageDetail = buildEstimatePricingCoverageDetail(estimate, language);
    const pricingLocationCardDetail = buildEstimatePricingLocationCardDetail(estimate, language);
    const tradeRateCount = Array.isArray(laborRateReference?.tradeRates) ? laborRateReference.tradeRates.length : 0;
    const contextPremiumCount = Array.isArray(laborRateReference?.contextPremiums) ? laborRateReference.contextPremiums.length : 0;
    const materialBasketCount = materialPriceBaskets.length;
    const totalReferenceCount = tradeRateCount + materialBasketCount;

    if (!laborRateReference && materialBasketCount === 0) {
        return {
            highlightLine: "",
            card: null
        };
    }

    const detail = normalizeTextList([
        laborRateReference?.bookLabel ? `${language === "en" ? "Labor book" : "Barème"} ${String(laborRateReference.bookLabel || "").trim()}` : "",
        pricingLocationCardDetail,
        pricingCoverageDetail,
        tradeRateCount > 0 ? `${tradeRateCount} ${language === "en" ? "calibrated trade rate(s)" : "taux horaire(s) calibrés"}` : "",
        contextPremiumCount > 0 ? `${contextPremiumCount} ${language === "en" ? "context premium(s)" : "prime(s) de contexte"}` : "",
        materialBasketCount > 0 ? `${materialBasketCount} ${language === "en" ? "dated material basket(s)" : "panier(s) matériaux datés"}` : "",
        pricingFreshnessStatus && pricingFreshnessStatus !== "fresh" ? pricingFreshnessDetail : ""
    ]).join(" • ");
    const freshnessSummary = String(pricingFreshness?.summaryLine || "").trim();

    return {
        highlightLine: [
            language === "en" ? "Pricing references" : "Repères prix",
            [detail, freshnessSummary].filter(Boolean).join(" • ")
        ].filter(Boolean).join(": "),
        card: {
            statusValue: getEstimatePricingReferenceCardValue(pricingFreshness, totalReferenceCount, language),
            detail,
            tradeRateCount,
            materialBasketCount
        }
    };
}

function getEstimateMarketContext(estimate = null) {
    const marketContext = estimate?.estimateDecisionContext?.quebecMarketContext;

    if (!marketContext || typeof marketContext !== "object" || Array.isArray(marketContext)) {
        return null;
    }

    return marketContext;
}

function getEstimateMarketTempoValue(tempo = "", language = "fr") {
    const normalizedTempo = String(tempo || "").trim().toLowerCase();

    if (normalizedTempo === "firm") {
        return language === "en" ? "Firm" : "Ferme";
    }

    if (normalizedTempo === "seasonally-tight") {
        return language === "en" ? "Seasonally tight" : "Saisonnier serré";
    }

    if (normalizedTempo === "selective") {
        return language === "en" ? "Selective" : "Sélectif";
    }

    if (normalizedTempo === "stable") {
        return language === "en" ? "Stable" : "Stable";
    }

    return "";
}

function getEstimateMarketPressureValue(pressure = "", language = "fr") {
    const normalizedPressure = String(pressure || "").trim().toLowerCase();

    if (normalizedPressure === "volatile") {
        return language === "en" ? "Volatile" : "Volatile";
    }

    if (normalizedPressure === "elevated") {
        return language === "en" ? "Elevated" : "Élevée";
    }

    if (normalizedPressure === "moderate") {
        return language === "en" ? "Moderate" : "Modérée";
    }

    if (normalizedPressure === "stable") {
        return language === "en" ? "Stable" : "Stable";
    }

    return "";
}

function buildEstimateMarketContextSummary(estimate = null, language = "fr") {
    const marketContext = getEstimateMarketContext(estimate);

    if (!marketContext) {
        return {
            highlightLine: "",
            supportingHighlights: [],
            card: null
        };
    }

    const locationLabel = [
        String(marketContext?.pricingLocation?.resolvedCityLabel || "").trim(),
        String(marketContext?.pricingLocation?.resolvedRegion || "").trim()
    ].filter(Boolean).join(" • ");
    const tempoLabel = getEstimateMarketTempoValue(marketContext?.marketTempo, language);
    const pressureDetail = normalizeTextList([
        marketContext?.laborPressure
            ? `${language === "en" ? "labor" : "main-d'oeuvre"} ${getEstimateMarketPressureValue(marketContext.laborPressure, language).toLowerCase()}`
            : "",
        marketContext?.coordinationPressure
            ? `${language === "en" ? "coordination" : "coordination"} ${getEstimateMarketPressureValue(marketContext.coordinationPressure, language).toLowerCase()}`
            : "",
        marketContext?.materialPressure
            ? `${language === "en" ? "materials" : "matériaux"} ${getEstimateMarketPressureValue(marketContext.materialPressure, language).toLowerCase()}`
            : ""
    ]).join(" • ");
    const roomSummary = String(marketContext?.roomProfile?.summary || "").trim();
    const regionalSummary = String(marketContext?.regionalProfile?.summary || "").trim();
    const dominantDrivers = normalizeTextList(marketContext?.dominantCostDrivers || []).slice(0, 3);
    const budgetSignals = normalizeTextList(marketContext?.budgetSignals || []);
    const taxPermitSignals = normalizeTextList(marketContext?.taxPermitSignals || []);
    const methodologySignals = normalizeTextList(marketContext?.methodologySignals || []);
    const highlightParts = normalizeTextList([
        locationLabel ? `${language === "en" ? "Zone" : "Zone"} ${locationLabel}` : "",
        tempoLabel ? `${language === "en" ? "tempo" : "cadence"} ${tempoLabel.toLowerCase()}` : "",
        pressureDetail ? `${language === "en" ? "pressures" : "pressions"} ${pressureDetail}` : "",
        roomSummary || regionalSummary,
        dominantDrivers.length > 0 ? `${language === "en" ? "drivers" : "facteurs"} ${dominantDrivers.join(", ")}` : ""
    ]);
    const supportingHighlights = normalizeTextList([
        budgetSignals.length > 0 ? `${language === "en" ? "Budget frame" : "Cadre budget"}: ${budgetSignals[0]}` : "",
        methodologySignals.length > 0 ? `${language === "en" ? "Estimating method" : "Methode de chiffrage"}: ${methodologySignals[0]}` : "",
        taxPermitSignals.length > 0 ? `${language === "en" ? "Tax/permit frame" : "Cadre taxes/permis"}: ${taxPermitSignals[0]}` : ""
    ]).slice(0, 2);

    return {
        highlightLine: [
            language === "en" ? "Market context" : "Contexte marché",
            highlightParts.join(" • ")
        ].filter(Boolean).join(": "),
        supportingHighlights,
        card: {
            statusValue: getEstimateMarketPressureValue(marketContext?.dominantPressure, language)
                || getEstimateMarketTempoValue(marketContext?.marketTempo, language)
                || (language === "en" ? "Active" : "Actif"),
            detail: normalizeTextList([
                locationLabel ? `${language === "en" ? "Zone" : "Zone"} ${locationLabel}` : "",
                pressureDetail ? `${language === "en" ? "pressures" : "pressions"} ${pressureDetail}` : "",
                roomSummary || regionalSummary
            ]).join(" • ")
        }
    };
}

function buildEstimateQuoteExampleHighlights(estimate = null, language = "fr") {
    const quoteExamples = Array.isArray(estimate?.estimateDecisionContext?.quoteExamples)
        ? estimate.estimateDecisionContext.quoteExamples
        : [];

    if (quoteExamples.length === 0) {
        return [];
    }

    return [language === "en"
        ? `${quoteExamples.length} illustrative quote anchors already frame the current scope.`
        : `${quoteExamples.length} repères de soumission illustratifs cadrent déjà la portée actuelle.`];
}

function buildEstimateApprovedRealJobHighlights(estimate = null, language = "fr") {
    const approvedRealJobComparables = Array.isArray(estimate?.estimateDecisionContext?.approvedRealJobComparables)
        ? estimate.estimateDecisionContext.approvedRealJobComparables
        : [];

    if (approvedRealJobComparables.length === 0) {
        return [];
    }

    const leadComparable = approvedRealJobComparables[0] || {};
    const leadAmount = Number(
        leadComparable?.finalInvoiceAmount
        || leadComparable?.contractedAmount
        || leadComparable?.estimateRange?.high
        || leadComparable?.estimateRange?.low
        || 0
    ) || 0;
    const leadSummary = String(leadComparable?.sourceDocumentName || leadComparable?.scopeFamily || leadComparable?.sourceLabel || "").trim();

    return [language === "en"
        ? `${approvedRealJobComparables.length} reviewed real-job anchor(s) support the current scope${leadSummary ? `: ${leadSummary}` : ""}${leadAmount > 0 ? ` • ${Math.round(leadAmount)} CAD` : ""}.`
        : `${approvedRealJobComparables.length} dossier(s) réel(s) révisé(s) soutiennent la portée actuelle${leadSummary ? `: ${leadSummary}` : ""}${leadAmount > 0 ? ` • ${Math.round(leadAmount)} CAD` : ""}.`];
}

function buildEstimateContractorActualHighlights(estimate = null, language = "fr") {
    const contractorActualSummary = estimate?.estimateDecisionContext?.contractorActualSummary;

    if (!contractorActualSummary || typeof contractorActualSummary !== "object" || Array.isArray(contractorActualSummary)) {
        return [];
    }

    const projectCount = Number(contractorActualSummary?.projectCount || 0) || 0;
    const aboveEstimatedRangeCount = Number(contractorActualSummary?.aboveEstimatedRangeCount || 0) || 0;
    const averageFinalVsContractedDelta = Number(contractorActualSummary?.averageFinalVsContractedDelta || 0) || 0;
    const topReasonLabels = (Array.isArray(contractorActualSummary?.topVarianceReasons) ? contractorActualSummary.topVarianceReasons : [])
        .map((entry) => String(entry?.label || entry?.code || "").trim())
        .filter(Boolean)
        .slice(0, 2);

    if (projectCount <= 0) {
        return [];
    }

    if (aboveEstimatedRangeCount > 0) {
        return [language === "en"
            ? `${projectCount} comparable closed-job actual(s) include ${aboveEstimatedRangeCount} overrun case(s)${averageFinalVsContractedDelta > 0 ? ` with an average +${Math.round(averageFinalVsContractedDelta)} CAD vs contracted amount` : ""}${topReasonLabels.length > 0 ? `, mostly ${topReasonLabels.join(", ")}` : ""}.`
            : `${projectCount} historique(s) chantier comparable(s) incluent ${aboveEstimatedRangeCount} cas au-dessus de la fourchette${averageFinalVsContractedDelta > 0 ? ` avec en moyenne +${Math.round(averageFinalVsContractedDelta)} CAD vs montant contracte` : ""}${topReasonLabels.length > 0 ? `, surtout pour ${topReasonLabels.join(", ")}` : ""}.`];
    }

    return [language === "en"
        ? `${projectCount} comparable closed-job actual(s) stay mostly within range${topReasonLabels.length > 0 ? `; recurring adjustments: ${topReasonLabels.join(", ")}` : ""}.`
        : `${projectCount} historique(s) chantier comparable(s) restent majoritairement dans la fourchette${topReasonLabels.length > 0 ? `; ajustements recurrents: ${topReasonLabels.join(", ")}` : ""}.`];
}

function buildEstimateQuoteSkeleton(estimate = null, language = "fr") {
    const quoteExamples = Array.isArray(estimate?.estimateDecisionContext?.quoteExamples)
        ? estimate.estimateDecisionContext.quoteExamples
        : [];
    const categoryMap = new Map();

    quoteExamples.forEach((example) => {
        const lineItems = Array.isArray(example?.lineItems) ? example.lineItems : [];

        lineItems.forEach((lineItem) => {
            const amount = Number(lineItem?.amount || 0) || 0;
            const categoryKey = normalizeStudioDossierKey(lineItem?.category || lineItem?.label || "");
            const label = String(lineItem?.label || lineItem?.category || "").trim();

            if (!categoryKey || !label || amount <= 0) {
                return;
            }

            const currentEntry = categoryMap.get(categoryKey) || {
                categoryKey,
                label,
                minAmount: amount,
                maxAmount: amount,
                count: 0
            };

            currentEntry.count += 1;
            currentEntry.minAmount = Math.min(currentEntry.minAmount, amount);
            currentEntry.maxAmount = Math.max(currentEntry.maxAmount, amount);

            if (label.length > currentEntry.label.length) {
                currentEntry.label = label;
            }

            categoryMap.set(categoryKey, currentEntry);
        });
    });

    const items = Array.from(categoryMap.values())
        .sort((leftEntry, rightEntry) => rightEntry.maxAmount - leftEntry.maxAmount)
        .slice(0, 5)
        .map((entry) => {
            const lowAmount = Math.round(Number(entry.minAmount || 0) || 0);
            const highAmount = Math.round(Number(entry.maxAmount || 0) || 0);
            const rangeLabel = lowAmount === highAmount
                ? `${highAmount} CAD`
                : `${lowAmount}–${highAmount} CAD`;

            return `${entry.label} • ${language === "en" ? "illustrative allowance" : "repère illustratif"} ${rangeLabel}`;
        });

    if (items.length === 0) {
        return null;
    }

    return {
        title: language === "en" ? "Draft quote skeleton" : "Squelette de soumission",
        items,
        highlightLine: language === "en"
            ? `${items.length} illustrative line items can seed a draft client quote.`
            : `${items.length} postes illustratifs peuvent amorcer un brouillon de soumission client.`
    };
}

function getEstimatePlumbingRelocation(estimate = null) {
    const relocation = estimate?.submissionAnalysis?.plumbingRelocation || estimate?.estimateDecisionContext?.plumbingRelocation;

    return relocation && typeof relocation === "object" && !Array.isArray(relocation)
        ? relocation
        : null;
}

function buildEstimatePlumbingRelocationSummary(estimate = null, language = "fr") {
    const relocation = getEstimatePlumbingRelocation(estimate);

    if (!relocation || String(relocation.status || "").trim().toLowerCase() === "not-applicable") {
        return null;
    }

    const statusValue = language === "en"
        ? String(relocation.labelEn || relocation.label || "").trim()
        : String(relocation.label || relocation.labelEn || "").trim();
    const detail = language === "en"
        ? String(relocation.summaryEn || relocation.summary || relocation.highlightLineEn || "").trim()
        : String(relocation.summary || relocation.summaryEn || relocation.highlightLine || "").trim();
    const highlightLine = language === "en"
        ? String(relocation.highlightLineEn || "").trim() || [statusValue, detail].filter(Boolean).join(": ")
        : String(relocation.highlightLine || "").trim() || [statusValue, detail].filter(Boolean).join(": ");
    const pendingLine = language === "en"
        ? String(relocation.pendingLineEn || relocation.pendingLine || "").trim()
        : String(relocation.pendingLine || relocation.pendingLineEn || "").trim();

    if (!statusValue && !detail && !highlightLine && !pendingLine) {
        return null;
    }

    return {
        status: String(relocation.status || "").trim() || "uncertain",
        confidence: String(relocation.confidence || "").trim() || "low",
        statusValue,
        detail,
        highlightLine,
        pendingLine
    };
}

function getEstimateRiskEntryPriority(entry = {}) {
    const category = String(entry?.category || "").trim().toLowerCase();
    const severity = String(entry?.severity || "").trim().toLowerCase();
    const impactHigh = Number(entry?.impactRange?.high || 0) || 0;

    return {
        categoryPriority: category === "hazard" ? 0 : 1,
        severityPriority: severity === "high" ? 0 : severity === "medium" ? 1 : 2,
        impactPriority: impactHigh
    };
}

function sortEstimateRiskEntries(entries = []) {
    return [...(Array.isArray(entries) ? entries : [])].sort((left, right) => {
        const leftPriority = getEstimateRiskEntryPriority(left);
        const rightPriority = getEstimateRiskEntryPriority(right);

        if (leftPriority.categoryPriority !== rightPriority.categoryPriority) {
            return leftPriority.categoryPriority - rightPriority.categoryPriority;
        }

        if (leftPriority.severityPriority !== rightPriority.severityPriority) {
            return leftPriority.severityPriority - rightPriority.severityPriority;
        }

        return rightPriority.impactPriority - leftPriority.impactPriority;
    });
}

function buildEstimateRiskPendingItems(estimate = null) {
    const { hiddenWorkTriggers, permitAndLogisticsRules, municipalPermitProfiles } = getEstimateRiskContext(estimate);
    const municipalPendingItems = municipalPermitProfiles
        .map((entry) => String(entry?.dossierPending || entry?.actionLabel || entry?.summary || "").trim())
        .filter(Boolean)
        .slice(0, 2);
    const permitPendingItems = sortEstimateRiskEntries(permitAndLogisticsRules)
        .map((entry) => String(entry?.dossierPending || entry?.actionLabel || "").trim())
        .filter(Boolean)
        .slice(0, 1);
    const hiddenWorkPendingItems = sortEstimateRiskEntries(hiddenWorkTriggers)
        .map((entry) => String(entry?.dossierPending || entry?.evidenceNeeded || "").trim())
        .filter(Boolean)
        .slice(0, 2);

    return normalizeTextList([
        ...municipalPendingItems,
        ...permitPendingItems,
        ...hiddenWorkPendingItems
    ]).slice(0, 4);
}

export function createDefaultStudioDossiersByRoom() {
    const result = {};

    SUPPORTED_PROJECT_ROOM_KINDS.forEach((rk) => {
        result[rk] = null;
    });

    return result;
}

function normalizeSavedPrimaryProduct(item = {}) {
    const categoryName = String(item?.categoryName || "").trim();
    const href = String(item?.href || "").trim();

    if (!categoryName || !href) {
        return null;
    }

    return {
        categoryName,
        categoryKey: String(item?.categoryKey || normalizeStudioDossierKey(categoryName)).trim(),
        boardValue: String(item?.boardValue || "").trim(),
        title: String(item?.title || "").trim(),
        supplierName: String(item?.supplierName || "").trim(),
        href,
        priceValue: Number(item?.priceValue || 0) || 0,
        priceLabel: String(item?.priceLabel || "").trim(),
        reasonLabel: String(item?.reasonLabel || "").trim(),
        sourceKind: String(item?.sourceKind || "sample-entry").trim(),
        isSearchSuggestion: Boolean(item?.isSearchSuggestion),
        alignmentTone: String(item?.alignmentTone || "watch").trim(),
        alignmentLabel: String(item?.alignmentLabel || "").trim(),
        alignmentDetail: String(item?.alignmentDetail || "").trim(),
        estimateMaterialLineLabel: String(item?.estimateMaterialLineLabel || "").trim(),
        observedPriceRange: normalizeRange(item?.observedPriceRange),
        suggestedMaterialPriceRange: normalizeRange(item?.suggestedMaterialPriceRange),
        suggestedMaterialPriceContext: String(item?.suggestedMaterialPriceContext || "").trim(),
        alternateCount: Number(item?.alternateCount || 0) || 0,
        alternateReferences: (Array.isArray(item?.alternateReferences) ? item.alternateReferences : [])
            .map((entry) => buildReferenceCandidate(entry, {}, "fr"))
            .filter(Boolean),
        isAlreadyLinked: Boolean(item?.isAlreadyLinked),
        merchantCueCount: Number(item?.merchantCueCount || 0) || 0,
        localSupplierSummary: String(item?.localSupplierSummary || "").trim(),
        detectedSelection: String(item?.detectedSelection || "").trim(),
        generatedSearchQuery: String(item?.generatedSearchQuery || "").trim(),
        visualMatchScore: Number(item?.visualMatchScore || 0) || 0,
        visualMatchLabel: String(item?.visualMatchLabel || "").trim(),
        visualMatchSummary: String(item?.visualMatchSummary || "").trim(),
        visualMatchTone: String(item?.visualMatchTone || "watch").trim() || "watch"
    };
}

export function normalizeStudioRoomDossier(dossier) {
    if (!dossier || typeof dossier !== "object" || Array.isArray(dossier)) {
        return null;
    }

    const roomKind = normalizeRoomKind(dossier.roomKind);
    const summary = dossier.summary && typeof dossier.summary === "object" ? dossier.summary : {};
    const coverage = dossier.coverage && typeof dossier.coverage === "object" ? dossier.coverage : {};
    const evidence = dossier.evidence && typeof dossier.evidence === "object" ? dossier.evidence : {};
    const pricingReference = dossier.pricingReference && typeof dossier.pricingReference === "object"
        ? dossier.pricingReference
        : null;
    const marketContext = dossier.marketContext && typeof dossier.marketContext === "object"
        ? dossier.marketContext
        : null;
    const plumbingLayout = dossier.plumbingLayout && typeof dossier.plumbingLayout === "object"
        ? dossier.plumbingLayout
        : null;
    const draftSubmissionSkeleton = dossier.draftSubmissionSkeleton && typeof dossier.draftSubmissionSkeleton === "object"
        ? dossier.draftSubmissionSkeleton
        : null;

    return {
        roomKind,
        updatedAt: String(dossier.updatedAt || "").trim(),
        summary: {
            score: clampNumber(Number(summary.score || 0) || 0, 0, 100),
            tone: String(summary.tone || "watch").trim() || "watch",
            label: String(summary.label || "").trim(),
            detail: String(summary.detail || "").trim(),
            dossierScore: clampNumber(Number(summary.dossierScore || summary.score || 0) || 0, 0, 100),
            dossierTone: String(summary.dossierTone || summary.tone || "watch").trim() || "watch",
            dossierLabel: String(summary.dossierLabel || summary.label || "").trim(),
            dossierDetail: String(summary.dossierDetail || summary.detail || "").trim(),
            pendingCount: Number(summary.pendingCount || 0) || 0,
            merchantProofLabel: String(summary.merchantProofLabel || "").trim(),
            measurementLabel: String(summary.measurementLabel || "").trim(),
            estimateEvidenceLabel: String(summary.estimateEvidenceLabel || "").trim()
        },
        coverage: {
            boardCount: Number(coverage.boardCount || 0) || 0,
            linkedTrackedCount: Number(coverage.linkedTrackedCount || 0) || 0,
            analyzedTrackedCount: Number(coverage.analyzedTrackedCount || 0) || 0,
            primaryProductCount: Number(coverage.primaryProductCount || 0) || 0,
            pricedProductCount: Number(coverage.pricedProductCount || 0) || 0,
            materialEvidenceCount: Number(coverage.materialEvidenceCount || 0) || 0,
            laborEvidenceCount: Number(coverage.laborEvidenceCount || 0) || 0,
            hasRequiredMeasurements: Boolean(coverage.hasRequiredMeasurements),
            hasDetailedMeasurements: Boolean(coverage.hasDetailedMeasurements),
            hasSourceMedia: Boolean(coverage.hasSourceMedia),
            sourceMediaQualityScore: Number(coverage.sourceMediaQualityScore || 0) || 0,
            sourceMediaQualityLabel: String(coverage.sourceMediaQualityLabel || "").trim(),
            sourceMediaQualitySummary: String(coverage.sourceMediaQualitySummary || "").trim(),
            sourceMediaQualityNextActionLabel: String(coverage.sourceMediaQualityNextActionLabel || "").trim(),
            sourceMediaQualityRecommendedAction: String(coverage.sourceMediaQualityRecommendedAction || "").trim(),
            sourceMediaCoveragePhotoCount: Number(coverage.sourceMediaCoveragePhotoCount || 0) || 0,
            sourceMediaCoverageLabel: String(coverage.sourceMediaCoverageLabel || "").trim(),
            sourceMediaCoverageSummary: String(coverage.sourceMediaCoverageSummary || "").trim(),
            sourceMediaCoverageNextActionLabel: String(coverage.sourceMediaCoverageNextActionLabel || "").trim(),
            sourceMediaCoverageRecommendedAction: String(coverage.sourceMediaCoverageRecommendedAction || "").trim(),
            sourceMediaReviewerRoutingRequired: Boolean(coverage.sourceMediaReviewerRoutingRequired),
            sourceMediaReviewerRoutingSummary: String(coverage.sourceMediaReviewerRoutingSummary || "").trim(),
            hasPlannerSnapshot: Boolean(coverage.hasPlannerSnapshot),
            isMaterialBoardLocked: Boolean(coverage.isMaterialBoardLocked)
        },
        pendingItems: normalizeTextList(dossier.pendingItems),
        highlights: normalizeTextList(dossier.highlights),
        primaryProducts: (Array.isArray(dossier.primaryProducts) ? dossier.primaryProducts : [])
            .map((item) => normalizeSavedPrimaryProduct(item))
            .filter(Boolean),
        evidence: {
            material: (Array.isArray(evidence.material) ? evidence.material : []).map((item) => normalizeEvidenceLine(item)).filter(Boolean),
            labor: (Array.isArray(evidence.labor) ? evidence.labor : []).map((item) => normalizeEvidenceLine(item)).filter(Boolean),
            combined: normalizeTextList(evidence.combined),
            pending: normalizeTextList(evidence.pending)
        },
        ...(plumbingLayout ? {
            plumbingLayout: {
                status: String(plumbingLayout.status || "").trim() || "uncertain",
                confidence: String(plumbingLayout.confidence || "").trim() || "low",
                statusValue: String(plumbingLayout.statusValue || "").trim(),
                detail: String(plumbingLayout.detail || "").trim(),
                highlightLine: String(plumbingLayout.highlightLine || "").trim(),
                pendingLine: String(plumbingLayout.pendingLine || "").trim()
            }
        } : {}),
        pricingReference: pricingReference
            ? {
                statusValue: String(pricingReference.statusValue || "").trim(),
                detail: String(pricingReference.detail || "").trim(),
                tradeRateCount: Number(pricingReference.tradeRateCount || 0) || 0,
                materialBasketCount: Number(pricingReference.materialBasketCount || 0) || 0
            }
            : null,
        marketContext: marketContext
            ? {
                statusValue: String(marketContext.statusValue || "").trim(),
                detail: String(marketContext.detail || "").trim()
            }
            : null,
        draftSubmissionSkeleton: draftSubmissionSkeleton
            ? {
                title: String(draftSubmissionSkeleton.title || "").trim(),
                items: normalizeTextList(draftSubmissionSkeleton.items),
                highlightLine: String(draftSubmissionSkeleton.highlightLine || "").trim()
            }
            : null,
        clientBudget: dossier.clientBudget && typeof dossier.clientBudget === "object"
            ? {
                low: Number(dossier.clientBudget.low || 0) || 0,
                high: Number(dossier.clientBudget.high || 0) || 0,
                target: Number(dossier.clientBudget.target || 0) || 0,
                isPrecise: Boolean(dossier.clientBudget.isPrecise)
            }
            : null
    };
}

export function normalizeStudioDossiersByRoom(state = {}) {
    const defaults = createDefaultStudioDossiersByRoom();
    const result = {};

    SUPPORTED_PROJECT_ROOM_KINDS.forEach((rk) => {
        result[rk] = normalizeStudioRoomDossier(state[rk] || defaults[rk]);
    });

    return result;
}

export function buildStudioRoomDossier({
    roomKind,
    materialBoard = [],
    comparableProducts = [],
    trackedMaterialProducts = [],
    estimate = null,
    clientBudgetScenario = null,
    sourceMedia = null,
    sourceMediaEntries = [],
    plannerSnapshot = null,
    submissionMeasurementReadiness = null,
    isMaterialBoardLocked = false,
    language = "fr"
}) {
    const normalizedRoomKind = normalizeRoomKind(roomKind);
    const boardItems = (Array.isArray(materialBoard) ? materialBoard : [])
        .map((item) => normalizeBoardItem(item))
        .filter(Boolean);
    const trackedEntries = (Array.isArray(trackedMaterialProducts) ? trackedMaterialProducts : [])
        .map((entry) => normalizeTrackedEntry(entry))
        .filter(Boolean);
    const trackedEntriesByCategory = new Map();

    trackedEntries.forEach((entry) => {
        if (!entry?.key || trackedEntriesByCategory.has(entry.key)) {
            return;
        }

        trackedEntriesByCategory.set(entry.key, entry);
    });

    const comparableProductsByCategory = new Map();
    // Aliases collapse common singular/plural and label variants between the
    // analyzed material board (e.g. "Dosserets", "Tuiles de sol") and the
    // comparable product linkedMaterialCategory (e.g. "Dosseret", "Plancher")
    // so every board item can find its matching comparable group.
    const COMPARABLE_CATEGORY_ALIAS_KEYS = [
        ["dosseret", "dosserets", "tuiles-murales", "murs"],
        ["plancher", "tuiles-de-sol", "tuiles-plancher"],
        ["evier", "eviers"],
        ["armoires", "armoire"],
        ["comptoirs", "comptoir"],
        ["poignees", "poignee"],
        ["toilettes", "toilette"],
        ["cuisiniere-plaque", "plaque-chauffante", "cuisiniere", "plaque"],
        ["meuble-lavabo", "type-de-vanite", "type-de-base"],
        ["comptoir-lavabo", "type-de-comptoir"],
        ["lavabo", "type-de-lavabo", "materiau-lavabo"]
    ];
    const aliasGroupByKey = new Map();

    COMPARABLE_CATEGORY_ALIAS_KEYS.forEach((aliasGroup) => {
        aliasGroup.forEach((aliasKey) => {
            aliasGroupByKey.set(aliasKey, aliasGroup);
        });
    });

    const registerProductForKey = (categoryKey, product) => {
        if (!categoryKey) return;
        const currentGroup = comparableProductsByCategory.get(categoryKey) || [];

        if (!currentGroup.includes(product)) {
            currentGroup.push(product);
        }

        comparableProductsByCategory.set(categoryKey, currentGroup);
    };

    (Array.isArray(comparableProducts) ? comparableProducts : []).forEach((product) => {
        const categoryKey = normalizeStudioDossierKey(product?.linkedMaterialCategory || "");

        if (!categoryKey) {
            return;
        }

        registerProductForKey(categoryKey, product);

        const aliasGroup = aliasGroupByKey.get(categoryKey);

        if (aliasGroup) {
            aliasGroup.forEach((aliasKey) => registerProductForKey(aliasKey, product));
        }
    });

    const resolveProductsForBoardItem = (boardItem) => {
        const direct = comparableProductsByCategory.get(boardItem.key);

        if (direct && direct.length > 0) {
            return direct;
        }

        const aliasGroup = aliasGroupByKey.get(boardItem.key);

        if (!aliasGroup) {
            return [];
        }

        for (const aliasKey of aliasGroup) {
            const grouped = comparableProductsByCategory.get(aliasKey);

            if (grouped && grouped.length > 0) {
                return grouped;
            }
        }

        return [];
    };

    const primaryProducts = boardItems
        .map((boardItem) => buildPrimaryProductRecommendation({
            boardItem,
            products: resolveProductsForBoardItem(boardItem),
            trackedEntry: trackedEntriesByCategory.get(boardItem.key) || null,
            language
        }))
        .filter(Boolean);
    const materialEvidence = (Array.isArray(estimate?.materialEvidenceLines) ? estimate.materialEvidenceLines : [])
        .map((item) => normalizeEvidenceLine(item))
        .filter(Boolean);
    const laborEvidence = (Array.isArray(estimate?.laborEvidenceLines) ? estimate.laborEvidenceLines : [])
        .map((item) => normalizeEvidenceLine(item))
        .filter(Boolean);
    const estimateEvidenceCount = materialEvidence.length + laborEvidence.length;
    const quebecPlaybookHighlights = buildQuebecPlaybookHighlights(estimate);
    const quebecCodePendingItems = buildQuebecCodePendingItems(estimate);
    const estimateRiskPendingItems = buildEstimateRiskPendingItems(estimate);
    const estimatePricingFreshness = getEstimatePricingFreshness(estimate);
    const estimatePricingReferences = buildEstimatePricingReferenceSummary(estimate, language);
    const estimateMarketContext = buildEstimateMarketContextSummary(estimate, language);
    const estimatePlumbingRelocation = buildEstimatePlumbingRelocationSummary(estimate, language);
    const estimateReserveGuidance = getEstimateReserveGuidance(estimate);
    const estimateExecutionGuidance = getEstimateExecutionGuidance(estimate);
    const estimateApprovedRealJobHighlights = buildEstimateApprovedRealJobHighlights(estimate, language);
    const estimateContractorActualHighlights = buildEstimateContractorActualHighlights(estimate, language);
    const estimateQuoteExampleHighlights = buildEstimateQuoteExampleHighlights(estimate, language);
    const estimateQuoteSkeleton = buildEstimateQuoteSkeleton(estimate, language);
    const hasRequiredMeasurements = Boolean(submissionMeasurementReadiness?.hasRequiredMeasurements);
    const hasDetailedMeasurements = Boolean(submissionMeasurementReadiness?.hasDetailedMeasurements);
    const hasSourceMedia = hasStudioSourceMediaSignal(sourceMedia, sourceMediaEntries);
    const sourceMediaQualityAssessment = getStudioSourceMediaQualityAssessment(sourceMedia);
    const sourceMediaCoverageAssessment = getStudioSourceMediaCoverageAssessment({
        sourceMedia,
        sourceMediaEntries,
        roomKind: normalizedRoomKind,
        language
    });
    const sourceMediaQualityPendingLine = buildSourceMediaQualityPendingLine(sourceMediaQualityAssessment, language);
    const sourceMediaQualityHighlightLine = buildSourceMediaQualityHighlightLine(sourceMediaQualityAssessment, language);
    const sourceMediaCoveragePendingLine = buildSourceMediaCoveragePendingLine(sourceMediaCoverageAssessment, language);
    const sourceMediaCoverageHighlightLine = buildSourceMediaCoverageHighlightLine(sourceMediaCoverageAssessment, language);
    const sourceMediaReviewerRoutingLine = buildSourceMediaReviewerRoutingLine({
        qualityAssessment: sourceMediaQualityAssessment,
        coverageAssessment: sourceMediaCoverageAssessment,
        language
    });
    const hasPlannerSnapshot = hasPlannerSnapshotSignal(plannerSnapshot);
    const linkedTrackedCount = boardItems.filter((item) => trackedEntriesByCategory.has(item.key)).length;
    const analyzedTrackedCount = boardItems.filter((item) => trackedEntriesByCategory.get(item.key)?.status === "analyzed").length;
    const pricedProductCount = primaryProducts.filter((item) => item.priceValue > 0 || item.observedPriceRange || item.suggestedMaterialPriceRange).length;
    const pendingItems = buildPendingItems({
        boardItems,
        trackedEntriesByCategory,
        primaryProducts,
        estimateEvidenceCount,
        hasRequiredMeasurements,
        isMaterialBoardLocked,
        sourceMediaQualityPendingLine,
        sourceMediaCoveragePendingLine,
        sourceMediaReviewerRoutingLine,
        externalPendingItems: [estimatePlumbingRelocation?.pendingLine, estimatePricingFreshness.pendingLine, estimateExecutionGuidance.pendingLine, estimateReserveGuidance.pendingLine, ...estimateRiskPendingItems, ...quebecCodePendingItems],
        language
    });
    const baseConfidenceSignalScore = resolveBaseConfidenceSignalScore(estimate);
    const hasEstimateConfidenceSignal = baseConfidenceSignalScore > 0;
    const baseConfidenceScore = resolveBaseConfidenceScore(estimate);
    const merchantCoverageRatio = boardItems.length > 0 ? analyzedTrackedCount / boardItems.length : (trackedEntries.length > 0 ? 1 : 0);
    const recommendationCoverageRatio = boardItems.length > 0 ? primaryProducts.length / boardItems.length : (primaryProducts.length > 0 ? 1 : 0);
    const pricedCoverageRatio = boardItems.length > 0 ? pricedProductCount / boardItems.length : (pricedProductCount > 0 ? 1 : 0);
    const lowConfidenceBoardCount = boardItems.filter((item) => item.confidence === "low").length;
    const pricingFreshnessStatus = String(estimate?.estimateDecisionContext?.pricingFreshness?.overallStatus || "").trim().toLowerCase();
    const priceAnchorCount = [
        estimatePricingReferences.card,
        estimateMarketContext.card,
        estimateApprovedRealJobHighlights.length > 0,
        estimateContractorActualHighlights.length > 0,
        estimateQuoteExampleHighlights.length > 0
    ].filter(Boolean).length;
    const plumbingStatus = String(estimatePlumbingRelocation?.status || "").trim().toLowerCase();
    const score = buildPriceCoherenceScore({
        hasEstimateConfidenceSignal,
        baseConfidenceScore: hasEstimateConfidenceSignal ? baseConfidenceSignalScore : baseConfidenceScore,
        hasRequiredMeasurements,
        hasDetailedMeasurements,
        pricedCoverageRatio,
        anchorCount: priceAnchorCount,
        estimateEvidenceCount,
        boardCount: boardItems.length,
        pricingFreshnessStatus,
        plumbingStatus,
        lowConfidenceBoardCount,
        hasSourceMedia,
        sourceMediaQualityRecommendedAction: sourceMediaQualityAssessment?.recommendedAction || "",
        sourceMediaCoverageRecommendedAction: sourceMediaCoverageAssessment?.recommendedAction || "",
        hasPlannerSnapshot
    });
    const dossierScore = buildDossierStrengthScore({
        merchantCoverageRatio,
        recommendationCoverageRatio,
        hasRequiredMeasurements,
        hasDetailedMeasurements,
        hasSourceMedia,
        sourceMediaQualityRecommendedAction: sourceMediaQualityAssessment?.recommendedAction || "",
        sourceMediaCoverageRecommendedAction: sourceMediaCoverageAssessment?.recommendedAction || "",
        hasPlannerSnapshot,
        isMaterialBoardLocked,
        estimateEvidenceCount,
        lowConfidenceBoardCount,
        pendingItemCount: pendingItems.length
    });
    const descriptor = buildPriceCoherenceDescriptor(score, language);
    const dossierDescriptor = buildDossierStrengthDescriptor(dossierScore, language);
    const merchantProofLabel = boardItems.length > 0
        ? `${analyzedTrackedCount}/${boardItems.length}`
        : (trackedEntries.length > 0 ? String(trackedEntries.length) : "0");
    const measurementLabel = hasRequiredMeasurements
        ? (hasDetailedMeasurements
            ? (language === "en" ? "Detailed envelope" : "Enveloppe détaillée")
            : (language === "en" ? "Envelope captured" : "Enveloppe captée"))
        : (language === "en" ? "Missing" : "Manquantes");
    const estimateEvidenceLabel = `${estimateEvidenceCount}`;
    const detail = buildOverallConfidenceSummary({
        score,
        boardCount: boardItems.length,
        analyzedTrackedCount,
        primaryProductCount: primaryProducts.length,
        estimateEvidenceCount,
        hasRequiredMeasurements,
        hasSourceMedia,
        sourceMediaQualityRecommendedAction: sourceMediaQualityAssessment?.recommendedAction || "",
        sourceMediaCoverageRecommendedAction: sourceMediaCoverageAssessment?.recommendedAction || "",
        sourceMediaCoverageNextActionLabel: sourceMediaCoverageAssessment?.nextActionLabel || "",
        hasPlannerSnapshot,
        isMaterialBoardLocked,
        pendingItems,
        language
    });
    const updatedAt = resolveStudioDossierUpdatedAt({
        estimate,
        trackedEntries
    });
    const highlights = normalizeTextList([
        hasSourceMedia
            ? (language === "en" ? "Source room media is attached for visual grounding." : "Le média source de la pièce est joint pour l'ancrage visuel.")
            : "",
        sourceMediaQualityHighlightLine,
        sourceMediaCoverageHighlightLine,
        estimatePlumbingRelocation?.highlightLine,
        estimatePricingFreshness.highlightLine,
        estimatePricingReferences.highlightLine,
        estimateMarketContext.highlightLine,
        ...estimateMarketContext.supportingHighlights,
        hasPlannerSnapshot
            ? (language === "en" ? "Planner snapshot captures the current shell and openings." : "Le snapshot planner capte l'enveloppe actuelle et les ouvertures.")
            : "",
        estimateExecutionGuidance.highlightLine,
        ...estimateExecutionGuidance.profileLines,
        ...estimateExecutionGuidance.phaseLines,
        estimateReserveGuidance.highlightLine,
        ...estimateApprovedRealJobHighlights,
        ...estimateContractorActualHighlights,
        ...estimateQuoteExampleHighlights,
        estimateQuoteSkeleton?.highlightLine || "",
        ...quebecPlaybookHighlights,
        isMaterialBoardLocked && boardItems.length > 0
            ? (language === "en" ? "Material board locked from the active estimate flow." : "Planche matériaux verrouillée depuis le flux d'estimation actif.")
            : "",
        hasRequiredMeasurements
            ? (hasDetailedMeasurements
                ? (language === "en" ? "Detailed room measurements are in place." : "Les mesures détaillées de la pièce sont en place.")
                : (language === "en" ? "Room envelope is captured for pricing." : "L'enveloppe pièce est captée pour le chiffrage."))
            : "",
        analyzedTrackedCount > 0
            ? (language === "en"
                ? `${analyzedTrackedCount} board categories already have analyzed merchant proof.`
                : `${analyzedTrackedCount} catégories de planche ont déjà une preuve marchande analysée.`)
            : "",
        primaryProducts.length > 0
            ? (language === "en"
                ? `${primaryProducts.length} material cards already surface a primary recommended product.`
                : `${primaryProducts.length} cartes matériaux affichent déjà un produit principal recommandé.`)
            : "",
        estimateEvidenceCount > 0
            ? (language === "en"
            ? `${estimateEvidenceCount} estimate evidence lines are packaged for review.`
            : `${estimateEvidenceCount} lignes de preuve d'estimation sont prêtes à relire.`)
            : ""
    ]).slice(0, 5);

    if (
        boardItems.length === 0
        && trackedEntries.length === 0
        && primaryProducts.length === 0
        && materialEvidence.length === 0
        && laborEvidence.length === 0
        && !estimate
    ) {
        return null;
    }

    return {
        roomKind: normalizedRoomKind,
        updatedAt,
        summary: {
            score,
            tone: descriptor.tone,
            label: descriptor.label,
            detail,
            dossierScore,
            dossierTone: dossierDescriptor.tone,
            dossierLabel: dossierDescriptor.label,
            dossierDetail: detail,
            pendingCount: pendingItems.length,
            merchantProofLabel,
            measurementLabel,
            estimateEvidenceLabel
        },
        coverage: {
            boardCount: boardItems.length,
            linkedTrackedCount,
            analyzedTrackedCount,
            primaryProductCount: primaryProducts.length,
            pricedProductCount,
            materialEvidenceCount: materialEvidence.length,
            laborEvidenceCount: laborEvidence.length,
            hasRequiredMeasurements,
            hasDetailedMeasurements,
            hasSourceMedia,
            sourceMediaQualityScore: Number(sourceMediaQualityAssessment?.score || 0) || 0,
            sourceMediaQualityLabel: String(sourceMediaQualityAssessment?.label || "").trim(),
            sourceMediaQualitySummary: String(sourceMediaQualityAssessment?.summary || "").trim(),
            sourceMediaQualityNextActionLabel: String(sourceMediaQualityAssessment?.nextActionLabel || "").trim(),
            sourceMediaQualityRecommendedAction: String(sourceMediaQualityAssessment?.recommendedAction || "").trim(),
            sourceMediaCoveragePhotoCount: Number(sourceMediaCoverageAssessment?.photoCount || 0) || 0,
            sourceMediaCoverageLabel: String(sourceMediaCoverageAssessment?.label || "").trim(),
            sourceMediaCoverageSummary: String(sourceMediaCoverageAssessment?.summary || "").trim(),
            sourceMediaCoverageNextActionLabel: String(sourceMediaCoverageAssessment?.nextActionLabel || "").trim(),
            sourceMediaCoverageRecommendedAction: String(sourceMediaCoverageAssessment?.recommendedAction || "").trim(),
            sourceMediaReviewerRoutingRequired: Boolean(sourceMediaReviewerRoutingLine),
            sourceMediaReviewerRoutingSummary: String(sourceMediaReviewerRoutingLine || "").trim(),
            hasPlannerSnapshot,
            isMaterialBoardLocked: Boolean(isMaterialBoardLocked)
        },
        pendingItems,
        highlights,
        ...(estimatePlumbingRelocation ? { plumbingLayout: estimatePlumbingRelocation } : {}),
        primaryProducts,
        evidence: {
            material: materialEvidence.slice(0, 6),
            labor: laborEvidence.slice(0, 4),
            combined: normalizeTextList([
                ...materialEvidence.slice(0, 4).map((item) => item.value),
                ...laborEvidence.slice(0, 3).map((item) => item.value)
            ]),
            pending: pendingItems
        },
        pricingReference: estimatePricingReferences.card
            ? {
                statusValue: String(estimatePricingReferences.card.statusValue || "").trim(),
                detail: String(estimatePricingReferences.card.detail || "").trim(),
                tradeRateCount: Number(estimatePricingReferences.card.tradeRateCount || 0) || 0,
                materialBasketCount: Number(estimatePricingReferences.card.materialBasketCount || 0) || 0
            }
            : null,
        marketContext: estimateMarketContext.card
            ? {
                statusValue: String(estimateMarketContext.card.statusValue || "").trim(),
                detail: String(estimateMarketContext.card.detail || "").trim()
            }
            : null,
        draftSubmissionSkeleton: estimateQuoteSkeleton,
        clientBudget: clientBudgetScenario && typeof clientBudgetScenario === "object"
            ? {
                low: Number(clientBudgetScenario.low || 0) || 0,
                high: Number(clientBudgetScenario.high || clientBudgetScenario.mid || clientBudgetScenario.target || 0) || 0,
                target: Number(clientBudgetScenario.target || clientBudgetScenario.mid || 0) || 0,
                isPrecise: Boolean(clientBudgetScenario.isPrecise)
            }
            : null
    };
}