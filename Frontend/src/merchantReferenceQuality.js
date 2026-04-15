const SEARCH_PARAM_HINTS = ["q", "query", "search", "keyword", "keywords"];
const DETAIL_SEGMENT_HINTS = new Set(["product", "products", "produit", "produits", "item", "items", "p", "dp", "sku"]);
const LISTING_SEGMENT_HINTS = new Set([
    "search",
    "recherche",
    "category",
    "categories",
    "categorie",
    "cat",
    "catalog",
    "catalogue",
    "collection",
    "collections",
    "gallery",
    "galerie",
    "design360",
    "design-360",
    "library",
    "bibliotheque",
    "quartz",
    "countertops",
    "plans-de-travail",
    "surfaces",
    "laminate-surfaces"
]);
const GENERIC_TITLE_HINTS = [
    "search",
    "recherche",
    "collection",
    "collections",
    "category",
    "categorie",
    "catalog",
    "catalogue",
    "gallery",
    "galerie",
    "selection",
    "bibliotheque",
    "merchant lane",
    "voie marchande",
    "plans de travail",
    "kitchen countertops"
];

function normalizeMerchantReferenceText(value = "") {
    return String(value || "")
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, " ")
        .trim();
}

function normalizeMerchantReferencePathSegment(value = "") {
    try {
        return decodeURIComponent(String(value || ""));
    } catch {
        return String(value || "");
    }
}

function parseMerchantReferenceUrl(href = "") {
    const safeHref = String(href || "").trim();

    if (!safeHref) {
        return null;
    }

    try {
        return new URL(safeHref);
    } catch {
        return null;
    }
}

function resolveReferenceSourceKind(reference = {}) {
    const rawSourceKind = String(reference?.sourceKind || "").trim();

    if (rawSourceKind) {
        return rawSourceKind;
    }

    if (reference?.supplierId) {
        return "supplier-link";
    }

    return "sample-entry";
}

export function scoreMerchantReferenceProductConfidence(reference = {}, product = {}) {
    const href = String(reference?.href || "").trim();

    if (!href) {
        return -10;
    }

    const sourceKind = resolveReferenceSourceKind(reference);
    const title = String(reference?.title || reference?.supplierName || product?.title || "").trim();
    const note = String(reference?.note || reference?.reasonLabel || "").trim();
    const priceValue = Number(reference?.priceValue || reference?.price || 0) || 0;
    const parsedUrl = parseMerchantReferenceUrl(href);
    let score = 0;

    if (sourceKind === "tracked-product") {
        score += 12;
    } else if (sourceKind === "sample-entry" || sourceKind === "catalog-product") {
        score += 5;
    }

    if (priceValue > 0) {
        score += 3;
    }

    if (reference?.productReference && typeof reference.productReference === "object") {
        score += 4;
    }

    if (title) {
        score += 1;
    }

    if (parsedUrl) {
        const pathSegments = parsedUrl.pathname
            .split("/")
            .map((segment) => normalizeMerchantReferencePathSegment(segment)
                .toLowerCase()
                .replace(/[^a-z0-9-]+/g, "-"))
            .filter(Boolean);
        const lastSegment = pathSegments[pathSegments.length - 1] || "";
        const hasSearchParams = SEARCH_PARAM_HINTS.some((param) => parsedUrl.searchParams.has(param));
        const hasDetailSegment = pathSegments.some((segment, index) => DETAIL_SEGMENT_HINTS.has(segment) && index < pathSegments.length - 1);
        const hasSkuParam = parsedUrl.searchParams.has("productId") || parsedUrl.searchParams.has("sku");
        const hasNumericSkuInPath = /(?:^|\/)(?:[a-z0-9-]*-)?\d{7,}(?:[/?#.-]|$)/i.test(parsedUrl.pathname);
        const hasLongSlug = lastSegment.length >= 16 && lastSegment.includes("-") && !LISTING_SEGMENT_HINTS.has(lastSegment);
        const listingHits = pathSegments.reduce((count, segment) => count + (LISTING_SEGMENT_HINTS.has(segment) ? 1 : 0), 0);

        if (hasDetailSegment) {
            score += 5;
        }

        if (hasSkuParam || hasNumericSkuInPath) {
            score += 4;
        }

        if (hasLongSlug) {
            score += 2;
        }

        if (hasSearchParams) {
            score -= 8;
        }

        if (listingHits > 0) {
            score -= listingHits * 4;
        }

        if (pathSegments.length <= 1 && !hasLongSlug && !hasNumericSkuInPath && !hasDetailSegment) {
            score -= 2;
        }

        if (!pathSegments.length) {
            score -= 3;
        }
    }

    const normalizedText = normalizeMerchantReferenceText([title, note].filter(Boolean).join(" • "));

    if (normalizedText && GENERIC_TITLE_HINTS.some((hint) => normalizedText.includes(hint))) {
        score -= 4;
    }

    return score;
}

export function isMerchantReferenceProductLike(reference = {}, product = {}) {
    return scoreMerchantReferenceProductConfidence(reference, product) >= 4;
}

export function filterProductLikeMerchantReferences(references = [], product = {}) {
    return (Array.isArray(references) ? references : [])
        .map((reference, index) => ({
            index,
            reference,
            score: scoreMerchantReferenceProductConfidence(reference, product),
            priceValue: Number(reference?.priceValue || reference?.price || 0) || 0
        }))
        .filter((entry) => entry.score >= 4)
        .sort((left, right) => {
            if (right.score !== left.score) {
                return right.score - left.score;
            }

            if (right.priceValue !== left.priceValue) {
                return right.priceValue - left.priceValue;
            }

            return left.index - right.index;
        })
        .map((entry) => entry.reference);
}