function normalizePreviewText(value = "") {
    return String(value || "").trim();
}

const DIRECT_RENDERABLE_MERCHANT_IMAGE_HOSTS = [
    /(^|\.)images\.homedepot\.ca$/i,
    /(^|\.)images\.squarespace-cdn\.com$/i,
    /(^|\.)static\.wixstatic\.com$/i,
    /(^|\.)images\.wilsonart\.com$/i,
    /(^|\.)ikea\.com$/i,
    /(^|\.)baindepot\.com$/i,
    /(^|\.)cdn\.rona\.ca$/i,
    /(^|\.)res\.cloudinary\.com$/i,
    /(^|\.)canac\.ca$/i
];

function isSuspiciousPreviewImageCandidate(value = "") {
    const normalizedValue = normalizePreviewText(value).toLowerCase();

    if (!normalizedValue) {
        return true;
    }

    return /(facebook\.com\/tr|doubleclick|google-analytics|googletagmanager|analytics|tracking|beacon|collect|pixel\.gif|spacer\.gif|blank\.gif|loader|favicon|avatar|icon)/i.test(normalizedValue);
}

function isLikelyPreviewImageCandidate(value = "") {
    const normalizedValue = normalizePreviewText(value).toLowerCase();

    if (!normalizedValue || isSuspiciousPreviewImageCandidate(normalizedValue)) {
        return false;
    }

    if (/^data:image\//i.test(normalizedValue) || /^blob:/i.test(normalizedValue)) {
        return true;
    }

    if (/\.(avif|bmp|gif|jpe?g|png|svg|webp)(?:[?#].*)?$/i.test(normalizedValue)) {
        return true;
    }

    try {
        const parsedUrl = new URL(normalizedValue);
        const pathname = parsedUrl.pathname.toLowerCase();
        const hostname = parsedUrl.hostname.toLowerCase();
        const search = parsedUrl.search.toLowerCase();
        const looksLikeProductPage = /\/(?:product|products|item)\//i.test(pathname) || /\/(?:product|products|item)$/i.test(pathname);
        const hasImageQuery = /(?:\?|&)(?:image|img|media|photo|picture|asset|src)=/i.test(search);
        const isLikelyImageHost = /(^|\.)(?:images?|img|cdn|media)\./i.test(hostname);
        const hasAssetPathMarker = /\/(?:images?|media|uploads|catalog|gallery|photos?)\//i.test(pathname);

        if (hasImageQuery) {
            return true;
        }

        if (looksLikeProductPage) {
            return false;
        }

        return isLikelyImageHost || hasAssetPathMarker;
    } catch {
        return /(image|images|media|catalog|gallery|photo|photos|uploads|cdn)/i.test(normalizedValue)
            && !/\/(?:product|products|item)(?:\/|$)/i.test(normalizedValue);
    }
}

function buildKnownMerchantPreviewImageCandidate(productUrl = "") {
    const normalizedProductUrl = normalizePreviewText(productUrl);

    if (!normalizedProductUrl) {
        return "";
    }

    try {
        const parsedUrl = new URL(normalizedProductUrl);
        const hostname = parsedUrl.hostname.toLowerCase();
        const pathname = parsedUrl.pathname.replace(/\/+$/, "") || "/";

        if (isLikelyPreviewImageCandidate(parsedUrl.toString())) {
            return parsedUrl.toString();
        }

        if (/(^|\.)graniteausommet\.com$/i.test(hostname)) {
            if (/\/comptoir-quartz-silestone-montreal-laval$/i.test(pathname)) {
                return "https://images.squarespace-cdn.com/content/v1/5122c07fe4b0cbd2cf2c4d20/1705437610564-O1I4SDI8NQ9D8PXTGY5O/Quartz_Silestone_Montreal_Eclectic_Pearl.jpeg?format=1000w";
            }

            if (/\/comptoir-cuisine-granite-quartz-montreal-laval$/i.test(pathname)) {
                return "https://images.squarespace-cdn.com/content/v1/5122c07fe4b0cbd2cf2c4d20/23e8b05d-efb7-42cb-a6ea-47ced6921c1b/comptoir-granite-orinocco.jpg?format=1000w";
            }
        }

        if (/(^|\.)granitemirage\.com$/i.test(hostname) && /\/galerie$/i.test(pathname)) {
            return "https://static.wixstatic.com/media/7c6a9b_7baa55c38fec444dbc457bc78f8716ba.png/v1/fit/w_2500,h_1330,al_c/7c6a9b_7baa55c38fec444dbc457bc78f8716ba.png";
        }

        if (/(^|\.)wilsonart\.com$/i.test(hostname) && (/\/quartz$/i.test(pathname) || /\/laminate-surfaces$/i.test(pathname))) {
            return "https://images.wilsonart.com/media/wysiwyg/pageUpdate-images/WA-In-Stock-Hero.jpg";
        }

        if (/(^|\.)homedepot\.ca$/i.test(hostname)) {
            const productId = parsedUrl.pathname.match(/\/(\d{8,10})(?:[/?#]|$)/)?.[1]
                || parsedUrl.searchParams.get("productId")
                || parsedUrl.searchParams.get("sku")
                || "";

            if (productId) {
                return `https://images.homedepot.ca/productimages/p_${productId}.jpg`;
            }
        }
    } catch {
        return "";
    }

    return "";
}

function normalizePreviewImageCandidates(preview, fallbackProductUrl = "") {
    const uniqueCandidates = Array.from(new Set([
        preview?.imageSource,
        preview?.imageUrl,
        preview?.thumbnailUrl,
        preview?.thumbnail,
        preview?.sourceImage,
        preview?.heroImage,
        ...(Array.isArray(preview?.imageCandidates) ? preview.imageCandidates : []),
        ...(Array.isArray(preview?.sourceImageCandidates) ? preview.sourceImageCandidates : []),
        buildKnownMerchantPreviewImageCandidate(preview?.sourceUrl || preview?.productUrl || fallbackProductUrl)
    ]
        .map((candidate) => normalizePreviewText(candidate))
        .filter(Boolean)));
    const prioritizedCandidates = uniqueCandidates.filter((candidate) => isLikelyPreviewImageCandidate(candidate));

    if (prioritizedCandidates.length > 0) {
        return prioritizedCandidates;
    }

    return uniqueCandidates.filter((candidate) => !isSuspiciousPreviewImageCandidate(candidate));
}

export function normalizeMerchantProductPreview(preview) {
    if (!preview || typeof preview !== "object" || Array.isArray(preview)) {
        return null;
    }

    const imageCandidates = normalizePreviewImageCandidates(preview, preview?.sourceUrl || preview?.productUrl || "");

    return {
        sourceUrl: normalizePreviewText(preview.sourceUrl),
        productTitle: normalizePreviewText(preview.productTitle),
        merchantName: normalizePreviewText(preview.merchantName),
        description: normalizePreviewText(preview.description),
        imageSource: imageCandidates[0] || "",
        imageCandidates,
        price: normalizePreviewText(preview.price),
        priceCurrency: normalizePreviewText(preview.priceCurrency).toUpperCase(),
        packagePrice: Number(preview.packagePrice || 0) || 0,
        coverageSqFtPerUnit: Number(preview.coverageSqFtPerUnit || 0) || 0,
        derivedPricePerSqFt: Number(preview.derivedPricePerSqFt || 0) || 0,
        pricingUnit: normalizePreviewText(preview.pricingUnit),
        pricingSourceText: normalizePreviewText(preview.pricingSourceText),
        availability: normalizePreviewText(preview.availability)
    };
}

export function buildMerchantProductPreviewRequestUrl(apiBaseUrl = "", productUrl = "") {
    const normalizedApiBaseUrl = normalizePreviewText(apiBaseUrl).replace(/\/$/, "");
    const normalizedProductUrl = normalizePreviewText(productUrl);

    if (!normalizedApiBaseUrl || !normalizedProductUrl) {
        return "";
    }

    return `${normalizedApiBaseUrl}/api/ai/product-reference-preview?url=${encodeURIComponent(normalizedProductUrl)}`;
}

export function resolveMerchantProductPreviewImage(preview = null) {
    if (!preview || typeof preview !== "object") {
        return "";
    }

    return normalizePreviewImageCandidates(preview, preview?.sourceUrl || preview?.productUrl || "")[0] || "";
}

export function buildMerchantProductPreviewImageUrl(preview = null, apiBaseUrl = "", fallbackProductUrl = "") {
    const imageUrl = preview && typeof preview === "object"
        ? (normalizePreviewImageCandidates(preview, fallbackProductUrl)[0] || "")
        : buildKnownMerchantPreviewImageCandidate(fallbackProductUrl);

    if (!imageUrl) {
        return "";
    }

    if (/^data:image\//i.test(imageUrl) || /^blob:/i.test(imageUrl)) {
        return imageUrl;
    }

    if (/^https?:\/\//i.test(imageUrl) && normalizePreviewText(apiBaseUrl)) {
        try {
            const hostname = new URL(imageUrl).hostname.toLowerCase();

            if (DIRECT_RENDERABLE_MERCHANT_IMAGE_HOSTS.some((pattern) => pattern.test(hostname))) {
                return imageUrl;
            }
        } catch {
            return imageUrl;
        }

        return `${normalizePreviewText(apiBaseUrl).replace(/\/$/, "")}/api/ai/product-image-proxy?url=${encodeURIComponent(imageUrl)}`;
    }

    return imageUrl;
}