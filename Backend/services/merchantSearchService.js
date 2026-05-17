"use strict";

const axios = require("axios");

// ── Security: SSRF protection — only request from known merchant domains ──────
const ALLOWED_MERCHANT_HOSTNAMES = new Set([
    "www.homedepot.ca",
    "www.rona.ca",
    "www.canac.ca",
    "www.patrickmorin.com",
    "www.baindepot.com",
    "www.ikea.com",
    "sik.search.blue.cdtapps.com",
    "ciot.com",
    "www.centura.ca",
    "www.vagueetvogue.com"
]);

// ── Merchant config registry ───────────────────────────────────────────────────
const MERCHANT_CONFIGS = {
    homeDepot: {
        name: "Home Depot Canada",
        domain: "www.homedepot.ca",
        searchUrl: (q) => `https://www.homedepot.ca/search?q=${encodeURIComponent(q)}`,
        strategy: "next-data",
        referer: "https://www.homedepot.ca/"
    },
    rona: {
        name: "RONA",
        domain: "www.rona.ca",
        searchUrl: (q) => `https://www.rona.ca/search?searchTerm=${encodeURIComponent(q)}`,
        strategy: "next-data",
        referer: "https://www.rona.ca/"
    },
    canac: {
        name: "Canac",
        domain: "www.canac.ca",
        searchUrl: (q) => `https://www.canac.ca/search?q=${encodeURIComponent(q)}`,
        strategy: "html-magento",
        referer: "https://www.canac.ca/"
    },
    patrickMorin: {
        name: "Patrick Morin",
        domain: "www.patrickmorin.com",
        searchUrl: (q) => `https://www.patrickmorin.com/recherche?q=${encodeURIComponent(q)}`,
        strategy: "html-magento",
        referer: "https://www.patrickmorin.com/"
    },
    bainDepot: {
        name: "Bain Dépôt",
        domain: "www.baindepot.com",
        searchUrl: (q) => `https://www.baindepot.com/catalogsearch/result/?q=${encodeURIComponent(q)}`,
        strategy: "html-magento",
        referer: "https://www.baindepot.com/"
    },
    ikea: {
        name: "IKEA Canada",
        domain: "www.ikea.com",
        searchUrl: (q) => `https://www.ikea.com/ca/fr/search/products/?q=${encodeURIComponent(q)}`,
        strategy: "json-api-ikea",
        referer: "https://www.ikea.com/ca/fr/"
    },
    ciot: {
        name: "CIOT",
        domain: "ciot.com",
        searchUrl: (q) => `https://ciot.com/vaughan_fr/catalogsearch/result/index/?q=${encodeURIComponent(q)}`,
        strategy: "html-magento",
        referer: "https://ciot.com/"
    },
    centura: {
        name: "Centura",
        domain: "www.centura.ca",
        searchUrl: (q) => `https://www.centura.ca/fr/recherche/?q=${encodeURIComponent(q)}`,
        strategy: "html-generic",
        referer: "https://www.centura.ca/"
    },
    vagueVogue: {
        name: "Vague & Vogue",
        domain: "www.vagueetvogue.com",
        searchUrl: (q) => `https://www.vagueetvogue.com/?s=${encodeURIComponent(q)}`,
        strategy: "html-woocommerce",
        referer: "https://www.vagueetvogue.com/"
    }
};

const BROWSER_HEADERS = {
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36",
    "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8",
    "Accept-Language": "fr-CA,fr;q=0.9,en;q=0.8",
    "Accept-Encoding": "gzip, deflate, br",
    "Cache-Control": "no-cache",
    "Sec-Fetch-Dest": "document",
    "Sec-Fetch-Mode": "navigate",
    "Sec-Fetch-Site": "none",
    "Upgrade-Insecure-Requests": "1"
};

// ── Short-lived result cache (15 min TTL) ──────────────────────────────────────
const _resultCache = new Map();
const CACHE_TTL_MS = 15 * 60 * 1000;
const CACHE_MAX_SIZE = 500;

function getCacheKey(merchantId, query) {
    return `${merchantId}:${query.toLowerCase().trim()}`;
}

function getCachedResults(merchantId, query) {
    const key = getCacheKey(merchantId, query);
    const entry = _resultCache.get(key);

    if (!entry) return null;

    if (Date.now() - entry.ts > CACHE_TTL_MS) {
        _resultCache.delete(key);
        return null;
    }

    return entry.results;
}

function setCachedResults(merchantId, query, results) {
    const key = getCacheKey(merchantId, query);

    _resultCache.set(key, { ts: Date.now(), results });

    if (_resultCache.size > CACHE_MAX_SIZE) {
        const oldest = [..._resultCache.entries()].sort((a, b) => a[1].ts - b[1].ts)[0];
        if (oldest) _resultCache.delete(oldest[0]);
    }
}

// ── SSRF protection ────────────────────────────────────────────────────────────
function validateMerchantUrl(url) {
    let parsed;

    try {
        parsed = new URL(url);
    } catch {
        throw new Error(`URL marchande invalide: ${url}`);
    }

    if (parsed.protocol !== "https:") {
        throw new Error("Seules les URLs marchandes HTTPS sont autorisées.");
    }

    if (!ALLOWED_MERCHANT_HOSTNAMES.has(parsed.hostname)) {
        throw new Error(`Domaine marchand non autorisé: ${parsed.hostname}`);
    }

    return url;
}

// ── Core HTML fetch ────────────────────────────────────────────────────────────
async function fetchMerchantSearchPage(url, referer) {
    validateMerchantUrl(url);

    const response = await axios.get(url, {
        headers: {
            ...BROWSER_HEADERS,
            Referer: referer || new URL(url).origin + "/"
        },
        timeout: 12000,
        maxRedirects: 5,
        decompress: true,
        maxContentLength: 6 * 1024 * 1024
    });

    const contentType = String(response.headers["content-type"] || "");

    if (!contentType.includes("html") && !contentType.includes("json")) {
        throw new Error(`Type de contenu inattendu: ${contentType}`);
    }

    return String(response.data || "");
}

// ── __NEXT_DATA__ extraction for Next.js sites ─────────────────────────────────
function looksLikeProductObject(obj) {
    if (!obj || typeof obj !== "object" || Array.isArray(obj)) return false;

    const keys = Object.keys(obj).map((k) => k.toLowerCase());
    const hasName = keys.some((k) => ["name", "title", "productname", "displayname", "label", "nom"].includes(k));
    const hasPrice = keys.some((k) => k.includes("price") || k.includes("prix") || k.includes("cost"));
    const hasImage = keys.some((k) => ["image", "img", "imageurl", "thumbnail", "photo", "media", "primaryimage", "heroimage"].includes(k));
    const hasUrl = keys.some((k) => ["url", "link", "href", "slug", "producturl", "canonicalurl", "permalink"].includes(k));

    return hasName && (hasPrice || hasImage) && hasUrl;
}

function extractStringField(obj, ...fieldNames) {
    for (const field of fieldNames) {
        const candidates = [
            obj[field],
            obj[field.toLowerCase()],
            obj[field.charAt(0).toUpperCase() + field.slice(1)]
        ];

        for (const val of candidates) {
            if (val && typeof val === "string" && val.trim()) return val.trim();
        }
    }

    return "";
}

function extractImageFromObject(obj) {
    const imgFields = [
        "image", "imageUrl", "imageURL", "thumbnail", "thumbnailUrl",
        "photo", "primaryImage", "heroImage", "img", "picture", "media"
    ];

    for (const field of imgFields) {
        const val = obj[field];

        if (!val) continue;

        if (typeof val === "string" && /^https?:\/\//.test(val)) return val;

        if (typeof val === "string" && val.startsWith("//")) return `https:${val}`;

        if (typeof val === "object" && !Array.isArray(val)) {
            const inner = val.url || val.src || val.href || val.imageURL || val.original || "";

            if (inner && typeof inner === "string") {
                if (/^https?:\/\//.test(inner)) return inner;
                if (inner.startsWith("//")) return `https:${inner}`;
            }

            // IKEA nested: { S1: { url: "..." }, S2: { url: "..." } }
            for (const subVal of Object.values(val)) {
                if (subVal && typeof subVal === "object") {
                    const u = subVal.url || subVal.src || "";

                    if (u && /^https?:\/\//.test(u)) return u;
                }
            }
        }

        if (Array.isArray(val)) {
            for (const item of val) {
                if (typeof item === "string" && /^https?:\/\//.test(item)) return item;

                if (item && typeof item === "object") {
                    const u = item.url || item.src || item.href || "";

                    if (u && /^https?:\/\//.test(u)) return u;
                }
            }
        }
    }

    return "";
}

function extractPriceFromObject(obj) {
    const priceFields = [
        "price", "prix", "regularPrice", "salePrice", "currentPrice",
        "listPrice", "priceLabel", "formattedPrice", "salesPrice"
    ];

    for (const field of priceFields) {
        const val = obj[field];

        if (!val) continue;

        if (typeof val === "number" && val > 0) return `$${val.toFixed(2)}`;

        if (typeof val === "string" && val.trim() && /\d/.test(val)) return val.trim();

        if (typeof val === "object") {
            const inner = val.formatted || val.value || val.amount || val.displayString || val.current || "";

            if (inner) {
                if (typeof inner === "number" && inner > 0) return `$${inner.toFixed(2)}`;
                if (typeof inner === "string" && /\d/.test(inner)) return inner.trim();
            }
        }
    }

    return "";
}

function extractUrlFromObject(obj, domain) {
    const urlFields = [
        "url", "productUrl", "canonicalUrl", "permalink", "slug",
        "href", "link", "pdpUrl", "productLink", "clickUrl"
    ];

    for (const field of urlFields) {
        const val = obj[field];

        if (!val || typeof val !== "string") continue;

        if (/^https?:\/\//.test(val)) return val;

        if (val.startsWith("/")) return `https://${domain}${val}`;
    }

    return "";
}

function normalizeProductFromObject(obj, domain) {
    const name = extractStringField(obj, "name", "title", "productName", "displayName", "label", "nom", "typeName");
    const imageUrl = extractImageFromObject(obj);
    const price = extractPriceFromObject(obj);
    const productUrl = extractUrlFromObject(obj, domain);

    if (!name || !productUrl) return null;

    return { name, price, imageUrl, productUrl };
}

function findProductArraysInData(node, results, domain, depth, maxResults) {
    if (depth > 20 || results.length >= maxResults) return;

    if (Array.isArray(node)) {
        // Detect product arrays: at least 2 items, majority look like products
        if (node.length >= 2 && node.length <= 300) {
            const sampleSize = Math.min(node.length, 5);
            const sampleMatches = node.slice(0, sampleSize).filter(looksLikeProductObject).length;

            if (sampleMatches >= Math.ceil(sampleSize * 0.6)) {
                for (const item of node) {
                    if (results.length >= maxResults) break;

                    const product = normalizeProductFromObject(item, domain);

                    if (product) results.push(product);
                }

                return;
            }
        }

        for (const item of node) {
            findProductArraysInData(item, results, domain, depth + 1, maxResults);
        }
    } else if (node && typeof node === "object") {
        // Prioritize known product-container key names
        const priorityKeys = [
            "products", "items", "results", "hits", "searchResults",
            "productList", "edges", "nodes", "records", "data",
            "searchProducts", "productSearch", "catalogProducts"
        ];
        const allKeys = Object.keys(node);
        const sortedKeys = [
            ...priorityKeys.filter((k) => allKeys.includes(k)),
            ...allKeys.filter((k) => !priorityKeys.includes(k))
        ];

        for (const key of sortedKeys) {
            findProductArraysInData(node[key], results, domain, depth + 1, maxResults);

            if (results.length >= maxResults) break;
        }
    }
}

function extractNextDataProducts(html, domain, maxResults) {
    const match = html.match(
        /<script\s+id="__NEXT_DATA__"\s+type="application\/json">([\s\S]*?)<\/script>/i
    );

    if (!match) return [];

    let data;

    try {
        data = JSON.parse(match[1]);
    } catch {
        return [];
    }

    const products = [];

    findProductArraysInData(data, products, domain, 0, maxResults);

    return products.slice(0, maxResults);
}

// ── JSON-LD product extraction ─────────────────────────────────────────────────
function extractJsonLdProducts(html, domain, maxResults) {
    const products = [];
    const scriptPattern = /<script[^>]+type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/gi;
    let match;

    while ((match = scriptPattern.exec(html)) !== null && products.length < maxResults) {
        let data;

        try {
            data = JSON.parse(match[1]);
        } catch {
            continue;
        }

        const items = Array.isArray(data) ? data : [data];

        for (const item of items) {
            if (products.length >= maxResults) break;

            const type = Array.isArray(item?.["@type"])
                ? item["@type"].join(",")
                : String(item?.["@type"] || "");

            if (!type.toLowerCase().includes("product")) continue;

            const name = String(item.name || "").trim();

            if (!name) continue;

            let imageUrl = "";

            if (typeof item.image === "string") {
                imageUrl = item.image;
            } else if (Array.isArray(item.image) && item.image[0]) {
                imageUrl = typeof item.image[0] === "string" ? item.image[0] : (item.image[0]?.url || "");
            } else if (item.image?.url) {
                imageUrl = item.image.url;
            }

            let price = "";
            const offers = item.offers;

            if (offers) {
                const offer = Array.isArray(offers) ? offers[0] : offers;

                price = offer?.price ? `$${offer.price}` : (offer?.priceSpecification?.price ? `$${offer.priceSpecification.price}` : "");
            }

            const rawUrl = item.url || item["@id"] || "";
            const productUrl = /^https?:\/\//.test(rawUrl)
                ? rawUrl
                : rawUrl.startsWith("/")
                    ? `https://${domain}${rawUrl}`
                    : `https://${domain}`;

            products.push({ name, price, imageUrl, productUrl });
        }
    }

    return products;
}

// ── Magento HTML extraction ────────────────────────────────────────────────────
function extractMagentoProducts(html, domain, maxResults) {
    const products = [];

    // Magento 2: <li class="item product product-item">
    const itemRegex = /<li[^>]+class="[^"]*\bproduct-item\b[^"]*"[^>]*>([\s\S]*?)(?=<li[^>]+class="[^"]*\bproduct-item\b|<\/[uo]l>)/gi;
    let m;

    while ((m = itemRegex.exec(html)) !== null && products.length < maxResults) {
        const chunk = m[1];

        // Product link + name
        const linkMatch = chunk.match(
            /<a[^>]+class="[^"]*product-item-link[^"]*"[^>]+href="([^"]+)"[^>]*>\s*([^<]+)\s*<\/a>/i
        ) || chunk.match(
            /<a[^>]+href="([^"]+)"[^>]+class="[^"]*product-item-link[^"]*"[^>]*>\s*([^<]+)\s*<\/a>/i
        );

        if (!linkMatch) continue;

        const rawUrl = linkMatch[1];
        const productUrl = /^https?:\/\//.test(rawUrl) ? rawUrl : `https://${domain}${rawUrl}`;
        const name = linkMatch[2].trim().replace(/&amp;/g, "&").replace(/&#39;/g, "'");

        // Price
        const priceMatch = chunk.match(/<span[^>]+class="[^"]*\bprice\b[^"]*"[^>]*>\$?([\d\s,.]+)<\/span>/i);
        const price = priceMatch ? `$${priceMatch[1].trim()}` : "";

        // Image — try src then data-src
        const imgMatch = chunk.match(
            /<img[^>]+class="[^"]*product-image-photo[^"]*"[^>]+(?:src|data-src)="([^"]+)"/i
        ) || chunk.match(
            /<img[^>]+(?:src|data-src)="([^"]+)"[^>]+class="[^"]*product-image-photo[^"]*"/i
        ) || chunk.match(/<img[^>]+class="[^"]*product-image[^"]*"[^>]+(?:src|data-src)="([^"]+)"/i);

        const rawImg = imgMatch?.[1] || "";
        const imageUrl = /^https?:\/\//.test(rawImg)
            ? rawImg
            : rawImg.startsWith("//")
                ? `https:${rawImg}`
                : rawImg.startsWith("/")
                    ? `https://${domain}${rawImg}`
                    : "";

        products.push({ name, price, imageUrl, productUrl });
    }

    if (products.length === 0) {
        return extractJsonLdProducts(html, domain, maxResults);
    }

    return products.slice(0, maxResults);
}

// ── WooCommerce HTML extraction ────────────────────────────────────────────────
function extractWoocommerceProducts(html, domain, maxResults) {
    const products = [];

    const itemRegex = /<li[^>]+class="[^"]*\bproduct\b[^"]*"[^>]*>([\s\S]*?)(?=<li[^>]+class="[^"]*\bproduct\b|<\/ul>)/gi;
    let m;

    while ((m = itemRegex.exec(html)) !== null && products.length < maxResults) {
        const chunk = m[1];

        // Link
        const linkMatch = chunk.match(
            /<a[^>]+href="([^"]+)"[^>]+class="[^"]*woocommerce-LoopProduct-link[^"]*"/i
        ) || chunk.match(
            /<a[^>]+class="[^"]*woocommerce-LoopProduct-link[^"]*"[^>]+href="([^"]+)"/i
        ) || chunk.match(/<a[^>]+href="([^"]+)"[^>]+rel="bookmark"/i);

        // Name
        const nameMatch = chunk.match(
            /<h2[^>]+class="[^"]*woocommerce-loop-product__title[^"]*"[^>]*>([^<]+)<\/h2>/i
        ) || chunk.match(/<[hH][23][^>]*>([^<]{3,80})<\/[hH][23]>/);

        // Price
        const priceMatch = chunk.match(
            /<span[^>]+class="[^"]*woocommerce-Price-amount[^"]*"[^>]*>[\s\S]*?\$\s*([\d,.]+)/i
        );

        // Image
        const imgMatch = chunk.match(
            /<img[^>]+class="[^"]*wp-post-image[^"]*"[^>]+(?:src|data-src)="([^"]+)"/i
        ) || chunk.match(
            /<img[^>]+(?:src|data-src)="([^"]+)"[^>]+class="[^"]*wp-post-image[^"]*"/i
        ) || chunk.match(/<img[^>]+(?:src|data-src)="([^"]{20,}\.(?:jpg|jpeg|png|webp)[^"]*)"/i);

        const name = nameMatch?.[1]?.trim() || "";
        const rawUrl = linkMatch?.[1] || "";

        if (!name && !rawUrl) continue;

        const productUrl = /^https?:\/\//.test(rawUrl)
            ? rawUrl
            : rawUrl.startsWith("/")
                ? `https://${domain}${rawUrl}`
                : `https://${domain}`;

        const rawImg = imgMatch?.[1] || "";
        const imageUrl = /^https?:\/\//.test(rawImg)
            ? rawImg
            : rawImg.startsWith("//")
                ? `https:${rawImg}`
                : rawImg.startsWith("/")
                    ? `https://${domain}${rawImg}`
                    : "";

        products.push({
            name: name || "Produit",
            price: priceMatch ? `$${priceMatch[1].trim()}` : "",
            imageUrl,
            productUrl
        });
    }

    if (products.length === 0) {
        return extractJsonLdProducts(html, domain, maxResults);
    }

    return products.slice(0, maxResults);
}

// ── Generic extraction (JSON-LD first, then og: fallback) ──────────────────────
function extractGenericProducts(html, domain, maxResults) {
    const jsonLdResults = extractJsonLdProducts(html, domain, maxResults);

    if (jsonLdResults.length > 0) return jsonLdResults;

    // og: tags — covers many single-product pages (e.g. Centura product pages)
    const ogTitle = html.match(/<meta[^>]+property="og:title"[^>]+content="([^"]+)"/i)?.[1]
        || html.match(/<meta[^>]+content="([^"]+)"[^>]+property="og:title"/i)?.[1];
    const ogImage = html.match(/<meta[^>]+property="og:image"[^>]+content="([^"]+)"/i)?.[1]
        || html.match(/<meta[^>]+content="([^"]+)"[^>]+property="og:image"/i)?.[1];
    const ogUrl = html.match(/<meta[^>]+property="og:url"[^>]+content="([^"]+)"/i)?.[1]
        || `https://${domain}`;

    if (ogTitle && ogImage) {
        return [{ name: ogTitle, price: "", imageUrl: ogImage, productUrl: ogUrl }];
    }

    return [];
}

// ── IKEA dedicated search API ──────────────────────────────────────────────────
async function searchIkeaProducts(query, maxResults) {
    // IKEA's internal search API (CDN-based, stable across locales)
    const apiUrl = `https://sik.search.blue.cdtapps.com/ca/fr/search?q=${encodeURIComponent(query)}&size=${maxResults}&c=listingpage&v=20220504`;

    validateMerchantUrl(apiUrl);

    const response = await axios.get(apiUrl, {
        headers: {
            "User-Agent": BROWSER_HEADERS["User-Agent"],
            "Accept": "application/json",
            "Accept-Language": "fr-CA,fr;q=0.9",
            "Referer": "https://www.ikea.com/ca/fr/search/products/"
        },
        timeout: 8000
    });

    const data = response.data;
    const items = data?.searchResultPage?.products?.main?.items
        || data?.results?.items
        || [];

    return items.slice(0, maxResults).map((item) => {
        const product = item.product || item;
        const name = product.name || product.typeName || product.mainImageAlt || "";
        const priceNum = product.priceNumeral;
        const price = priceNum ? `$${Number(priceNum).toFixed(2)}` : (product.salesPrice?.formatted || "");
        let imageUrl = product.mainImageUrl || product.contextualImageUrl || "";

        if (imageUrl.startsWith("//")) imageUrl = `https:${imageUrl}`;

        const pipPath = product.pipUrl || "";
        const productUrl = pipPath
            ? (pipPath.startsWith("http") ? pipPath : `https://www.ikea.com${pipPath}`)
            : `https://www.ikea.com/ca/fr/search/products/?q=${encodeURIComponent(query)}`;

        return { name, price, imageUrl, productUrl };
    }).filter((p) => p.name);
}

// ── Main exported function ─────────────────────────────────────────────────────
async function searchMerchantProducts(query, merchantIds = [], maxPerMerchant = 3) {
    if (!query || typeof query !== "string") {
        throw new Error("Le terme de recherche est requis.");
    }

    const trimmedQuery = query.trim().slice(0, 200);

    if (!trimmedQuery) {
        throw new Error("Le terme de recherche est vide.");
    }

    const clampedMax = Math.min(Math.max(Number(maxPerMerchant) || 3, 1), 5);
    const targetMerchants = merchantIds.length > 0
        ? merchantIds.filter((id) => id in MERCHANT_CONFIGS)
        : Object.keys(MERCHANT_CONFIGS);

    const results = {};

    await Promise.allSettled(
        targetMerchants.map(async (merchantId) => {
            const cached = getCachedResults(merchantId, trimmedQuery);

            if (cached) {
                results[merchantId] = cached;
                return;
            }

            const config = MERCHANT_CONFIGS[merchantId];

            if (!config) return;

            try {
                let products = [];

                if (config.strategy === "json-api-ikea") {
                    products = await searchIkeaProducts(trimmedQuery, clampedMax);
                } else {
                    const searchUrl = config.searchUrl(trimmedQuery);
                    const html = await fetchMerchantSearchPage(searchUrl, config.referer);

                    switch (config.strategy) {
                        case "next-data":
                            products = extractNextDataProducts(html, config.domain, clampedMax);

                            if (products.length === 0) {
                                products = extractGenericProducts(html, config.domain, clampedMax);
                            }

                            break;
                        case "html-magento":
                            products = extractMagentoProducts(html, config.domain, clampedMax);
                            break;
                        case "html-woocommerce":
                            products = extractWoocommerceProducts(html, config.domain, clampedMax);
                            break;
                        case "html-generic":
                        default:
                            products = extractGenericProducts(html, config.domain, clampedMax);
                    }
                }

                const normalized = products.slice(0, clampedMax).map((p) => ({
                    name: String(p.name || "").trim(),
                    price: String(p.price || "").trim(),
                    imageUrl: String(p.imageUrl || "").trim(),
                    productUrl: String(p.productUrl || "").trim(),
                    merchantId,
                    merchantName: config.name,
                    searchUrl: config.searchUrl(trimmedQuery)
                })).filter((p) => p.name && p.productUrl);

                setCachedResults(merchantId, trimmedQuery, normalized);
                results[merchantId] = normalized;
            } catch {
                results[merchantId] = [];
            }
        })
    );

    return results;
}

module.exports = {
    searchMerchantProducts,
    MERCHANT_CONFIGS
};
