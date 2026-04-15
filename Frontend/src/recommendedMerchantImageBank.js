let _RECOMMENDED_MERCHANT_IMAGE_BANK = null;
let _RECOMMENDED_MERCHANT_IMAGE_BANK_SUPPLIER_SUMMARY = null;
let _RECOMMENDED_MERCHANT_IMAGE_BANK_TARGET_SUMMARY = null;
let _RECOMMENDED_MERCHANT_IMAGE_BANK_TOTAL_COUNT = 0;
let _merchantDataLoaded = false;
let _merchantDataPromise = null;

function ensureMerchantDataLoaded() {
    if (_merchantDataLoaded) { return Promise.resolve(); }
    if (_merchantDataPromise) { return _merchantDataPromise; }
    _merchantDataPromise = import("./recommendedMerchantImageBank.generated.js").then((mod) => {
        _RECOMMENDED_MERCHANT_IMAGE_BANK = mod.RECOMMENDED_MERCHANT_IMAGE_BANK;
        _RECOMMENDED_MERCHANT_IMAGE_BANK_SUPPLIER_SUMMARY = mod.RECOMMENDED_MERCHANT_IMAGE_BANK_SUPPLIER_SUMMARY;
        _RECOMMENDED_MERCHANT_IMAGE_BANK_TARGET_SUMMARY = mod.RECOMMENDED_MERCHANT_IMAGE_BANK_TARGET_SUMMARY;
        _RECOMMENDED_MERCHANT_IMAGE_BANK_TOTAL_COUNT = mod.RECOMMENDED_MERCHANT_IMAGE_BANK_TOTAL_COUNT;
        _merchantDataLoaded = true;
    });
    return _merchantDataPromise;
}

function getMerchantImageBank() {
    if (!_merchantDataLoaded) { return []; }
    return _RECOMMENDED_MERCHANT_IMAGE_BANK || [];
}

function normalizeForMatching(value) {
    return String(value || "")
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()
        .trim();
}

function dedupeByHref(entries = []) {
    return (Array.isArray(entries) ? entries : []).filter((entry, index, collection) => {
        const href = String(entry?.href || "").trim();

        if (!href) {
            return false;
        }

        return collection.findIndex((candidate) => String(candidate?.href || "").trim() === href) === index;
    });
}

function resolveRequestedVariantKey({ targetElement = "", selections = {} } = {}) {
    const normalizedToilet = normalizeForMatching(selections?.Toilettes);
    const normalizedFaucet = normalizeForMatching(selections?.Robinetterie);
    const normalizedShower = normalizeForMatching(selections?.Douches || selections?.Douche);
    const normalizedBath = normalizeForMatching(selections?.Bains || selections?.Bain);
    const normalizedMirror = normalizeForMatching(selections?.Miroir);

    if (targetElement === "Toilettes") {
        return normalizedToilet.includes("murale") || normalizedToilet.includes("suspendue")
            ? "murale"
            : "standard";
    }

    if (targetElement === "Robinetterie") {
        return normalizedFaucet.includes("noir")
            ? "noir"
            : "default";
    }

    if (targetElement === "Douche") {
        return normalizedShower.includes("walk") || normalizedShower.includes("italienne") || normalizedShower.includes("verre")
            ? "walkIn"
            : "alcove";
    }

    if (targetElement === "Bain") {
        return normalizedBath.includes("alcove") || normalizedBath.includes("douche") || normalizedBath.includes("encastre")
            ? "alcove"
            : "freestanding";
    }

    if (targetElement === "Miroir") {
        return normalizedMirror.includes("del") || normalizedMirror.includes("led")
            ? "led"
            : "default";
    }

    return "default";
}

function hasVariant(entry = {}, variantKey = "") {
    const entryVariantKeys = Array.isArray(entry?.variantKeys) ? entry.variantKeys : [];

    return entryVariantKeys.includes(variantKey);
}

export function getRecommendedMerchantBankEntries({ roomKind = "", targetElement = "", selections = {}, limit = 24 } = {}) {
    const requestedVariantKey = resolveRequestedVariantKey({ targetElement, selections });
    const scopedEntries = getMerchantImageBank().filter((entry) => {
        const roomKinds = Array.isArray(entry?.roomKinds) ? entry.roomKinds : [];
        const targetElements = Array.isArray(entry?.targetElements) ? entry.targetElements : [];

        return roomKinds.includes(roomKind) && targetElements.includes(targetElement);
    });

    if (scopedEntries.length === 0) {
        return [];
    }

    const variantEntries = scopedEntries.filter((entry) => hasVariant(entry, requestedVariantKey));
    const defaultEntries = scopedEntries.filter((entry) => hasVariant(entry, "default") || !Array.isArray(entry?.variantKeys) || entry.variantKeys.length === 0);

    if (requestedVariantKey !== "default" && variantEntries.length === 0) {
        return [];
    }

    const resolvedEntries = dedupeByHref(variantEntries.length > 0 ? variantEntries : defaultEntries.length > 0 ? defaultEntries : scopedEntries);

    return resolvedEntries.slice(0, Math.max(Number(limit) || 0, 1));
}

export function getRecommendedMerchantBankTotalCount() {
    return _RECOMMENDED_MERCHANT_IMAGE_BANK_TOTAL_COUNT || 0;
}

export function getRecommendedMerchantBankTargetSummary() {
    return _RECOMMENDED_MERCHANT_IMAGE_BANK_TARGET_SUMMARY || {};
}

export function getRecommendedMerchantBankSupplierSummary() {
    return _RECOMMENDED_MERCHANT_IMAGE_BANK_SUPPLIER_SUMMARY || {};
}

export { ensureMerchantDataLoaded as preloadMerchantImageBank };