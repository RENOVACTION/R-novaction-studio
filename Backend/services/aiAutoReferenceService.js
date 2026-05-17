"use strict";

/*
 * aiAutoReferenceService.js
 *
 * When Maestro flags `needsMaterialReference = true` and the user did not
 * provide a referenceImage, this service attempts to fetch a real product
 * image from a merchant matching the requested format/material/color (e.g.
 * "ceramic tile 24x24 gray"). The image is then attached as the conditioning
 * reference on the next image-generation call so models like Flux 2 / Seedream
 * have a concrete visual example instead of guessing from text alone.
 *
 * The function is best-effort and returns null on any failure — never throws.
 * It is bounded by a short timeout so it never delays the pipeline more than
 * a couple of seconds in the worst case.
 */

const axios = require("axios");
const MerchantSearchService = require("./merchantSearchService");

const FETCH_TIMEOUT_MS = 4000;
const MAX_REFERENCE_BYTES = 2_500_000;
const AUTO_REFERENCE_TOTAL_BUDGET_MS = 6000;

function isMaterialAutoReferenceEnabled() {
    return process.env.AI_AUTO_REFERENCE_ENABLED !== "false";
}

function withWallClockBudget(promise, budgetMs, label) {
    return Promise.race([
        promise,
        new Promise((resolve) => {
            setTimeout(() => {
                console.warn(`[aiAutoReferenceService] ${label} exceeded ${budgetMs}ms, skipping`);
                resolve(null);
            }, budgetMs);
        })
    ]);
}

function buildSearchQueryFromPlan(plan) {
    if (!plan || typeof plan !== "object") return "";

    const parts = [];

    // Material first so merchants prioritize the right product type.
    if (plan.material) parts.push(plan.material);

    // Common French → English bridge for tile-only searches; merchants are
    // mostly French-Canadian and accept either, but English is broader.
    const target = String(plan.primaryTarget || "").toLowerCase();
    if (/plancher|tuiles? de sol|sol|floor/.test(target)) parts.push("floor tile");
    else if (/dosseret|backsplash|tuiles? murales|wall/.test(target)) parts.push("wall tile");

    if (plan.format) parts.push(plan.format);
    if (plan.color) parts.push(plan.color);
    if (plan.finish) parts.push(plan.finish);

    return parts.filter(Boolean).join(" ").slice(0, 120);
}

function isProbablyTileChange(plan) {
    if (!plan) return false;
    const material = String(plan.material || "").toLowerCase();
    const target = String(plan.primaryTarget || "").toLowerCase();
    const tileMaterial = /tile|tuile|ceramique|c[ée]ramique|porcelaine|porcelain/.test(material);
    const tileTarget = /tuile|plancher|dosseret|backsplash|sol|floor|wall/.test(target);
    return tileMaterial || (Boolean(plan.format) && tileTarget);
}

async function downloadImageAsDataUrl(url) {
    if (!url || typeof url !== "string") return null;
    try {
        const response = await axios.get(url, {
            responseType: "arraybuffer",
            timeout: FETCH_TIMEOUT_MS,
            maxContentLength: MAX_REFERENCE_BYTES,
            maxBodyLength: MAX_REFERENCE_BYTES,
            validateStatus: (status) => status >= 200 && status < 400
        });
        const buffer = Buffer.from(response.data);
        if (!buffer.length || buffer.length > MAX_REFERENCE_BYTES) return null;
        const mediaType = String(response.headers?.["content-type"] || "image/jpeg")
            .split(";")[0]
            .trim() || "image/jpeg";
        if (!mediaType.startsWith("image/")) return null;
        return `data:${mediaType};base64,${buffer.toString("base64")}`;
    } catch {
        return null;
    }
}

/**
 * Attempts to find one product image whose visual content matches the plan.
 * Returns { dataUrl, productName, productUrl, merchantId } on success or null.
 *
 * Performance: uses the existing 30-minute merchant search cache, so repeat
 * queries are essentially free.
 */
async function resolveAutoReferenceFromPlan(plan, options = {}) {
    if (!isMaterialAutoReferenceEnabled()) return null;
    if (!isProbablyTileChange(plan)) return null;

    return withWallClockBudget(
        resolveAutoReferenceFromPlanImpl(plan, options),
        AUTO_REFERENCE_TOTAL_BUDGET_MS,
        "resolveAutoReferenceFromPlan"
    );
}

async function resolveAutoReferenceFromPlanImpl(plan, { preferredMerchantIds = ["rona", "homedepot", "canac"] } = {}) {
    const query = buildSearchQueryFromPlan(plan);
    if (!query) return null;

    let resultsByMerchant;
    try {
        resultsByMerchant = await MerchantSearchService.searchMerchantProducts(
            query,
            preferredMerchantIds,
            2
        );
    } catch (error) {
        console.warn(
            "[aiAutoReferenceService] merchant search failed:",
            error?.message?.slice(0, 200)
        );
        return null;
    }

    // Flatten while preserving merchant priority order.
    const candidates = [];
    for (const merchantId of preferredMerchantIds) {
        const list = resultsByMerchant?.[merchantId];
        if (!Array.isArray(list)) continue;
        for (const item of list) {
            if (item?.imageUrl) candidates.push(item);
        }
    }

    if (candidates.length === 0) return null;

    for (const candidate of candidates.slice(0, 3)) {
        const dataUrl = await downloadImageAsDataUrl(candidate.imageUrl);
        if (dataUrl) {
            return {
                dataUrl,
                productName: candidate.name || "",
                productUrl: candidate.productUrl || "",
                merchantId: candidate.merchantId || "",
                merchantName: candidate.merchantName || "",
                searchQuery: query
            };
        }
    }

    return null;
}

module.exports = {
    resolveAutoReferenceFromPlan,
    isMaterialAutoReferenceEnabled,
    __testables: {
        buildSearchQueryFromPlan,
        isProbablyTileChange
    }
};
