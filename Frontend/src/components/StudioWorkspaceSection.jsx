import { memo, useEffect, useMemo, useRef, useState } from "react";
import { formatLocalizedRange, translateUiLabel } from "../i18n.js";
import { AideButton } from "./WorkspaceAide.jsx";
import WorkspaceAide from "./WorkspaceAide.jsx";
import { buildClientEstimatePresentation } from "../clientEstimatePresentation.js";
import { buildBudgetRouteCards, buildEstimateScenarios } from "../estimateRouteCards.js";
import { buildStudioDossierConfidenceCards, buildStudioDossierReinforcementItems } from "../studioDossier.js";
import { getStudioDossierStatus } from "../workspaceModel.js";
import {
    buildProjectVersionEstimateSnapshotSummary,
    buildStudioEstimateTrustCards
} from "../estimateSnapshots.js";
import {
    buildStudioDeliveryPrimaryAction,
    buildStudioGuidanceSnapshotItems,
    buildStudioOutcomeSummary,
    buildTilePricingImportLabel,
    compactStudioCardItems,
    compactStudioText,
    compactStudioTextItems,
    formatStudioTimestamp,
    formatStudioTransitionKind,
    uniqueStudioTextItems
} from "../studioSectionModel.js";
import {
    DEFAULT_API_BASE_URL,
    getStoredApiBaseUrl,
    getAuthHeaders,
    requestApiWithBaseUrlFallback
} from "../backendConnection.js";
import {
    buildMerchantProductPreviewImageUrl,
    normalizeMerchantProductPreview
} from "../merchantProductPreview.js";
import { filterProductLikeMerchantReferences } from "../merchantReferenceQuality.js";
import { buildComparableProductImageBankPreview } from "../productImageBank.js";
import { getLocalMerchantCategoryRecommendations } from "../quebecMerchantDirectory.js";
import { buildQuebecIntelligenceSnapshot, compareQuoteLine } from "../services/quebecIntelligenceService.js";

export {
    buildProjectVersionEstimateSnapshotSummary,
    buildStudioEstimateTrustCards
} from "../estimateSnapshots.js";
export {
    buildStudioDeliveryPrimaryAction,
    buildStudioOutcomeSummary
} from "../studioSectionModel.js";

function normalizeStudioMaterialKey(value) {
    return String(value || "")
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()
        .trim();
}

const EXTRA_TRACKED_CATEGORY_SUGGESTIONS = {
    default: ["Miroir", "Porte-serviette", "Plaque chauffante", "Ventilation"],
    kitchen: ["Hotte", "Plaque chauffante", "Ventilation", "Micro-ondes"],
    bathroom: ["Miroir", "Porte-serviette", "Ventilation", "Pharmacie"]
};

function getExtraTrackedCategorySuggestions(roomKind = "") {
    return Array.from(new Set([
        ...EXTRA_TRACKED_CATEGORY_SUGGESTIONS.default,
        ...(EXTRA_TRACKED_CATEGORY_SUGGESTIONS[roomKind] || [])
    ]));
}

function expandMaterialBoardCategoryToEstimateLabels(categoryName = "") {
    const normalizedCategory = normalizeStudioMaterialKey(categoryName);

    switch (normalizedCategory) {
        case "armoires":
            return ["Armoires"];
        case "poignees":
            return ["Poignées"];
        case "comptoirs":
            return ["Comptoirs"];
        case "dosseret":
        case "dosserets":
            return ["Dosseret"];
        case "evier":
            return ["Évier"];
        case "robinetterie":
            return ["Robinetterie"];
        case "eclairage":
            return ["Éclairage"];
        case "plancher":
        case "tuiles de sol":
            return ["Plancher", "Tuiles de sol"];
        case "meuble lavabo":
            return ["Meuble lavabo avec évier intégré", "Base de meuble lavabo", "Base de comptoir suspendu"];
        case "comptoir lavabo":
        case "type de comptoir":
            return ["Comptoir meuble lavabo"];
        case "lavabo":
        case "materiau lavabo":
        case "type de lavabo":
            return ["Matériau lavabo", "Type de lavabo"];
        case "douche":
            return ["Douche"];
        case "bain":
            return ["Bain"];
        case "toilette":
        case "toilettes":
            return ["Toilette"];
        case "tuiles murales":
        case "murs":
            return ["Tuiles murales"];
        default:
            return [];
    }
}

function orderEstimateMaterialItemsByBoard(materialItems = [], materialBoard = []) {
    if (!Array.isArray(materialItems) || materialItems.length === 0) {
        return [];
    }

    if (!Array.isArray(materialBoard) || materialBoard.length === 0) {
        return materialItems;
    }

    const orderMap = new Map();

    materialBoard.forEach((item, index) => {
        expandMaterialBoardCategoryToEstimateLabels(item?.categoryName).forEach((label) => {
            if (!orderMap.has(label)) {
                orderMap.set(label, index);
            }
        });
    });

    return [...materialItems].sort((left, right) => {
        const leftOrder = orderMap.has(left?.label) ? orderMap.get(left.label) : Number.MAX_SAFE_INTEGER;
        const rightOrder = orderMap.has(right?.label) ? orderMap.get(right.label) : Number.MAX_SAFE_INTEGER;

        if (leftOrder !== rightOrder) {
            return leftOrder - rightOrder;
        }

        return String(left?.label || "").localeCompare(String(right?.label || ""), "fr-CA");
    });
}

function buildTechnicalMaterialDisplayItems({ materialItems = [], materialBoard = [], language = "fr" }) {
    const isEnglish = language === "en";
    const normalizedEstimateItems = Array.isArray(materialItems) ? materialItems : [];
    const normalizedMaterialBoard = Array.isArray(materialBoard) ? materialBoard : [];
    const usedEstimateIndexes = new Set();
    const displayItems = [];

    normalizedMaterialBoard.forEach((boardItem) => {
        const candidateLabels = expandMaterialBoardCategoryToEstimateLabels(boardItem?.categoryName);
        const estimateIndex = normalizedEstimateItems.findIndex((estimateItem, index) => {
            if (usedEstimateIndexes.has(index)) {
                return false;
            }

            return candidateLabels.includes(estimateItem?.label);
        });
        const matchingEstimateItem = estimateIndex >= 0 ? normalizedEstimateItems[estimateIndex] : null;

        if (estimateIndex >= 0) {
            usedEstimateIndexes.add(estimateIndex);
        }

        const boardValue = String(boardItem?.value || "").trim();
        const estimateNote = String(matchingEstimateItem?.note || "").trim();
        const note = [boardValue, estimateNote]
            .filter(Boolean)
            .filter((value, index, values) => values.findIndex((candidate) => normalizeStudioMaterialKey(candidate) === normalizeStudioMaterialKey(value)) === index)
            .join(" • ");

        displayItems.push({
            label: String(boardItem?.categoryName || matchingEstimateItem?.label || "").trim(),
            note,
            valueLabel: matchingEstimateItem ? "" : (isEnglish ? "Not priced in this scope" : "Non chiffré dans cette portée"),
            pricedItem: matchingEstimateItem
        });
    });

    normalizedEstimateItems.forEach((estimateItem, index) => {
        if (usedEstimateIndexes.has(index)) {
            return;
        }

        displayItems.push({
            label: String(estimateItem?.label || "").trim(),
            note: String(estimateItem?.note || "").trim(),
            valueLabel: "",
            pricedItem: estimateItem
        });
    });

    return displayItems.filter((item) => item.label);
}

function filterMaterialBoardByEstimateScope(materialBoard = [], targetElements = []) {
    if (!Array.isArray(materialBoard) || materialBoard.length === 0) {
        return [];
    }

    const normalizedTargets = new Set((Array.isArray(targetElements) ? targetElements : []).filter(Boolean));

    if (normalizedTargets.size === 0) {
        return materialBoard;
    }

    return materialBoard.filter((item) => expandMaterialBoardCategoryToEstimateLabels(item?.categoryName)
        .some((label) => normalizedTargets.has(label)));
}

function sumPreparationBudgetRanges(ranges = []) {
    const totals = (Array.isArray(ranges) ? ranges : []).reduce((accumulator, range) => {
        const normalizedRange = normalizeComparableRange(range);

        if (!normalizedRange) {
            return accumulator;
        }

        accumulator.low += normalizedRange.low;
        accumulator.high += normalizedRange.high;
        return accumulator;
    }, { low: 0, high: 0 });

    return normalizeComparableRange(totals);
}

function getPreparationBudgetRangeMid(range = null) {
    const normalizedRange = normalizeComparableRange(range);

    if (!normalizedRange) {
        return 0;
    }

    return (normalizedRange.low + normalizedRange.high) / 2;
}

function getMaterialBoardBudgetLabelCandidates(categoryName = "", roomKind = "") {
    const normalizedCategory = normalizeTrackedBoardCategoryName(categoryName);
    const normalizedRoomKind = normalizeStudioMaterialKey(roomKind);

    switch (normalizedCategory) {
        case "armoires":
            return ["Armoires - matériaux"];
        case "poignees":
            return ["Poignées - matériaux"];
        case "comptoirs":
            return ["Comptoirs - matériaux"];
        case "dosseret":
        case "dosserets":
            return ["Dosseret - matériaux"];
        case "evier":
            return ["Évier - matériaux"];
        case "robinetterie":
            return ["Robinetterie - matériaux"];
        case "eclairage":
            return ["Éclairage - matériaux"];
        case "plancher":
        case "tuiles de sol":
        case "tuiles plancher":
            return normalizedRoomKind === "bathroom"
                ? ["Tuiles de sol - matériaux"]
                : ["Plancher - matériaux"];
        case "meuble lavabo":
            return ["Meuble lavabo - matériaux"];
        case "comptoir lavabo":
            return ["Comptoir lavabo - matériaux"];
        case "type de lavabo":
        case "lavabo":
        case "materiau lavabo":
            return ["Lavabo - matériaux"];
        case "douche":
            return ["Douche - matériaux"];
        case "bain":
            return ["Bain - matériaux"];
        case "toilette":
        case "toilettes":
            return ["Toilette - matériaux"];
        case "tuiles murales":
        case "murs":
            return normalizedRoomKind === "bathroom"
                ? ["Tuiles murales - matériaux"]
                : ["Dosseret - matériaux"];
        default:
            return [];
    }
}

function findMaterialBoardBudgetItem({ categoryBudgetItems = [], categoryName = "", roomKind = "" } = {}) {
    const normalizedCategory = normalizeTrackedBoardCategoryName(categoryName);
    const normalizedCandidateLabels = getMaterialBoardBudgetLabelCandidates(categoryName, roomKind)
        .map((label) => normalizeTrackedBoardCategoryName(label))
        .filter(Boolean);
    const budgetItems = Array.isArray(categoryBudgetItems) ? categoryBudgetItems : [];
    const exactCandidateMatch = budgetItems.find((item) => normalizedCandidateLabels.includes(normalizeTrackedBoardCategoryName(item?.label || "")));

    if (exactCandidateMatch) {
        return exactCandidateMatch;
    }

    const prefixMatch = budgetItems.find((item) => {
        const rawLabel = String(item?.label || "").trim();
        const normalizedPrefix = normalizeTrackedBoardCategoryName(rawLabel.split(" - ")[0] || rawLabel);
        return normalizedPrefix === normalizedCategory;
    });

    if (prefixMatch) {
        return prefixMatch;
    }

    return budgetItems.find((item) => normalizeTrackedBoardCategoryName(item?.label || "").includes(normalizedCategory)) || null;
}

export function buildPreparationMaterialBoardBudgetModel({ estimate = {}, materialBoard = [], roomKind = "" } = {}) {
    const categoryBudgetItems = Array.isArray(estimate?.categoryBudgetItems) ? estimate.categoryBudgetItems : [];
    const materialTotals = normalizeComparableRange(estimate?.materialTotals);
    const laborTotals = normalizeComparableRange(estimate?.laborTotals);
    const businessTotals = normalizeComparableRange(estimate?.businessTotals);
    const totalRange = normalizeComparableRange(estimate?.clientFacingRange)
        || normalizeComparableRange(estimate?.categoryBudgetTotals)
        || sumPreparationBudgetRanges([materialTotals, laborTotals, businessTotals]);
    const materialBudgetMid = getPreparationBudgetRangeMid(materialTotals);
    const totalBudgetMid = getPreparationBudgetRangeMid(totalRange);
    const entries = (Array.isArray(materialBoard) ? materialBoard : []).map((item) => {
        const budgetItem = findMaterialBoardBudgetItem({
            categoryBudgetItems,
            categoryName: item?.categoryName,
            roomKind
        });
        const budgetRange = normalizeComparableRange(budgetItem);
        const budgetMid = getPreparationBudgetRangeMid(budgetRange);

        return {
            categoryKey: normalizeTrackedBoardCategoryName(item?.categoryName || ""),
            categoryName: String(item?.categoryName || "").trim(),
            budgetLabel: String(budgetItem?.label || "").trim(),
            budgetNote: String(budgetItem?.note || "").trim(),
            budgetRange,
            materialShare: materialBudgetMid > 0 && budgetMid > 0 ? Number((budgetMid / materialBudgetMid).toFixed(4)) : 0,
            totalShare: totalBudgetMid > 0 && budgetMid > 0 ? Number((budgetMid / totalBudgetMid).toFixed(4)) : 0
        };
    }).filter((entry) => entry.categoryKey || entry.categoryName);
    const countedBudgetKeys = new Set();
    const visibleBoardRanges = [];
    let boardBudgetedCount = 0;

    entries.forEach((entry) => {
        if (!entry.budgetRange) {
            return;
        }

        boardBudgetedCount += 1;

        const budgetKey = normalizeStudioMaterialKey(entry.budgetLabel || entry.categoryKey);

        if (!budgetKey || countedBudgetKeys.has(budgetKey)) {
            return;
        }

        countedBudgetKeys.add(budgetKey);
        visibleBoardRanges.push(entry.budgetRange);
    });

    return {
        materialTotals,
        laborTotals,
        businessTotals,
        totalRange,
        visibleBoardMaterialTotals: sumPreparationBudgetRanges(visibleBoardRanges),
        boardItemCount: Array.isArray(materialBoard) ? materialBoard.length : 0,
        boardBudgetedCount,
        entries
    };
}

function formatPreparationMeasurementNumber(value = 0) {
    const normalizedValue = Math.round((Number(value) || 0) * 10) / 10;

    if (!(normalizedValue > 0)) {
        return "";
    }

    return Number.isInteger(normalizedValue) ? String(normalizedValue) : normalizedValue.toFixed(1);
}

export function buildPreparationMeasurementBaselineLines({
    roomMetrics = null,
    countertopProject = null,
    measurementGroundingHypotheses = null,
    tileSuggestion = null,
    roomKind = "",
    language = "fr"
} = {}) {
    const isEnglish = language === "en";
    const normalizedRoomMetrics = roomMetrics && typeof roomMetrics === "object" ? roomMetrics : null;
    const widthFeet = Number(normalizedRoomMetrics?.widthFeet) || 0;
    const depthFeet = Number(normalizedRoomMetrics?.depthFeet) || 0;
    const heightFeet = Number(normalizedRoomMetrics?.heightFeet) || 0;
    const areaSqFt = Number(normalizedRoomMetrics?.areaSqFt) || 0;
    const wallLinearFeet = Number(normalizedRoomMetrics?.wallLinearFeet) || 0;
    const openingCount = Number(normalizedRoomMetrics?.openingCount) || 0;
    const metricSourceSummary = String(normalizedRoomMetrics?.metricSourceSummary || "").trim();
    const envelopeValue = [
        formatPreparationMeasurementNumber(widthFeet),
        formatPreparationMeasurementNumber(depthFeet),
        formatPreparationMeasurementNumber(heightFeet)
    ].filter(Boolean).join(" x ");
    const roomShapeLabel = String(normalizedRoomMetrics?.shapeLabel || "").trim();
    const countertopDetailLine = String(countertopProject?.detailLine || "").trim();
    const tileDetailLine = String(tileSuggestion?.detailLine || "").trim();
    const groundingLine = String(isEnglish
        ? measurementGroundingHypotheses?.summaryEn || measurementGroundingHypotheses?.nextCheckEn || ""
        : measurementGroundingHypotheses?.summary || measurementGroundingHypotheses?.nextCheck || "").trim();

    return [
        metricSourceSummary,
        envelopeValue
            ? `${isEnglish ? "Draft envelope" : "Enveloppe déduite"}: ${envelopeValue} ${isEnglish ? "ft" : "pi"}`
            : "",
        areaSqFt > 0
            ? `${isEnglish ? "Useful area" : "Surface utile"}: ${Math.round(areaSqFt)} ${isEnglish ? "sq ft" : "pi²"}`
            : "",
        wallLinearFeet > 0
            ? `${isEnglish ? "Wall footage" : "Périmètre utile"}: ${formatPreparationMeasurementNumber(wallLinearFeet)} ${isEnglish ? "lin ft" : "pi lin."}`
            : "",
        groundingLine,
        countertopDetailLine
            ? `${isEnglish
                ? (roomKind === "bathroom" ? "Vanity top draft" : "Countertop draft")
                : (roomKind === "bathroom" ? "Brouillon comptoir lavabo" : "Brouillon comptoir")}: ${countertopDetailLine}`
            : "",
        tileDetailLine
            ? `${isEnglish ? "Tile draft" : "Brouillon tuiles"}: ${tileDetailLine}`
            : "",
        openingCount > 0
            ? (isEnglish
                ? `${openingCount} opening${openingCount > 1 ? "s" : ""} already counted`
                : `${openingCount} ouverture${openingCount > 1 ? "s" : ""} déjà relevée${openingCount > 1 ? "s" : ""}`)
            : "",
        roomShapeLabel
            ? `${isEnglish ? "Detected room shape" : "Forme détectée"}: ${roomShapeLabel}`
            : "",
    ].map((line) => String(line || "").trim()).filter(Boolean).slice(0, 7);
}

function getTilePricingFieldPrefix(surfaceType = "wall") {
    return surfaceType === "floor" ? "floorTile" : "wallTile";
}

function readTilePricingSource(roomState = {}, surfaceType = "wall") {
    const prefix = getTilePricingFieldPrefix(surfaceType);

    return {
        productTitle: String(roomState?.[`${prefix}ProductTitle`] || "").trim(),
        merchantName: String(roomState?.[`${prefix}MerchantName`] || "").trim(),
        sourceUrl: String(roomState?.[`${prefix}SourceUrl`] || "").trim(),
        pricePerBox: String(roomState?.[`${prefix}PricePerBox`] || "").trim(),
        coverageSqFtPerBox: String(roomState?.[`${prefix}CoverageSqFtPerBox`] || "").trim(),
        priceCurrency: String(roomState?.[`${prefix}PriceCurrency`] || "").trim().toUpperCase(),
        derivedPricePerSqFt: String(roomState?.[`${prefix}DerivedPricePerSqFt`] || roomState?.[`${prefix}PricePerSqFt`] || "").trim()
    };
}

function shortenTilePricingUrl(value) {
    const rawValue = String(value || "").trim();

    if (!rawValue) {
        return "";
    }

    try {
        const parsedUrl = new URL(rawValue);
        const shortenedValue = `${parsedUrl.hostname}${parsedUrl.pathname}`.replace(/\/$/, "");
        return shortenedValue.length > 68 ? `${shortenedValue.slice(0, 65)}...` : shortenedValue;
    } catch {
        return rawValue.length > 68 ? `${rawValue.slice(0, 65)}...` : rawValue;
    }
}

function buildTilePricingSourceSummary(roomState = {}, surfaceType = "wall", language = "fr") {
    const source = readTilePricingSource(roomState, surfaceType);

    if (!source.productTitle && !source.merchantName && !source.sourceUrl && !source.derivedPricePerSqFt) {
        return "";
    }

    const currency = source.priceCurrency || "CAD";
    const packageLabel = language === "en" ? "box" : "boîte";

    return [
        source.productTitle || "",
        source.merchantName || "",
        source.pricePerBox && source.coverageSqFtPerBox
            ? `${source.pricePerBox} ${currency}/${packageLabel} • ${source.coverageSqFtPerBox} ${language === "en" ? "sq ft" : "pi²"}/${packageLabel}`
            : "",
        source.derivedPricePerSqFt
            ? `${source.derivedPricePerSqFt} ${currency}/${language === "en" ? "sq ft" : "pi²"}`
            : "",
        source.sourceUrl ? shortenTilePricingUrl(source.sourceUrl) : ""
    ].filter(Boolean).join(" • ");
}

function shortenTrackedUrl(value) {
    const rawValue = String(value || "").trim();

    if (!rawValue) {
        return "";
    }

    try {
        const parsedUrl = new URL(rawValue);
        const shortenedValue = `${parsedUrl.hostname}${parsedUrl.pathname}`.replace(/\/$/, "");
        return shortenedValue.length > 64 ? `${shortenedValue.slice(0, 61)}...` : shortenedValue;
    } catch {
        return rawValue.length > 64 ? `${rawValue.slice(0, 61)}...` : rawValue;
    }
}

const KNOWN_TRACKED_MERCHANTS = [
    {
        id: "home-depot",
        label: "Home Depot",
        mark: "HD",
        matchers: ["homedepot", "home depot"],
        badgeBackground: "rgba(244, 110, 33, 0.16)",
        badgeBorder: "rgba(197, 82, 17, 0.28)",
        badgeText: "#8f3a06",
        markBackground: "#f46e21",
        markText: "#fff7f1"
    },
    {
        id: "ikea",
        label: "IKEA",
        mark: "IK",
        matchers: ["ikea"],
        badgeBackground: "rgba(16, 74, 163, 0.14)",
        badgeBorder: "rgba(16, 74, 163, 0.22)",
        badgeText: "#0d418e",
        markBackground: "#0f5cc0",
        markText: "#ffe26f"
    },
    {
        id: "rona",
        label: "RONA",
        mark: "RO",
        matchers: ["rona"],
        badgeBackground: "rgba(214, 39, 40, 0.12)",
        badgeBorder: "rgba(175, 28, 28, 0.22)",
        badgeText: "#972020",
        markBackground: "#d62828",
        markText: "#fff3f0"
    },
    {
        id: "reno-depot",
        label: "Reno-Depot",
        mark: "RD",
        matchers: ["renodepot", "reno depot", "reno-depot"],
        badgeBackground: "rgba(201, 34, 43, 0.12)",
        badgeBorder: "rgba(168, 28, 35, 0.2)",
        badgeText: "#8f1e25",
        markBackground: "#c9222b",
        markText: "#fff5f5"
    },
    {
        id: "canac",
        label: "Canac",
        mark: "CA",
        matchers: ["canac"],
        badgeBackground: "rgba(190, 33, 45, 0.12)",
        badgeBorder: "rgba(160, 24, 38, 0.2)",
        badgeText: "#8b1e29",
        markBackground: "#be212d",
        markText: "#fff4f5"
    },
    {
        id: "amazon",
        label: "Amazon",
        mark: "AM",
        matchers: ["amazon", "amzn"],
        badgeBackground: "rgba(24, 31, 42, 0.12)",
        badgeBorder: "rgba(24, 31, 42, 0.18)",
        badgeText: "#1f2937",
        markBackground: "#111827",
        markText: "#ffb457"
    },
    {
        id: "wayfair",
        label: "Wayfair",
        mark: "WF",
        matchers: ["wayfair"],
        badgeBackground: "rgba(111, 76, 255, 0.1)",
        badgeBorder: "rgba(88, 60, 204, 0.18)",
        badgeText: "#5639b8",
        markBackground: "#6f4cff",
        markText: "#f8f5ff"
    },
    {
        id: "costco",
        label: "Costco",
        mark: "CO",
        matchers: ["costco"],
        badgeBackground: "rgba(18, 86, 180, 0.12)",
        badgeBorder: "rgba(18, 86, 180, 0.2)",
        badgeText: "#124fa1",
        markBackground: "#d62839",
        markText: "#f3f8ff"
    }
];

const COMPARABLE_PREVIEW_CACHE_LIMIT = 200;
const comparableProductPreviewCache = new Map();
const comparableProductPreviewRequestCache = new Map();

function buildTrackedMerchantSearchText(entry) {
    const sourceUrl = String(entry?.sourceUrl || entry?.url || "").trim();
    const merchantName = String(entry?.merchantName || "").trim();
    const sourceTokens = [merchantName];

    if (sourceUrl) {
        try {
            const parsedUrl = new URL(sourceUrl);
            sourceTokens.push(parsedUrl.hostname.replace(/^www\./i, ""));
        } catch {
            sourceTokens.push(sourceUrl);
        }
    }

    return normalizeStudioMaterialKey(sourceTokens.filter(Boolean).join(" "));
}

function resolveKnownTrackedMerchant(entry) {
    const searchText = buildTrackedMerchantSearchText(entry);

    if (!searchText) {
        return null;
    }

    return KNOWN_TRACKED_MERCHANTS.find((merchant) => merchant.matchers.some((matcher) => searchText.includes(matcher))) || null;
}

function buildTrackedMerchantLogoUrl(entry, apiBaseUrl = "") {
    const sourceUrl = String(entry?.sourceUrl || entry?.url || "").trim();

    if (!sourceUrl) {
        return "";
    }

    try {
        const parsedUrl = new URL(sourceUrl);
        const faviconUrl = `${parsedUrl.origin}/favicon.ico`;

        if (apiBaseUrl) {
            return `${String(apiBaseUrl).replace(/\/$/, "")}/api/ai/product-image-proxy?url=${encodeURIComponent(faviconUrl)}`;
        }

        return faviconUrl;
    } catch {
        return "";
    }
}

function buildTrackedMerchantMonogram(entry) {
    const merchantLabel = String(entry?.merchantName || "").trim();

    if (merchantLabel) {
        return merchantLabel
            .split(/\s+/)
            .map((part) => part.slice(0, 1).toUpperCase())
            .join("")
            .slice(0, 2);
    }

    const sourceUrl = String(entry?.sourceUrl || entry?.url || "").trim();

    if (!sourceUrl) {
        return "?";
    }

    try {
        const parsedUrl = new URL(sourceUrl);
        return parsedUrl.hostname.replace(/^www\./i, "").slice(0, 1).toUpperCase() || "?";
    } catch {
        return "?";
    }
}

/* ── Debounced price input for the line-by-line editor ── */
function ContractorPriceInput({ className, hasDraftInput, itemKey, manualAmountInput, exactAmount, suggestedExactAmount, onCommit }) {
    const displayValue = hasDraftInput ? manualAmountInput : String(exactAmount);
    const [localValue, setLocalValue] = useState(displayValue);
    const [isFocused, setIsFocused] = useState(false);
    const commitTimerRef = useRef(null);
    const latestValueRef = useRef(localValue);

    useEffect(() => {
        if (!isFocused) {
            setLocalValue(displayValue);
            latestValueRef.current = displayValue;
        }
    }, [displayValue, isFocused]);

    useEffect(() => {
        return () => {
            if (commitTimerRef.current) clearTimeout(commitTimerRef.current);
        };
    }, []);

    return (
        <input
            className={className}
            inputMode="decimal"
            onChange={(event) => {
                const next = event.target.value;
                setLocalValue(next);
                latestValueRef.current = next;
                if (commitTimerRef.current) clearTimeout(commitTimerRef.current);
                commitTimerRef.current = setTimeout(() => {
                    onCommit(itemKey, next);
                }, 350);
            }}
            onFocus={(event) => {
                setIsFocused(true);
                event.target.select();
            }}
            onBlur={() => {
                setIsFocused(false);
                if (commitTimerRef.current) {
                    clearTimeout(commitTimerRef.current);
                    commitTimerRef.current = null;
                }
                onCommit(itemKey, latestValueRef.current);
            }}
            placeholder={String(suggestedExactAmount)}
            spellCheck={false}
            style={{ background: "#ffffff", color: "#1e293b" }}
            type="text"
            value={localValue}
        />
    );
}

/* ── Editable description field for line items ── */
function ContractorLabelInput({ itemKey, originalLabel, labelOverride, language, onCommit }) {
    const effectiveLabel = labelOverride || originalLabel;
    const [localLabel, setLocalLabel] = useState(effectiveLabel);
    const [isEditing, setIsEditing] = useState(false);

    useEffect(() => {
        if (!isEditing) {
            setLocalLabel(effectiveLabel);
        }
    }, [effectiveLabel, isEditing]);

    if (!isEditing) {
        return (
            <span className="estimate-line-label estimate-line-label-editable" onClick={() => setIsEditing(true)} title={language === "en" ? "Click to edit description" : "Cliquer pour modifier la description"}>
                {effectiveLabel}
                {labelOverride ? <span className="estimate-line-label-edited-mark" aria-label={language === "en" ? "Modified" : "Modifié"}>✎</span> : null}
            </span>
        );
    }

    return (
        <input
            autoFocus
            className="estimate-line-label-input"
            onBlur={() => {
                setIsEditing(false);
                const trimmed = localLabel.trim();
                if (trimmed && trimmed !== originalLabel) {
                    onCommit(itemKey, trimmed);
                } else if (!trimmed || trimmed === originalLabel) {
                    onCommit(itemKey, "");
                    setLocalLabel(originalLabel);
                }
            }}
            onChange={(event) => setLocalLabel(event.target.value)}
            onKeyDown={(event) => {
                if (event.key === "Enter") event.target.blur();
                if (event.key === "Escape") {
                    setLocalLabel(effectiveLabel);
                    setIsEditing(false);
                }
            }}
            spellCheck={false}
            style={{ background: "#ffffff", color: "#1e293b" }}
            type="text"
            value={localLabel}
        />
    );
}

/* ── Editable note/subtitle field for line items ── */
function ContractorNoteInput({ itemKey, originalNote, noteOverride, language, defaultNote, onCommit }) {
    const effectiveNote = noteOverride || originalNote || defaultNote;
    const [localNote, setLocalNote] = useState(effectiveNote);
    const [isEditing, setIsEditing] = useState(false);

    useEffect(() => {
        if (!isEditing) {
            setLocalNote(effectiveNote);
        }
    }, [effectiveNote, isEditing]);

    if (!isEditing) {
        return (
            <span className="estimate-line-note estimate-line-note-editable" onClick={() => setIsEditing(true)} title={language === "en" ? "Click to edit note" : "Cliquer pour modifier la note"}>
                {effectiveNote}
                {noteOverride ? <span className="estimate-line-label-edited-mark" aria-label={language === "en" ? "Modified" : "Modifié"}>✎</span> : null}
            </span>
        );
    }

    return (
        <textarea
            autoFocus
            className="estimate-line-note-input"
            onBlur={() => {
                setIsEditing(false);
                const trimmed = localNote.trim();
                const originalFull = originalNote || defaultNote;
                if (trimmed && trimmed !== originalFull) {
                    onCommit(itemKey, trimmed);
                } else {
                    onCommit(itemKey, "");
                    setLocalNote(originalFull);
                }
            }}
            onChange={(event) => setLocalNote(event.target.value)}
            onKeyDown={(event) => {
                if (event.key === "Escape") {
                    setLocalNote(effectiveNote);
                    setIsEditing(false);
                }
            }}
            rows={2}
            spellCheck={false}
            style={{ background: "#ffffff", color: "#374151" }}
            value={localNote}
        />
    );
}

const TrackedMerchantBadge = memo(function TrackedMerchantBadge({ entry, apiBaseUrl = "" }) {
    const knownMerchant = resolveKnownTrackedMerchant(entry);
    const merchantLabel = knownMerchant?.label || String(entry?.merchantName || "").trim();
    const logoUrl = knownMerchant ? "" : buildTrackedMerchantLogoUrl(entry, apiBaseUrl);
    const monogram = knownMerchant?.mark || buildTrackedMerchantMonogram(entry);
    const [hasLogoError, setHasLogoError] = useState(false);

    useEffect(() => {
        setHasLogoError(false);
    }, [logoUrl]);

    if (!merchantLabel && !logoUrl) {
        return null;
    }

    return (
        <span
            className={`tracked-merchant-badge${knownMerchant ? " is-known" : ""}`}
            style={knownMerchant ? {
                "--tracked-merchant-badge-bg": knownMerchant.badgeBackground,
                "--tracked-merchant-badge-border": knownMerchant.badgeBorder,
                "--tracked-merchant-badge-text": knownMerchant.badgeText,
                "--tracked-merchant-badge-mark-bg": knownMerchant.markBackground,
                "--tracked-merchant-badge-mark-text": knownMerchant.markText
            } : undefined}
            title={merchantLabel || "Marchand lié"}
        >
            {!hasLogoError && logoUrl ? (
                <img
                    alt={merchantLabel || "Logo marchand"}
                    className="tracked-merchant-badge-logo"
                    loading="lazy"
                    onError={() => setHasLogoError(true)}
                    src={logoUrl}
                />
            ) : (
                <span aria-hidden="true" className="tracked-merchant-badge-fallback">{monogram}</span>
            )}
            {merchantLabel ? <span className="tracked-merchant-badge-label">{merchantLabel}</span> : null}
        </span>
    );
});

function resolveTrackedProductImage(entry) {
    if (String(entry?.sourceImage || "").trim()) {
        return entry.sourceImage;
    }

    return Array.isArray(entry?.sourceImageCandidates)
        ? entry.sourceImageCandidates.find((candidate) => String(candidate || "").trim()) || ""
        : "";
}

function buildTrackedProductPreviewImageUrl(entry, apiBaseUrl = "") {
    if (!entry || typeof entry !== "object") {
        return "";
    }

    const imageUrl = resolveTrackedProductImage(entry);

    return buildMerchantProductPreviewImageUrl({
        sourceUrl: String(entry?.sourceUrl || entry?.url || "").trim(),
        productUrl: String(entry?.url || entry?.sourceUrl || "").trim(),
        imageSource: imageUrl,
        imageCandidates: Array.isArray(entry?.sourceImageCandidates) ? entry.sourceImageCandidates : []
    }, apiBaseUrl, entry?.sourceUrl || entry?.url || "");
}

function buildComparablePreviewWithEntryImage(entry = {}, preview = null) {
    const entryImageUrl = String(entry?.imageUrl || "").trim();

    if (!entryImageUrl) {
        return preview;
    }

    const basePreview = preview && typeof preview === "object" ? preview : {};

    return {
        ...basePreview,
        sourceUrl: String(basePreview?.sourceUrl || entry?.href || "").trim(),
        productTitle: String(basePreview?.productTitle || entry?.title || "").trim(),
        merchantName: String(basePreview?.merchantName || entry?.supplierName || "").trim(),
        imageSource: String(basePreview?.imageSource || entryImageUrl).trim(),
        imageCandidates: Array.from(new Set([
            entryImageUrl,
            basePreview?.imageSource,
            ...(Array.isArray(basePreview?.imageCandidates) ? basePreview.imageCandidates : [])
        ].map((candidate) => String(candidate || "").trim()).filter(Boolean)))
    };
}

function isComparableExactPriceLabel(value = "") {
    const normalizedValue = String(value || "").trim();

    if (!normalizedValue) {
        return false;
    }

    return !/^(allowance|provision|observé|observe|observed)\b/i.test(normalizedValue);
}

function buildTrackedMaterialReferenceSeed(entry = {}, preview = null, categoryName = "") {
    const sourceUrl = String(entry?.href || preview?.sourceUrl || "").trim();

    if (!sourceUrl) {
        return null;
    }

    const exactPriceLabel = String(preview?.price || "").trim()
        || (isComparableExactPriceLabel(entry?.priceLabel) ? String(entry?.priceLabel || "").trim() : "");
    const priceValue = Number(entry?.priceValue || entry?.price || 0) || 0;
    const sourceImage = String(preview?.imageSource || entry?.imageUrl || "").trim();
    const sourceImageCandidates = Array.from(new Set([
        sourceImage,
        ...(Array.isArray(preview?.imageCandidates) ? preview.imageCandidates : [])
    ].map((candidate) => String(candidate || "").trim()).filter(Boolean)));
    const linkedMaterialCategory = String(entry?.linkedMaterialCategory || entry?.categoryName || categoryName || "").trim();
    const hasImmediateLinkedDetails = Boolean(
        String(preview?.productTitle || entry?.title || entry?.productTitle || entry?.summary || "").trim()
        || String(preview?.merchantName || entry?.supplierName || entry?.merchantName || "").trim()
        || exactPriceLabel
        || priceValue > 0
        || sourceImage
        || Number(preview?.packagePrice || 0) > 0
        || Number(preview?.derivedPricePerSqFt || 0) > 0
    );

    return {
        status: hasImmediateLinkedDetails ? "analyzed" : "pending",
        href: sourceUrl,
        sourceUrl,
        linkedMaterialCategory,
        targetElement: linkedMaterialCategory,
        productTitle: String(preview?.productTitle || entry?.title || entry?.productTitle || entry?.summary || "").trim(),
        merchantName: String(preview?.merchantName || entry?.supplierName || entry?.merchantName || "").trim(),
        sourceImage,
        imageSource: sourceImage,
        imageCandidates: sourceImageCandidates,
        sourceImageCandidates,
        price: exactPriceLabel,
        priceLabel: exactPriceLabel,
        priceValue,
        exactPrice: priceValue,
        priceCurrency: String(preview?.priceCurrency || ((exactPriceLabel || priceValue > 0 || Number(preview?.packagePrice || 0) > 0 || Number(preview?.derivedPricePerSqFt || 0) > 0) ? "CAD" : "")).trim().toUpperCase(),
        packagePrice: Number(preview?.packagePrice || 0) || 0,
        coverageSqFtPerUnit: Number(preview?.coverageSqFtPerUnit || 0) || 0,
        derivedPricePerSqFt: Number(preview?.derivedPricePerSqFt || 0) || 0,
        pricingUnit: String(preview?.pricingUnit || "").trim(),
        pricingSourceText: String(preview?.pricingSourceText || "").trim(),
        summary: String(entry?.visualMatchSummary || entry?.alignmentDetail || entry?.reasonLabel || entry?.detectedSelection || entry?.summary || preview?.pricingSourceText || preview?.description || "").trim()
    };
}

function buildComparableMerchantBadgeEntry(entry, preview = null) {
    const href = String(entry?.href || preview?.sourceUrl || "").trim();

    return {
        merchantName: String(preview?.merchantName || entry?.supplierName || "").trim(),
        sourceUrl: href,
        url: href
    };
}

function buildComparablePreviewPriceLabel(entry, preview, helpers, language = "fr") {
    const directPrice = Number(entry?.price || 0) || 0;

    if (directPrice > 0) {
        return helpers.formatCurrency(directPrice);
    }

    const previewPrice = Number(preview?.price || preview?.packagePrice || 0) || 0;

    if (previewPrice > 0) {
        const formattedPrice = helpers.formatCurrency(previewPrice);
        const currencyCode = String(preview?.priceCurrency || "").trim().toUpperCase();

        return currencyCode && currencyCode !== "CAD" ? `${formattedPrice} ${currencyCode}` : formattedPrice;
    }

    const derivedPricePerSqFt = Number(preview?.derivedPricePerSqFt || 0) || 0;

    if (derivedPricePerSqFt > 0) {
        return `${helpers.formatCurrency(derivedPricePerSqFt)}/${language === "en" ? "sq ft" : "pi²"}`;
    }

    return "";
}

function buildTrackedMaterialPriceLabel(entry, helpers, language = "fr") {
    if (!entry || !helpers || typeof helpers.formatCurrency !== "function") {
        return "";
    }

    if (entry?.price || Number(entry?.exactPrice || 0) > 0) {
        const formattedPrice = String(entry?.price || helpers.formatCurrency(entry?.exactPrice || 0)).trim();
        const currencyCode = String(entry?.priceCurrency || "").trim().toUpperCase();
        const normalizedFormattedPrice = formattedPrice.toUpperCase();

        if (!currencyCode || normalizedFormattedPrice.endsWith(` ${currencyCode}`) || normalizedFormattedPrice === currencyCode) {
            return formattedPrice;
        }

        return `${formattedPrice} ${currencyCode}`.trim();
    }

    if (Number(entry?.derivedPricePerSqFt || 0) > 0) {
        return `${helpers.formatCurrency(entry?.derivedPricePerSqFt || 0)} ${entry?.priceCurrency || "CAD"}/${language === "en" ? "sq ft" : "pi²"}`;
    }

    return "";
}

function hasTrackedMaterialPricingSignal(entry) {
    return Boolean(
        entry
        && (
            String(entry?.price || "").trim()
            || Number(entry?.exactPrice || 0) > 0
            || Number(entry?.packagePrice || 0) > 0
            || Number(entry?.derivedPricePerSqFt || 0) > 0
        )
    );
}

function buildMaterialCardQuantityBadges(categoryName, model, trackedEntry, helpers, language = "fr") {
    const badges = [];
    const normalizedCategory = String(categoryName || "").trim().toLowerCase();
    const unitSqFt = language === "en" ? "sq ft" : "pi²";
    const unitLinFt = language === "en" ? "lin. ft" : "pi. lin.";

    const countertopPreview = model.activeCountertopMeasurementPreview;
    const tileState = model.activeTileMeasurementState;
    const cabinetState = model.activeCabinetMeasurementState;
    const roomMetrics = model.currentSubmissionInputRoomMetrics;

    const TILE_WASTE_FACTOR = 1.10;

    const packagePrice = Number(trackedEntry?.packagePrice || 0) || 0;
    const coverageSqFtPerUnit = Number(trackedEntry?.coverageSqFtPerUnit || 0) || 0;
    const derivedPricePerSqFt = Number(trackedEntry?.derivedPricePerSqFt || 0) || 0;
    const priceCurrency = String(trackedEntry?.priceCurrency || "CAD").trim().toUpperCase() || "CAD";
    const rawUnitLabel = String(trackedEntry?.pricingUnit || "").trim().toLowerCase();
    const unitLabel = rawUnitLabel && !["box", "boxes"].includes(rawUnitLabel) ? rawUnitLabel : (language === "en" ? "box" : "boîte");
    const pluralUnitLabel = language === "en" ? "boxes" : "boîtes";
    const formatPrice = (amount) => helpers && typeof helpers.formatCurrency === "function" ? helpers.formatCurrency(amount) : `${amount.toFixed(2)} $`;

    const addTileSurfaceBadges = (rawAreaSqFt, surfaceLabel) => {
        if (rawAreaSqFt <= 0) return;

        const areaWithWaste = Math.ceil(rawAreaSqFt * TILE_WASTE_FACTOR);
        badges.push({ label: surfaceLabel ? `${surfaceLabel} +10%` : `${unitSqFt} +10%`, value: String(areaWithWaste), isSurfaceArea: true, rawAreaSqFt, isOverridden: measurementOverrideSqFt > 0 });

        if (coverageSqFtPerUnit > 0) {
            const computedUnits = Math.max(1, Math.ceil(areaWithWaste / coverageSqFtPerUnit));
            const quantityOverride = Number(trackedEntry?.quantityOverride || 0) || 0;
            const unitsNeeded = quantityOverride > 0 ? quantityOverride : computedUnits;
            badges.push({ label: `${coverageSqFtPerUnit} ${unitSqFt}/${unitLabel}`, value: `${unitsNeeded} ${unitsNeeded > 1 ? pluralUnitLabel : unitLabel}`, isOverridden: quantityOverride > 0 });

            if (packagePrice > 0) {
                const totalCost = unitsNeeded * packagePrice;
                badges.push({ label: language === "en" ? "material total" : "total matériau", value: formatPrice(totalCost), tone: "accent" });
            }
        } else if (derivedPricePerSqFt > 0) {
            const totalCost = areaWithWaste * derivedPricePerSqFt;
            badges.push({ label: `${formatPrice(derivedPricePerSqFt)}/${unitSqFt}`, value: formatPrice(totalCost), tone: "accent" });
        }
    };
    const roomMeasOverrides = model.activeTrackedMaterialProductsState?.measurementOverrides || {};
    const normalizedCatKey = normalizeTrackedBoardCategoryName(categoryName);
    const roomLevelOverride = Number(roomMeasOverrides[normalizedCatKey] || 0) || 0;
    const entryLevelOverride = Number(trackedEntry?.measurementOverrideSqFt || 0) || 0;
    const measurementOverrideSqFt = roomLevelOverride > 0 ? roomLevelOverride : entryLevelOverride;

    if (normalizedCategory.includes("comptoir") || normalizedCategory.includes("countertop")) {
        const rawArea = Number(countertopPreview?.effectiveSurfaceAreaSqFt || 0);
        const area = measurementOverrideSqFt > 0 ? measurementOverrideSqFt : rawArea;
        if (area > 0) {
            badges.push({ label: unitSqFt, value: area.toFixed(1), isOverridden: measurementOverrideSqFt > 0, isSurfaceArea: true, rawAreaSqFt: area });
            if (derivedPricePerSqFt > 0) {
                badges.push({ label: `${formatPrice(derivedPricePerSqFt)}/${unitSqFt}`, value: formatPrice(area * derivedPricePerSqFt), tone: "accent" });
            }
        }
    } else if (normalizedCategory.includes("dosseret") || normalizedCategory.includes("backsplash")) {
        const rawArea = Number(tileState?.backsplashAreaSqFt || 0);
        const area = measurementOverrideSqFt > 0 ? measurementOverrideSqFt : rawArea;
        addTileSurfaceBadges(area, null);
    } else if (normalizedCategory.includes("plancher") || normalizedCategory.includes("floor") || normalizedCategory.includes("couvre-sol")) {
        const floorArea = Number(tileState?.floorAreaSqFt || 0);
        const roomArea = Number(roomMetrics?.areaSqFt || 0);
        const rawArea = floorArea > 0 ? floorArea : roomArea;
        const area = measurementOverrideSqFt > 0 ? measurementOverrideSqFt : rawArea;
        addTileSurfaceBadges(area, null);
    } else if (normalizedCategory.includes("murale") || normalizedCategory.includes("wall tile") || normalizedCategory.includes("céramique mur")) {
        const rawWallArea = Number(tileState?.wallAreaSqFt || 0);
        const wallArea = measurementOverrideSqFt > 0 ? measurementOverrideSqFt : rawWallArea;
        addTileSurfaceBadges(wallArea, language === "en" ? "wall" : "mur");
        const showerArea = Number(tileState?.showerWallAreaSqFt || 0);
        if (showerArea > 0 && showerArea !== wallArea) {
            badges.push({ label: language === "en" ? "incl. shower" : "incl. douche", value: `${Math.ceil(showerArea * TILE_WASTE_FACTOR)} ${unitSqFt}` });
        }
    } else if (normalizedCategory.includes("armoire") || normalizedCategory.includes("cabinet")) {
        const lowerFeet = Number(cabinetState?.lowerLinearFeet || 0);
        const upperFeet = Number(cabinetState?.upperLinearFeet || 0);
        if (lowerFeet > 0) {
            badges.push({ label: language === "en" ? "lower" : "bas", value: `${lowerFeet.toFixed(1)} ${unitLinFt}` });
        }
        if (upperFeet > 0) {
            badges.push({ label: language === "en" ? "upper" : "hauts", value: `${upperFeet.toFixed(1)} ${unitLinFt}` });
        }
    } else if (normalizedCategory.includes("tuile") || normalizedCategory.includes("tile") || normalizedCategory.includes("céramique")) {
        const floorArea = Number(tileState?.floorAreaSqFt || 0);
        const wallArea = Number(tileState?.wallAreaSqFt || 0);
        if (floorArea > 0) {
            addTileSurfaceBadges(floorArea, language === "en" ? "floor" : "sol");
        }
        if (wallArea > 0) {
            addTileSurfaceBadges(wallArea, language === "en" ? "wall" : "mur");
        }
    }

    if (normalizedCategory.includes("tuile") || normalizedCategory.includes("tile") || normalizedCategory.includes("céramique") || normalizedCategory.includes("murale")) {
        const nicheCount = Number(tileState?.nicheCount || 0);
        if (nicheCount > 0) {
            badges.push({ label: language === "en" ? "niches" : "niches", value: String(nicheCount) });
        }
        const complexCutCount = Number(tileState?.complexCutCount || 0);
        if (complexCutCount > 0) {
            badges.push({ label: language === "en" ? "complex cuts" : "coupes complexes", value: String(complexCutCount) });
        }
    }

    return badges;
}

function mergeComparableProductPreview(basePreview = null, fallbackPreview = null) {
    if (!basePreview) {
        return fallbackPreview;
    }

    if (!fallbackPreview) {
        return basePreview;
    }

    const imageCandidates = Array.from(new Set([
        ...(Array.isArray(basePreview?.imageCandidates) ? basePreview.imageCandidates : []),
        ...(Array.isArray(fallbackPreview?.imageCandidates) ? fallbackPreview.imageCandidates : [])
    ].map((candidate) => String(candidate || "").trim()).filter(Boolean)));

    return {
        sourceUrl: String(basePreview?.sourceUrl || fallbackPreview?.sourceUrl || "").trim(),
        productTitle: String(basePreview?.productTitle || fallbackPreview?.productTitle || "").trim(),
        merchantName: String(basePreview?.merchantName || fallbackPreview?.merchantName || "").trim(),
        description: String(basePreview?.description || fallbackPreview?.description || "").trim(),
        imageSource: String(basePreview?.imageSource || fallbackPreview?.imageSource || imageCandidates[0] || "").trim(),
        imageCandidates,
        price: String(basePreview?.price || fallbackPreview?.price || "").trim(),
        priceCurrency: String(basePreview?.priceCurrency || fallbackPreview?.priceCurrency || "").trim().toUpperCase(),
        packagePrice: Number(basePreview?.packagePrice || 0) || Number(fallbackPreview?.packagePrice || 0) || 0,
        coverageSqFtPerUnit: Number(basePreview?.coverageSqFtPerUnit || 0) || Number(fallbackPreview?.coverageSqFtPerUnit || 0) || 0,
        derivedPricePerSqFt: Number(basePreview?.derivedPricePerSqFt || 0) || Number(fallbackPreview?.derivedPricePerSqFt || 0) || 0,
        pricingUnit: String(basePreview?.pricingUnit || fallbackPreview?.pricingUnit || "").trim(),
        pricingSourceText: String(basePreview?.pricingSourceText || fallbackPreview?.pricingSourceText || "").trim(),
        availability: String(basePreview?.availability || fallbackPreview?.availability || "").trim()
    };
}

function buildComparableProductPreviewRequestKey(productUrl = "") {
    return String(productUrl || "").trim();
}

const PRODUCT_PREVIEW_MAX_CONCURRENT = 1;
let _productPreviewActiveCount = 0;
const _productPreviewQueue = [];

function _drainProductPreviewQueue() {
    while (_productPreviewActiveCount < PRODUCT_PREVIEW_MAX_CONCURRENT && _productPreviewQueue.length > 0) {
        const next = _productPreviewQueue.shift();
        _productPreviewActiveCount++;
        next.run().finally(() => {
            _productPreviewActiveCount--;
            _drainProductPreviewQueue();
        });
    }
}

async function requestComparableProductPreview(productUrl, apiBaseUrl = "") {
    const requestKey = buildComparableProductPreviewRequestKey(productUrl);

    if (!requestKey) {
        return {
            preview: null,
            resolvedApiBaseUrl: String(apiBaseUrl || getStoredApiBaseUrl() || DEFAULT_API_BASE_URL).trim()
        };
    }

    if (comparableProductPreviewCache.has(requestKey)) {
        return comparableProductPreviewCache.get(requestKey);
    }

    if (comparableProductPreviewRequestCache.has(requestKey)) {
        return comparableProductPreviewRequestCache.get(requestKey);
    }

    const requestPromise = new Promise((resolve, reject) => {
        const runRequest = () => {
            const previewBaseUrl = String(apiBaseUrl || getStoredApiBaseUrl() || DEFAULT_API_BASE_URL).trim();
            const controller = new AbortController();
            const timeoutId = setTimeout(() => controller.abort(), 6000);
            return getAuthHeaders().then(authHeaders =>
                fetch(`${previewBaseUrl}/api/ai/product-reference-preview?url=${encodeURIComponent(requestKey)}`, {
                    signal: controller.signal,
                    headers: { ...authHeaders }
                })
            )
                .then(r => r.ok ? r.json() : Promise.reject(new Error(r.status + '')))
                .then(result => resolve({ result, baseUrl: previewBaseUrl }))
                .catch(reject)
                .finally(() => clearTimeout(timeoutId));
        };

        _productPreviewQueue.push({ run: runRequest });
        _drainProductPreviewQueue();
    })
        .then(({ result, baseUrl }) => {
            const resolvedPreview = mergeComparableProductPreview(
                normalizeMerchantProductPreview(result?.preview || null),
                normalizeMerchantProductPreview(buildComparableProductImageBankPreview(requestKey))
            );
            const resolvedEntry = {
                preview: resolvedPreview,
                resolvedApiBaseUrl: String(baseUrl || apiBaseUrl || getStoredApiBaseUrl() || DEFAULT_API_BASE_URL).trim()
            };

            if (resolvedPreview) {
                if (comparableProductPreviewCache.size >= COMPARABLE_PREVIEW_CACHE_LIMIT) {
                    const oldestKey = comparableProductPreviewCache.keys().next().value;
                    comparableProductPreviewCache.delete(oldestKey);
                }
                comparableProductPreviewCache.set(requestKey, resolvedEntry);
            }

            return resolvedEntry;
        })
        .catch(() => ({
            preview: normalizeMerchantProductPreview(buildComparableProductImageBankPreview(requestKey)),
            resolvedApiBaseUrl: String(getStoredApiBaseUrl() || apiBaseUrl || DEFAULT_API_BASE_URL).trim()
        }))
        .finally(() => {
            comparableProductPreviewRequestCache.delete(requestKey);
        });

    comparableProductPreviewRequestCache.set(requestKey, requestPromise);
    return requestPromise;
}

function useComparableProductPreview(productUrl, apiBaseUrl = "") {
    const requestKey = buildComparableProductPreviewRequestKey(productUrl);
    const cachedPreviewEntry = requestKey && comparableProductPreviewCache.has(requestKey)
        ? comparableProductPreviewCache.get(requestKey)
        : null;
    const fallbackApiBaseUrl = String(apiBaseUrl || getStoredApiBaseUrl() || DEFAULT_API_BASE_URL).trim();
    const [preview, setPreview] = useState(() => cachedPreviewEntry?.preview || null);
    const [resolvedApiBaseUrl, setResolvedApiBaseUrl] = useState(() => cachedPreviewEntry?.resolvedApiBaseUrl || fallbackApiBaseUrl);
    const [isLoading, setIsLoading] = useState(() => Boolean(requestKey) && !cachedPreviewEntry);

    useEffect(() => {
        let isCurrent = true;

        if (!requestKey) {
            setPreview(null);
            setResolvedApiBaseUrl(fallbackApiBaseUrl);
            setIsLoading(false);
            return () => {
                isCurrent = false;
            };
        }

        if (comparableProductPreviewCache.has(requestKey)) {
            const cachedEntry = comparableProductPreviewCache.get(requestKey);
            setPreview(cachedEntry?.preview || null);
            setResolvedApiBaseUrl(cachedEntry?.resolvedApiBaseUrl || fallbackApiBaseUrl);
            setIsLoading(false);
            return () => {
                isCurrent = false;
            };
        }

        setIsLoading(true);

        requestComparableProductPreview(productUrl, apiBaseUrl).then(({ preview: nextPreview, resolvedApiBaseUrl: nextApiBaseUrl }) => {
            if (!isCurrent) {
                return;
            }

            setPreview(nextPreview);
            setResolvedApiBaseUrl(nextApiBaseUrl || fallbackApiBaseUrl);
            setIsLoading(false);
        });

        return () => {
            isCurrent = false;
        };
    }, [apiBaseUrl, fallbackApiBaseUrl, productUrl, requestKey]);

    return {
        preview,
        isLoading,
        resolvedApiBaseUrl
    };
}

// ── Live merchant product search hook ─────────────────────────────────────────
const _merchantLiveSearchCache = new Map(); // key: `${merchants.join(",")}:${query}`

function useMerchantLiveSearch(query, merchantIds = [], apiBaseUrl = "", enabled = true) {
    const cacheKey = `${merchantIds.sort().join(",")}:${String(query || "").trim()}`;
    const [results, setResults] = useState(() => _merchantLiveSearchCache.get(cacheKey) || null);
    const [isLoading, setIsLoading] = useState(false);
    const [hasFetched, setHasFetched] = useState(() => _merchantLiveSearchCache.has(cacheKey));
    const mountedRef = useRef(true);

    useEffect(() => {
        mountedRef.current = true;
        return () => { mountedRef.current = false; };
    }, []);

    useEffect(() => {
        if (!enabled || !query || !query.trim() || merchantIds.length === 0) return;

        const key = `${merchantIds.slice().sort().join(",")}:${query.trim()}`;

        if (_merchantLiveSearchCache.has(key)) {
            setResults(_merchantLiveSearchCache.get(key));
            setHasFetched(true);
            return;
        }

        setIsLoading(true);

        const effectiveBase = String(apiBaseUrl || getStoredApiBaseUrl() || DEFAULT_API_BASE_URL).trim();

        requestApiWithBaseUrlFallback(
            effectiveBase,
            "/api/ai/merchant-product-search",
            {
                method: "POST",
                headers: { "Content-Type": "application/json", ...getAuthHeaders() },
                body: JSON.stringify({ query: query.trim(), merchants: merchantIds, maxPerMerchant: 3 })
            }
        )
            .then((resp) => resp.json())
            .then((data) => {
                if (!mountedRef.current) return;

                if (data?.success && data?.results) {
                    _merchantLiveSearchCache.set(key, data.results);
                    setResults(data.results);
                }
            })
            .catch(() => { /* silently ignore — fallback to link-only */ })
            .finally(() => {
                if (!mountedRef.current) return;
                setIsLoading(false);
                setHasFetched(true);
            });
    }, [query, merchantIds.join(","), apiBaseUrl, enabled]); // eslint-disable-line react-hooks/exhaustive-deps

    return { results, isLoading, hasFetched };
}

const ComparableCategoryMediaCue = memo(function ComparableCategoryMediaCue({
    badgeText = "",
    categoryName = "",
    title = "",
    detectedSelection = "",
    generatedSearchQuery = "",
    isLoading = false,
    language = "fr"
}) {
    const primaryLabel = String(categoryName || title || (language === "en" ? "Merchant section" : "Section marchande")).trim();
    const safeBadgeText = String(badgeText || "").trim();
    const secondaryLabel = isLoading
        ? (language === "en" ? "Merchant image loading" : "Image marchande en chargement")
        : (language === "en" ? "Visual cue for this finish group" : "Repère visuel pour ce poste");
    const illustrationUrl = buildComparableCategoryIllustrationDataUrl({
        categoryName,
        title,
        detectedSelection,
        generatedSearchQuery
    });

    return (
        <span className="comparable-product-media-placeholder comparable-product-media-placeholder-visual">
            <img alt="" aria-hidden="true" className="comparable-product-media-category-visual" loading="lazy" src={illustrationUrl} />
            {safeBadgeText && safeBadgeText !== "?" ? <span className="comparable-product-media-placeholder-badge">{safeBadgeText}</span> : null}
            <span className="comparable-product-media-placeholder-copy comparable-product-media-placeholder-copy-strong">{primaryLabel}</span>
            <span className="comparable-product-media-placeholder-copy comparable-product-media-placeholder-copy-secondary">{secondaryLabel}</span>
        </span>
    );
});

const ComparableMarketSectionHero = memo(function ComparableMarketSectionHero({ apiBaseUrl = "", categoryName = "", language = "fr", product = {} }) {
    const sampleEntries = Array.isArray(product?.sampleEntries) ? product.sampleEntries : [];
    const supplierLinks = Array.isArray(product?.links) ? product.links : [];
    const featuredEntry = filterProductLikeMerchantReferences([
        ...sampleEntries,
        ...supplierLinks
    ], product)[0] || null;
    const { preview, isLoading, resolvedApiBaseUrl } = useComparableProductPreview(featuredEntry?.href, apiBaseUrl);
    const effectivePreview = buildComparablePreviewWithEntryImage(featuredEntry, preview);
    const previewImageUrl = buildMerchantProductPreviewImageUrl(effectivePreview, resolvedApiBaseUrl, featuredEntry?.href || "");
    const merchantBadgeEntry = buildComparableMerchantBadgeEntry({
        supplierName: featuredEntry?.supplierName,
        href: featuredEntry?.href
    }, effectivePreview);
    const heroBadgeText = buildTrackedMerchantMonogram(merchantBadgeEntry);
    const visualLabel = String(categoryName || product?.title || (language === "en" ? "Merchant section" : "Section marchande")).trim();
    const visualDetail = String(
        product?.detectedSelection
        || preview?.merchantName
        || featuredEntry?.supplierName
        || product?.localSupplierSummary
        || product?.generatedSearchQuery
        || ""
    ).trim() || (language === "en"
        ? `${getComparableMerchantCueCount(product)} merchant cues`
        : `${getComparableMerchantCueCount(product)} repères marchands`);
    const visualCueLabel = previewImageUrl
        ? (language === "en" ? "Visual lane" : "Voie visuelle")
        : (isLoading ? (language === "en" ? "Loading cue" : "Chargement visuel") : (language === "en" ? "Section cue" : "Repère section"));
    const illustrationUrl = buildComparableCategoryIllustrationDataUrl({
        categoryName,
        title: product?.title,
        detectedSelection: product?.detectedSelection,
        generatedSearchQuery: product?.generatedSearchQuery
    });
    const heroContent = (
        <>
            {previewImageUrl ? (
                <img alt={visualLabel} className="comparable-market-card-hero-media" loading="lazy" referrerPolicy="no-referrer" src={previewImageUrl} />
            ) : (
                <img alt="" aria-hidden="true" className="comparable-market-card-hero-illustration" loading="lazy" src={illustrationUrl} />
            )}
            <span className="comparable-market-card-hero-pill">{visualCueLabel}</span>
            {heroBadgeText && heroBadgeText !== "?" ? <span className="comparable-market-card-hero-badge">{heroBadgeText}</span> : null}
            <div className="comparable-market-card-hero-overlay">
                <strong>{visualLabel}</strong>
                <span>{visualDetail}</span>
            </div>
        </>
    );

    if (featuredEntry?.href) {
        return (
            <a className={`comparable-market-card-hero-shell${previewImageUrl ? " has-preview" : " is-illustrated"}`} href={featuredEntry.href} rel="noreferrer" target="_blank">
                {heroContent}
            </a>
        );
    }

    return <div className={`comparable-market-card-hero-shell${previewImageUrl ? " has-preview" : " is-illustrated"}`}>{heroContent}</div>;
});

const ComparableProductPreviewCard = memo(function ComparableProductPreviewCard({ actions, apiBaseUrl = "", entry, helpers, inferredTrackedCategory = "", language = "fr", productTitle = "" }) {
    const { preview, isLoading, resolvedApiBaseUrl } = useComparableProductPreview(entry?.href, apiBaseUrl);
    const effectivePreview = buildComparablePreviewWithEntryImage(entry, preview);
    const previewImageUrl = buildMerchantProductPreviewImageUrl(effectivePreview, resolvedApiBaseUrl, entry?.href || "");
    const merchantBadgeEntry = buildComparableMerchantBadgeEntry(entry, effectivePreview);
    const displayTitle = String(entry?.title || effectivePreview?.productTitle || productTitle || (language === "en" ? "Recommended product" : "Produit recommandé")).trim();
    const priceLabel = buildComparablePreviewPriceLabel(entry, effectivePreview, helpers, language);
    const note = String(entry?.note || effectivePreview?.pricingSourceText || effectivePreview?.description || "").trim();

    return (
        <article className="comparable-product-card">
            <a className={`comparable-product-media-shell${previewImageUrl ? "" : " is-placeholder"}`} href={entry.href} rel="noreferrer" target="_blank">
                {previewImageUrl ? (
                    <img alt={displayTitle} className="comparable-product-media" loading="lazy" referrerPolicy="no-referrer" src={previewImageUrl} />
                ) : (
                    <ComparableCategoryMediaCue
                        badgeText={buildTrackedMerchantMonogram(merchantBadgeEntry)}
                        categoryName={inferredTrackedCategory}
                        isLoading={isLoading}
                        language={language}
                        title={displayTitle}
                    />
                )}
                <span className="comparable-product-media-pill">{previewImageUrl ? (language === "en" ? "Merchant preview" : "Aperçu marchand") : (isLoading ? (language === "en" ? "Loading" : "Chargement") : (language === "en" ? "Section cue" : "Repère section"))}</span>
            </a>
            <div className="comparable-product-card-body">
                <div className="comparable-product-card-topline">
                    <TrackedMerchantBadge apiBaseUrl={apiBaseUrl} entry={merchantBadgeEntry} />
                    {priceLabel ? <span className="comparable-product-card-price">{priceLabel}</span> : null}
                </div>
                <strong className="comparable-product-card-title">{displayTitle}</strong>
                {note ? <p className="comparable-product-card-note">{note}</p> : null}
                <div className="comparable-product-card-actions">
                    <a className="secondary-action-button" href={entry.href} rel="noreferrer" target="_blank">{language === "en" ? "Open" : "Ouvrir"}</a>
                    {inferredTrackedCategory && entry.href ? (
                        <button className="secondary-action-button" onClick={() => actions.onTrackMaterialProduct(inferredTrackedCategory, entry.href, "market-reference", buildTrackedMaterialReferenceSeed(entry, effectivePreview, inferredTrackedCategory))} type="button">
                            {language === "en" ? "Link" : "Lier"}
                        </button>
                    ) : null}
                </div>
            </div>
        </article>
    );
});

const ComparableSupplierLinkCard = memo(function ComparableSupplierLinkCard({ actions, apiBaseUrl = "", inferredTrackedCategory = "", language = "fr", link, searchQuery = "" }) {
    if (!link?.href) {
        return null;
    }

    const merchantId = String(link?.supplierId || "").trim();
    const { results, isLoading } = useMerchantLiveSearch(
        searchQuery,
        merchantId ? [merchantId] : [],
        apiBaseUrl,
        Boolean(searchQuery && merchantId)
    );

    const liveProducts = (results && merchantId && Array.isArray(results[merchantId]))
        ? results[merchantId]
        : [];

    const merchantBadgeEntry = buildComparableMerchantBadgeEntry({
        supplierName: link?.supplierName,
        href: link?.href
    }, null);
    const displayTitle = String(link?.supplierName || (language === "en" ? "Merchant lane" : "Voie marchande")).trim();
    const detailNote = String(link?.reasonLabel || "").trim();
    const sourceLabel = shortenTrackedUrl(link?.href || "");

    if (liveProducts.length > 0) {
        return (
            <div className="merchant-live-lane">
                <div className="merchant-live-lane-header">
                    <TrackedMerchantBadge apiBaseUrl={apiBaseUrl} entry={merchantBadgeEntry} />
                    <strong className="merchant-live-lane-name">{displayTitle}</strong>
                    {detailNote ? <span className="merchant-live-lane-reason">{detailNote}</span> : null}
                    <a className="merchant-live-lane-see-all" href={link.href} rel="noreferrer" target="_blank">
                        {language === "en" ? "See all →" : "Voir tout →"}
                    </a>
                </div>
                <div className="merchant-live-product-grid">
                    {liveProducts.map((product, idx) => (
                        <MerchantLiveProductCard
                            actions={actions}
                            inferredTrackedCategory={inferredTrackedCategory}
                            key={`${merchantId}-${idx}`}
                            language={language}
                            product={product}
                        />
                    ))}
                </div>
            </div>
        );
    }

    return (
        <article className="supplier-link-row comparable-supplier-card">
            <div className="comparable-supplier-card-body">
                <div className="comparable-supplier-card-copy">
                    <div className="comparable-supplier-card-topline">
                        <TrackedMerchantBadge apiBaseUrl={apiBaseUrl} entry={merchantBadgeEntry} />
                        <span className="material-card-recommendation-pill">
                            {isLoading
                                ? (language === "en" ? "Loading products…" : "Chargement produits…")
                                : (language === "en" ? "Merchant lane" : "Voie marchande")}
                        </span>
                    </div>
                    <strong className="comparable-supplier-card-title">{displayTitle}</strong>
                    {detailNote ? <p className="comparable-supplier-card-reason">{detailNote}</p> : null}
                    {sourceLabel ? <p className="comparable-supplier-card-url">{sourceLabel}</p> : null}
                </div>
                <div className="comparable-supplier-card-actions">
                    <a className="secondary-action-button" href={link.href} rel="noreferrer" target="_blank">{language === "en" ? "Open" : "Ouvrir"}</a>
                    {inferredTrackedCategory && link?.href ? (
                        <button className="secondary-action-button" onClick={() => actions.onTrackMaterialProduct(inferredTrackedCategory, link.href, "market-reference")} type="button">
                            {language === "en" ? "Link" : "Lier"}
                        </button>
                    ) : null}
                </div>
            </div>
        </article>
    );
});

// ── Live product card — shown when backend returns actual products ─────────────
const MerchantLiveProductCard = memo(function MerchantLiveProductCard({ actions, inferredTrackedCategory = "", language = "fr", product }) {
    if (!product?.productUrl) return null;

    const name = String(product.name || "").trim();
    const price = String(product.price || "").trim();
    const imageUrl = String(product.imageUrl || "").trim();
    const productUrl = String(product.productUrl || "").trim();

    return (
        <article className="merchant-live-product-card">
            <a className={`merchant-live-product-media-shell${imageUrl ? "" : " is-empty"}`} href={productUrl} rel="noreferrer" target="_blank">
                {imageUrl ? (
                    <img
                        alt={name}
                        className="merchant-live-product-media"
                        loading="lazy"
                        referrerPolicy="no-referrer"
                        src={imageUrl}
                    />
                ) : (
                    <span className="merchant-live-product-media-placeholder" aria-hidden="true">🏷️</span>
                )}
                {price ? <span className="merchant-live-product-price-badge">{price}</span> : null}
            </a>
            <div className="merchant-live-product-copy">
                <strong className="merchant-live-product-name">{name}</strong>
                <div className="merchant-live-product-actions">
                    <a className="secondary-action-button" href={productUrl} rel="noreferrer" target="_blank">
                        {language === "en" ? "View" : "Voir"}
                    </a>
                    {inferredTrackedCategory && productUrl ? (
                        <button
                            className="secondary-action-button"
                            onClick={() => actions.onTrackMaterialProduct(
                                inferredTrackedCategory,
                                productUrl,
                                "market-reference",
                                { productTitle: name, imageSource: imageUrl, price, merchantName: product.merchantName || "" }
                            )}
                            type="button"
                        >
                            {language === "en" ? "Link" : "Lier"}
                        </button>
                    ) : null}
                </div>
            </div>
        </article>
    );
});

const MATERIAL_CATEGORY_ICONS = {
    armoires: "🗄️", comptoirs: "🪨", dosserets: "🔲", dosseret: "🔲",
    plancher: "🪵", évier: "🚰", robinetterie: "🚿", poignées: "🔘",
    luminaires: "💡", luminaire: "💡", éclairage: "💡", peinture: "🎨",
    tuiles: "🧱", céramique: "🧱", miroir: "🪞", miroirs: "🪞",
    vanité: "🪞", toilette: "🚽", baignoire: "🛁", douche: "🚿",
    fenêtres: "🪟", rideaux: "🪟", stores: "🪟", moulures: "📏",
    quincaillerie: "🔩", accessoires: "✨", rangement: "📦",
    ventilation: "🌀", hotte: "🌀", électroménagers: "🏠",
    default: "🏷️"
};

function getMaterialCategoryIcon(categoryName) {
    const key = String(categoryName || "").trim().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    for (const [k, v] of Object.entries(MATERIAL_CATEGORY_ICONS)) {
        const norm = k.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
        if (key.includes(norm) || norm.includes(key)) return v;
    }
    return MATERIAL_CATEGORY_ICONS.default;
}

const TrackedMaterialSpotlightCard = memo(function TrackedMaterialSpotlightCard({ apiBaseUrl = "", entry, helpers, language = "fr", revealDelayMs = 120 }) {
    const trackedImageUrl = buildTrackedProductPreviewImageUrl(entry, apiBaseUrl);
    const trackedStatus = String(entry?.status || "pending").trim().toLowerCase() || "pending";
    const trackedPriceLabel = buildTrackedMaterialPriceLabel(entry, helpers, language);
    const placeholderMark = buildTrackedMaterialSummaryPlaceholderMark(entry, entry?.categoryName || "");

    return (
        <article className="material-board-spotlight-card material-board-stage-reveal" key={entry.id} style={{ "--board-reveal-delay": `${revealDelayMs}ms` }}>
            <div className={`material-board-spotlight-media-shell${trackedImageUrl ? "" : " is-placeholder"}`}>
                {trackedImageUrl ? (
                    <img alt={entry.productTitle || entry.categoryName || (language === "en" ? "Tracked product" : "Produit lié")} className="material-board-spotlight-media" loading="lazy" referrerPolicy="no-referrer" src={trackedImageUrl} />
                ) : (
                    <span aria-hidden="true" className="material-board-spotlight-media-placeholder">
                        <span className="material-board-spotlight-media-placeholder-mark">{placeholderMark}</span>
                    </span>
                )}
                {trackedPriceLabel ? <span className="material-board-spotlight-price">{trackedPriceLabel}</span> : null}
            </div>
            <div className="material-board-spotlight-copy">
                <div className="material-board-spotlight-topline">
                    <span className="material-board-spotlight-category">{entry.categoryName || (language === "en" ? "Tracked product" : "Produit lié")}</span>
                    <span className={`tracked-material-status-pill status-${trackedStatus}`}>{buildTrackedProductStatusLabel(entry, language)}</span>
                </div>
                <strong>{entry.productTitle || entry.summary || entry.categoryName || (language === "en" ? "Tracked product" : "Produit lié")}</strong>
                <p>{entry.summary || entry.merchantName || shortenTrackedUrl(entry.sourceUrl || entry.url)}</p>
            </div>
        </article>
    );
});

const MaterialCardPrimaryRecommendationCard = memo(function MaterialCardPrimaryRecommendationCard({ actions, apiBaseUrl = "", helpers, isMaterialCardExpanded = false, itemCategoryName = "", language = "fr", recommendation, trackedEntry = null }) {
    const { preview, isLoading, resolvedApiBaseUrl } = useComparableProductPreview(recommendation?.href, apiBaseUrl);
    const effectivePreview = buildComparablePreviewWithEntryImage(recommendation, preview);
    const previewImageUrl = buildMerchantProductPreviewImageUrl(effectivePreview, resolvedApiBaseUrl, recommendation?.href || "");
    const merchantBadgeEntry = buildComparableMerchantBadgeEntry({
        supplierName: recommendation?.supplierName,
        href: recommendation?.href
    }, effectivePreview);
    const recommendationPriceLabel = buildStudioDossierRecommendationPriceLabel(recommendation, helpers, language);
    const displayTitle = String(recommendation?.title || effectivePreview?.productTitle || (language === "en" ? "Primary merchant pick" : "Choix marchand principal")).trim();
    const displayContext = String(recommendation?.visualMatchSummary || recommendation?.alignmentDetail || recommendation?.reasonLabel || recommendation?.detectedSelection || "").trim();
    const isCompactRecommendationCard = !isMaterialCardExpanded;
    const recommendationMetaLine = [recommendation?.supplierName || effectivePreview?.merchantName || "", recommendationPriceLabel].filter(Boolean).join(" • ");
    const recommendationTitle = isCompactRecommendationCard ? compactStudioText(displayTitle, 88) : displayTitle;

    if (!recommendation?.href) {
        return null;
    }

    const recommendationMedia = (
        <a className={`material-card-recommendation-media-shell${previewImageUrl ? "" : " is-placeholder"}${isCompactRecommendationCard ? " is-compact" : ""}`} href={recommendation.href} rel="noreferrer" target="_blank">
            {previewImageUrl ? (
                <img alt={displayTitle} className="material-card-recommendation-media" loading="lazy" referrerPolicy="no-referrer" src={previewImageUrl} />
            ) : (
                <ComparableCategoryMediaCue
                    badgeText={buildTrackedMerchantMonogram(merchantBadgeEntry)}
                    categoryName={itemCategoryName || recommendation?.categoryName}
                    detectedSelection={recommendation?.detectedSelection}
                    generatedSearchQuery={recommendation?.generatedSearchQuery}
                    isLoading={isLoading}
                    language={language}
                    title={displayTitle}
                />
            )}
            <span className="material-card-recommendation-media-pill">{previewImageUrl ? (language === "en" ? "Product photo" : "Photo produit") : (isLoading ? (language === "en" ? "Loading" : "Chargement") : (language === "en" ? "Product cue" : "Repere produit"))}</span>
        </a>
    );

    if (isCompactRecommendationCard) {
        return (
            <div className={`material-card-recommendation-shell${recommendation.isAlreadyLinked ? " is-linked" : ""} is-collapsed`}>
                <div className="material-card-recommendation-compact">
                    {recommendationMedia}
                    <div className="material-card-recommendation-compact-copy">
                        <div className="material-card-recommendation-topline">
                            {recommendation.visualMatchLabel ? <span className="material-card-recommendation-pill">{recommendation.visualMatchLabel}</span> : null}
                            {recommendation.alternateCount > 0
                                ? <span className="material-card-recommendation-pill">{language === "en" ? `+${recommendation.alternateCount} alternates` : `+${recommendation.alternateCount} variantes`}</span>
                                : recommendation.alignmentLabel
                                    ? <span className={`material-card-recommendation-pill tone-${recommendation.alignmentTone || "watch"}`}>{recommendation.alignmentLabel}</span>
                                    : null}
                        </div>
                        <strong title={displayTitle}>{recommendationTitle}</strong>
                        {recommendationMetaLine ? <p title={recommendationMetaLine}>{recommendationMetaLine}</p> : null}
                        <div className="material-card-recommendation-compact-actions">
                            <TrackedMerchantBadge apiBaseUrl={resolvedApiBaseUrl} entry={merchantBadgeEntry} />
                            {!recommendation.isAlreadyLinked ? (
                                <button
                                    className="secondary-action-button material-card-recommendation-quick-link"
                                    onClick={(e) => { e.stopPropagation(); actions.onTrackMaterialProduct(itemCategoryName, recommendation.href, "market-primary", buildTrackedMaterialReferenceSeed(recommendation, effectivePreview, itemCategoryName)); }}
                                    type="button"
                                >
                                    {trackedEntry
                                        ? (language === "en" ? "Use instead" : "Remplacer")
                                        : (language === "en" ? "Quick link" : "Lier")}
                                </button>
                            ) : (
                                <span className="material-card-recommendation-pill tone-aligned">{language === "en" ? "✓ Linked" : "✓ Lié"}</span>
                            )}
                        </div>
                    </div>
                </div>
            </div>
        );
    }

    return (
        <div className={`material-card-recommendation-shell${recommendation.isAlreadyLinked ? " is-linked" : ""} is-expanded`}>
            <div className="material-card-recommendation-hero">
                {recommendationMedia}
                <div className="material-card-recommendation-main">
                    <div className="material-card-recommendation-topline">
                        <span className="material-card-recommendation-pill">{language === "en" ? "Primary pick" : "Choix principal"}</span>
                        {recommendation.alignmentLabel ? <span className={`material-card-recommendation-pill tone-${recommendation.alignmentTone || "watch"}`}>{recommendation.alignmentLabel}</span> : null}
                        {recommendation.alternateCount > 0 ? <span className="material-card-recommendation-pill">{language === "en" ? `+${recommendation.alternateCount} alternates` : `+${recommendation.alternateCount} variantes`}</span> : null}
                        {recommendation.visualMatchLabel ? <span className="material-card-recommendation-pill">{recommendation.visualMatchLabel}</span> : null}
                    </div>
                    <div className="material-card-recommendation-copy">
                        <strong title={displayTitle}>{displayTitle}</strong>
                        {recommendationMetaLine ? <p title={recommendationMetaLine}>{recommendationMetaLine}</p> : null}
                        {displayContext ? <span className="material-card-recommendation-context">{displayContext}</span> : null}
                        {recommendation.estimateMaterialLineLabel ? <span className="material-card-recommendation-context">{language === "en" ? "Estimate anchor" : "Ancre estimé"}: {recommendation.estimateMaterialLineLabel}</span> : null}
                    </div>
                    <div className="material-card-recommendation-actions">
                        <TrackedMerchantBadge apiBaseUrl={resolvedApiBaseUrl} entry={merchantBadgeEntry} />
                        {!recommendation.isAlreadyLinked ? (
                            <button
                                className="primary-action-button material-card-recommendation-link-cta"
                                onClick={() => actions.onTrackMaterialProduct(itemCategoryName, recommendation.href, "market-primary", buildTrackedMaterialReferenceSeed(recommendation, effectivePreview, itemCategoryName))}
                                type="button"
                            >
                                {trackedEntry
                                    ? (language === "en" ? "↻ Use instead" : "↻ Utiliser à la place")
                                    : (language === "en" ? "✓ Link this product" : "✓ Lier ce produit")}
                            </button>
                        ) : (
                            <span className="material-card-recommendation-pill tone-aligned">{language === "en" ? "✓ Linked" : "✓ Lié"}</span>
                        )}
                        <a className="secondary-action-button" href={recommendation.href} rel="noreferrer" target="_blank">{language === "en" ? "Open" : "Ouvrir"}</a>
                    </div>
                </div>
            </div>
            {isMaterialCardExpanded && recommendation.alternateReferences.length > 0 ? (
                <details className="material-card-recommendation-alternates">
                    <summary>{language === "en" ? "See alternates" : "Voir les variantes"}</summary>
                    <div className="material-card-recommendation-alternate-list">
                        {recommendation.alternateReferences.map((alternate) => {
                            const alternatePriceLabel = buildStudioDossierRecommendationPriceLabel(alternate, helpers, language);

                            return (
                                <div className="material-card-recommendation-alternate-item" key={`${itemCategoryName}-${alternate.href}`}>
                                    <div className="material-card-recommendation-alternate-copy">
                                        <strong>{alternate.title || alternate.supplierName || (language === "en" ? "Alternate product" : "Produit alternatif")}</strong>
                                        <span>{[alternate.supplierName, alternatePriceLabel].filter(Boolean).join(" • ")}</span>
                                    </div>
                                    <div className="material-card-recommendation-alternate-actions">
                                        <a className="secondary-action-button" href={alternate.href} rel="noreferrer" target="_blank">{language === "en" ? "Open" : "Ouvrir"}</a>
                                        <button
                                            className="secondary-action-button"
                                            onClick={() => actions.onTrackMaterialProduct(itemCategoryName, alternate.href, "market-alternate", buildTrackedMaterialReferenceSeed(alternate, null, itemCategoryName))}
                                            type="button"
                                        >
                                            {language === "en" ? "Link" : "Lier"}
                                        </button>
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                </details>
            ) : null}
        </div>
    );
});

const MerchantRecommendationShowcaseCard = memo(function MerchantRecommendationShowcaseCard({ actions, apiBaseUrl = "", helpers, language = "fr", recommendation }) {
    const { preview, isLoading, resolvedApiBaseUrl } = useComparableProductPreview(recommendation?.href, apiBaseUrl);
    const effectivePreview = buildComparablePreviewWithEntryImage(recommendation, preview);
    const previewImageUrl = buildMerchantProductPreviewImageUrl(effectivePreview, resolvedApiBaseUrl, recommendation?.href || "");
    const merchantBadgeEntry = buildComparableMerchantBadgeEntry({
        supplierName: recommendation?.supplierName,
        href: recommendation?.href
    }, effectivePreview);
    const recommendationPriceLabel = buildStudioDossierRecommendationPriceLabel(recommendation, helpers, language);
    const displayTitle = String(recommendation?.title || effectivePreview?.productTitle || (language === "en" ? "Merchant recommendation" : "Recommandation marchande")).trim();
    const displayContext = String(recommendation?.visualMatchSummary || recommendation?.alignmentDetail || recommendation?.reasonLabel || recommendation?.detectedSelection || recommendation?.generatedSearchQuery || "").trim();

    if (!recommendation?.href) {
        return null;
    }

    return (
        <article className="merchant-reference-showcase-card">
            <div className="merchant-reference-showcase-topline">
                <span className="merchant-reference-showcase-category">{recommendation.categoryName || (language === "en" ? "Finish group" : "Poste finition")}</span>
                <div className="merchant-reference-showcase-pill-row">
                    <span className={`material-card-recommendation-pill tone-${recommendation.alignmentTone || "watch"}`}>{recommendation.alignmentLabel}</span>
                    {recommendation.visualMatchLabel ? <span className="material-card-recommendation-pill">{recommendation.visualMatchLabel}</span> : null}
                    {recommendation.merchantCueCount > 0 ? <span className="material-card-recommendation-pill">{language === "en" ? `${recommendation.merchantCueCount} cues` : `${recommendation.merchantCueCount} repères`}</span> : null}
                </div>
            </div>
            <a className={`merchant-reference-showcase-media-shell${previewImageUrl ? "" : " is-placeholder"}`} href={recommendation.href} rel="noreferrer" target="_blank">
                {previewImageUrl ? (
                    <img alt={displayTitle} className="merchant-reference-showcase-media" loading="lazy" referrerPolicy="no-referrer" src={previewImageUrl} />
                ) : (
                    <ComparableCategoryMediaCue
                        badgeText={buildTrackedMerchantMonogram(merchantBadgeEntry)}
                        categoryName={recommendation?.categoryName}
                        detectedSelection={recommendation?.detectedSelection}
                        generatedSearchQuery={recommendation?.generatedSearchQuery}
                        isLoading={isLoading}
                        language={language}
                        title={displayTitle}
                    />
                )}
                <span className="merchant-reference-showcase-media-pill">{previewImageUrl ? (language === "en" ? "Product photo" : "Photo produit") : (isLoading ? (language === "en" ? "Loading" : "Chargement") : (language === "en" ? "Product cue" : "Repere produit"))}</span>
            </a>
            <div className="merchant-reference-showcase-copy">
                <div className="comparable-product-card-topline">
                    <TrackedMerchantBadge apiBaseUrl={resolvedApiBaseUrl} entry={merchantBadgeEntry} />
                    {recommendationPriceLabel ? <span className="comparable-product-card-price">{recommendationPriceLabel}</span> : null}
                </div>
                <strong>{displayTitle}</strong>
                {displayContext ? <p>{displayContext}</p> : null}
                <div className="merchant-reference-showcase-actions">
                    <a className="secondary-action-button" href={recommendation.href} rel="noreferrer" target="_blank">{language === "en" ? "Open" : "Ouvrir"}</a>
                    {recommendation.categoryName ? (
                        <button
                            className="secondary-action-button"
                            disabled={recommendation.isAlreadyLinked}
                            onClick={() => actions.onTrackMaterialProduct(recommendation.categoryName, recommendation.href, "market-showcase", buildTrackedMaterialReferenceSeed(recommendation, effectivePreview, recommendation.categoryName))}
                            type="button"
                        >
                            {recommendation.isAlreadyLinked ? (language === "en" ? "Already linked" : "Déjà lié") : (language === "en" ? "Link" : "Lier")}
                        </button>
                    ) : null}
                </div>
            </div>
        </article>
    );
});

function inferTrackedMaterialCategoryFromComparable(product, roomKind = "kitchen") {
    const normalizedText = normalizeStudioMaterialKey([
        product?.title,
        product?.detectedSelection,
        product?.generatedSearchQuery,
        product?.localSupplierSummary
    ].filter(Boolean).join(" "));

    if (!normalizedText) {
        return "";
    }

    if (roomKind === "kitchen") {
        if (normalizedText.includes("armoire") || normalizedText.includes("cabinet")) {
            return "Armoires";
        }

        if (normalizedText.includes("comptoir") || normalizedText.includes("countertop") || normalizedText.includes("quartz") || normalizedText.includes("granit")) {
            return "Comptoirs";
        }

        if (normalizedText.includes("dosseret") || normalizedText.includes("backsplash")) {
            return "Dosseret";
        }

        if (normalizedText.includes("evier") || normalizedText.includes("sink")) {
            return "Évier";
        }

        if (normalizedText.includes("robinet") || normalizedText.includes("faucet")) {
            return "Robinetterie";
        }

        if (normalizedText.includes("plancher") || normalizedText.includes("floor") || normalizedText.includes("tile")) {
            return "Plancher";
        }
    }

    if (normalizedText.includes("meuble lavabo") || normalizedText.includes("vanity")) {
        return "Meuble lavabo";
    }

    if (normalizedText.includes("comptoir lavabo") || normalizedText.includes("countertop")) {
        return "Comptoir lavabo";
    }

    if (normalizedText.includes("lavabo") || normalizedText.includes("sink")) {
        return normalizedText.includes("materiau") || normalizedText.includes("material") ? "Matériau lavabo" : "Type de lavabo";
    }

    if (normalizedText.includes("douche") || normalizedText.includes("shower")) {
        return "Douche";
    }

    if (normalizedText.includes("bain") || normalizedText.includes("bath tub") || normalizedText.includes("bathtub")) {
        return "Bain";
    }

    if (normalizedText.includes("toilet") || normalizedText.includes("toilette")) {
        return "Toilette";
    }

    if (normalizedText.includes("robinet") || normalizedText.includes("faucet")) {
        return "Robinetterie";
    }

    if (normalizedText.includes("mur") || normalizedText.includes("wall tile") || normalizedText.includes("tuiles murales")) {
        return "Tuiles murales";
    }

    if (normalizedText.includes("sol") || normalizedText.includes("floor tile") || normalizedText.includes("tile")) {
        return roomKind === "bathroom" ? "Tuiles de sol" : "Plancher";
    }

    return "";
}

function buildTrackedProductStatusLabel(entry, language = "fr") {
    const normalizedStatus = String(entry?.status || "pending").trim().toLowerCase();

    if (normalizedStatus === "analyzed") {
        return language === "en" ? "✓ Ready" : "✓ Prêt";
    }
    if (normalizedStatus === "analyzing") {
        return language === "en" ? "Analyzing…" : "Analyse en cours…";
    }

    if (normalizedStatus === "error") {
        return language === "en" ? "Error" : "Erreur";
    }

    return language === "en" ? "Pending" : "En attente";
}

function getTrackedProductWarnings(entry) {
    if (Array.isArray(entry?.warnings) && entry.warnings.length > 0) {
        return entry.warnings.map((warning) => String(warning || "").trim()).filter(Boolean);
    }

    return Array.isArray(entry?.productReference?.warnings)
        ? entry.productReference.warnings.map((warning) => String(warning || "").trim()).filter(Boolean)
        : [];
}

function shouldSuggestTrackedProductImageUpload(entry) {
    const warnings = getTrackedProductWarnings(entry).join(" ").toLowerCase();

    if (resolveTrackedProductImage(entry)) {
        return false;
    }

    return warnings.includes("image")
        || warnings.includes("capture")
        || warnings.includes("bloque")
        || warnings.includes("blocked");
}

function buildTrackedProductCompactNote(entry, language = "fr") {
    const warnings = getTrackedProductWarnings(entry).join(" ").toLowerCase();
    const analysisError = String(entry?.analysisError || "").trim().toLowerCase();

    if (analysisError.includes("image valide") || analysisError.includes("valid image")) {
        return language === "en" ? "Image invalid" : "Image invalide";
    }

    if (warnings.includes("metadonne") || warnings.includes("metadata")) {
        return language === "en" ? "Metadata only" : "Métadonnées seules";
    }

    if (warnings.includes("sku")) {
        return language === "en" ? "SKU to confirm" : "SKU à confirmer";
    }

    if (shouldSuggestTrackedProductImageUpload(entry)) {
        return language === "en" ? "Add photo" : "Ajouter photo";
    }

    if (String(entry?.status || "").trim().toLowerCase() === "error") {
        const rawError = String(entry?.analysisError || "").trim();
        if (rawError && rawError.length < 80) {
            return rawError;
        }
        return language === "en" ? "Retry or upload a screenshot" : "Relancer ou ajouter une capture";
    }

    return "";
}

function isMaterialBudgetMarginSegment(value = "") {
    const normalizedValue = normalizeStudioMaterialKey(value);

    return normalizedValue.includes("marge matiere")
        || normalizedValue.includes("pertes, coupes")
        || normalizedValue.includes("waste allowance")
        || normalizedValue.includes("allowance includes waste");
}

function isMaterialBudgetCalibrationSegment(value = "") {
    const normalizedValue = normalizeStudioMaterialKey(value);

    return normalizedValue.includes("calibre avec reperes marchands")
        || normalizedValue.includes("calibrated with merchant")
        || normalizedValue.includes("merchant cues");
}

function simplifyMaterialBudgetNoteSegment(value = "", language = "fr") {
    const normalizedValue = String(value || "").trim().replace(/[.;]+$/g, "");

    if (!normalizedValue) {
        return "";
    }

    if (isMaterialBudgetMarginSegment(normalizedValue)) {
        return language === "en" ? "Waste + cuts included" : "Pertes et coupes incluses";
    }

    if (isMaterialBudgetCalibrationSegment(normalizedValue)) {
        return language === "en" ? "Calibrated to merchant cues" : "Calibré sur repères marchands";
    }

    return compactStudioText(normalizedValue, 58);
}

function buildCompactMaterialBudgetNote(note = "", language = "fr") {
    const segments = uniqueStudioTextItems(String(note || "")
        .split("•")
        .map((segment) => String(segment || "").trim())
        .filter(Boolean));

    if (segments.length === 0) {
        return "";
    }

    const quantitySegment = segments.find((segment) => /\d/.test(segment) && !isMaterialBudgetMarginSegment(segment)) || "";
    const descriptiveSegment = segments.find((segment) => (
        segment !== quantitySegment
        && !isMaterialBudgetMarginSegment(segment)
        && !isMaterialBudgetCalibrationSegment(segment)
    )) || "";
    const calibrationSegment = segments.find((segment) => isMaterialBudgetCalibrationSegment(segment)) || "";
    const marginSegment = segments.find((segment) => isMaterialBudgetMarginSegment(segment)) || "";
    const compactSegments = uniqueStudioTextItems([
        quantitySegment,
        descriptiveSegment,
        calibrationSegment,
        marginSegment
    ].map((segment) => simplifyMaterialBudgetNoteSegment(segment, language)).filter(Boolean));

    if (compactSegments.length > 0) {
        return compactSegments.slice(0, 3).join(" • ");
    }

    return compactStudioText(String(note || "").trim(), 96);
}

function buildTrackedMaterialSummaryPlaceholderMark(entry, fallbackLabel = "") {
    const entryMonogram = buildTrackedMerchantMonogram(entry);

    if (entryMonogram && entryMonogram !== "?") {
        return entryMonogram;
    }

    const normalizedFallbackLabel = String(fallbackLabel || "").trim();

    if (!normalizedFallbackLabel) {
        return "+";
    }

    return normalizedFallbackLabel
        .split(/\s+/)
        .map((part) => part.slice(0, 1).toUpperCase())
        .join("")
        .slice(0, 2) || "+";
}

const COMPARABLE_CATEGORY_VISUAL_PALETTES = {
    faucet: { accent: "#2563eb", secondary: "#14b8a6", surface: "#e0ecff", glow: "#bfdbfe" },
    sink: { accent: "#0f766e", secondary: "#38bdf8", surface: "#def7f4", glow: "#bae6fd" },
    countertop: { accent: "#475569", secondary: "#f59e0b", surface: "#eef2f7", glow: "#fde68a" },
    backsplash: { accent: "#ea580c", secondary: "#0ea5e9", surface: "#ffedd5", glow: "#bae6fd" },
    cabinet: { accent: "#1d4ed8", secondary: "#a16207", surface: "#e5eefc", glow: "#fde68a" },
    hardware: { accent: "#475569", secondary: "#f59e0b", surface: "#f8fafc", glow: "#fde68a" },
    lighting: { accent: "#ca8a04", secondary: "#f97316", surface: "#fef3c7", glow: "#fed7aa" },
    flooring: { accent: "#92400e", secondary: "#0f766e", surface: "#fef3e2", glow: "#bbf7d0" },
    shower: { accent: "#0f766e", secondary: "#38bdf8", surface: "#ecfeff", glow: "#bfdbfe" },
    bath: { accent: "#2563eb", secondary: "#14b8a6", surface: "#eff6ff", glow: "#ccfbf1" },
    toilet: { accent: "#334155", secondary: "#38bdf8", surface: "#f8fafc", glow: "#dbeafe" },
    mirror: { accent: "#4f46e5", secondary: "#ec4899", surface: "#eef2ff", glow: "#fbcfe8" },
    hood: { accent: "#475569", secondary: "#f97316", surface: "#f8fafc", glow: "#fed7aa" },
    generic: { accent: "#166534", secondary: "#2563eb", surface: "#f0fdf4", glow: "#dbeafe" }
};

const comparableCategoryIllustrationDataUrlCache = new Map();

export function resolveComparableCategoryVisualKind({ categoryName = "", title = "", detectedSelection = "", generatedSearchQuery = "" } = {}) {
    const normalizedText = normalizeStudioMaterialKey([
        categoryName,
        title,
        detectedSelection,
        generatedSearchQuery
    ].filter(Boolean).join(" "));

    if (!normalizedText) {
        return "generic";
    }

    if (/(robinet|mitigeur|faucet|tap)/.test(normalizedText)) {
        return "faucet";
    }

    if (/(armoire|cabinet|vanity|vanite|meuble)/.test(normalizedText)) {
        return "cabinet";
    }

    if (/(comptoir|countertop|quartz|granite|marbre|laminate|stratifie|dekton|surface solide)/.test(normalizedText)) {
        return "countertop";
    }

    if (/(dosseret|backsplash|tuile murale|tuile metro|mosaique|mosaic)/.test(normalizedText)) {
        return "backsplash";
    }

    if (/(evier|eviers|sink|cuve|lavabo|vasque)/.test(normalizedText)) {
        return "sink";
    }

    if (/(poignee|handle|hardware|knob)/.test(normalizedText)) {
        return "hardware";
    }

    if (/(eclairage|luminaire|lighting|pendant|applique|sconce)/.test(normalizedText)) {
        return "lighting";
    }

    if (/(plancher|floor|sol|vinyle|porcelaine|bois franc|hardwood)/.test(normalizedText)) {
        return "flooring";
    }

    if (/(douche|shower)/.test(normalizedText)) {
        return "shower";
    }

    if (/(bain|bath|tub)/.test(normalizedText)) {
        return "bath";
    }

    if (/(toilette|toilet|wc)/.test(normalizedText)) {
        return "toilet";
    }

    if (/(miroir|mirror)/.test(normalizedText)) {
        return "mirror";
    }

    if (/(hotte|hood|range hood)/.test(normalizedText)) {
        return "hood";
    }

    return "generic";
}

function getComparableCategoryVisualPalette(kind = "generic") {
    return COMPARABLE_CATEGORY_VISUAL_PALETTES[kind] || COMPARABLE_CATEGORY_VISUAL_PALETTES.generic;
}

function buildComparableCategoryVisualShapeMarkup(kind = "generic", accent = "#166534", secondary = "#2563eb") {
    switch (kind) {
        case "faucet":
            return `
                <path d="M96 126V88c0-24 18-42 42-42h28" stroke="${accent}" stroke-width="18" stroke-linecap="round" stroke-linejoin="round"/>
                <path d="M166 46h28" stroke="${accent}" stroke-width="18" stroke-linecap="round"/>
                <path d="M194 46v18c0 14-11 26-26 26h-14" stroke="${secondary}" stroke-width="10" stroke-linecap="round" stroke-linejoin="round"/>
                <rect x="78" y="126" width="96" height="16" rx="8" fill="${accent}" fill-opacity="0.24"/>
                <path d="M164 104c8 10 8 18 0 28" stroke="${secondary}" stroke-width="6" stroke-linecap="round" opacity="0.78"/>
                <path d="M180 106c8 10 8 18 0 28" stroke="${secondary}" stroke-width="6" stroke-linecap="round" opacity="0.56"/>
            `;
        case "sink":
            return `
                <rect x="62" y="62" width="132" height="78" rx="24" fill="white" fill-opacity="0.68" stroke="${accent}" stroke-width="12"/>
                <path d="M92 92h72" stroke="${secondary}" stroke-width="10" stroke-linecap="round"/>
                <circle cx="128" cy="104" r="13" stroke="${accent}" stroke-width="8"/>
                <path d="M82 62c0-14 11-25 25-25h42c14 0 25 11 25 25" stroke="${accent}" stroke-width="10" stroke-linecap="round"/>
                <path d="M118 148h20" stroke="${secondary}" stroke-width="8" stroke-linecap="round" opacity="0.7"/>
            `;
        case "countertop":
            return `
                <path d="M46 94h168l-16 20H62z" fill="${accent}" fill-opacity="0.22" stroke="${accent}" stroke-width="8" stroke-linejoin="round"/>
                <rect x="60" y="116" width="42" height="36" rx="10" fill="white" fill-opacity="0.72" stroke="${secondary}" stroke-width="8"/>
                <rect x="112" y="116" width="32" height="36" rx="10" fill="white" fill-opacity="0.72" stroke="${secondary}" stroke-width="8"/>
                <rect x="154" y="116" width="42" height="36" rx="10" fill="white" fill-opacity="0.72" stroke="${secondary}" stroke-width="8"/>
                <path d="M72 82c18-16 38-16 56 0 18 16 38 16 56 0" stroke="${secondary}" stroke-width="8" stroke-linecap="round" opacity="0.72"/>
            `;
        case "backsplash":
            return `
                <rect x="58" y="44" width="140" height="104" rx="18" fill="white" fill-opacity="0.64" stroke="${accent}" stroke-width="10"/>
                <path d="M58 78h140M58 112h140" stroke="${secondary}" stroke-width="8" opacity="0.68"/>
                <path d="M93 44v104M128 44v104M163 44v104" stroke="${secondary}" stroke-width="8" opacity="0.68"/>
                <rect x="74" y="60" width="38" height="18" rx="8" fill="${accent}" fill-opacity="0.18"/>
                <rect x="144" y="94" width="38" height="18" rx="8" fill="${accent}" fill-opacity="0.18"/>
            `;
        case "cabinet":
            return `
                <rect x="62" y="54" width="132" height="98" rx="18" fill="white" fill-opacity="0.64" stroke="${accent}" stroke-width="10"/>
                <path d="M128 54v98" stroke="${secondary}" stroke-width="8"/>
                <path d="M62 98h132" stroke="${secondary}" stroke-width="8"/>
                <circle cx="108" cy="84" r="6" fill="${accent}"/>
                <circle cx="148" cy="84" r="6" fill="${accent}"/>
                <circle cx="108" cy="128" r="6" fill="${accent}"/>
                <circle cx="148" cy="128" r="6" fill="${accent}"/>
            `;
        case "hardware":
            return `
                <path d="M72 86c20-20 92-20 112 0" stroke="${accent}" stroke-width="14" stroke-linecap="round"/>
                <path d="M82 114c20 20 82 20 102 0" stroke="${secondary}" stroke-width="10" stroke-linecap="round" opacity="0.72"/>
                <circle cx="82" cy="86" r="9" fill="${accent}" fill-opacity="0.24"/>
                <circle cx="174" cy="86" r="9" fill="${accent}" fill-opacity="0.24"/>
                <circle cx="92" cy="114" r="7" fill="${secondary}" fill-opacity="0.22"/>
                <circle cx="164" cy="114" r="7" fill="${secondary}" fill-opacity="0.22"/>
            `;
        case "lighting":
            return `
                <path d="M128 34v24" stroke="${accent}" stroke-width="8" stroke-linecap="round"/>
                <path d="M88 60h80l-20 44h-40z" fill="${accent}" fill-opacity="0.18" stroke="${accent}" stroke-width="10" stroke-linejoin="round"/>
                <path d="M112 118h32" stroke="${secondary}" stroke-width="8" stroke-linecap="round"/>
                <circle cx="128" cy="94" r="12" fill="${secondary}" fill-opacity="0.22"/>
                <path d="M92 132c18 10 54 10 72 0" stroke="${secondary}" stroke-width="8" stroke-linecap="round" opacity="0.68"/>
            `;
        case "flooring":
            return `
                <path d="M56 62h144" stroke="${accent}" stroke-width="10" stroke-linecap="round"/>
                <path d="M56 92h144" stroke="${secondary}" stroke-width="10" stroke-linecap="round"/>
                <path d="M56 122h144" stroke="${accent}" stroke-width="10" stroke-linecap="round"/>
                <path d="M90 56v72" stroke="${secondary}" stroke-width="8" opacity="0.72"/>
                <path d="M134 56v72" stroke="${secondary}" stroke-width="8" opacity="0.72"/>
                <path d="M178 56v72" stroke="${secondary}" stroke-width="8" opacity="0.72"/>
            `;
        case "shower":
            return `
                <path d="M90 66c0-18 14-32 32-32h34" stroke="${accent}" stroke-width="12" stroke-linecap="round"/>
                <path d="M156 34h20" stroke="${accent}" stroke-width="12" stroke-linecap="round"/>
                <path d="M176 34v22c0 10-8 18-18 18h-26" stroke="${secondary}" stroke-width="8" stroke-linecap="round"/>
                <path d="M108 112v34M126 112v34M144 112v34M162 112v34" stroke="${secondary}" stroke-width="6" stroke-linecap="round" opacity="0.74"/>
                <circle cx="135" cy="86" r="12" fill="${accent}" fill-opacity="0.18"/>
            `;
        case "bath":
            return `
                <path d="M74 118h108c0 18-14 32-32 32H106c-18 0-32-14-32-32Z" fill="white" fill-opacity="0.68" stroke="${accent}" stroke-width="10" stroke-linejoin="round"/>
                <path d="M92 118V90c0-14 11-25 25-25h12" stroke="${accent}" stroke-width="8" stroke-linecap="round"/>
                <path d="M134 65h20" stroke="${accent}" stroke-width="8" stroke-linecap="round"/>
                <path d="M162 92c8 9 8 18 0 28" stroke="${secondary}" stroke-width="6" stroke-linecap="round" opacity="0.72"/>
                <circle cx="102" cy="154" r="6" fill="${secondary}" fill-opacity="0.24"/>
                <circle cx="154" cy="154" r="6" fill="${secondary}" fill-opacity="0.24"/>
            `;
        case "toilet":
            return `
                <path d="M96 52h44c8 0 14 6 14 14v20H96V52Z" fill="white" fill-opacity="0.72" stroke="${accent}" stroke-width="10" stroke-linejoin="round"/>
                <path d="M98 94h58c0 26-10 50-32 50h-10c-10 0-18-8-18-18V94Z" fill="white" fill-opacity="0.72" stroke="${accent}" stroke-width="10" stroke-linejoin="round"/>
                <path d="M116 146v12" stroke="${secondary}" stroke-width="8" stroke-linecap="round"/>
                <path d="M144 146v12" stroke="${secondary}" stroke-width="8" stroke-linecap="round"/>
            `;
        case "mirror":
            return `
                <rect x="76" y="38" width="104" height="116" rx="28" fill="white" fill-opacity="0.74" stroke="${accent}" stroke-width="10"/>
                <rect x="94" y="56" width="68" height="80" rx="20" fill="${secondary}" fill-opacity="0.14"/>
                <circle cx="146" cy="76" r="12" fill="white" fill-opacity="0.46"/>
                <path d="M104 118c14-10 34-10 48 0" stroke="${secondary}" stroke-width="8" stroke-linecap="round" opacity="0.68"/>
            `;
        case "hood":
            return `
                <path d="M84 52h88l-14 34h-60z" fill="white" fill-opacity="0.74" stroke="${accent}" stroke-width="10" stroke-linejoin="round"/>
                <rect x="94" y="86" width="68" height="46" rx="16" fill="${accent}" fill-opacity="0.18" stroke="${secondary}" stroke-width="8"/>
                <path d="M118 108h20" stroke="${secondary}" stroke-width="8" stroke-linecap="round"/>
                <path d="M90 144c22 10 54 10 76 0" stroke="${secondary}" stroke-width="8" stroke-linecap="round" opacity="0.68"/>
            `;
        default:
            return `
                <rect x="70" y="54" width="48" height="84" rx="18" fill="${accent}" fill-opacity="0.16" stroke="${accent}" stroke-width="10"/>
                <rect x="138" y="74" width="48" height="64" rx="18" fill="${secondary}" fill-opacity="0.16" stroke="${secondary}" stroke-width="10"/>
                <circle cx="110" cy="96" r="14" fill="${accent}" fill-opacity="0.18"/>
                <circle cx="154" cy="108" r="14" fill="${secondary}" fill-opacity="0.18"/>
                <path d="M84 152c20 10 68 10 88 0" stroke="${accent}" stroke-width="8" stroke-linecap="round" opacity="0.72"/>
            `;
    }
}

function buildComparableCategoryIllustrationDataUrl(context = {}) {
    const kind = resolveComparableCategoryVisualKind(context);

    if (comparableCategoryIllustrationDataUrlCache.has(kind)) {
        return comparableCategoryIllustrationDataUrlCache.get(kind);
    }

    const { accent, secondary, surface, glow } = getComparableCategoryVisualPalette(kind);
    const svg = `
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 192" fill="none">
            <rect width="256" height="192" rx="30" fill="${surface}"/>
            <circle cx="214" cy="38" r="54" fill="${glow}" fill-opacity="0.72"/>
            <circle cx="38" cy="168" r="60" fill="${secondary}" fill-opacity="0.12"/>
            <rect x="18" y="18" width="220" height="156" rx="24" fill="white" fill-opacity="0.36"/>
            ${buildComparableCategoryVisualShapeMarkup(kind, accent, secondary)}
        </svg>
    `.trim();
    const dataUrl = `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`;

    comparableCategoryIllustrationDataUrlCache.set(kind, dataUrl);
    return dataUrl;
}

function buildTrackedMaterialImageActionLabel(hasImage, language = "fr") {
    return hasImage
        ? (language === "en" ? "Replace image" : "Remplacer l'image")
        : (language === "en" ? "Add product image" : "Ajouter l'image produit");
}

export function normalizeTrackedBoardCategoryName(categoryName = "") {
    const normalizedCategory = normalizeStudioMaterialKey(categoryName);

    if (["type de meuble lavabo", "type de base", "meuble lavabo", "meuble vanite", "meuble vanité", "vanite", "vanité"].includes(normalizedCategory)) {
        return "meuble lavabo";
    }

    if (["type de comptoir", "comptoir lavabo"].includes(normalizedCategory)) {
        return "comptoir lavabo";
    }

    if (["type de vanite", "type de vanité", "type de lavabo"].includes(normalizedCategory)) {
        return "type de lavabo";
    }

    if (["armoires", "cabinetry", "cabinets"].includes(normalizedCategory)) {
        return "armoires";
    }

    if (["dosseret", "dosserets", "backsplash", "backsplashes"].includes(normalizedCategory)) {
        return "dosseret";
    }

    return normalizedCategory;
}

function findTrackedMaterialEntryForCategory(entries = [], categoryName = "") {
    const normalizedCategory = normalizeTrackedBoardCategoryName(categoryName);

    return [...(Array.isArray(entries) ? entries : [])]
        .reverse()
        .find((entry) => normalizeTrackedBoardCategoryName(entry?.categoryName || "") === normalizedCategory) || null;
}

function buildStudioDossierRecommendationPriceLabel(recommendation, helpers, language = "fr") {
    if (!recommendation || typeof recommendation !== "object") {
        return "";
    }

    if (String(recommendation.priceLabel || "").trim()) {
        return String(recommendation.priceLabel).trim();
    }

    if ((Number(recommendation.priceValue || 0) || 0) > 0) {
        return `${helpers.formatCurrency(Number(recommendation.priceValue || 0))} CAD`;
    }

    if (recommendation.suggestedMaterialPriceRange) {
        return `${language === "en" ? "Allowance" : "Provision"}: ${helpers.formatCostRange(recommendation.suggestedMaterialPriceRange)}`;
    }

    if (recommendation.observedPriceRange) {
        return `${language === "en" ? "Observed" : "Observé"}: ${helpers.formatCostRange(recommendation.observedPriceRange)}`;
    }

    return "";
}

function isTrackedHandleCategory(categoryName = "") {
    const normalizedCategory = normalizeStudioMaterialKey(categoryName);

    return normalizedCategory.includes("poignee")
        || normalizedCategory.includes("handle")
        || normalizedCategory.includes("hardware");
}

function isTrackedMaterialCustomEligible(categoryName = "") {
    const normalizedCategory = normalizeTrackedBoardCategoryName(categoryName);
    return normalizedCategory === "armoires" || normalizedCategory === "meuble lavabo";
}

/* ------------------------------------------------------------------ */
/*  Local Merchant Directory                                           */
/* ------------------------------------------------------------------ */

function LocalMerchantDirectory({ language, propertyContext, roomKind }) {
    const recommendations = useMemo(
        () => getLocalMerchantCategoryRecommendations(propertyContext, roomKind, { language, maxEntriesPerCategory: 4 }),
        [propertyContext, roomKind, language]
    );

    if (!recommendations.categories || recommendations.categories.length === 0) {
        return (
            <div className="local-merchant-directory">
                <p className="input-help">{language === "en"
                    ? "Enter a postal code in your project settings to see local merchant recommendations."
                    : "Entre un code postal dans les paramètres du projet pour voir les recommandations de marchands locaux."}</p>
            </div>
        );
    }

    return (
        <div className="local-merchant-directory">
            {recommendations.selectedCity ? (
                <div className="local-merchant-city-badge">
                    <span>{language === "en" ? "Near" : "Près de"}</span>
                    <strong>{recommendations.selectedCity}</strong>
                </div>
            ) : null}
            <div className="local-merchant-category-list">
                {recommendations.categories.map((category) => (
                    <div className="local-merchant-category" key={category.key}>
                        <p className="local-merchant-category-label">{category.label}</p>
                        <div className="local-merchant-entries">
                            {category.entries.map((entry) => (
                                <div className="local-merchant-entry" key={entry.id}>
                                    <strong className="local-merchant-name">{entry.label}</strong>
                                    <span className="local-merchant-locality">
                                        {entry.localityLabel}{entry.distanceLabel ? ` · ${entry.distanceLabel}` : ""}
                                    </span>
                                    {entry.website ? (
                                        <a className="local-merchant-link" href={entry.website} rel="noopener noreferrer" target="_blank">
                                            {language === "en" ? "Website" : "Site web"} ↗
                                        </a>
                                    ) : null}
                                </div>
                            ))}
                        </div>
                    </div>
                ))}
            </div>
            <p className="input-help">{language === "en"
                ? "Merchant listings are for reference only. Verify availability and pricing directly with each store."
                : "Les fiches marchands sont à titre indicatif seulement. Vérifie la disponibilité et les prix directement avec chaque magasin."}</p>
        </div>
    );
}

/* ------------------------------------------------------------------ */
/*  Share Project Tool                                                 */
/* ------------------------------------------------------------------ */

function ShareProjectTool({ estimate, formatCurrency, language, projectName, roomKind }) {
    const [isCopied, setIsCopied] = useState(false);

    const scopeLabel = estimate?.scopeLabel || (language === "en" ? "Renovation project" : "Projet de rénovation");
    const budgetLow = estimate?.budgetRange?.low || estimate?.totalMin || 0;
    const budgetHigh = estimate?.budgetRange?.high || estimate?.totalMax || 0;
    const roomLabel = roomKind === "bathroom"
        ? (language === "en" ? "Bathroom" : "Salle de bain")
        : roomKind === "kitchen"
            ? (language === "en" ? "Kitchen" : "Cuisine")
            : (language === "en" ? "Room" : "Pièce");

    const shareText = [
        `📋 ${projectName || (language === "en" ? "Renovation Project" : "Projet Rénovaction")}`,
        `${language === "en" ? "Room" : "Pièce"}: ${roomLabel}`,
        `${language === "en" ? "Scope" : "Portée"}: ${scopeLabel}`,
        budgetHigh > 0 ? `${language === "en" ? "Budget range" : "Fourchette budget"}: ${formatCurrency(budgetLow)} – ${formatCurrency(budgetHigh)}` : "",
        "",
        language === "en"
            ? "Generated with Rénovaction Studio — DesIAgn"
            : "Généré avec Rénovaction Studio — DesIAgn"
    ].filter(Boolean).join("\n");

    function handleCopy() {
        navigator.clipboard.writeText(shareText).then(() => {
            setIsCopied(true);
            setTimeout(() => setIsCopied(false), 2500);
        });
    }

    return (
        <div className="share-project-tool">
            <div className="share-project-preview">
                <pre className="share-project-text">{shareText}</pre>
            </div>
            <div className="share-project-actions">
                <button className="secondary-action-button" onClick={handleCopy} type="button">
                    {isCopied
                        ? (language === "en" ? "✓ Copied to clipboard" : "✓ Copié dans le presse-papier")
                        : (language === "en" ? "Copy project summary" : "Copier le résumé projet")}
                </button>
            </div>
            <p className="input-help">{language === "en"
                ? "Paste this summary in an email or message to share the project scope with a contractor."
                : "Colle ce résumé dans un courriel ou message pour partager la portée du projet avec un entrepreneur."}</p>
        </div>
    );
}

/* ------------------------------------------------------------------ */
/*  RBQ License Verifier                                               */
/* ------------------------------------------------------------------ */

function RbqLicenseVerifier({ language }) {
    const [licenseNumber, setLicenseNumber] = useState("");
    const [verificationStatus, setVerificationStatus] = useState(null);

    const rbqVerifyUrl = "https://www.rbq.gouv.qc.ca/services-en-ligne/licence/verification-dune-licence/";
    const normalizedLicense = licenseNumber.replace(/[^0-9-]/g, "").trim();
    const isValidFormat = /^\d{4}-\d{4}-\d{2}$/.test(normalizedLicense) || /^\d{10}$/.test(normalizedLicense.replace(/-/g, ""));

    function handleVerify() {
        if (!isValidFormat) {
            setVerificationStatus("invalid-format");
            return;
        }
        window.open(rbqVerifyUrl, "_blank", "noopener,noreferrer");
        setVerificationStatus("opened");
    }

    return (
        <div className="rbq-verify-tool">
            <div className="rbq-verify-input-row">
                <div className="rbq-verify-field">
                    <label htmlFor="rbq-license-input">{language === "en" ? "RBQ License Number" : "Numéro de licence RBQ"}</label>
                    <input
                        id="rbq-license-input"
                        maxLength={13}
                        onChange={(event) => {
                            setLicenseNumber(event.target.value);
                            setVerificationStatus(null);
                        }}
                        placeholder="1234-5678-90"
                        type="text"
                        value={licenseNumber}
                    />
                </div>
                <button className="secondary-action-button rbq-verify-button" disabled={!licenseNumber.trim()} onClick={handleVerify} type="button">
                    {language === "en" ? "Verify on RBQ.gouv.qc.ca" : "Vérifier sur RBQ.gouv.qc.ca"}
                </button>
            </div>
            {verificationStatus === "invalid-format" ? (
                <p className="rbq-verify-warning">{language === "en"
                    ? "Format should be XXXX-XXXX-XX (10 digits). Verify the number and try again."
                    : "Le format doit être XXXX-XXXX-XX (10 chiffres). Vérifie le numéro et réessaie."}</p>
            ) : null}
            {verificationStatus === "opened" ? (
                <p className="rbq-verify-success">{language === "en"
                    ? "✓ RBQ verification page opened. Enter the license number in their search form."
                    : "✓ Page de vérification RBQ ouverte. Entre le numéro de licence dans leur formulaire."}</p>
            ) : null}
            <div className="rbq-verify-info">
                <p className="input-help">{language === "en"
                    ? "In Quebec, any contractor performing work over $5,000 must hold an active RBQ license. Verify before signing."
                    : "Au Québec, tout entrepreneur effectuant des travaux de plus de 5 000 $ doit détenir une licence RBQ active. Vérifie avant de signer."}</p>
                <div className="rbq-verify-checklist">
                    <span className="rbq-check-item">{language === "en" ? "✓ License is active (not suspended)" : "✓ La licence est active (pas suspendue)"}</span>
                    <span className="rbq-check-item">{language === "en" ? "✓ Category covers the planned work" : "✓ La catégorie couvre les travaux prévus"}</span>
                    <span className="rbq-check-item">{language === "en" ? "✓ No major complaints on record" : "✓ Aucune plainte majeure au dossier"}</span>
                </div>
            </div>
        </div>
    );
}

/* ------------------------------------------------------------------ */
/*  Renovation Timeline                                                */
/* ------------------------------------------------------------------ */

const TIMELINE_TEMPLATES = {
    kitchen: [
        { id: "planning", labelFr: "Planification et design", labelEn: "Planning and design", durationDays: 10, phase: "pre", order: 1 },
        { id: "permits", labelFr: "Demande de permis", labelEn: "Permit application", durationDays: 10, phase: "pre", order: 2 },
        { id: "ordering", labelFr: "Commande des matériaux et armoires", labelEn: "Material and cabinet ordering", durationDays: 20, phase: "pre", order: 3 },
        { id: "demo", labelFr: "Démolition et préparation", labelEn: "Demolition and prep", durationDays: 2, phase: "work", order: 4 },
        { id: "rough-in", labelFr: "Plomberie et électricité brute", labelEn: "Rough-in plumbing and electrical", durationDays: 3, phase: "work", order: 5 },
        { id: "cabinets", labelFr: "Installation des armoires", labelEn: "Cabinet installation", durationDays: 3, phase: "work", order: 6 },
        { id: "countertops", labelFr: "Gabarit et installation des comptoirs", labelEn: "Countertop template and install", durationDays: 5, phase: "work", order: 7 },
        { id: "backsplash", labelFr: "Dosseret et finitions murales", labelEn: "Backsplash and wall finishes", durationDays: 2, phase: "work", order: 8 },
        { id: "flooring", labelFr: "Plancher", labelEn: "Flooring", durationDays: 2, phase: "work", order: 9 },
        { id: "fixtures", labelFr: "Évier, robinetterie, appareils", labelEn: "Sink, faucet, appliances", durationDays: 2, phase: "work", order: 10 },
        { id: "punchlist", labelFr: "Retouches et inspection finale", labelEn: "Punchlist and final inspection", durationDays: 1, phase: "work", order: 11 }
    ],
    bathroom: [
        { id: "planning", labelFr: "Planification et design", labelEn: "Planning and design", durationDays: 10, phase: "pre", order: 1 },
        { id: "permits", labelFr: "Demande de permis", labelEn: "Permit application", durationDays: 10, phase: "pre", order: 2 },
        { id: "ordering", labelFr: "Commande des matériaux et sanitaires", labelEn: "Material and fixture ordering", durationDays: 15, phase: "pre", order: 3 },
        { id: "demo", labelFr: "Démolition et préparation", labelEn: "Demolition and prep", durationDays: 2, phase: "work", order: 4 },
        { id: "waterproofing", labelFr: "Imperméabilisation et membrane", labelEn: "Waterproofing and membrane", durationDays: 2, phase: "work", order: 5 },
        { id: "rough-in", labelFr: "Plomberie et électricité brute", labelEn: "Rough-in plumbing and electrical", durationDays: 2, phase: "work", order: 6 },
        { id: "tile", labelFr: "Pose de tuiles (murs et sol)", labelEn: "Tile installation (walls and floor)", durationDays: 4, phase: "work", order: 7 },
        { id: "vanity", labelFr: "Vanité et comptoir", labelEn: "Vanity and countertop", durationDays: 2, phase: "work", order: 8 },
        { id: "fixtures", labelFr: "Toilette, bain/douche, robinetterie", labelEn: "Toilet, bath/shower, faucets", durationDays: 2, phase: "work", order: 9 },
        { id: "finishing", labelFr: "Peinture, accessoires, ventilation", labelEn: "Paint, accessories, ventilation", durationDays: 2, phase: "work", order: 10 },
        { id: "punchlist", labelFr: "Retouches et inspection finale", labelEn: "Punchlist and final inspection", durationDays: 1, phase: "work", order: 11 }
    ],
    default: [
        { id: "planning", labelFr: "Planification", labelEn: "Planning", durationDays: 10, phase: "pre", order: 1 },
        { id: "permits", labelFr: "Permis", labelEn: "Permits", durationDays: 10, phase: "pre", order: 2 },
        { id: "ordering", labelFr: "Commande des matériaux", labelEn: "Material ordering", durationDays: 15, phase: "pre", order: 3 },
        { id: "demo", labelFr: "Démolition", labelEn: "Demolition", durationDays: 2, phase: "work", order: 4 },
        { id: "rough-in", labelFr: "Travaux bruts", labelEn: "Rough-in work", durationDays: 3, phase: "work", order: 5 },
        { id: "finishes", labelFr: "Finitions", labelEn: "Finishes", durationDays: 5, phase: "work", order: 6 },
        { id: "fixtures", labelFr: "Pose des appareils", labelEn: "Fixture installation", durationDays: 2, phase: "work", order: 7 },
        { id: "punchlist", labelFr: "Inspection finale", labelEn: "Final inspection", durationDays: 1, phase: "work", order: 8 }
    ]
};

function RenovationTimeline({ estimate, language, onToggleStep, onStepDurationChange, progress, roomKind, customDurations }) {
    const baseTemplate = TIMELINE_TEMPLATES[roomKind] || TIMELINE_TEMPLATES.default;
    const template = baseTemplate.map((step) => ({
        ...step,
        durationDays: customDurations?.[step.id] ?? step.durationDays
    }));
    const preSteps = template.filter((s) => s.phase === "pre");
    const workSteps = template.filter((s) => s.phase === "work");
    const preDays = preSteps.reduce((sum, s) => sum + s.durationDays, 0);
    const workDays = workSteps.reduce((sum, s) => sum + s.durationDays, 0);
    const totalDays = preDays + workDays;
    const preWeeksLabel = Math.ceil(preDays / 5);
    const workWeeksLabel = Math.ceil(workDays / 5);
    const hasEstimate = Boolean(estimate?.scopeLabel);
    const completedCount = template.filter((step) => progress?.[step.id]).length;
    const isTrackingMode = completedCount > 0;

    const formatDurationLabel = (days) => {
        if (days <= 0) return language === "en" ? "—" : "—";
        if (days === 1) return language === "en" ? "1 day" : "1 jour";
        return language === "en" ? `${days} days` : `${days} jours`;
    };

    return (
        <div className="renovation-timeline-tool">
            <div className="timeline-summary-strip">
                <div className="timeline-summary-stat">
                    <span>{language === "en" ? "Preparation" : "Préparation"}</span>
                    <strong>~{preWeeksLabel} {language === "en" ? "wk" : "sem."}</strong>
                </div>
                <div className="timeline-summary-stat timeline-summary-stat-highlight">
                    <span>{language === "en" ? "Construction" : "Travaux chantier"}</span>
                    <strong>{workDays} {language === "en" ? "days" : "jours"} (~{workWeeksLabel} {language === "en" ? "wk" : "sem."})</strong>
                </div>
                <div className="timeline-summary-stat">
                    <span>{language === "en" ? "Progress" : "Progrès"}</span>
                    <strong>{completedCount} / {template.length}</strong>
                </div>
                <div className="timeline-summary-stat">
                    <span>{language === "en" ? "Scope" : "Portée"}</span>
                    <strong>{hasEstimate ? estimate.scopeLabel : (language === "en" ? "Standard template" : "Gabarit standard")}</strong>
                </div>
            </div>
            {isTrackingMode ? (
                <div className="timeline-progress-bar-shell">
                    <div className="timeline-progress-bar" style={{ "--timeline-completion": `${Math.round((completedCount / template.length) * 100)}%` }}></div>
                    <span className="timeline-progress-label">{Math.round((completedCount / template.length) * 100)}%</span>
                </div>
            ) : null}

            {preSteps.length > 0 ? (
                <div className="timeline-phase-group">
                    <h4 className="timeline-phase-heading">{language === "en" ? "Preparation phase" : "Phase préparation"}</h4>
                    <div className="timeline-grid">
                        {preSteps.map((step, index) => {
                            const isCompleted = Boolean(progress?.[step.id]);
                            return (
                                <div className={isCompleted ? "timeline-step is-completed" : "timeline-step"} key={step.id}>
                                    <div className="timeline-step-marker">
                                        <label className="timeline-step-checkbox">
                                            <input checked={isCompleted} onChange={() => onToggleStep?.(step.id)} type="checkbox" />
                                            <span className="timeline-step-number">{isCompleted ? "✓" : String(index + 1).padStart(2, "0")}</span>
                                        </label>
                                        <div className="timeline-step-bar"></div>
                                    </div>
                                    <div className="timeline-step-content">
                                        <strong>{language === "en" ? step.labelEn : step.labelFr}</strong>
                                        <span className="timeline-step-duration">
                                            {formatDurationLabel(step.durationDays)}
                                            <input
                                                className="timeline-duration-input"
                                                min="1"
                                                max="90"
                                                onChange={(e) => onStepDurationChange?.(step.id, parseInt(e.target.value, 10) || step.durationDays)}
                                                title={language === "en" ? "Edit duration (days)" : "Modifier la durée (jours)"}
                                                type="number"
                                                value={step.durationDays}
                                            />
                                        </span>
                                        {isCompleted && progress[step.id]?.completedAt ? (
                                            <span className="timeline-step-completed-date">
                                                {language === "en" ? "Done" : "Fait"} {new Date(progress[step.id].completedAt).toLocaleDateString(language === "en" ? "en-CA" : "fr-CA")}
                                            </span>
                                        ) : null}
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                </div>
            ) : null}

            {workSteps.length > 0 ? (
                <div className="timeline-phase-group">
                    <h4 className="timeline-phase-heading">
                        {language === "en" ? "Construction phase" : "Phase travaux"}
                        <span className="timeline-phase-total">{workDays} {language === "en" ? "days" : "jours"}</span>
                    </h4>
                    <div className="timeline-grid">
                        {workSteps.map((step, index) => {
                            const isCompleted = Boolean(progress?.[step.id]);
                            const globalIndex = preSteps.length + index;
                            return (
                                <div className={isCompleted ? "timeline-step is-completed" : "timeline-step"} key={step.id}>
                                    <div className="timeline-step-marker">
                                        <label className="timeline-step-checkbox">
                                            <input checked={isCompleted} onChange={() => onToggleStep?.(step.id)} type="checkbox" />
                                            <span className="timeline-step-number">{isCompleted ? "✓" : String(globalIndex + 1).padStart(2, "0")}</span>
                                        </label>
                                        <div className="timeline-step-bar"></div>
                                    </div>
                                    <div className="timeline-step-content">
                                        <strong>{language === "en" ? step.labelEn : step.labelFr}</strong>
                                        <span className="timeline-step-duration">
                                            {formatDurationLabel(step.durationDays)}
                                            <input
                                                className="timeline-duration-input"
                                                min="1"
                                                max="30"
                                                onChange={(e) => onStepDurationChange?.(step.id, parseInt(e.target.value, 10) || step.durationDays)}
                                                title={language === "en" ? "Edit duration (days)" : "Modifier la durée (jours)"}
                                                type="number"
                                                value={step.durationDays}
                                            />
                                        </span>
                                        {isCompleted && progress[step.id]?.completedAt ? (
                                            <span className="timeline-step-completed-date">
                                                {language === "en" ? "Done" : "Fait"} {new Date(progress[step.id].completedAt).toLocaleDateString(language === "en" ? "en-CA" : "fr-CA")}
                                            </span>
                                        ) : null}
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                </div>
            ) : null}

            <p className="input-help timeline-disclaimer">{language === "en"
                ? "Adjust each duration to match your schedule. Construction phase should typically take 3–4 weeks for a standard renovation."
                : "Ajuste chaque durée selon ton horaire. La phase travaux devrait typiquement prendre 3 à 4 semaines pour une rénovation standard."}</p>
        </div>
    );
}

/* ------------------------------------------------------------------ */
/*  Financing Calculator                                               */
/* ------------------------------------------------------------------ */

function FinancingCalculator({ estimate, formatCurrency, language }) {
    const defaultAmount = estimate?.totalMid || estimate?.totalMax || 0;
    const [principal, setPrincipal] = useState(defaultAmount > 0 ? defaultAmount : 25000);
    const [annualRate, setAnnualRate] = useState(6.99);
    const [termMonths, setTermMonths] = useState(60);

    useEffect(() => {
        if (defaultAmount > 0 && principal === 25000) {
            setPrincipal(defaultAmount);
        }
    }, [defaultAmount, principal]);

    const monthlyRate = annualRate / 100 / 12;
    const monthlyPayment = monthlyRate > 0
        ? (principal * monthlyRate * Math.pow(1 + monthlyRate, termMonths)) / (Math.pow(1 + monthlyRate, termMonths) - 1)
        : principal / termMonths;
    const totalCost = monthlyPayment * termMonths;
    const totalInterest = totalCost - principal;

    return (
        <div className="financing-calc-tool">
            <div className="financing-calc-inputs">
                <div className="financing-calc-field">
                    <label htmlFor="financing-principal">{language === "en" ? "Amount to finance" : "Montant à financer"}</label>
                    <input
                        id="financing-principal"
                        min="0"
                        onChange={(event) => setPrincipal(Number(event.target.value) || 0)}
                        step="500"
                        type="number"
                        value={principal || ""}
                    />
                </div>
                <div className="financing-calc-field">
                    <label htmlFor="financing-rate">{language === "en" ? "Annual rate (%)" : "Taux annuel (%)"}</label>
                    <input
                        id="financing-rate"
                        min="0"
                        max="30"
                        onChange={(event) => setAnnualRate(Number(event.target.value) || 0)}
                        step="0.25"
                        type="number"
                        value={annualRate || ""}
                    />
                </div>
                <div className="financing-calc-field">
                    <label htmlFor="financing-term">{language === "en" ? "Term (months)" : "Terme (mois)"}</label>
                    <input
                        id="financing-term"
                        min="6"
                        max="240"
                        onChange={(event) => setTermMonths(Number(event.target.value) || 12)}
                        step="6"
                        type="number"
                        value={termMonths || ""}
                    />
                </div>
            </div>
            <div className="financing-calc-result-grid">
                <div className="financing-calc-result financing-calc-result-primary">
                    <span>{language === "en" ? "Monthly payment" : "Paiement mensuel"}</span>
                    <strong>{formatCurrency(Math.round(monthlyPayment))}</strong>
                    <p>{language === "en" ? `${termMonths} months at ${annualRate}%` : `${termMonths} mois à ${annualRate} %`}</p>
                </div>
                <div className="financing-calc-result">
                    <span>{language === "en" ? "Total interest" : "Intérêts totaux"}</span>
                    <strong>{formatCurrency(Math.round(totalInterest))}</strong>
                </div>
                <div className="financing-calc-result">
                    <span>{language === "en" ? "Total cost" : "Coût total"}</span>
                    <strong>{formatCurrency(Math.round(totalCost))}</strong>
                </div>
            </div>
            <p className="input-help financing-calc-note">{language === "en"
                ? "This is a planning estimate. Actual rates depend on your credit and lender. Quebec homeowners can also check Desjardins, National Bank, and Financeit for renovation loans."
                : "Ceci est une estimation de planification. Les taux réels dépendent de votre crédit et du prêteur. Les propriétaires québécois peuvent aussi vérifier Desjardins, Banque Nationale et Financeit pour les prêts rénovation."}</p>
        </div>
    );
}

function QuoteComparisonTool({ estimate, formatCurrency, language }) {
    const [quoteLines, setQuoteLines] = useState([]);
    const scopeSections = Array.isArray(estimate?.scopeSections) ? estimate.scopeSections : [];
    const benchmarkLines = useMemo(() => {
        const lines = [];
        for (const section of scopeSections) {
            if (!Array.isArray(section?.items)) continue;
            for (const item of section.items) {
                const amount = Number(item?.midEstimate || item?.minEstimate || 0);
                if (amount > 0) {
                    lines.push({ label: item.label || item.name || section.title, benchmark: amount });
                }
            }
        }
        return lines;
    }, [scopeSections]);

    function handleQuoteAmountChange(index, rawValue) {
        const nextLines = [...quoteLines];
        nextLines[index] = { ...nextLines[index], quoted: Number(rawValue) || 0 };
        setQuoteLines(nextLines);
    }

    useEffect(() => {
        if (benchmarkLines.length > 0 && quoteLines.length === 0) {
            setQuoteLines(benchmarkLines.map((line) => ({ ...line, quoted: 0 })));
        }
    }, [benchmarkLines, quoteLines.length]);

    const activeLines = quoteLines.length > 0 ? quoteLines : benchmarkLines.map((line) => ({ ...line, quoted: 0 }));
    const quotedTotal = activeLines.reduce((sum, line) => sum + (line.quoted || 0), 0);
    const benchmarkTotal = activeLines.reduce((sum, line) => sum + (line.benchmark || 0), 0);
    const totalResult = compareQuoteLine("total", quotedTotal, benchmarkTotal);

    if (benchmarkLines.length === 0) {
        return (
            <p className="input-help quebec-quote-empty">
                {language === "en"
                    ? "Generate an estimate first — the comparison grid will populate from the active budget lines."
                    : "Génère d'abord une estimation — la grille se remplira depuis les lignes budget actives."}
            </p>
        );
    }

    return (
        <div className="quebec-quote-tool">
            <div className="quebec-quote-header">
                <span>{language === "en" ? "Budget line" : "Ligne budget"}</span>
                <span>{language === "en" ? "App benchmark" : "Repère app"}</span>
                <span>{language === "en" ? "Contractor quote" : "Soumission entrepreneur"}</span>
                <span>{language === "en" ? "Verdict" : "Verdict"}</span>
            </div>
            {activeLines.map((line, index) => {
                const result = line.quoted > 0 ? compareQuoteLine(line.label, line.quoted, line.benchmark) : null;
                return (
                    <div className="quebec-quote-row" key={`${line.label}-${index}`}>
                        <span className="quebec-quote-label">{line.label}</span>
                        <span className="quebec-quote-benchmark">{formatCurrency(line.benchmark)}</span>
                        <input
                            className="quebec-quote-input"
                            min="0"
                            onChange={(event) => handleQuoteAmountChange(index, event.target.value)}
                            placeholder="0"
                            type="number"
                            value={line.quoted || ""}
                        />
                        <span className={`quebec-quote-verdict${result ? ` quebec-verdict-${result.verdict}` : ""}`}>
                            {result
                                ? (result.verdict === "fair"
                                    ? (language === "en" ? `✓ Fair (${result.deviationPercent > 0 ? "+" : ""}${result.deviationPercent}%)` : `✓ Juste (${result.deviationPercent > 0 ? "+" : ""}${result.deviationPercent}%)`)
                                    : result.verdict === "high"
                                        ? (language === "en" ? `▲ High (+${result.deviationPercent}%)` : `▲ Élevé (+${result.deviationPercent}%)`)
                                        : (language === "en" ? `▼ Low (${result.deviationPercent}%)` : `▼ Bas (${result.deviationPercent}%)`))
                                : "—"}
                        </span>
                    </div>
                );
            })}
            {quotedTotal > 0 ? (
                <div className={`quebec-quote-total quebec-verdict-${totalResult.verdict}`}>
                    <strong>{language === "en" ? "Total" : "Total"}</strong>
                    <span>{formatCurrency(benchmarkTotal)}</span>
                    <strong>{formatCurrency(quotedTotal)}</strong>
                    <span className="quebec-quote-verdict-total">
                        {totalResult.verdict === "fair"
                            ? (language === "en" ? `✓ Fair overall (${totalResult.deviationPercent > 0 ? "+" : ""}${totalResult.deviationPercent}%)` : `✓ Juste globalement (${totalResult.deviationPercent > 0 ? "+" : ""}${totalResult.deviationPercent}%)`)
                            : totalResult.verdict === "high"
                                ? (language === "en" ? `▲ ${totalResult.deviationPercent}% above benchmark` : `▲ ${totalResult.deviationPercent}% au-dessus du repère`)
                                : (language === "en" ? `▼ ${Math.abs(totalResult.deviationPercent)}% below benchmark` : `▼ ${Math.abs(totalResult.deviationPercent)}% sous le repère`)}
                    </span>
                </div>
            ) : null}
        </div>
    );
}

function StudioDisclosure({ title, caption, defaultOpen = false, children, tone = "default", className = "" }) {
    return (
        <details className={`app-disclosure app-disclosure-${tone}${className ? ` ${className}` : ""}`} open={defaultOpen}>
            <summary className="app-disclosure-summary">
                <div>
                    <strong>{title}</strong>
                    {caption ? <span>{caption}</span> : null}
                </div>
                <span className="app-disclosure-toggle" aria-hidden="true">
                    <span className="app-disclosure-toggle-when-closed">Afficher</span>
                    <span className="app-disclosure-toggle-when-open">Masquer</span>
                </span>
            </summary>
            <div className="app-disclosure-content">{children}</div>
        </details>
    );
}

// ─── EstimateScenarioBlock ────────────────────────────────────────────────────
// Renders the 3-scenario block (optimistic / probable / pessimistic) with
// risk reasons per column. Pure display — no side effects.
function EstimateScenarioBlock({ scenarios, language }) {
    if (!scenarios) return null;
    const isEn = language === "en";
    const title = isEn ? "Budget scenarios" : "Scénarios budgétaires";
    const subtitle = isEn
        ? "Actual cost depends on site conditions, hidden work, and permit needs."
        : "Le coût réel dépend de l'état du chantier, des travaux cachés et des permis.";

    const cols = [scenarios.optimistic, scenarios.probable, scenarios.pessimistic];

    return (
        <div className="est-scenario-block">
            <div className="est-scenario-header">
                <span className="est-scenario-title">{title}</span>
                <span className="est-scenario-subtitle">{subtitle}</span>
            </div>
            <div className="est-scenario-grid">
                {cols.map((col) => (
                    <div
                        key={col.label}
                        className={`est-scenario-col${col.highlighted ? " est-scenario-col--highlighted" : ""}`}
                        style={{ "--sc-color": col.color }}
                    >
                        <div className="est-scenario-col-label">{col.label}</div>
                        <div className="est-scenario-col-value">{col.value}</div>
                        <ul className="est-scenario-reasons">
                            {col.reasons.map((r) => (
                                <li key={r} className="est-scenario-reason">{r}</li>
                            ))}
                        </ul>
                    </div>
                ))}
            </div>
        </div>
    );
}

// ─── EstimateDeltaBanner ──────────────────────────────────────────────────────
// Compact banner comparing modification estimate mid vs original estimate mid.
// Shows absolute delta + % with colour-coded arrow.
function EstimateDeltaBanner({ delta, formatCurrency, language }) {
    if (!delta) return null;
    const { diff, pct, origMid } = delta;
    const isPos = diff >= 0;
    const sign = isPos ? "+" : "−";
    const absAmt = formatCurrency(Math.abs(diff));
    const absPct = Math.abs(pct);
    const origFmt = formatCurrency(origMid);
    const label = language === "en"
        ? `vs. initial estimate (${origFmt} mid)`
        : `vs. estimé initial (${origFmt} médian)`;
    return (
        <div className={`est-delta-banner${isPos ? " est-delta-banner--up" : " est-delta-banner--down"}`}>
            <span className="est-delta-arrow" aria-hidden="true">{isPos ? "↑" : "↓"}</span>
            <span className="est-delta-amount">{sign}{absAmt}</span>
            <span className="est-delta-pct">({sign}{absPct}%)</span>
            <span className="est-delta-label">{label}</span>
        </div>
    );
}

function buildBriefPreview(text, language) {
    const normalizedText = typeof text === "string" ? text.trim().replace(/\s+/g, " ") : "";

    if (!normalizedText) {
        return language === "en"
            ? "The brief will appear here as soon as an analysis or render is ready."
            : "Le brief se remplira ici dès qu'une analyse ou un rendu sera prêt.";
    }

    if (normalizedText.length <= 220) {
        return normalizedText;
    }

    return `${normalizedText.slice(0, 217).trim()}...`;
}

// ─── EstimateAssumptionsPanel ─────────────────────────────────────────────────
// Contractor-facing panel showing: confidence badge, pricing scenario scope
// zones, and top price drivers extracted from estimateDecisionContext.
const SEVERITY_COLOR = { high: "#f87171", medium: "#fbbf24", low: "#94a3b8" };
const CONF_COLOR = { high: "#4ade80", medium: "#fbbf24", moderate: "#fbbf24", low: "#f87171" };

function EstimateAssumptionsPanel({ estimate, language }) {
    const ctx = estimate?.estimateDecisionContext;
    if (!ctx) return null;

    const isEn = language === "en";
    const confidence = ctx.decisionConfidence || null;
    const scenario = ctx.pricingScenario || null;
    const drivers = Array.isArray(ctx.primaryPriceDrivers) ? ctx.primaryPriceDrivers.slice(0, 4) : [];
    const hiddenCount = Array.isArray(ctx.hiddenWorkTriggers) ? ctx.hiddenWorkTriggers.length : 0;

    const confKey = String(confidence?.level || "").toLowerCase();
    const confColor = CONF_COLOR[confKey] || "#94a3b8";

    if (!confidence && !scenario && drivers.length === 0) return null;

    return (
        <div className="est-assumptions-panel">
            <div className="est-assumptions-header">
                <span className="est-assumptions-title">
                    {isEn ? "Estimate assumptions" : "Hypothèses de l'estimé"}
                </span>
                {confidence?.label && (
                    <span className="est-assumptions-conf-badge" style={{ color: confColor, borderColor: confColor + "44", background: confColor + "11" }}>
                        {confidence.label}
                    </span>
                )}
                {hiddenCount > 0 && (
                    <span className="est-assumptions-hidden-pill">
                        {hiddenCount} {isEn ? "hidden work risk" + (hiddenCount > 1 ? "s" : "") : "risque" + (hiddenCount > 1 ? "s" : "") + " caché" + (hiddenCount > 1 ? "s" : "")}
                    </span>
                )}
            </div>
            {confidence?.summary && (
                <p className="est-assumptions-conf-summary">{confidence.summary}</p>
            )}
            {scenario?.includedScopeLabels?.length > 0 && (
                <div className="est-assumptions-zones">
                    {scenario.includedScopeLabels.map((z) => (
                        <span key={z} className="est-assumptions-zone-chip">{z}</span>
                    ))}
                </div>
            )}
            {drivers.length > 0 && (
                <ul className="est-assumptions-drivers">
                    {drivers.map((d) => (
                        <li key={d.id || d.label} className="est-assumptions-driver">
                            <span
                                className="est-assumptions-driver-dot"
                                style={{ background: SEVERITY_COLOR[d.severity] || "#94a3b8" }}
                                aria-hidden="true"
                            />
                            <div className="est-assumptions-driver-body">
                                <span className="est-assumptions-driver-label">{d.label}</span>
                                {d.detail && (
                                    <span className="est-assumptions-driver-detail">{d.detail}</span>
                                )}
                            </div>
                        </li>
                    ))}
                </ul>
            )}
        </div>
    );
}

function StudioHeroCard({ budgetLabel, ctaLabel, note, onPrimaryAction, rangeLabel, statusPill }) {
    return (
        <div className="studio-budget-hero">
            <div className="studio-budget-hero-copy">
                <p className="panel-eyebrow">Repère principal</p>
                <h3>{budgetLabel}</h3>
                <p>{note}</p>
                <div className="studio-budget-hero-pills">
                    <span className="shape-indicator-pill">{statusPill}</span>
                    <span className="shape-indicator-pill">{rangeLabel}</span>
                </div>
            </div>
            <button className="generate-button studio-budget-hero-button" onClick={onPrimaryAction} type="button">
                {ctaLabel}
            </button>
        </div>
    );
}

function StudioRetainedDecisionCard({
    actionLabel,
    decision,
    language = "fr",
    onPrimaryAction,
    secondaryActionLabel = "",
    onSecondaryAction = null
}) {
    if (!decision?.imageUrl) {
        return null;
    }

    return (
        <article className="studio-card studio-retained-decision-card">
            <div className="studio-retained-decision-media-shell">
                <img alt={decision.title || (language === "en" ? "Retained choice" : "Choix retenu")} className="studio-retained-decision-media" src={decision.imageUrl} />
            </div>
            <div className="studio-retained-decision-copy">
                <div className="studio-retained-decision-header">
                    <div>
                        <p className="panel-eyebrow">{language === "en" ? "Retained visual base" : "Base visuelle retenue"}</p>
                        <h3>{decision.title || (language === "en" ? "Retained direction" : "Direction retenue")}</h3>
                    </div>
                    <span className="shape-indicator-pill">{decision.statusLabel}</span>
                </div>
                <p>
                    {decision.note
                        || (language === "en"
                            ? "This is the visual direction currently carried into the budget and dossier workspaces."
                            : "C'est la direction visuelle actuellement transportée dans les espaces budget et dossier.")}
                </p>
                <div className="generation-actions compact-actions">
                    <button className="secondary-action-button" onClick={onPrimaryAction} type="button">
                        {actionLabel}
                    </button>
                    {onSecondaryAction && secondaryActionLabel ? (
                        <button className="secondary-action-button" onClick={onSecondaryAction} type="button">
                            {secondaryActionLabel}
                        </button>
                    ) : null}
                </div>
            </div>
        </article>
    );
}

function scrollStudioSectionIntoView(sectionId) {
    if (typeof document === "undefined") {
        return;
    }

    const target = document.getElementById(sectionId);

    if (!target) {
        return;
    }

    target.scrollIntoView({
        behavior: "smooth",
        block: "start"
    });
}

function StudioWorkbenchJumpCard({ actionLabel, detail, eyebrow, isActive = false, onAction = null, pill, targetId, title }) {
    const handleAction = () => {
        if (typeof onAction === "function") {
            onAction();
            return;
        }

        scrollStudioSectionIntoView(targetId);
    };

    return (
        <article className={`studio-focus-card studio-focus-card-jump${isActive ? " is-active" : ""}`}>
            <div className="studio-focus-card-copy">
                <p className="panel-eyebrow">{eyebrow}</p>
                <h3>{title}</h3>
                <p>{detail}</p>
            </div>
            <div className="studio-focus-card-footer">
                {pill ? <span className="shape-indicator-pill">{pill}</span> : <span aria-hidden="true" className="studio-focus-card-spacer" />}
                <button
                    aria-pressed={isActive}
                    className={`secondary-action-button studio-focus-card-action${isActive ? " is-active" : ""}`}
                    onClick={handleAction}
                    type="button"
                >
                    {actionLabel}
                </button>
            </div>
        </article>
    );
}

function getComparableLinkedMaterialCategory(product, roomKind = "kitchen") {
    return String(product?.linkedMaterialCategory || "").trim() || inferTrackedMaterialCategoryFromComparable(product, roomKind);
}

function normalizeComparableRange(range) {
    const low = Number(range?.low || 0);
    const high = Number(range?.high || 0);

    if (low <= 0 && high <= 0) {
        return null;
    }

    return {
        low: Math.min(low || high, high || low),
        high: Math.max(low || high, high || low)
    };
}

function buildComparablePriceAlignment(product, language = "fr") {
    const observedRange = normalizeComparableRange(product?.observedPriceRange);
    const suggestedRange = normalizeComparableRange(product?.suggestedMaterialPriceRange);

    if (!observedRange || !suggestedRange) {
        return null;
    }

    const overlapLow = Math.max(observedRange.low, suggestedRange.low);
    const overlapHigh = Math.min(observedRange.high, suggestedRange.high);

    if (overlapHigh >= overlapLow) {
        return {
            tone: "aligned",
            label: language === "en" ? "Aligned to estimate" : "Aligné à l'estimé",
            detail: language === "en"
                ? "Observed market markers overlap the current material allowance."
                : "Les repères marché recoupent la provision matière actuelle."
        };
    }

    if (observedRange.high < suggestedRange.low * 0.88) {
        return {
            tone: "below",
            label: language === "en" ? "Below estimate" : "Sous l'estimé",
            detail: language === "en"
                ? "Observed products sit below the current allowance and can support a leaner option."
                : "Les produits observés sont sous la provision actuelle et peuvent soutenir une option plus serrée."
        };
    }

    if (observedRange.low > suggestedRange.high * 1.12) {
        return {
            tone: "above",
            label: language === "en" ? "Above estimate" : "Au-dessus",
            detail: language === "en"
                ? "Observed products sit above the current allowance and need an intentional budget move."
                : "Les produits observés dépassent la provision actuelle et demandent un vrai ajustement budget."
        };
    }

    return {
        tone: "watch",
        label: language === "en" ? "Needs review" : "A revoir",
        detail: language === "en"
            ? "Market markers and the material allowance do not clearly meet yet."
            : "Les repères marché et la provision matière ne se croisent pas clairement pour l'instant."
    };
}

const COMPARABLE_MARKET_TONE_PRIORITY = {
    aligned: 4,
    below: 3,
    watch: 2,
    above: 1
};

function getComparableMerchantCueCount(product = {}) {
    const sampleEntries = Array.isArray(product?.sampleEntries) ? product.sampleEntries.length : 0;
    const supplierLinks = Array.isArray(product?.links) ? product.links.length : 0;

    return sampleEntries + supplierLinks;
}

function getComparableMarketPriorityScore(product = {}, language = "fr") {
    const priceAlignment = buildComparablePriceAlignment(product, language);
    const sampleEntries = Array.isArray(product?.sampleEntries) ? product.sampleEntries.length : 0;
    const supplierLinks = Array.isArray(product?.links) ? product.links.length : 0;
    const hasLocalSummary = Boolean(String(product?.localSupplierSummary || "").trim());
    const hasObservedRange = Boolean(normalizeComparableRange(product?.observedPriceRange));
    const hasSuggestedRange = Boolean(normalizeComparableRange(product?.suggestedMaterialPriceRange));

    return ((COMPARABLE_MARKET_TONE_PRIORITY[priceAlignment?.tone] || 0) * 100)
        + (Math.min(sampleEntries, 6) * 12)
        + (Math.min(supplierLinks, 6) * 4)
        + (hasObservedRange ? 8 : 0)
        + (hasSuggestedRange ? 4 : 0)
        + (hasLocalSummary ? 2 : 0);
}

export function sortComparableProductsForDisplay(products = [], language = "fr") {
    return [...(Array.isArray(products) ? products : [])].sort((leftProduct, rightProduct) => {
        const scoreDelta = getComparableMarketPriorityScore(rightProduct, language) - getComparableMarketPriorityScore(leftProduct, language);

        if (scoreDelta !== 0) {
            return scoreDelta;
        }

        const cueDelta = getComparableMerchantCueCount(rightProduct) - getComparableMerchantCueCount(leftProduct);

        if (cueDelta !== 0) {
            return cueDelta;
        }

        return String(leftProduct?.title || "").localeCompare(String(rightProduct?.title || ""), language === "en" ? "en" : "fr");
    });
}

function buildComparableShowcaseFallbackItem(product = {}, roomKind = "kitchen", language = "fr") {
    const sampleEntries = Array.isArray(product?.sampleEntries) ? product.sampleEntries : [];
    const supplierLinks = Array.isArray(product?.links) ? product.links : [];
    const featuredEntry = filterProductLikeMerchantReferences([
        ...sampleEntries,
        ...supplierLinks
    ], product)[0] || null;
    const priceAlignment = buildComparablePriceAlignment(product, language);

    if (!featuredEntry?.href) {
        return null;
    }

    return {
        categoryName: getComparableLinkedMaterialCategory(product, roomKind),
        title: String(featuredEntry?.title || product?.title || "").trim(),
        supplierName: String(featuredEntry?.supplierName || "").trim(),
        href: String(featuredEntry?.href || "").trim(),
        imageUrl: String(featuredEntry?.imageUrl || "").trim(),
        priceValue: Number(featuredEntry?.price || 0) || 0,
        priceLabel: "",
        reasonLabel: String(featuredEntry?.note || featuredEntry?.reasonLabel || "").trim(),
        sourceKind: sampleEntries.length > 0 ? "catalog-product" : "merchant-link",
        alignmentTone: priceAlignment?.tone || "watch",
        alignmentLabel: priceAlignment?.label || (language === "en" ? "Needs review" : "A revoir"),
        alignmentDetail: priceAlignment?.detail || "",
        estimateMaterialLineLabel: String(product?.estimateMaterialLineLabel || "").trim(),
        suggestedMaterialPriceRange: normalizeComparableRange(product?.suggestedMaterialPriceRange),
        observedPriceRange: normalizeComparableRange(product?.observedPriceRange),
        merchantCueCount: getComparableMerchantCueCount(product),
        detectedSelection: String(product?.detectedSelection || "").trim(),
        generatedSearchQuery: String(product?.generatedSearchQuery || "").trim(),
        visualMatchScore: 0,
        visualMatchLabel: "",
        visualMatchSummary: "",
        alternateCount: 0,
        alternateReferences: [],
        isAlreadyLinked: false
    };
}

export function buildMerchantRecommendationShowcaseItems({ primaryRecommendations = [], comparableProducts = [], roomKind = "kitchen", language = "fr", limit = 6 } = {}) {
    const primaryEntries = Array.isArray(primaryRecommendations)
        ? primaryRecommendations.filter((entry) => String(entry?.href || "").trim())
        : [];
    const fallbackEntries = sortComparableProductsForDisplay(comparableProducts, language)
        .map((product) => buildComparableShowcaseFallbackItem(product, roomKind, language))
        .filter(Boolean);
    const combinedEntries = [...primaryEntries, ...fallbackEntries].sort((leftEntry, rightEntry) => {
        const linkedDelta = Number(Boolean(rightEntry?.isAlreadyLinked)) - Number(Boolean(leftEntry?.isAlreadyLinked));

        if (linkedDelta !== 0) {
            return linkedDelta;
        }

        const visualDelta = (Number(rightEntry?.visualMatchScore || 0) || 0) - (Number(leftEntry?.visualMatchScore || 0) || 0);

        if (visualDelta !== 0) {
            return visualDelta;
        }

        const alignmentDelta = (COMPARABLE_MARKET_TONE_PRIORITY[rightEntry?.alignmentTone] || 0) - (COMPARABLE_MARKET_TONE_PRIORITY[leftEntry?.alignmentTone] || 0);

        if (alignmentDelta !== 0) {
            return alignmentDelta;
        }

        const cueDelta = (Number(rightEntry?.merchantCueCount || 0) || 0) - (Number(leftEntry?.merchantCueCount || 0) || 0);

        if (cueDelta !== 0) {
            return cueDelta;
        }

        return String(leftEntry?.title || "").localeCompare(String(rightEntry?.title || ""), language === "en" ? "en" : "fr");
    });
    const seenCategoryKeys = new Set();
    const seenHrefs = new Set();

    return combinedEntries.filter((entry) => {
        const href = String(entry?.href || "").trim();
        const categoryKey = normalizeTrackedBoardCategoryName(entry?.categoryName || "");

        if (!href || seenHrefs.has(href) || (categoryKey && seenCategoryKeys.has(categoryKey))) {
            return false;
        }

        seenHrefs.add(href);

        if (categoryKey) {
            seenCategoryKeys.add(categoryKey);
        }

        return true;
    }).slice(0, Math.max(1, Number(limit) || 6));
}

function collectComparablePreviewUrls(products = []) {
    return Array.from(new Set((Array.isArray(products) ? products : []).flatMap((product) => [
        ...(Array.isArray(product?.sampleEntries) ? product.sampleEntries : []),
        ...(Array.isArray(product?.links) ? product.links : [])
    ].map((entry) => String(entry?.href || "").trim()).filter(Boolean))));
}

function ComparableMarketGrid({ actions, apiBaseUrl = "", helpers, language, products = [], roomKind, gridClassName = "material-board-grid" }) {
    const sortedProducts = sortComparableProductsForDisplay(products, language);
    const comparablePreviewUrls = collectComparablePreviewUrls(sortedProducts).slice(0, 18);

    useEffect(() => {
        comparablePreviewUrls.forEach((productUrl) => {
            void requestComparableProductPreview(productUrl, apiBaseUrl);
        });
    }, [apiBaseUrl, comparablePreviewUrls.join("::")]);

    const categoryBuckets = [];
    const categoryIndexById = new Map();

    sortedProducts.forEach((product, index) => {
        const categoryLabel = getComparableLinkedMaterialCategory(product, roomKind) || (language === "en" ? `Group ${index + 1}` : `Groupe ${index + 1}`);
        const categoryId = normalizeTrackedBoardCategoryName(categoryLabel || `group-${index + 1}`) || `group-${index + 1}`;

        if (categoryIndexById.has(categoryId)) {
            categoryBuckets[categoryIndexById.get(categoryId)].count += 1;
            return;
        }

        categoryIndexById.set(categoryId, categoryBuckets.length);
        categoryBuckets.push({
            id: categoryId,
            label: categoryLabel,
            count: 1
        });
    });

    const categoryOptions = [
        {
            id: "all",
            label: language === "en" ? "All finish groups" : "Tous les postes",
            count: sortedProducts.length
        },
        ...categoryBuckets
    ];
    const [activeCategory, setActiveCategory] = useState("all");
    const selectedCategory = categoryOptions.some((option) => option.id === activeCategory) ? activeCategory : "all";
    const filteredProducts = sortedProducts.filter((product) => {
        if (selectedCategory === "all") {
            return true;
        }

        return normalizeTrackedBoardCategoryName(getComparableLinkedMaterialCategory(product, roomKind)) === selectedCategory;
    });

    return (
        <div className="comparable-market-browser">
            <div className="comparable-market-browser-header">
                <div className="comparable-market-browser-copy">
                    <span className="comparable-market-browser-pill">{language === "en" ? "Shopping browser" : "Navigation magasinage"}</span>
                    <p>{language === "en"
                        ? "The most visual and price-relevant groups surface first. Preview the strongest merchant product, then open the supplier lanes only when you need alternates."
                        : "Les groupes les plus visuels et les plus pertinents côté prix remontent d'abord. Prévisualise le meilleur produit marchand, puis ouvre les voies fournisseurs seulement pour les variantes."}</p>
                </div>
                {categoryOptions.length > 1 ? (
                    <div aria-label={language === "en" ? "Merchant recommendation filters" : "Filtres recommandations marchandes"} className="comparable-market-filter-row">
                        {categoryOptions.map((option) => (
                            <button
                                className={`comparable-market-filter-button${selectedCategory === option.id ? " is-active" : ""}`}
                                key={option.id}
                                onClick={() => setActiveCategory(option.id)}
                                type="button"
                            >
                                <span>{option.label}</span>
                                <strong>{option.count}</strong>
                            </button>
                        ))}
                    </div>
                ) : null}
            </div>
            <div className={gridClassName}>
                {filteredProducts.map((product, productIndex) => {
                    const inferredTrackedCategory = getComparableLinkedMaterialCategory(product, roomKind);
                    const sampleEntries = Array.isArray(product.sampleEntries) ? product.sampleEntries : [];
                    const supplierLinks = Array.isArray(product.links) ? product.links : [];
                    const previewableReferences = filterProductLikeMerchantReferences([
                        ...sampleEntries,
                        ...supplierLinks
                    ], product).filter((entry, index, entries) => entries.findIndex((candidate) => String(candidate?.href || "").trim() === String(entry?.href || "").trim()) === index);
                    const previewableHrefSet = new Set(previewableReferences.map((entry) => String(entry?.href || "").trim()).filter(Boolean));
                    const merchantLaneLinks = supplierLinks.filter((link) => !previewableHrefSet.has(String(link?.href || "").trim()));
                    const merchantCueCount = sampleEntries.length + supplierLinks.length;
                    const priceAlignment = buildComparablePriceAlignment(product, language);
                    const factItems = [
                        product.detectedSelection ? {
                            label: language === "en" ? "Detected finish" : "Fini détecté",
                            value: product.detectedSelection
                        } : null,
                        product.estimateMaterialLineLabel ? {
                            label: language === "en" ? "Estimate anchor" : "Ancre estimé",
                            value: product.estimateMaterialLineLabel
                        } : null,
                        product.observedPriceRange ? {
                            label: language === "en" ? "Observed marker" : "Repère observé",
                            value: helpers.formatCostRange(product.observedPriceRange)
                        } : null,
                        product.suggestedMaterialPriceRange ? {
                            label: language === "en" ? "Allowance" : "Provision",
                            value: `${helpers.formatCostRange(product.suggestedMaterialPriceRange)}${product.suggestedMaterialPriceContext ? `${language === "en" ? " for " : " pour "}${product.suggestedMaterialPriceContext}` : ""}`
                        } : null,
                        product.suggestedMaterialUnitPriceRange ? {
                            label: language === "en" ? "Surface marker" : "Repère surface",
                            value: `${helpers.formatCostRange(product.suggestedMaterialUnitPriceRange)} / ${language === "en" ? "sq ft" : "pi²"}`
                        } : null
                    ].filter(Boolean);

                    return (
                        <div className="material-card material-card-premium comparable-market-card" key={`${product.title}-${product.generatedSearchQuery || product.detectedSelection || productIndex}`}>
                            <div className="comparable-market-card-topline">
                                {inferredTrackedCategory ? <span className="comparable-market-pill comparable-market-pill-category">{inferredTrackedCategory}</span> : null}
                                <span className="comparable-market-pill">{language === "en" ? `${merchantCueCount} cues` : `${merchantCueCount} repères`}</span>
                                {priceAlignment ? <span className={`comparable-market-pill comparable-market-pill-${priceAlignment.tone}`}>{priceAlignment.label}</span> : null}
                            </div>
                            <div className="comparable-market-card-header">
                                <ComparableMarketSectionHero
                                    apiBaseUrl={apiBaseUrl}
                                    categoryName={inferredTrackedCategory}
                                    language={language}
                                    product={product}
                                />
                                <div className="comparable-market-card-copy-shell">
                                    <div className="comparable-market-card-copy">
                                        <p className="comparison-title">{product.title}</p>
                                        {product.localSupplierSummary ? <p className="history-meta comparable-query">{product.localSupplierSummary}</p> : null}
                                        {priceAlignment?.detail ? <p className="history-meta comparable-query comparable-market-alignment-copy">{priceAlignment.detail}</p> : null}
                                        {product.generatedSearchQuery ? <p className="history-meta comparable-query comparable-market-query-label">{language === "en" ? "Search launched" : "Recherche lancée"}: {product.generatedSearchQuery}</p> : null}
                                    </div>
                                    {factItems.length > 0 ? (
                                        <div className="comparable-market-fact-list">
                                            {factItems.map((fact) => (
                                                <div className="comparable-market-fact" key={`${product.title}-${fact.label}`}>
                                                    <span>{fact.label}</span>
                                                    <strong>{fact.value}</strong>
                                                </div>
                                            ))}
                                        </div>
                                    ) : null}
                                </div>
                            </div>
                            {previewableReferences.length > 0 ? (
                                <div className="comparable-market-section">
                                    <div className="comparable-market-section-header">
                                        <strong>{language === "en" ? "Recommended products" : "Produits recommandes"}</strong>
                                        <span>{language === "en" ? `${previewableReferences.length} item(s)` : `${previewableReferences.length} article(s)`}</span>
                                    </div>
                                    <div className="comparable-product-list comparable-product-card-grid">
                                        {previewableReferences.map((entry) => (
                                            <ComparableProductPreviewCard
                                                actions={actions}
                                                apiBaseUrl={apiBaseUrl}
                                                entry={entry}
                                                helpers={helpers}
                                                inferredTrackedCategory={inferredTrackedCategory}
                                                key={`${product.title}-${entry.href}`}
                                                language={language}
                                                productTitle={product.title}
                                            />
                                        ))}
                                    </div>
                                </div>
                            ) : null}
                            {merchantLaneLinks.length > 0 ? (
                                <div className="comparable-market-section comparable-market-section-secondary">
                                    <div className="comparable-market-section-header">
                                        <strong>{language === "en" ? "Merchants to browse" : "Marchands à explorer"}</strong>
                                        <span>{language === "en" ? `${merchantLaneLinks.length} links` : `${merchantLaneLinks.length} liens`}</span>
                                    </div>
                                    <div className="supplier-link-list comparable-supplier-card-list">
                                        {merchantLaneLinks.map((link) => (
                                            <ComparableSupplierLinkCard
                                                actions={actions}
                                                apiBaseUrl={apiBaseUrl}
                                                inferredTrackedCategory={inferredTrackedCategory}
                                                key={`${product.title}-${link.supplierName}`}
                                                language={language}
                                                link={link}
                                                searchQuery={product.generatedSearchQuery || ""}
                                            />
                                        ))}
                                    </div>
                                </div>
                            ) : null}
                            {inferredTrackedCategory ? <p className="input-help comparable-track-note">{language === "en" ? `Links from this card will land under ${inferredTrackedCategory}. Launch the analysis from the matching material card.` : `Les liens de cette carte iront sous ${inferredTrackedCategory}. Lance ensuite l'analyse depuis la carte matériau correspondante.`}</p> : null}
                        </div>
                    );
                })}
            </div>
        </div>
    );
}

function StudioEstimateTrustSummaryCard({ summary, language }) {
    if (!summary || !Array.isArray(summary.cards) || summary.cards.length === 0) {
        return null;
    }

    return (
        <div className="estimate-adjustment-card estimate-trust-card">
            <div className="estimate-breakdown-header">
                <p className="comparison-title">{language === "en" ? "Budget confidence snapshot" : "Instantané de confiance"}</p>
                <p className="estimate-breakdown-total">{summary.openCheckCount || 0}</p>
            </div>
            <div className="studio-client-commitment-grid">
                {summary.cards.map((card) => (
                    <article className="studio-client-commitment-card" key={`estimate-trust-${card.kind}`}>
                        <span>{card.label}</span>
                        <strong>{card.value}</strong>
                        <p>{card.detail}</p>
                    </article>
                ))}
            </div>
            {Array.isArray(summary.nextActions) && summary.nextActions.length > 0 ? (
                <div className="preparation-reinforcement-alerts">
                    {summary.nextActions.map((item) => (
                        <p className="preparation-reinforcement-alert" key={`estimate-trust-action-${item}`}>{item}</p>
                    ))}
                </div>
            ) : null}
        </div>
    );
}

function buildFixtureLibraryGroups(fixtures = []) {
    const groupedFixtures = new Map();
    const toneOrder = {
        neutral: 0,
        savings: 1,
        variable: 2,
        increase: 3
    };

    fixtures.forEach((fixture) => {
        const groupKey = fixture?.groupKey || "other";
        const currentGroup = groupedFixtures.get(groupKey) || {
            key: groupKey,
            label: fixture?.groupLabel || "",
            order: Number.isFinite(fixture?.groupOrder) ? fixture.groupOrder : Number.MAX_SAFE_INTEGER,
            items: []
        };

        currentGroup.items.push(fixture);
        groupedFixtures.set(groupKey, currentGroup);
    });

    return [...groupedFixtures.values()]
        .map((group) => ({
            ...group,
            items: [...group.items].sort((left, right) => {
                const confidenceDelta = (Number(right?.confidenceScore) || 0) - (Number(left?.confidenceScore) || 0);

                if (confidenceDelta !== 0) {
                    return confidenceDelta;
                }

                const toneDelta = (toneOrder[left?.budgetDeltaTone] ?? Number.MAX_SAFE_INTEGER) - (toneOrder[right?.budgetDeltaTone] ?? Number.MAX_SAFE_INTEGER);

                if (toneDelta !== 0) {
                    return toneDelta;
                }

                return String(left?.name || "").localeCompare(String(right?.name || ""), undefined, { sensitivity: "base" });
            })
        }))
        .sort((left, right) => left.order - right.order);
}

function StudioWorkspaceSection({ actions, config, helpers, model, viewModes, language, workspaceVariant = "studio" }) {
    const [isStudioAideOpen, setIsStudioAideOpen] = useState(false);
    const swapPhotoInputRef = useRef(null);
    const tx = (value) => translateUiLabel(language, value);
    const isContractorView = model.viewMode === viewModes.contractor;
    const isClientView = model.viewMode === viewModes.client;
    const isPreparationWorkspace = workspaceVariant === "preparation";
    const isStudioWorkspace = !isPreparationWorkspace;
    const hasEstimateContent = Boolean(model.activeEstimate?.scopeLabel);
    const hasBriefContent = Boolean(String(model.activeBrief || "").trim());
    const activeRetainedGenerationDecision = model.activeRetainedGenerationDecision || null;
    const canLaunchBudgetAnalysisFromRetainedDecision = Boolean(
        activeRetainedGenerationDecision?.imageUrl
        && activeRetainedGenerationDecision.mode !== "submission"
    );
    const baseMaterialBoardItems = Array.isArray(model.activeMaterialBoard) ? model.activeMaterialBoard : [];
    const submissionMeasurementReadiness = model.submissionMeasurementReadiness || {};
    const hasRequiredMeasurements = Boolean(submissionMeasurementReadiness.hasRequiredMeasurements);
    const hasPlannerAnchoredVolume = Boolean(model.hasPlanner3DSnapshot || submissionMeasurementReadiness.hasPlannerAnchoredVolume);
    const hasDetailedMeasurements = Boolean(submissionMeasurementReadiness.hasDetailedMeasurements);
    const isUsingTypicalDefaults = Boolean(submissionMeasurementReadiness.hasTypicalDefaultsFallback);
    const submissionMeasurementGrounding = model.generationResult?.requestSummary?.submissionAnalysis?.measurementGroundingHypotheses || null;
    const submissionMeasurementGroundingNextCheck = String(language === "en"
        ? submissionMeasurementGrounding?.nextCheckEn || ""
        : submissionMeasurementGrounding?.nextCheck || "").trim();
    const isPlannerAnchoredMeasurementSource = hasRequiredMeasurements && hasPlannerAnchoredVolume && !submissionMeasurementReadiness.hasRoomDimensions;
    const measurementCoverageValue = hasRequiredMeasurements
        ? (isUsingTypicalDefaults
            ? (language === "en" ? "Standard dimensions (approximate)" : "Dimensions standard (approximatif)")
            : isPlannerAnchoredMeasurementSource
                ? (language === "en" ? "Active plan envelope" : "Enveloppe du plan active")
                : (language === "en" ? "Measured envelope active" : "Enveloppe mesurée active"))
        : (language === "en" ? "Envelope still pending" : "Enveloppe encore à confirmer");
    const measurementPillLabel = hasRequiredMeasurements
        ? (isUsingTypicalDefaults
            ? (language === "en" ? "Standard defaults" : "Dimensions standard")
            : isPlannerAnchoredMeasurementSource
                ? (language === "en" ? "Plan-anchored" : "Plan calant l'enveloppe")
                : (language === "en" ? "Envelope grounded" : "Enveloppe calée"))
        : (language === "en" ? "Envelope pending" : "Enveloppe à saisir");
    const measurementChecklistCopy = isUsingTypicalDefaults
        ? (language === "en" ? "Standard room dimensions are being used for a first estimate. Enter actual measurements to tighten the budget." : "Des dimensions standard sont utilisées pour un premier estimé. Saisis les mesures réelles pour resserrer le budget.")
        : isPlannerAnchoredMeasurementSource
            ? (submissionMeasurementGroundingNextCheck || (language === "en" ? "The active plan already anchors the room envelope for pricing. Confirm it on site before freezing the amount." : "Le plan actif ancre déjà l'enveloppe de la pièce pour le chiffrage. Confirme-la sur chantier avant de figer le montant."))
            : (language === "en" ? "Enter the chantier room dimensions in the block above." : "Saisir les dimensions chantier de la pièce dans le bloc ci-dessus.");
    const buildMeasurementSuggestionEyebrow = (suggestion = null) => suggestion?.sourceKind === "plan-photo"
        ? (language === "en" ? "Plan + photo suggestion:" : "Suggestion plan + photo :")
        : (language === "en" ? "Plan suggestion:" : "Suggestion plan :");
    const buildMeasurementSuggestionActionLabel = (suggestion = null) => suggestion?.sourceKind === "plan-photo"
        ? (language === "en" ? "Apply plan + photo draft" : "Appliquer le brouillon plan + photo")
        : (language === "en" ? "Reuse plan suggestion" : "Reprendre la suggestion du plan");
    const hasValidatedMaterialBoard = Boolean(model.isMaterialBoardLocked);
    const isBudgetTightened = hasRequiredMeasurements && !isUsingTypicalDefaults && hasValidatedMaterialBoard;
    const isEstimateHeldForMeasurements = hasEstimateContent && model.hasSubmissionAnalysis && !hasRequiredMeasurements;
    const canShowEstimateContent = hasEstimateContent && model.hasSubmissionAnalysis && hasRequiredMeasurements;
    const comparableProducts = Array.isArray(model.activeComparableProducts) ? model.activeComparableProducts : [];
    const hasComparableProductContent = comparableProducts.length > 0;
    const displayedModificationEstimate = model.activeModificationPresentationEstimate || model.activeModificationEstimate;
    const briefPreview = buildBriefPreview(model.activeBrief, language);
    const scopedModificationMaterialBoard = useMemo(() => filterMaterialBoardByEstimateScope(
        model.activeMaterialBoard || [],
        displayedModificationEstimate?.targetElements || []
    ), [model.activeMaterialBoard, displayedModificationEstimate?.targetElements]);
    const activeEstimateMaterialDisplayItems = useMemo(() => {
        const ordered = orderEstimateMaterialItemsByBoard(model.activeEstimate?.materialItems || [], model.activeMaterialBoard || []);
        return buildTechnicalMaterialDisplayItems({ materialItems: ordered, materialBoard: model.activeMaterialBoard || [], language });
    }, [model.activeEstimate?.materialItems, model.activeMaterialBoard, language]);
    const displayedModificationMaterialDisplayItems = useMemo(() => {
        const scoped = filterMaterialBoardByEstimateScope(model.activeMaterialBoard || [], displayedModificationEstimate?.targetElements || []);
        const ordered = orderEstimateMaterialItemsByBoard(displayedModificationEstimate?.materialItems || [], scoped);
        return buildTechnicalMaterialDisplayItems({ materialItems: ordered, materialBoard: scoped, language });
    }, [model.activeMaterialBoard, displayedModificationEstimate, language]);
    const activeClientEstimatePresentation = useMemo(() => buildClientEstimatePresentation(model.activeEstimate || {}, {
        language,
        mode: "full",
        studioDossier: model.activeStudioDossier || null
    }), [model.activeEstimate, model.activeStudioDossier, language]);
    const activeEstimateTrustSummary = activeClientEstimatePresentation.trustSummary || null;
    const activeMerchantCategoryRecommendations = useMemo(() => getLocalMerchantCategoryRecommendations(
        model.activePropertyContext || null,
        model.targetRoomKind || "default",
        { language, maxEntriesPerCategory: 3 }
    ), [model.activePropertyContext, model.targetRoomKind, language]);
    const displayedModificationClientPresentation = useMemo(() => buildClientEstimatePresentation(displayedModificationEstimate || {}, {
        language,
        mode: "modification",
        studioDossier: model.activeStudioDossier || null
    }), [displayedModificationEstimate, model.activeStudioDossier, language]);
    const displayedModificationTrustSummary = displayedModificationClientPresentation.trustSummary || null;
    const activeEstimateDecisionSections = activeClientEstimatePresentation.sections.filter((section) => ["confidence", "evidence", "assumptions", "terms", "watch"].includes(section.kind));
    const displayedModificationDecisionSections = displayedModificationClientPresentation.sections.filter((section) => ["confidence", "evidence", "assumptions", "terms", "watch"].includes(section.kind));
    const activeConceptDirectionId = String(model.generationResult?.requestSummary?.conceptDirection || "").trim().toLowerCase();
    const activeEstimateBudgetRouteCards = useMemo(() => buildBudgetRouteCards({
        estimate: model.activeClientBudgetScenario
            ? { ...model.activeEstimate, clientFacingRange: { low: model.activeClientBudgetScenario.low, high: model.activeClientBudgetScenario.high }, clientFacingMid: model.activeClientBudgetScenario.mid }
            : (model.activeEstimate || {}),
        activeConceptDirectionId,
        formatCurrency: helpers.formatCurrency,
        language,
        variant: "full"
    }), [model.activeEstimate, model.activeClientBudgetScenario, activeConceptDirectionId, helpers.formatCurrency, language]);
    const modificationBudgetRouteCards = useMemo(() => buildBudgetRouteCards({
        estimate: model.activeClientBudgetScenario
            ? { ...displayedModificationEstimate, clientFacingRange: { low: model.activeClientBudgetScenario.low, high: model.activeClientBudgetScenario.high }, clientFacingMid: model.activeClientBudgetScenario.mid }
            : (displayedModificationEstimate || {}),
        activeConceptDirectionId,
        formatCurrency: helpers.formatCurrency,
        language,
        variant: "modification"
    }), [displayedModificationEstimate, model.activeClientBudgetScenario, activeConceptDirectionId, helpers.formatCurrency, language]);

    const activeEstimateScenarios = useMemo(() => buildEstimateScenarios({
        estimate: model.activeEstimate || {},
        formatCurrency: helpers.formatCurrency,
        language
    }), [model.activeEstimate, helpers.formatCurrency, language]);

    const modificationEstimateScenarios = useMemo(() => buildEstimateScenarios({
        estimate: displayedModificationEstimate || {},
        formatCurrency: helpers.formatCurrency,
        language
    }), [displayedModificationEstimate, helpers.formatCurrency, language]);

    // Delta: modification estimate mid vs original estimate mid (for real-time diff banner)
    const estimateMidDelta = useMemo(() => {
        const origMid = model.activeEstimate?.clientFacingMid || model.activeEstimate?.mid || 0;
        const modMid = displayedModificationEstimate?.clientFacingMid || displayedModificationEstimate?.mid || 0;
        if (!origMid || !modMid) return null;
        const diff = Math.round(modMid - origMid);
        const pct = Math.round((diff / origMid) * 100);
        return { diff, pct, origMid, modMid };
    }, [model.activeEstimate, displayedModificationEstimate]);

    const countertopAreaPreviewValue = model.activeCountertopMeasurementState.useManual
        && model.activeCountertopMeasurementPreview?.usedManualMeasurements
        && Number.isFinite(model.activeCountertopMeasurementPreview.effectiveSurfaceAreaSqFt)
        ? Number(model.activeCountertopMeasurementPreview.effectiveSurfaceAreaSqFt.toFixed(2))
        : "";
    const guidanceSnapshotItems = useMemo(() => buildStudioGuidanceSnapshotItems(model, language), [
        model.activeProductGuidance,
        model.activeEstimate?.scopeLabel,
        model.activeModificationPresentationEstimate?.scopeLabel,
        model.activeModificationEstimate?.scopeLabel,
        model.submissionMeasurementReadiness,
        model.isMaterialBoardLocked,
        model.activeStudioDossier,
        model.hasGeneratedImageEstimate,
        language
    ]);
    const decisionStages = Array.isArray(model.decisionStages) ? model.decisionStages : [];
    const fixtureLibraryGroups = useMemo(() => buildFixtureLibraryGroups(model.activeFixtureLibrary || []), [model.activeFixtureLibrary]);
    const topRecommendationAnalytics = (model.recommendationAnalytics || []).slice(0, 4);
    const displayedRecommendations = isContractorView
        ? (model.activeContractorRecommendations || model.activeRecommendations || [])
        : (model.activeClientRecommendations || model.activeRecommendations || []);
    const formattedRecommendationCount = String(displayedRecommendations.length).padStart(2, "0");
    const contractorPricingDraft = model.activeContractorPricingDraft || {
        rows: [],
        exactTotal: 0,
        hasManualOverrides: false
    };
    const clientBudgetHeadline = model.activeClientBudgetScenario
        ? (model.activeClientBudgetScenario.isPrecise
            ? helpers.formatCurrency(model.activeClientBudgetScenario.target || model.activeClientBudgetScenario.mid || model.activeClientBudgetScenario.high)
            : formatLocalizedRange(language, helpers.formatCurrency(model.activeClientBudgetScenario.low), helpers.formatCurrency(model.activeClientBudgetScenario.high)))
        : (language === "en" ? "Budget coming soon" : "Budget à venir");
    const estimateTrustCards = useMemo(() => buildStudioEstimateTrustCards(model, helpers, language), [
        model.activeSavedEstimateSnapshot,
        model.shouldFocusOnModificationEstimate,
        model.activeModificationPresentationEstimate,
        model.activeModificationEstimate,
        model.activeEstimate,
        model.hasSubmissionAnalysis,
        model.activeClientBudgetScenario,
        model.hasFreshSubmissionAnalysis,
        model.analysisEstimateStatusMessage,
        helpers,
        language
    ]);
    const contractorPricingStatus = contractorPricingDraft.isConfirmed
        ? (language === "en"
            ? "The exact amount is now confirmed and will appear in the dossier PDF until you change a line again."
            : "Le montant exact est maintenant confirmé et apparaîtra dans le PDF du dossier jusqu'à une nouvelle modification.")
        : contractorPricingDraft.hasStaleOverrides
            ? (language === "en"
                ? "Previous pre-submission prices were cleared because they did not match the current estimate anymore."
                : "Les anciens prix de pré-soumission ont été effacés car ils ne correspondaient plus à l'estimation courante.")
        : contractorPricingDraft.hasManualOverrides
            ? (language === "en"
                ? "You refined the prices. The shared budget now follows this draft exact total until you edit the lines again."
                : "Vous avez affiné les prix. Le budget partagé suit maintenant ce total exact provisoire jusqu'à une nouvelle modification.")
            : (language === "en"
                ? "Each line starts from the recommended shared budget, then you can refine it before sharing."
                : "Chaque poste démarre depuis le budget partagé conseillé, puis vous pouvez l'affiner avant partage.");
    const showClientRangeOnly = isClientView && !model.activeClientBudgetScenario?.isPrecise;
    const tilePricingImportLabel = buildTilePricingImportLabel(model.activeTilePricingImportCandidate, language);
    const preparationMeasurementBaselineLines = useMemo(() => buildPreparationMeasurementBaselineLines({
        roomMetrics: model.currentSubmissionInputRoomMetrics,
        countertopProject: model.activeAutoCountertopSuggestion,
        measurementGroundingHypotheses: submissionMeasurementGrounding,
        tileSuggestion: model.activeAutoTileSuggestion,
        roomKind: model.targetRoomKind,
        language
    }), [model.currentSubmissionInputRoomMetrics, model.activeAutoCountertopSuggestion, submissionMeasurementGrounding, model.activeAutoTileSuggestion, model.targetRoomKind, language]);
    const wallTilePricingSourceSummary = useMemo(() => buildTilePricingSourceSummary(model.activeTileMeasurementState, "wall", language), [model.activeTileMeasurementState, language]);
    const floorTilePricingSourceSummary = useMemo(() => buildTilePricingSourceSummary(model.activeTileMeasurementState, "floor", language), [model.activeTileMeasurementState, language]);
    const trackedMaterialState = model.activeTrackedMaterialProductsState || {
        draftCategoryName: "",
        draftUrl: "",
        entries: [],
        hiddenCategoryKeys: [],
        analysisError: "",
        isAnalyzing: false
    };
    const hiddenMaterialCategoryKeys = new Set(Array.isArray(trackedMaterialState.hiddenCategoryKeys) ? trackedMaterialState.hiddenCategoryKeys : []);
    const trackedMaterialProducts = Array.isArray(model.activeTrackedMaterialProducts)
        ? model.activeTrackedMaterialProducts
        : [];
    const activeStudioDossier = model.activeStudioDossier || null;
    const materialBoardCategoryKeys = useMemo(() => new Set(baseMaterialBoardItems
        .map((item) => normalizeTrackedBoardCategoryName(item?.categoryName || ""))
        .filter(Boolean)), [baseMaterialBoardItems]);
    const trackedMaterialCategoryKeys = useMemo(() => new Set(trackedMaterialProducts
        .map((entry) => normalizeTrackedBoardCategoryName(entry?.categoryName || ""))
        .filter(Boolean)), [trackedMaterialProducts]);
    const extraTrackedCategorySuggestions = getExtraTrackedCategorySuggestions(model.activeMaterialBoardRoomKind || model.targetRoomKind);
    const trackedProductStatusCounts = useMemo(() => {
        let analyzed = 0, analyzing = 0, error = 0, pending = 0;
        trackedMaterialProducts.forEach((entry) => {
            const status = String(entry?.status || "pending").trim().toLowerCase();
            if (status === "analyzed") analyzed++;
            else if (status === "analyzing") analyzing++;
            else if (status === "error") error++;
            else pending++;
        });
        return { analyzed, analyzing, error, pending };
    }, [trackedMaterialProducts]);
    const trackedProductsAnalyzedCount = trackedProductStatusCounts.analyzed;
    const trackedProductsAnalyzingCount = trackedProductStatusCounts.analyzing;
    const trackedProductsErrorCount = trackedProductStatusCounts.error;
    const trackedProductsPendingCount = trackedProductStatusCounts.pending;
    const sortedTrackedProducts = useMemo(() => [...trackedMaterialProducts]
        .sort((left, right) => {
            const priority = { analyzed: 0, analyzing: 1, pending: 2, error: 3 };
            const leftStatus = String(left?.status || "pending").trim().toLowerCase();
            const rightStatus = String(right?.status || "pending").trim().toLowerCase();
            const leftRank = Object.prototype.hasOwnProperty.call(priority, leftStatus) ? priority[leftStatus] : 9;
            const rightRank = Object.prototype.hasOwnProperty.call(priority, rightStatus) ? priority[rightStatus] : 9;

            if (leftRank !== rightRank) {
                return leftRank - rightRank;
            }

            return String(right?.lastAnalyzedAt || right?.addedAt || "").localeCompare(String(left?.lastAnalyzedAt || left?.addedAt || ""));
        }), [trackedMaterialProducts]);
    const promotedExtraTrackedEntries = useMemo(() => {
        const entriesByCategory = new Map();

        sortedTrackedProducts.forEach((entry) => {
            const normalizedCategoryKey = normalizeTrackedBoardCategoryName(entry?.categoryName || "");

            if (!normalizedCategoryKey || materialBoardCategoryKeys.has(normalizedCategoryKey)) {
                return;
            }

            if (!entriesByCategory.has(normalizedCategoryKey)) {
                entriesByCategory.set(normalizedCategoryKey, entry);
            }
        });

        return Array.from(entriesByCategory.values());
    }, [sortedTrackedProducts, materialBoardCategoryKeys]);
    const materialBoardItems = useMemo(() => {
        const itemsByCategory = new Map();

        baseMaterialBoardItems.forEach((item) => {
            const normalizedCategoryKey = normalizeTrackedBoardCategoryName(item?.categoryName || "");

            if (!normalizedCategoryKey || itemsByCategory.has(normalizedCategoryKey)) {
                return;
            }

            itemsByCategory.set(normalizedCategoryKey, item);
        });

        promotedExtraTrackedEntries.forEach((entry) => {
            const normalizedCategoryKey = normalizeTrackedBoardCategoryName(entry?.categoryName || "");

            if (!normalizedCategoryKey || itemsByCategory.has(normalizedCategoryKey)) {
                return;
            }

            itemsByCategory.set(normalizedCategoryKey, {
                categoryName: entry.categoryName,
                value: entry.productTitle || entry.summary || entry.categoryName,
                confidence: entry.status === "analyzed" ? "high" : "medium",
                source: "tracked-extra"
            });
        });

        return Array.from(itemsByCategory.values());
    }, [baseMaterialBoardItems, promotedExtraTrackedEntries]);
    const primaryMaterialRecommendations = Array.isArray(activeStudioDossier?.primaryProducts)
        ? activeStudioDossier.primaryProducts
        : [];
    const primaryMaterialRecommendationMap = useMemo(() => new Map(primaryMaterialRecommendations.map((item) => [
        normalizeTrackedBoardCategoryName(item?.categoryName || ""),
        item
    ])), [primaryMaterialRecommendations]);
    const dossierConfidenceCards = useMemo(() => buildStudioDossierConfidenceCards(activeStudioDossier, language), [activeStudioDossier, language]);
    const dossierPendingItems = Array.isArray(activeStudioDossier?.pendingItems)
        ? activeStudioDossier.pendingItems.slice(0, 3)
        : [];
    const dossierReinforcementItems = useMemo(() => buildStudioDossierReinforcementItems(activeStudioDossier, language), [activeStudioDossier, language]);
    const visibleMaterialBoardCategoryKeys = useMemo(() => new Set(materialBoardItems
        .map((item) => normalizeTrackedBoardCategoryName(item?.categoryName || ""))
        .filter(Boolean)), [materialBoardItems]);
    /* Coverage stats only count cards that are actually shown on the board
       (hidden categories are excluded so deleting a card decreases the
       denominator and the budget headline matches what the user sees). */
    const visibleBoardItemsForCoverage = useMemo(() => materialBoardItems.filter((item) => {
        const categoryKey = normalizeTrackedBoardCategoryName(item?.categoryName || "");
        return !hiddenMaterialCategoryKeys.has(categoryKey);
    }), [materialBoardItems, hiddenMaterialCategoryKeys]);
    const trackedBoardLinkedCount = visibleBoardItemsForCoverage.filter((item) => Boolean(findTrackedMaterialEntryForCategory(trackedMaterialProducts, item?.categoryName))).length;
    const trackedBoardUnlinkedItems = visibleBoardItemsForCoverage.filter((item) => !findTrackedMaterialEntryForCategory(trackedMaterialProducts, item?.categoryName));
    const materialCoverageRatio = visibleBoardItemsForCoverage.length > 0 ? trackedBoardLinkedCount / visibleBoardItemsForCoverage.length : 0;
    const materialCoverageLabel = visibleBoardItemsForCoverage.length > 0
        ? `${trackedBoardLinkedCount}/${visibleBoardItemsForCoverage.length}`
        : "0";
    const availableExtraTrackedCategorySuggestions = extraTrackedCategorySuggestions.filter((categoryName) => {
        const normalizedCategoryKey = normalizeTrackedBoardCategoryName(categoryName);

        return normalizedCategoryKey
            && !visibleMaterialBoardCategoryKeys.has(normalizedCategoryKey)
            && !trackedMaterialCategoryKeys.has(normalizedCategoryKey);
    });
    const hasMaterialBoardContent = materialBoardItems.length > 0;
    const extraTrackedProducts = sortedTrackedProducts.filter((entry) => !visibleMaterialBoardCategoryKeys.has(normalizeTrackedBoardCategoryName(entry?.categoryName || "")));
    const preparationComparableProductCount = comparableProducts.length;
    const preparationComparableReferenceCount = comparableProducts.reduce((total, product) => {
        const sampleEntries = Array.isArray(product?.sampleEntries) ? product.sampleEntries.length : 0;
        const supplierLinks = Array.isArray(product?.links) ? product.links.length : 0;

        return total + sampleEntries + supplierLinks;
    }, 0);
    const preparationComparablePreviewTitles = uniqueStudioTextItems(comparableProducts.map((product) => product?.detectedSelection || product?.title || "")).slice(0, 4);
    const merchantRecommendationShowcaseItems = useMemo(() => buildMerchantRecommendationShowcaseItems({
        primaryRecommendations: primaryMaterialRecommendations,
        comparableProducts,
        roomKind: model.targetRoomKind,
        language,
        limit: 6
    }), [primaryMaterialRecommendations, comparableProducts, model.targetRoomKind, language]);
    const featuredTrackedProducts = useMemo(() => {
        const spotlightEntries = extraTrackedProducts.slice(0, 3);

        if (spotlightEntries.some((entry) => isTrackedHandleCategory(entry?.categoryName))) {
            return spotlightEntries;
        }

        const linkedHandleEntry = extraTrackedProducts.find((entry) => isTrackedHandleCategory(entry?.categoryName));

        if (!linkedHandleEntry) {
            return spotlightEntries;
        }

        return [...spotlightEntries.slice(0, 2), linkedHandleEntry];
    }, [extraTrackedProducts]);
    const materialBoardHeroTitle = trackedProductsAnalyzedCount > 0
        ? (language === "en" ? "Material board ready for confident review" : "Planche matériaux prête pour une lecture confiante")
        : trackedMaterialProducts.length > 0
            ? (language === "en" ? "Linked products are staged on the board" : "Les produits liés sont en place sur la planche")
            : (language === "en" ? "Build a sharper material board" : "Monte une planche matériaux plus nette");
    const materialBoardHeroCopy = trackedProductsAnalyzedCount > 0
        ? (language === "en"
            ? "The board now mixes finish choices, merchant references, and price cues, including extra items added outside the visible finish cards."
            : "La planche réunit maintenant les choix de finis, les repères marchands et les signaux de prix, y compris les ajouts hors cartes visibles.")
        : (language === "en"
            ? "Link only the most useful references to keep the board clean, credible, and fast to scan."
            : "Lie seulement les références les plus utiles pour garder une planche propre, crédible et rapide à lire.");
    const [activeStudioBoardView, setActiveStudioBoardView] = useState("budget");
    const [activePreparationBoardView, setActivePreparationBoardView] = useState("board");
    const [materialProductDraftsByCategory, setMaterialProductDraftsByCategory] = useState({});
    const [extraTrackedProductDraft, setExtraTrackedProductDraft] = useState({ categoryName: "", url: "", productTitle: "", price: "", sourceImage: "" });
    const [expandedMaterialCategoryKey, setExpandedMaterialCategoryKey] = useState("");
    const [isExtraMerchantDockExpanded, setIsExtraMerchantDockExpanded] = useState(false);
    const [materialBoardFilter, setMaterialBoardFilter] = useState("linked");
    const [editingMaterialCategoryKey, setEditingMaterialCategoryKey] = useState("");
    const [editingDraft, setEditingDraft] = useState({ productTitle: "", summary: "", price: "", sourceImage: "" });
    const cabinetMeasurementSummary = model.activeEstimate?.cabinetEstimateSummary?.summaryLines || [];
    const hasTechnicalEstimateContent = Boolean(
        model.activeTechnicalPhotoAnalysis
        || (Array.isArray(model.activeEstimate?.materialItems) && model.activeEstimate.materialItems.length > 0)
        || (Array.isArray(model.activeEstimate?.laborItems) && model.activeEstimate.laborItems.length > 0)
        || (Array.isArray(model.activeEstimate?.scopeSections) && model.activeEstimate.scopeSections.length > 0)
    );
    const recommendationUsageLead = model.recommendationUsageSummary
        ? (language === "en"
            ? `Most reused: ${model.recommendationUsageSummary.title} (${model.recommendationUsageSummary.usageCount} use${model.recommendationUsageSummary.usageCount > 1 ? "s" : ""}).`
            : `La plus réutilisée: ${model.recommendationUsageSummary.title} (${model.recommendationUsageSummary.usageCount} utilisation${model.recommendationUsageSummary.usageCount > 1 ? "s" : ""}).`)
        : (language === "en"
            ? "Each recommendation can now open the right workspace area or apply the suggested move."
            : "Chaque recommandation peut maintenant ouvrir la bonne zone du workflow ou appliquer le levier suggéré.");
    const ignoredRecommendationLead = model.recommendationIgnoredSummary
        ? (language === "en"
            ? `Most ignored for now: ${model.recommendationIgnoredSummary.title} (${model.recommendationIgnoredSummary.ignoredCount} ignored view${model.recommendationIgnoredSummary.ignoredCount > 1 ? "s" : ""}).`
            : `La plus ignorée pour l'instant: ${model.recommendationIgnoredSummary.title} (${model.recommendationIgnoredSummary.ignoredCount} vue${model.recommendationIgnoredSummary.ignoredCount > 1 ? "s ignorées" : " ignorée"}).`)
        : (language === "en"
            ? "Ignored recommendations will appear here once enough studio views accumulate."
            : "Les recommandations ignorées apparaîtront ici dès qu'il y aura assez de vues studio.");
    const preparationEstimate = model.shouldFocusOnModificationEstimate && displayedModificationEstimate
        ? displayedModificationEstimate
        : model.activeEstimate;
    const preparationBudgetRoomKind = model.activeMaterialBoardRoomKind || model.targetRoomKind;
    const preparationMaterialBudgetModel = buildPreparationMaterialBoardBudgetModel({
        estimate: preparationEstimate,
        materialBoard: materialBoardItems,
        roomKind: preparationBudgetRoomKind
    });
    const preparationMaterialBudgetEntryMap = new Map(preparationMaterialBudgetModel.entries.map((entry) => [entry.categoryKey, entry]));
    // When the pro has edited the line-by-line pricing editor, derive material/labor/total
    // budgets from those exact amounts so every price card and tracker reflects the edits.
    const contractorPricingHasEdits = Boolean(contractorPricingDraft.hasManualOverrides || contractorPricingDraft.isConfirmed);
    const contractorBudgetTotals = (() => {
        if (!contractorPricingHasEdits) {
            return null;
        }
        const rows = Array.isArray(contractorPricingDraft.rows) ? contractorPricingDraft.rows : [];
        let materialsSum = 0;
        let laborSum = 0;
        rows.forEach((row) => {
            const amount = Number(row?.exactAmount || 0) || 0;
            const meta = helpers.getEstimateCategoryTypeMeta
                ? helpers.getEstimateCategoryTypeMeta(row?.label, row)
                : { key: row?.categoryType };
            if (meta?.key === "materials" || meta?.key === "accessoires") {
                materialsSum += amount;
            } else {
                laborSum += amount;
            }
        });
        const exactTotal = Number(contractorPricingDraft.exactTotal || (materialsSum + laborSum)) || 0;
        return {
            materialsRange: { low: materialsSum, high: materialsSum },
            laborRange: { low: laborSum, high: laborSum },
            totalRange: { low: exactTotal, high: exactTotal }
        };
    })();
    const heroMaterialTotals = contractorBudgetTotals?.materialsRange || preparationMaterialBudgetModel.materialTotals;
    const heroLaborTotals = contractorBudgetTotals?.laborRange || preparationMaterialBudgetModel.laborTotals;
    const heroTotalRange = contractorBudgetTotals?.totalRange || preparationMaterialBudgetModel.totalRange;
    const preparationLinkedBudgetTracker = (() => {
        if (!canShowEstimateContent) {
            return null;
        }
        /* The linked finish products are budgeted against the "Visible finish
           allocation" (provision finitions liée), not against the post-edit
           materials subtotal. The materials subtotal is the contractor's full
           materials line which may net out finish allowances differently and
           therefore reads as a false overrun. Prefer the visible-finish range
           when available and fall back to the materials range only if no
           per-board allocation exists. */
        const allocationRange = preparationMaterialBudgetModel?.visibleBoardMaterialTotals || null;
        const allocationMid = allocationRange ? getPreparationBudgetRangeMid(allocationRange) : 0;
        const fallbackRange = heroMaterialTotals || null;
        const fallbackMid = fallbackRange ? getPreparationBudgetRangeMid(fallbackRange) : 0;
        const plannedRange = allocationMid > 0 ? allocationRange : fallbackRange;
        const plannedMid = allocationMid > 0 ? allocationMid : fallbackMid;
        if (!plannedRange || plannedMid <= 0) { return null; }
        const plannedLow = Number(plannedRange?.low || 0) || 0;
        const plannedHigh = Number(plannedRange?.high || 0) || plannedMid;
        /* Restrict the tracker to entries whose card is still visible on the board.
           Hiding a card via the ✕ button must remove it from this rollup. */
        const visibleCategoryKeys = new Set(visibleBoardItemsForCoverage
            .map((item) => normalizeTrackedBoardCategoryName(item?.categoryName || ""))
            .filter(Boolean));
        let linkedTotal = 0;
        let linkedCount = 0;
        trackedMaterialProducts.forEach((entry) => {
            const entryKey = normalizeTrackedBoardCategoryName(entry?.categoryName || "");
            if (entryKey && !visibleCategoryKeys.has(entryKey)) return;
            const exactPrice = Number(entry?.exactPrice || 0) || 0;
            if (exactPrice > 0) {
                linkedTotal += exactPrice;
                linkedCount += 1;
            }
        });
        /* Within the [low, high] planned range we treat the spend as on-budget
           (delta = 0). Only count an overrun above the high bound, and savings
           below the low bound. This keeps the bar from screaming "dépassement"
           when the user is sitting comfortably inside the allocation range. */
        let delta = 0;
        let isOverBudget = false;
        if (linkedCount > 0) {
            if (linkedTotal > plannedHigh) {
                delta = Math.round(linkedTotal - plannedHigh);
                isOverBudget = true;
            } else if (linkedTotal < plannedLow) {
                delta = Math.round(linkedTotal - plannedLow);
                isOverBudget = false;
            } else {
                delta = 0;
                isOverBudget = false;
            }
        }
        return {
            plannedMid,
            plannedRange,
            linkedTotal: Math.round(linkedTotal),
            linkedCount,
            totalItems: visibleBoardItemsForCoverage.length,
            delta,
            isOverBudget,
            fillRatio: plannedMid > 0 ? Math.min(linkedTotal / plannedMid, 1.5) : 0
        };
    })();
    const preparationDecisionConfidence = preparationEstimate?.estimateDecisionContext?.decisionConfidence || preparationEstimate?.estimateConfidence || null;
    const preparationEstimateMaterialDisplayItems = model.shouldFocusOnModificationEstimate
        ? displayedModificationMaterialDisplayItems
        : activeEstimateMaterialDisplayItems;
    const preparationComparableCategoryKeys = new Set(comparableProducts
        .map((product) => normalizeTrackedBoardCategoryName(getComparableLinkedMaterialCategory(product, model.targetRoomKind)))
        .filter(Boolean));
    const preparationBoardCoverageEntries = materialBoardItems.map((item) => {
        const normalizedCategoryKey = normalizeTrackedBoardCategoryName(item?.categoryName || "");
        const estimateDisplayItem = preparationEstimateMaterialDisplayItems.find((entry) => normalizeTrackedBoardCategoryName(entry?.label || "") === normalizedCategoryKey);
        const trackedEntry = findTrackedMaterialEntryForCategory(trackedMaterialProducts, item?.categoryName);
        const trackedStatus = String(trackedEntry?.status || "pending").trim().toLowerCase();

        return {
            categoryName: item?.categoryName || "",
            hasMerchantCue: preparationComparableCategoryKeys.has(normalizedCategoryKey),
            isPriced: Boolean(estimateDisplayItem?.pricedItem),
            isTrackedReady: trackedStatus === "analyzed"
        };
    });
    const preparationPricedBoardCount = preparationBoardCoverageEntries.filter((entry) => entry.isPriced).length;
    const preparationMerchantCoveredCount = preparationBoardCoverageEntries.filter((entry) => entry.hasMerchantCue).length;
    const preparationTrackedReadyCount = preparationBoardCoverageEntries.filter((entry) => entry.isTrackedReady).length;
    const preparationMerchantGapItems = preparationBoardCoverageEntries.filter((entry) => !entry.hasMerchantCue).map((entry) => entry.categoryName);
    const preparationUnpricedBoardItems = preparationBoardCoverageEntries.filter((entry) => !entry.isPriced).map((entry) => entry.categoryName);
    const preparationLowConfidenceMaterialItems = (Array.isArray(model.activeMaterialBoard) ? model.activeMaterialBoard : [])
        .filter((item) => String(item?.confidence || "").trim().toLowerCase() === "low");
    const preparationScopeItemCount = Array.isArray(preparationEstimate?.scopeSections) && preparationEstimate.scopeSections.length > 0
        ? preparationEstimate.scopeSections.reduce((total, section) => total + (Array.isArray(section?.items) ? section.items.length : 0), 0)
        : ((preparationEstimate?.taskBreakdown?.length || 0) + (preparationEstimate?.targetElements?.length || 0));
    const preparationSourceLabels = uniqueStudioTextItems([
        preparationEstimate?.supplierReference,
        preparationEstimate?.merchantReference,
        preparationEstimate?.pricingTierLabel ? `${language === "en" ? "Pricing frame" : "Cadre tarifaire"} • ${preparationEstimate.pricingTierLabel}` : "",
        model.activeMaterialBoardProviderLabel ? `${language === "en" ? "Material board" : "Planche matériaux"} • ${model.activeMaterialBoardProviderLabel}` : "",
        model.activeMaterialBoardValidationLabel ? `${language === "en" ? "Validation" : "Validation"} • ${model.activeMaterialBoardValidationLabel}` : "",
        model.activeMaterialBoardLockedAt ? `${language === "en" ? "Locked" : "Verrouillée"} • ${formatStudioTimestamp(model.activeMaterialBoardLockedAt, language)}` : "",
        ...(Array.isArray(preparationEstimate?.materialEvidenceLines) ? preparationEstimate.materialEvidenceLines.slice(0, 4).map((item) => item?.source ? `${item.label} • ${item.source}` : "") : []),
        ...(Array.isArray(preparationEstimate?.laborEvidenceLines) ? preparationEstimate.laborEvidenceLines.slice(0, 3).map((item) => item?.source ? `${item.label} • ${item.source}` : "") : [])
    ]).slice(0, 8);
    const preparationAssumptionLines = uniqueStudioTextItems([
        ...(Array.isArray(preparationEstimate?.estimateAssumptions) ? preparationEstimate.estimateAssumptions : []),
        ...(Array.isArray(preparationEstimate?.estimateDecisionContext?.summaryLines) ? preparationEstimate.estimateDecisionContext.summaryLines : []),
        ...(Array.isArray(model.activeMaterialBoardValidationHighlights) ? model.activeMaterialBoardValidationHighlights : [])
    ]).slice(0, 8);
    const preparationChangeDrivers = uniqueStudioTextItems([
        String(preparationEstimate?.metricSourceSummary || "").trim(),
        ...(Array.isArray(preparationEstimate?.measurementSummary) ? preparationEstimate.measurementSummary : []),
        ...(Array.isArray(preparationEstimate?.estimateDecisionContext?.primaryPriceDrivers) ? preparationEstimate.estimateDecisionContext.primaryPriceDrivers.map((entry) => entry?.detail ? `${entry.label} • ${entry.detail}` : entry?.label) : []),
        preparationEstimate?.estimateDecisionContext?.pricingScenario
            ? `${preparationEstimate.estimateDecisionContext.pricingScenario.label} • ${preparationEstimate.estimateDecisionContext.pricingScenario.summary}`
            : "",
        preparationEstimate?.transitionPricingAdjustment
            ? `${preparationEstimate.transitionPricingAdjustment.label} • ${preparationEstimate.transitionPricingAdjustment.summaryLine}`
            : "",
        ...(Array.isArray(preparationEstimate?.hiddenWorkNotes) ? preparationEstimate.hiddenWorkNotes : [])
    ]).slice(0, 8);
    const preparationPendingConfirmations = uniqueStudioTextItems([
        !hasRequiredMeasurements
            ? (language === "en" ? "Room dimensions still need to be entered before the first budget is fully grounded." : "Les dimensions de la pièce doivent encore être saisies avant d'ancrer complètement le premier budget.")
            : "",
        !hasValidatedMaterialBoard
            ? (language === "en" ? "The material board still needs to be locked before materials are considered validated for pricing." : "La planche matériaux doit encore être verrouillée avant que les matériaux soient considérés validés pour le chiffrage.")
            : "",
        ...preparationLowConfidenceMaterialItems.map((item) => language === "en"
            ? `${item.categoryName}: low-confidence reading, confirm against the visual before pricing.`
            : `${item.categoryName} : lecture à faible confiance, confirmer sur le visuel avant chiffrage.`),
        ...(Array.isArray(model.activeMaterialBoardValidationHighlights) ? model.activeMaterialBoardValidationHighlights : []),
        ...(Array.isArray(preparationEstimate?.hiddenWorkNotes) ? preparationEstimate.hiddenWorkNotes : [])
    ]).slice(0, 8);
    const preparationReinforcementCards = [
        {
            label: language === "en" ? "Priced board" : "Planche chiffrée",
            value: materialBoardItems.length > 0
                ? `${preparationPricedBoardCount}/${materialBoardItems.length}`
                : (language === "en" ? "No board yet" : "Pas de planche"),
            detail: language === "en"
                ? "Board items already tied back to priced material lines."
                : "Postes de planche déjà reliés à des lignes matière chiffrées."
        },
        {
            label: language === "en" ? "Merchant proof" : "Preuve marchande",
            value: materialBoardItems.length > 0
                ? `${preparationMerchantCoveredCount}/${materialBoardItems.length}`
                : (language === "en" ? "Waiting" : "En attente"),
            detail: language === "en"
                ? "Visible board categories already backed by recommended market cues."
                : "Catégories visibles déjà appuyées par des repères marché recommandés."
        },
        {
            label: language === "en" ? "Analyzed links" : "Liens analysés",
            value: trackedBoardLinkedCount > 0
                ? `${preparationTrackedReadyCount}/${trackedBoardLinkedCount}`
                : (language === "en" ? "No links yet" : "Aucun lien"),
            detail: language === "en"
                ? "Tracked products already analyzed and ready to support the budget."
                : "Produits suivis déjà analysés et prêts à soutenir le budget."
        },
        {
            label: language === "en" ? "Pending checks" : "Points à revoir",
            value: String(preparationPendingConfirmations.length).padStart(2, "0"),
            detail: preparationPendingConfirmations[0] || (language === "en" ? "No critical blockers remain in preparation." : "Aucun blocage critique restant dans la préparation.")
        }
    ];
    const preparationCoverageAlerts = uniqueStudioTextItems([
        preparationMerchantGapItems.length > 0
            ? (language === "en"
                ? `Merchant cues still missing for ${preparationMerchantGapItems.slice(0, 4).join(" • ")}.`
                : `Repères marchands encore absents pour ${preparationMerchantGapItems.slice(0, 4).join(" • ")}.`)
            : "",
        preparationUnpricedBoardItems.length > 0
            ? (language === "en"
                ? `Pricing lines are still missing for ${preparationUnpricedBoardItems.slice(0, 4).join(" • ")}.`
                : `Les lignes de prix manquent encore pour ${preparationUnpricedBoardItems.slice(0, 4).join(" • ")}.`)
            : "",
        trackedProductsErrorCount > 0
            ? (language === "en"
                ? `${trackedProductsErrorCount} linked product${trackedProductsErrorCount > 1 ? "s still need" : " still needs"} a fresh analysis.`
                : `${trackedProductsErrorCount} produit${trackedProductsErrorCount > 1 ? "s liés demandent" : " lié demande"} une nouvelle analyse.`)
            : ""
    ]).slice(0, 3);
    const heroBudgetEditedDetailFr = contractorPricingDraft.isConfirmed
        ? "Total exact confirmé par l'entrepreneur dans l'éditeur poste par poste."
        : "Total ajusté par l'entrepreneur via l'éditeur poste par poste (provisoire).";
    const heroBudgetEditedDetailEn = contractorPricingDraft.isConfirmed
        ? "Exact total confirmed by the contractor in the line-by-line editor."
        : "Total adjusted by the contractor in the line-by-line editor (draft).";
    const preparationBudgetSummaryCards = canShowEstimateContent ? [
        heroMaterialTotals ? {
            key: "materials",
            label: language === "en" ? "Materials subtotal" : "Sous-total matériaux",
            value: helpers.formatCostRange(heroMaterialTotals),
            detail: contractorBudgetTotals
                ? (language === "en"
                    ? "Materials side after the contractor's line-by-line adjustments."
                    : "Côté matériaux après ajustements poste par poste de l'entrepreneur.")
                : (language === "en"
                    ? "Finish supply, fixtures, and material-side allowances already carried in the estimate."
                    : "Fournitures, finis, appareils et provisions côté matériaux déjà portés dans l'estimé.")
        } : null,
        heroLaborTotals ? {
            key: "labor",
            label: language === "en" ? "Labor subtotal" : "Sous-total main-d'oeuvre",
            value: helpers.formatCostRange(heroLaborTotals),
            detail: contractorBudgetTotals
                ? (language === "en"
                    ? "Labor side after the contractor's line-by-line adjustments."
                    : "Côté main-d'oeuvre après ajustements poste par poste de l'entrepreneur.")
                : (language === "en"
                    ? "Demolition, installation, chantier coordination, and adjustment work."
                    : "Démolition, pose, coordination chantier et ajustements de main-d'oeuvre.")
        } : null,
        preparationMaterialBudgetModel.visibleBoardMaterialTotals && preparationMaterialBudgetModel.boardItemCount > 0 ? {
            key: "board-visible",
            label: language === "en" ? "Visible finish allocation" : "Allocation finis visibles",
            value: helpers.formatCostRange(preparationMaterialBudgetModel.visibleBoardMaterialTotals),
            detail: language === "en"
                ? `${preparationMaterialBudgetModel.boardBudgetedCount}/${preparationMaterialBudgetModel.boardItemCount} board items already carry a linked finish allowance.`
                : `${preparationMaterialBudgetModel.boardBudgetedCount}/${preparationMaterialBudgetModel.boardItemCount} postes de planche portent déjà une provision finitions liée.`
        } : null,
        heroTotalRange ? {
            key: "total",
            label: language === "en" ? "Current total" : "Total actuel",
            value: helpers.formatCostRange(heroTotalRange),
            detail: contractorBudgetTotals
                ? (language === "en" ? heroBudgetEditedDetailEn : heroBudgetEditedDetailFr)
                : preparationMaterialBudgetModel.businessTotals
                ? (language === "en"
                    ? "Includes the active business frame before the final submission is frozen."
                    : "Inclut le cadre entreprise actif avant le gel final de la soumission.")
                : (language === "en"
                    ? "Current chantier read before final validation."
                    : "Lecture chantier actuelle avant validation finale.")
        } : null
    ].filter(Boolean) : [];
    const multiRoomRollup = (() => {
        const snapshots = model.estimateSnapshotsByRoom || {};
        const kitchenSnap = snapshots.kitchen?.estimate;
        const bathroomSnap = snapshots.bathroom?.estimate;

        if (!kitchenSnap?.categoryBudgetTotals && !bathroomSnap?.categoryBudgetTotals) {
            return null;
        }

        const rooms = [];
        let totalLow = 0;
        let totalHigh = 0;

        if (kitchenSnap?.categoryBudgetTotals) {
            const low = Number(kitchenSnap.categoryBudgetTotals.low) || 0;
            const high = Number(kitchenSnap.categoryBudgetTotals.high) || 0;
            rooms.push({ label: language === "en" ? "Kitchen" : "Cuisine", low, high });
            totalLow += low;
            totalHigh += high;
        }

        if (bathroomSnap?.categoryBudgetTotals) {
            const low = Number(bathroomSnap.categoryBudgetTotals.low) || 0;
            const high = Number(bathroomSnap.categoryBudgetTotals.high) || 0;
            rooms.push({ label: language === "en" ? "Bathroom" : "Salle de bain", low, high });
            totalLow += low;
            totalHigh += high;
        }

        if (rooms.length < 2) {
            return null;
        }

        return { rooms, totalRange: { low: totalLow, high: totalHigh } };
    })();
    const preparationTrustCards = isContractorView
        ? [
            {
                label: language === "en" ? "Scope clarity" : "Clarté de portée",
                value: preparationEstimate?.scopeLabel || (language === "en" ? "Preparation in progress" : "Préparation en cours"),
                detail: language === "en"
                    ? `${preparationScopeItemCount || 0} scope checkpoints currently tied to the estimate.`
                    : `${preparationScopeItemCount || 0} repères de portée actuellement reliés à l'estimation.`
            },
            {
                label: language === "en" ? "Measurement logic" : "Logique de mesures",
                value: measurementCoverageValue,
                detail: preparationEstimate?.metricSourceSummary || (language === "en" ? "Waiting for the room envelope." : "En attente de l'enveloppe de pièce.")
            },
            {
                label: language === "en" ? "Materials tied to pricing" : "Matériaux liés au prix",
                value: hasValidatedMaterialBoard ? (language === "en" ? "Board locked for pricing" : "Planche verrouillée pour le prix") : (language === "en" ? "Board not locked yet" : "Planche non verrouillée"),
                detail: language === "en"
                    ? `${Array.isArray(preparationEstimate?.materialItems) ? preparationEstimate.materialItems.length : 0} priced material line${(preparationEstimate?.materialItems?.length || 0) > 1 ? "s" : ""} linked to active finishes.`
                    : `${Array.isArray(preparationEstimate?.materialItems) ? preparationEstimate.materialItems.length : 0} poste${(preparationEstimate?.materialItems?.length || 0) > 1 ? "s matériaux" : " matériau"} liés aux finis actifs.`
            },
            {
                label: language === "en" ? "Decision confidence" : "Confiance de décision",
                value: preparationDecisionConfidence?.label || (language === "en" ? "To be strengthened" : "À renforcer"),
                detail: preparationDecisionConfidence?.summary || (language === "en" ? "Add more measurements, confirmations, or proof to tighten the scenario." : "Ajoute mesures, confirmations ou preuves pour resserrer le scénario.")
            }
        ]
        : [
            {
                label: language === "en" ? "Project frame" : "Cadre projet",
                value: preparationEstimate?.scopeLabel || (language === "en" ? "Project being prepared" : "Projet en préparation"),
                detail: language === "en"
                    ? "The same scope, materials, and room logic stay aligned before the final budget."
                    : "La même portée, les mêmes matériaux et la même logique pièce restent alignés avant le budget final."
            },
            {
                label: language === "en" ? "Why the budget will hold" : "Pourquoi le budget tiendra",
                value: hasRequiredMeasurements && hasValidatedMaterialBoard
                    ? (language === "en" ? "Measured and validated inputs" : "Entrées mesurées et validées")
                    : (language === "en" ? "Waiting for final confirmations" : "En attente des confirmations finales"),
                detail: preparationEstimate?.metricSourceSummary || (language === "en" ? "The estimate will rely on the room envelope and validated finishes." : "L'estimation s'appuiera sur l'enveloppe de pièce et les finis validés.")
            },
            {
                label: language === "en" ? "What still needs confirmation" : "Ce qu'il reste à confirmer",
                value: preparationPendingConfirmations.length > 0
                    ? `${preparationPendingConfirmations.length} ${language === "en" ? "items" : "points"}`
                    : (language === "en" ? "Preparation is grounded" : "Préparation bien ancrée"),
                detail: preparationPendingConfirmations[0] || (language === "en" ? "The preparation can move into final budget review and dossier assembly." : "La préparation peut passer à la revue du budget final et au montage du dossier.")
            }
        ];

    useEffect(() => {
        setMaterialProductDraftsByCategory({});
        setExtraTrackedProductDraft({ categoryName: "", url: "", productTitle: "", price: "", sourceImage: "" });
        setExpandedMaterialCategoryKey("");
        setIsExtraMerchantDockExpanded(false);
        setMaterialBoardFilter("linked");
        setEditingMaterialCategoryKey("");
        setEditingDraft({ productTitle: "", summary: "", price: "", sourceImage: "" });
    }, [model.targetRoomKind]);

    useEffect(() => {
        if (!isStudioWorkspace) {
            return;
        }

        setActiveStudioBoardView("budget");
    }, [isStudioWorkspace, isContractorView, isClientView, model.targetRoomKind]);

    useEffect(() => {
        if (!isPreparationWorkspace) {
            return;
        }

        setActivePreparationBoardView(isEstimateHeldForMeasurements ? "grounding" : "board");
    }, [isPreparationWorkspace, isContractorView, isClientView, model.targetRoomKind, isEstimateHeldForMeasurements]);

    useEffect(() => {
        if (!isStudioWorkspace) {
            return;
        }

        const supportedViews = isContractorView
            ? ["budget", "delivery", "support"]
            : ["budget", "delivery"];

        if (supportedViews.includes(activeStudioBoardView)) {
            return;
        }

        setActiveStudioBoardView("budget");
    }, [activeStudioBoardView, isContractorView, isStudioWorkspace]);

    useEffect(() => {
        if (!isPreparationWorkspace) {
            return;
        }

        const supportedViews = ["board", "market", "grounding", "quebec"];

        if (supportedViews.includes(activePreparationBoardView)) {
            return;
        }

        setActivePreparationBoardView("board");
    }, [activePreparationBoardView, isPreparationWorkspace]);

    useEffect(() => {
        const hasExpandedCategory = materialBoardItems.some((item) => normalizeTrackedBoardCategoryName(item?.categoryName || "") === expandedMaterialCategoryKey);

        if (!hasExpandedCategory && expandedMaterialCategoryKey) {
            setExpandedMaterialCategoryKey("");
        }
    }, [expandedMaterialCategoryKey, materialBoardItems]);

    useEffect(() => {
        setMaterialProductDraftsByCategory((current) => {
            const nextDrafts = { ...current };

            trackedMaterialProducts.forEach((entry) => {
                const entryKey = normalizeTrackedBoardCategoryName(entry?.categoryName || "");

                if (!entryKey || String(nextDrafts[entryKey] || "").trim()) {
                    return;
                }

                nextDrafts[entryKey] = String(entry?.sourceUrl || entry?.url || "").trim();
            });

            return nextDrafts;
        });
    }, [trackedMaterialProducts]);

    function getTrackedDraftUrl(categoryName) {
        return materialProductDraftsByCategory[normalizeTrackedBoardCategoryName(categoryName)] || "";
    }

    function handleTrackedDraftUrlChange(categoryName, nextValue) {
        const normalizedCategory = normalizeTrackedBoardCategoryName(categoryName);

        setMaterialProductDraftsByCategory((current) => ({
            ...current,
            [normalizedCategory]: nextValue
        }));
    }

    function isTrackedDraftUrlValid(rawUrl) {
        const trimmed = String(rawUrl || "").trim();
        if (!trimmed) return true;
        try {
            const parsed = new URL(trimmed);
            return parsed.protocol === "https:" || parsed.protocol === "http:";
        } catch {
            return false;
        }
    }

    async function resolveMaterialCardRecommendationIntent(categoryName, preferredUrl = "") {
        const normalizedCategoryKey = normalizeTrackedBoardCategoryName(categoryName);
        const normalizedPreferredUrl = String(preferredUrl || "").trim();
        const primaryRecommendation = primaryMaterialRecommendationMap.get(normalizedCategoryKey) || null;
        const alternateRecommendations = Array.isArray(primaryRecommendation?.alternateReferences)
            ? primaryRecommendation.alternateReferences
            : [];
        const recommendationCandidates = [
            primaryRecommendation?.href
                ? {
                    entry: primaryRecommendation,
                    sourceKind: "market-primary"
                }
                : null,
            ...alternateRecommendations
                .filter((entry) => String(entry?.href || "").trim())
                .map((entry) => ({
                    entry,
                    sourceKind: "market-alternate"
                }))
        ].filter(Boolean);
        const matchedRecommendation = normalizedPreferredUrl
            ? recommendationCandidates.find(({ entry }) => String(entry?.href || "").trim() === normalizedPreferredUrl) || null
            : (recommendationCandidates[0] || null);

        if (!matchedRecommendation) {
            return {
                url: normalizedPreferredUrl,
                sourceKind: "manual",
                referenceData: null
            };
        }

        const { preview } = await requestComparableProductPreview(
            String(matchedRecommendation.entry?.href || normalizedPreferredUrl).trim(),
            model.activeApiBaseUrl
        );
        const effectivePreview = buildComparablePreviewWithEntryImage(matchedRecommendation.entry, preview);

        return {
            url: String(matchedRecommendation.entry?.href || normalizedPreferredUrl).trim(),
            sourceKind: matchedRecommendation.sourceKind,
            referenceData: buildTrackedMaterialReferenceSeed(matchedRecommendation.entry, effectivePreview, categoryName)
        };
    }

    async function handleTrackMaterialBoardProduct(categoryName) {
        const nextUrl = getTrackedDraftUrl(categoryName).trim();
        const recommendationIntent = await resolveMaterialCardRecommendationIntent(categoryName, nextUrl);
        const resolvedUrl = recommendationIntent.url || nextUrl;

        if (!resolvedUrl) {
            return;
        }

        actions.onTrackMaterialProduct(categoryName, resolvedUrl, recommendationIntent.sourceKind, recommendationIntent.referenceData);
        setExpandedMaterialCategoryKey("");
    }

    function handleExpandMaterialCard(categoryName) {
        const normalizedCategoryKey = normalizeTrackedBoardCategoryName(categoryName);

        if (expandedMaterialCategoryKey !== normalizedCategoryKey && !String(getTrackedDraftUrl(categoryName) || "").trim()) {
            const primaryRecommendation = primaryMaterialRecommendationMap.get(normalizedCategoryKey) || null;
            const recommendedUrl = String(primaryRecommendation?.href || "").trim();

            if (recommendedUrl) {
                setMaterialProductDraftsByCategory((current) => ({
                    ...current,
                    [normalizedCategoryKey]: recommendedUrl
                }));
            }
        }

        setExpandedMaterialCategoryKey((current) => current === normalizedCategoryKey ? "" : normalizedCategoryKey);
    }

    function handleExtraTrackedProductDraftChange(fieldName, nextValue) {
        setExtraTrackedProductDraft((current) => ({
            ...current,
            [fieldName]: nextValue
        }));
    }

    function handleExtraTrackedCategorySuggestion(categoryName) {
        setExtraTrackedProductDraft((current) => ({
            ...current,
            categoryName
        }));
    }

    function handleTrackExtraMerchantReference() {
        const categoryName = String(extraTrackedProductDraft.categoryName || "").trim();
        const nextUrl = String(extraTrackedProductDraft.url || "").trim();
        const productTitle = String(extraTrackedProductDraft.productTitle || "").trim();
        const price = String(extraTrackedProductDraft.price || "").trim();
        const sourceImage = String(extraTrackedProductDraft.sourceImage || "").trim();

        if (!categoryName) return;

        /* If the user previously hid this category from the board, the
           card would still be filtered out by hiddenMaterialCategoryKeys
           even after re-adding it. Always restore visibility first so
           the new card actually shows. */
        const restoredCategoryKey = normalizeTrackedBoardCategoryName(categoryName);
        if (restoredCategoryKey && typeof actions.onRestoreMaterialBoardItem === "function") {
            actions.onRestoreMaterialBoardItem(restoredCategoryKey);
        }

        /* Always create the manual entry first so the card is guaranteed
           to land on the board, regardless of any URL analysis that might
           follow. The optional URL scrape later just enriches the same
           entry \u2014 it never gates whether the card appears. */
        if (typeof actions.onAddManualTrackedMaterialFinish === "function") {
            actions.onAddManualTrackedMaterialFinish({
                categoryName,
                productTitle,
                price,
                sourceImage,
                sourceUrl: nextUrl,
                url: nextUrl
            });
        }

        /* Reset the draft + close the dock immediately so the user gets
           visual feedback the click was registered. */
        setExtraTrackedProductDraft({ categoryName: "", url: "", productTitle: "", price: "", sourceImage: "" });
        setIsExtraMerchantDockExpanded(false);
        /* Force the board filter to "all" so the freshly-added card is
           never hidden by a previously-selected filter (ready / attention
           / linked). The user always wants to SEE the thing they just
           added. */
        setMaterialBoardFilter("all");

        /* Defer the optional URL scrape one microtask so the manual entry
           has already been committed to React state. Otherwise the URL
           handler may read stale state and the analyse step skips.

           IMPORTANT \u2014 only run the background scrape when the user did
           NOT already supply title/price/photo manually. If they pasted
           URL + photo + title together, they already have authoritative
           data; running the scraper afterward would clobber the fresh
           manual data with whatever it pulled from the merchant page
           (often stale cache or a different listing) and the user would
           see the OLD item instead of what they just typed. */
        const userSuppliedManualData = Boolean(productTitle || price || sourceImage);
        if (nextUrl && !userSuppliedManualData && typeof actions.onTrackMaterialProduct === "function") {
            setTimeout(() => {
                try {
                    actions.onTrackMaterialProduct(categoryName, nextUrl, "manual");
                } catch (_error) {
                    /* Network or analysis errors must not undo the manual
                       card that already landed on the board. */
                }
            }, 60);
        }
    }

    function handleExtraTrackedProductImageFile(event) {
        const file = event?.target?.files?.[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = (loadEvent) => {
            const dataUrl = String(loadEvent?.target?.result || "").trim();
            if (dataUrl) {
                handleExtraTrackedProductDraftChange("sourceImage", dataUrl);
            }
        };
        reader.readAsDataURL(file);
    }

    function openMaterialCardEditor(materialCardKey, trackedEntry) {
        setEditingMaterialCategoryKey(materialCardKey);
        setEditingDraft({
            productTitle: String(trackedEntry?.productTitle || "").trim(),
            summary: String(trackedEntry?.summary || "").trim(),
            price: String(trackedEntry?.price || (trackedEntry?.exactPrice ? String(trackedEntry.exactPrice) : "")).trim(),
            sourceImage: String(trackedEntry?.sourceImage || "").trim()
        });
    }

    function closeMaterialCardEditor() {
        setEditingMaterialCategoryKey("");
        setEditingDraft({ productTitle: "", summary: "", price: "", sourceImage: "" });
    }

    function handleEditingDraftChange(fieldName, nextValue) {
        setEditingDraft((current) => ({ ...current, [fieldName]: nextValue }));
    }

    function handleEditingDraftImageFile(event) {
        const file = event?.target?.files?.[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = (loadEvent) => {
            const dataUrl = String(loadEvent?.target?.result || "").trim();
            if (dataUrl) {
                handleEditingDraftChange("sourceImage", dataUrl);
            }
        };
        reader.readAsDataURL(file);
    }

    function commitMaterialCardEditor(materialCardKey, item, trackedEntry) {
        const productTitle = String(editingDraft.productTitle || "").trim();
        const summary = String(editingDraft.summary || "").trim();
        const price = String(editingDraft.price || "").trim();
        const sourceImage = String(editingDraft.sourceImage || "").trim();

        if (trackedEntry && typeof actions.onUpdateTrackedMaterialEntryField === "function") {
            // Existing entry — push field updates.
            if (productTitle !== String(trackedEntry.productTitle || "").trim()) {
                actions.onUpdateTrackedMaterialEntryField(trackedEntry.id, "productTitle", productTitle);
            }
            if (summary !== String(trackedEntry.summary || "").trim()) {
                actions.onUpdateTrackedMaterialEntryField(trackedEntry.id, "summary", summary);
            }
            if (price !== String(trackedEntry.price || "").trim()) {
                actions.onUpdateTrackedMaterialEntryField(trackedEntry.id, "price", price);
            }
            if (sourceImage !== String(trackedEntry.sourceImage || "").trim()) {
                actions.onUpdateTrackedMaterialEntryField(trackedEntry.id, "sourceImage", sourceImage);
            }
        } else if (item?.categoryName && typeof actions.onAddManualTrackedMaterialFinish === "function") {
            // No tracked entry yet — create a manual one for this board slot.
            if (productTitle || summary || price || sourceImage) {
                actions.onAddManualTrackedMaterialFinish({
                    categoryName: item.categoryName,
                    productTitle,
                    summary,
                    price,
                    sourceImage
                });
            }
        }

        closeMaterialCardEditor();
    }

            const materialBoardFilterOptions = [
                {
                    key: "all",
                    label: language === "en" ? "All" : "Tout",
                    count: materialBoardItems.length
                },
                {
                    key: "ready",
                    label: language === "en" ? "Ready" : "Prêts",
                    count: materialBoardItems.filter((item) => {
                        const trackedEntry = findTrackedMaterialEntryForCategory(trackedMaterialProducts, item?.categoryName);
                        const trackedStatus = String(trackedEntry?.status || "pending").trim().toLowerCase();
                        return Boolean(trackedEntry) && trackedStatus === "analyzed";
                    }).length
                },
                {
                    key: "attention",
                    label: language === "en" ? "To complete" : "À compléter",
                    count: materialBoardItems.filter((item) => {
                        const trackedEntry = findTrackedMaterialEntryForCategory(trackedMaterialProducts, item?.categoryName);
                        const trackedStatus = String(trackedEntry?.status || "pending").trim().toLowerCase();
                        return !trackedEntry || trackedStatus === "pending" || trackedStatus === "error";
                    }).length
                },
                {
                    key: "linked",
                    label: language === "en" ? "Linked" : "Liés",
                    count: materialBoardItems.filter((item) => Boolean(findTrackedMaterialEntryForCategory(trackedMaterialProducts, item?.categoryName))).length
                }
            ];
            const filteredMaterialBoardItems = materialBoardItems.filter((item) => {
                const categoryKey = normalizeTrackedBoardCategoryName(item?.categoryName || "");
                if (hiddenMaterialCategoryKeys.has(categoryKey)) return false;

                if (materialBoardFilter === "all") {
                    return true;
                }

                const trackedEntry = findTrackedMaterialEntryForCategory(trackedMaterialProducts, item?.categoryName);
                const trackedStatus = String(trackedEntry?.status || "pending").trim().toLowerCase();

                if (materialBoardFilter === "ready") {
                    return Boolean(trackedEntry) && trackedStatus === "analyzed";
                }

                if (materialBoardFilter === "attention") {
                    return !trackedEntry || trackedStatus === "pending" || trackedStatus === "error";
                }

                if (materialBoardFilter === "linked") {
                    return Boolean(trackedEntry);
                }

                return true;
            });
            const hiddenMaterialBoardItems = materialBoardItems.filter((item) => {
                const categoryKey = normalizeTrackedBoardCategoryName(item?.categoryName || "");
                return hiddenMaterialCategoryKeys.has(categoryKey);
            });
            const boardStatusLabel = model.isMaterialBoardLocked
                ? (language === "en" ? "Locked board" : "Planche verrouillée")
                : filteredMaterialBoardItems.length === 0 && materialBoardItems.length > 0
                    ? (language === "en" ? "No items in this view" : "Aucun poste dans cette vue")
                    : trackedProductsPendingCount + trackedProductsErrorCount > 0
                        ? (language === "en" ? "Board still in progress" : "Planche encore en cours")
                        : (language === "en" ? "Board ready" : "Planche prête");
            const boardSourceLine = model.shouldPreferImageDrivenMaterialBoard
                ? (model.isMaterialBoardLocked
                    ? (language === "en" ? "Locked from validated analyzed image" : "Verrouillée depuis l'image analysée validée")
                    : (language === "en" ? "Anchored to latest analyzed final image" : "Calée sur la dernière image finale analysée"))
                : (model.shouldFocusOnModificationEstimate
                    ? tx("Planche limitée aux éléments modifiés.")
                    : (model.hasActiveImageMaterialBoard ? tx("Planche calée sur l'image active.") : tx("Planche calée sur les choix actuels.")));
            const preparationBoardHeading = isContractorView
                ? (language === "en" ? "Materials and merchant board" : "Planche matériaux et repères marchands")
                : (language === "en" ? "Materials board before final budget" : "Planche matériaux avant budget final");
            const preparationBoardCaption = isContractorView
                ? (language === "en"
                    ? "Keep finishes, merchant cues, and estimate confirmations on one compact board instead of stretching preparation into a long page."
                    : "Garde les finis, les repères marchands et les confirmations d'estimation sur une planche compacte au lieu d'étirer la préparation en longue page.")
                : (language === "en"
                    ? "Review the board, merchant references, and remaining confirmations from one compact surface before locking the budget."
                    : "Lis la planche, les références marchandes et les confirmations restantes depuis une surface compacte avant de verrouiller le budget.");
            const quebecIntelligence = useMemo(() => buildQuebecIntelligenceSnapshot({
                roomKind: model.targetRoomKind,
                language,
                estimate: model.activeEstimate,
                propertyContext: model.activePropertyContext
            }), [model.targetRoomKind, language, model.activeEstimate, model.activePropertyContext]);
            const preparationBoardFocusCards = isPreparationWorkspace ? [
                {
                    actionLabel: language === "en" ? "View board" : "Voir planche",
                    detail: boardSourceLine,
                    eyebrow: language === "en" ? "Board core" : "Noyau planche",
                    pill: boardStatusLabel,
                    targetId: "studio-material-board",
                    viewKey: "board",
                    title: hasMaterialBoardContent
                        ? (language === "en" ? `${materialBoardItems.length} tracked finish slots` : `${materialBoardItems.length} postes suivis`)
                        : (language === "en" ? "Board to build" : "Planche à construire")
                },
                {
                    actionLabel: language === "en" ? "View market" : "Voir marché",
                    detail: hasComparableProductContent
                        ? (language === "en"
                            ? `${preparationComparableReferenceCount} supplier cues are ready to be linked back to the right finish cards.`
                            : `${preparationComparableReferenceCount} repères fournisseurs sont prêts à être reliés aux bonnes cartes finitions.`)
                        : (language === "en"
                            ? "As soon as the board has enough material context, this shelf will surface recommended merchant products."
                            : "Dès que la planche a assez de contexte matière, ce rail fera remonter les produits marchands recommandés."),
                    eyebrow: language === "en" ? "Merchant cues" : "Repères marché",
                    pill: hasComparableProductContent
                        ? (language === "en" ? `${preparationComparableProductCount} matched groups` : `${preparationComparableProductCount} groupes appariés`)
                        : (language === "en" ? "Needs board context" : "Contexte à confirmer"),
                    targetId: "studio-market-references",
                    viewKey: "market",
                    title: hasComparableProductContent
                        ? (language === "en" ? "Recommended products live" : "Produits recommandés actifs")
                        : (language === "en" ? "Merchant recommendations pending" : "Recommandations marchandes en attente")
                },
                isContractorView
                    ? {
                        actionLabel: language === "en" ? "View grounding" : "Voir ancrage",
                        detail: preparationPendingConfirmations[0] || preparationEstimate?.metricSourceSummary || (language === "en"
                            ? "Group measurement logic, pricing traceability, and the remaining confirmations in one quieter view."
                            : "Regroupe logique de mesures, traçabilité prix et confirmations restantes dans une vue plus calme."),
                        eyebrow: language === "en" ? "Budget grounding" : "Ancrage budget",
                        pill: preparationDecisionConfidence?.label || measurementPillLabel,
                        targetId: "studio-preparation-traceability",
                        viewKey: "grounding",
                        title: hasDetailedMeasurements
                            ? (language === "en" ? "Measurements and proof ready" : "Mesures et preuves prêtes")
                            : (language === "en" ? "Measurements and proof" : "Mesures et preuves")
                    }
                    : {
                        actionLabel: language === "en" ? "View grounding" : "Voir ancrage",
                        detail: preparationPendingConfirmations[0] || (language === "en"
                            ? "The preparation is already clear enough to enter final budget review."
                            : "La préparation est déjà assez claire pour passer à la revue du budget final."),
                        eyebrow: language === "en" ? "Budget grounding" : "Ancrage budget",
                        pill: preparationDecisionConfidence?.label || (language === "en" ? "To reinforce" : "À renforcer"),
                        targetId: "studio-preparation-traceability",
                        viewKey: "grounding",
                        title: preparationPendingConfirmations.length > 0
                            ? (language === "en" ? `${preparationPendingConfirmations.length} points to confirm` : `${preparationPendingConfirmations.length} points à confirmer`)
                            : (language === "en" ? "Preparation grounded" : "Préparation ancrée")
                    },
                {
                    actionLabel: language === "en" ? "View Quebec intelligence" : "Voir intelligence Québec",
                    detail: language === "en"
                        ? `${quebecIntelligence.rebateProgramCount} rebate programs, ${quebecIntelligence.hiddenCostAlertCount} risk alerts, and ${quebecIntelligence.contractChecklistCount} contract checks available for this room.`
                        : `${quebecIntelligence.rebateProgramCount} programmes de subvention, ${quebecIntelligence.hiddenCostAlertCount} alertes de risque et ${quebecIntelligence.contractChecklistCount} vérifications contractuelles pour cette pièce.`,
                    eyebrow: language === "en" ? "Quebec intelligence" : "Intelligence Québec",
                    pill: quebecIntelligence.seasonalTip
                        ? (language === "en" ? quebecIntelligence.seasonalTip.season : quebecIntelligence.seasonalTip.season)
                        : (language === "en" ? "Active" : "Actif"),
                    targetId: "studio-quebec-intelligence",
                    viewKey: "quebec",
                    title: language === "en"
                        ? `Up to ${helpers.formatCurrency(quebecIntelligence.maxPotentialRebate)} in rebates`
                        : `Jusqu'à ${helpers.formatCurrency(quebecIntelligence.maxPotentialRebate)} en subventions`
                }
            ] : [];

    const preparationReasoningSections = [
        {
            title: language === "en" ? "Source labels" : "Sources utilisées",
            items: preparationSourceLabels,
            empty: language === "en" ? "No explicit source labels yet for this room." : "Pas encore de source explicite pour cette pièce."
        },
        {
            title: language === "en" ? "Assumptions tracked" : "Hypothèses suivies",
            items: preparationAssumptionLines,
            empty: language === "en" ? "No explicit assumptions tracked yet." : "Aucune hypothèse explicite suivie pour l'instant."
        },
        {
            title: language === "en" ? "What changed the estimate" : "Ce qui change l'estimation",
            items: preparationChangeDrivers,
            empty: language === "en" ? "Price drivers will appear as soon as the room gains more structure." : "Les moteurs de prix apparaîtront dès que la pièce aura plus de structure."
        },
        {
            title: language === "en" ? "Still to confirm" : "Reste à confirmer",
            items: preparationPendingConfirmations,
            empty: language === "en" ? "Nothing critical is currently blocking this preparation flow." : "Rien de critique ne bloque actuellement ce flux de préparation."
        }
    ];
    const studioDossierStatus = getStudioDossierStatus({
        activeStudioDossier: model.activeStudioDossier,
        hasGeneratedImageEstimate: model.hasGeneratedImageEstimate
    });
    const hasClientReadyDossier = studioDossierStatus.hasClientReadyDossier;
    const hasExportDraft = studioDossierStatus.hasExportVisual && !hasClientReadyDossier;
    const studioDeliveryPrimaryAction = buildStudioDeliveryPrimaryAction({
        hasClientReadyDossier,
        hasExportDraft,
        language
    });
    const clientCommitmentCards = model.shouldFocusOnModificationEstimate
        ? [
            {
                label: language === "en" ? "Scope" : "Portée",
                value: displayedModificationEstimate?.scopeLabel || (language === "en" ? "Targeted changes" : "Modifications ciblées"),
                detail: language === "en" ? "Only the elements that actually changed." : "Seulement les éléments réellement changés."
            },
            {
                label: language === "en" ? "Reading" : "Lecture",
                value: language === "en" ? "Easy to validate" : "Simple à valider",
                detail: language === "en" ? "Request, budget, and deliverables on a single view." : "Demande, budget et livrables sur une seule vue."
            },
            {
                label: language === "en" ? "Next" : "Suivant",
                value: studioDossierStatus.hasClientReadyDossier
                    ? (language === "en" ? "PDF ready for export" : "PDF prêt pour export")
                    : (language === "en" ? "PDF in consolidation" : "PDF en consolidation"),
                detail: studioDossierStatus.hasClientReadyDossier
                    ? (language === "en" ? "The shared PDF is concise, exportable, and aligned with the current proof." : "Le PDF partagé est concis, exportable et aligné avec les preuves actuelles.")
                    : (language === "en" ? "Close the remaining dossier checks before treating the PDF as export-ready." : "Ferme les derniers points du dossier avant de traiter le PDF comme prêt pour export.")
            }
        ]
        : [
            {
                label: "Budget",
                value: clientBudgetHeadline,
                detail: model.activeClientBudgetScenario?.isPrecise
                    ? (language === "en" ? "Precise amount validated from the contractor pre-submission." : "Montant précis validé depuis la pré-soumission entrepreneur.")
                    : (language === "en" ? "The client range is already narrowed to make decisions easier." : "Repère client déjà resserré pour faciliter la décision.")
            },
            {
                label: language === "en" ? "Timeline" : "Délais",
                value: model.activeEstimate?.clientTerms?.timeline || (language === "en" ? "Timeline to confirm" : "Délais à confirmer"),
                detail: language === "en" ? "A clear reading of the steps before kickoff." : "Lecture claire des étapes avant lancement."
            },
            {
                label: language === "en" ? "Warranty" : "Garantie",
                value: model.activeEstimate?.clientTerms?.warranty || (language === "en" ? "Warranty to confirm" : "Garantie à confirmer"),
                detail: language === "en" ? "The main terms are repeated in the PDF." : "Les conditions principales sont reprises dans le PDF."
            }
        ];
    const handleExportShoppingListCsv = () => {
        const csvRows = [
            ["Catégorie", "Produit", "Marchand", "Prix", "Unité", "URL"].join(",")
        ];
        trackedMaterialProducts
            .filter((entry) => String(entry?.status || "").trim().toLowerCase() === "analyzed")
            .forEach((entry) => {
                const escape = (val) => `"${String(val || "").replace(/"/g, '""')}"`;
                csvRows.push([
                    escape(entry.categoryName),
                    escape(entry.productTitle),
                    escape(entry.merchantName),
                    escape(entry.exactPrice || entry.price || ""),
                    escape(entry.pricingUnit || "unité"),
                    escape(entry.sourceUrl || entry.url)
                ].join(","));
            });
        if (csvRows.length <= 1) return;
        const blob = new Blob(["\uFEFF" + csvRows.join("\n")], { type: "text/csv;charset=utf-8;" });
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = url;
        link.download = `liste-achats-${model.targetRoomKind || "projet"}-${new Date().toISOString().slice(0, 10)}.csv`;
        link.click();
        URL.revokeObjectURL(url);
    };
    const clientNextStepItems = [
        hasClientReadyDossier
            ? (language === "en" ? "Export the PDF" : "Exporter le PDF")
            : (hasExportDraft
                ? (language === "en" ? "Review the PDF draft" : "Vérifier le brouillon PDF")
                : (language === "en" ? "Generate a visual" : "Générer un visuel")),
        model.shouldFocusOnModificationEstimate
            ? (language === "en" ? "Validate the active request" : "Valider la demande active")
            : (language === "en" ? "Validate the recommended budget" : "Valider le budget conseillé"),
        isContractorView
            ? (language === "en" ? "Adjust the terms if needed" : "Ajuster les conditions si besoin")
            : studioDossierStatus.hasClientReadyDossier
                ? (language === "en" ? "Share with the client" : "Partager au client")
                : studioDossierStatus.dossierPendingCount > 0
                    ? (language === "en" ? "Close the dossier checks" : "Fermer les points du dossier")
                    : (language === "en" ? "Review the dossier PDF" : "Vérifier le PDF du dossier")
    ];
    const studioHeroNote = model.shouldFocusOnModificationEstimate
        ? (hasClientReadyDossier
            ? tx("Lecture ciblée, prête à valider et partager.")
            : (hasExportDraft
                ? (language === "en" ? "Focused reading is drafted. Close the dossier checks before sharing it." : "La lecture ciblée est cadrée. Ferme les points du dossier avant de la partager.")
                : tx("Lecture ciblée prête, ajoute un visuel pour finaliser l'export.")))
        : (hasClientReadyDossier
            ? (isBudgetTightened
                ? tx("Budget partagé resserré, prêt à présenter et partager.")
                : tx("Budget partagé de départ prêt à présenter; affine-le ensuite si nécessaire."))
            : (hasExportDraft
                ? (isBudgetTightened
                    ? (language === "en" ? "Shared budget tightened. Review the PDF draft and close the dossier checks before sharing." : "Budget partagé resserré. Vérifie le brouillon PDF et ferme les points du dossier avant partage.")
                    : (language === "en" ? "The initial shared budget is visible. Review the PDF draft and tighten the remaining dossier checks." : "Le budget partagé initial est visible. Vérifie le brouillon PDF et resserre les derniers points du dossier."))
                : (isBudgetTightened
                    ? tx("Budget et matériaux resserrés, ajoute un visuel pour finaliser la présentation.")
                    : tx("Budget de départ prêt; ajoute un visuel ou affine les matériaux pour finaliser la présentation."))));
    const studioBoardHeading = isContractorView
        ? (language === "en" ? "Cost estimator workbench" : "Planche estimateur de coûts")
        : (language === "en" ? "Budget and presentation board" : "Planche budget et présentation");
    const studioBoardCaption = isContractorView
        ? (language === "en"
            ? "Keep the estimate, delivery, and support panels in sight instead of losing the flow in one long page."
            : "Garde le chiffrage, le livrable et les outils support visibles au lieu de te perdre dans une longue page.")
        : (language === "en"
            ? "Read the budget, delivery, and next actions from one compact board before diving into details."
            : "Lis le budget, le livrable et les prochaines actions depuis une planche compacte avant d'ouvrir les détails.");

    function handleStudioBoardViewChange(nextView, targetId) {
        setActiveStudioBoardView(nextView);

        if (typeof window !== "undefined") {
            window.requestAnimationFrame(() => {
                window.requestAnimationFrame(() => {
                    scrollStudioSectionIntoView(targetId);
                });
            });
        }
    }

    function handlePreparationBoardViewChange(nextView, targetId) {
        setActivePreparationBoardView(nextView);

        if (typeof window !== "undefined") {
            window.requestAnimationFrame(() => {
                window.requestAnimationFrame(() => {
                    scrollStudioSectionIntoView(targetId);
                });
            });
        }
    }

    const studioBoardFocusCards = isStudioWorkspace ? [
        {
            actionLabel: language === "en" ? "View budget" : "Voir budget",
            detail: canShowEstimateContent
                ? (model.shouldFocusOnModificationEstimate
                    ? (language === "en" ? "Only the modified elements stay on the main board." : "Seuls les éléments modifiés restent sur la planche principale.")
                    : (isBudgetTightened
                        ? (language === "en" ? "Budget tightened with materials and chantier context." : "Budget resserré avec matériaux et contexte chantier.")
                        : (language === "en" ? "Initial reading visible. Tighten it only where it matters." : "Première lecture visible. Affine-la seulement là où ça compte.")))
                : isEstimateHeldForMeasurements
                    ? (language === "en"
                        ? "The budget stays hidden until the room envelope is confirmed in Budget."
                        : "Le budget reste masqué tant que l'enveloppe de la pièce n'est pas confirmée dans Budget.")
                : (model.analysisEstimateStatusMessage || (language === "en" ? "Launch a matching analysis to populate the board." : "Lance une analyse correspondante pour alimenter la planche.")),
            eyebrow: language === "en" ? "Estimate board" : "Planche chiffrage",
            pill: canShowEstimateContent
                ? tx(model.shouldFocusOnModificationEstimate ? "Cadrage ciblé" : (isBudgetTightened ? "Budget resserré" : "Budget de départ"))
                : (isEstimateHeldForMeasurements
                    ? (language === "en" ? "Measurements first" : "Mesures d'abord")
                    : (language === "en" ? "Needs analysis" : "Analyse requise")),
            targetId: "studio-budget-estimator",
            viewKey: "budget",
            title: canShowEstimateContent
                ? (model.shouldFocusOnModificationEstimate
                    ? (language === "en" ? "Targeted estimate active" : "Chiffrage ciblé actif")
                    : clientBudgetHeadline)
                : (isEstimateHeldForMeasurements
                    ? (language === "en" ? "Budget waiting on measurements" : "Budget en attente des mesures")
                    : (language === "en" ? "Estimate pending" : "Chiffrage en attente"))
        },
        {
            actionLabel: language === "en" ? "View delivery" : "Voir livrable",
            detail: hasClientReadyDossier
                ? (language === "en" ? "The delivery column stays pinned for the PDF, summary, and final client handoff." : "La colonne livrable reste épinglée pour le PDF, le résumé et le passage client final.")
                : (hasExportDraft
                    ? (language === "en" ? "The delivery column stays pinned for the PDF draft, summary, and the remaining dossier checks." : "La colonne livrable reste épinglée pour le brouillon PDF, le résumé et les derniers points du dossier.")
                    : briefPreview),
            eyebrow: language === "en" ? "Client delivery" : "Livrable client",
            pill: hasClientReadyDossier
                ? (language === "en" ? "Ready to export" : "Prêt à exporter")
                : (hasExportDraft
                    ? (language === "en" ? "Draft to review" : "Brouillon à vérifier")
                    : (language === "en" ? "Preview first" : "Prévisualisation d'abord")),
            targetId: "studio-client-delivery",
            viewKey: "delivery",
            title: hasClientReadyDossier
                ? (language === "en" ? "PDF and brief ready" : "PDF et brief prêts")
                : (hasExportDraft
                    ? (language === "en" ? "PDF draft under review" : "Brouillon PDF en revue")
                    : (hasBriefContent
                        ? (language === "en" ? "Brief ready, visual pending" : "Brief prêt, visuel en attente")
                        : (language === "en" ? "Brief pending" : "Brief en attente")))
        },
        ...(isContractorView ? [{
            actionLabel: language === "en" ? "View dossier" : "Voir dossier",
            detail: language === "en"
                ? `${displayedRecommendations.length} recommendation${displayedRecommendations.length > 1 ? "s" : ""}, market cues, dossier signals, and saved versions stay grouped in one calmer view.`
                : `${displayedRecommendations.length} recommandation${displayedRecommendations.length > 1 ? "s" : ""}, repères marché, signaux dossier et versions sauvegardées restent regroupés dans une vue plus calme.`,
            eyebrow: language === "en" ? "Dossier and support" : "Dossier et support",
            pill: language === "en" ? "Grouped support" : "Support regroupé",
            targetId: "studio-support-shelf",
            viewKey: "support",
            title: language === "en" ? "Live dossier" : "Dossier vivant"
        }] : [])
    ] : [];
    const normalizedStudioBoardView = activeStudioBoardView === "delivery"
        ? "delivery"
        : (activeStudioBoardView === "support" && isContractorView ? "support" : "budget");
    const normalizedPreparationBoardView = activePreparationBoardView === "market"
        ? "market"
        : (activePreparationBoardView === "grounding" ? "grounding" : (activePreparationBoardView === "quebec" ? "quebec" : "board"));
    const isPreparationBoardCoreView = normalizedPreparationBoardView === "board";
    const isPreparationMarketView = normalizedPreparationBoardView === "market";
    const isPreparationGroundingView = normalizedPreparationBoardView === "grounding";
    const isPreparationQuebecView = normalizedPreparationBoardView === "quebec";
    const studioSupportShelfTitle = language === "en" ? "Advanced tools" : "Outils avancés";
    const studioSupportShelfCaption = language === "en"
        ? "Budget and dossier depth stays grouped instead of taking over the page."
        : "Le détail budget et dossier reste regroupé au lieu d'envahir la page.";
    const sectionClassName = [
        "design-section",
        "studio-section",
        isPreparationWorkspace ? "studio-layout-preparation" : "studio-layout-studio",
        isContractorView ? "studio-mode-contractor" : "studio-mode-client"
    ].join(" ");
    const preparationRecommendationCardClassName = [
        "studio-card",
        "studio-recommendations-shell",
        isPreparationWorkspace ? "preparation-guidance-card" : "",
        isPreparationWorkspace || isContractorView ? "studio-card-wide" : "",
        isPreparationWorkspace && !isContractorView ? "studio-recommendations-shell-client" : ""
    ].filter(Boolean).join(" ");
    const hasContractorPricingRows = isContractorView && contractorPricingDraft.rows.length > 0;
    const contractorPricingStateLabel = contractorPricingDraft.isConfirmed
        ? (language === "en" ? "Confirmed" : "Confirmé")
        : contractorPricingDraft.hasStaleOverrides
            ? (language === "en" ? "Recheck" : "À revoir")
            : contractorPricingDraft.hasManualOverrides
                ? (language === "en" ? "Adjusted draft" : "Brouillon ajusté")
                : (language === "en" ? "Suggested base" : "Base suggérée");
    const projectVersionCount = Array.isArray(model.projectVersions) ? model.projectVersions.length : 0;
    const guidedUpgradeCount = fixtureLibraryGroups.reduce((total, group) => total + group.items.length, 0);
    const supportShelfSummaryItems = [
        {
            label: language === "en" ? "Recommendations" : "Recommandations",
            value: formattedRecommendationCount,
            detail: isContractorView
                ? (language === "en" ? "Closing and clarity" : "Closing et clarté")
                : (language === "en" ? "Project guidance" : "Guidage projet")
        },
        {
            label: language === "en" ? "Market cues" : "Repères marché",
            value: String(comparableProducts.length || 0).padStart(2, "0"),
            detail: language === "en" ? "Supplier markers" : "Signaux fournisseurs"
        },
        {
            label: language === "en" ? "Guided upgrades" : "Améliorations",
            value: String(guidedUpgradeCount).padStart(2, "0"),
            detail: language === "en" ? "Ready presets" : "Presets prêts"
        },
        {
            label: language === "en" ? "Saved versions" : "Versions",
            value: String(projectVersionCount).padStart(2, "0"),
            detail: language === "en" ? "Project memory" : "Mémoire projet"
        }
    ];
    const compactSupportShelfSummaryItems = supportShelfSummaryItems.map((item) => ({
        ...item,
        detail: compactStudioText(item.detail, 26)
    }));
    const compactActiveEstimateBudgetRouteCards = compactStudioCardItems(activeEstimateBudgetRouteCards, { detailLength: 92 });
    const compactModificationBudgetRouteCards = compactStudioCardItems(modificationBudgetRouteCards, { detailLength: 92 });
    const compactDossierConfidenceCards = compactStudioCardItems(dossierConfidenceCards, { detailLength: 84 });
    const primaryDossierConfidenceCards = compactDossierConfidenceCards.slice(0, 4);
    const overflowDossierConfidenceCards = compactDossierConfidenceCards.slice(4);
    const compactDossierPendingItems = compactStudioTextItems(dossierPendingItems, { maxItems: 3, maxLength: 110 });
    const compactDossierReinforcementItems = compactStudioTextItems(dossierReinforcementItems, { maxItems: 3, maxLength: 110 });
    const compactGuidanceSnapshotItems = compactStudioCardItems(guidanceSnapshotItems, { detailLength: 82 });
    const primaryGuidanceSnapshotItems = compactGuidanceSnapshotItems.slice(0, 3);
    const overflowGuidanceSnapshotItems = compactGuidanceSnapshotItems.slice(3);
    const activeEstimateMetaPills = canShowEstimateContent && !model.shouldFocusOnModificationEstimate && model.activeEstimate
        ? compactStudioTextItems([
            isContractorView ? `Surface approx. : ${model.activeEstimate.areaSqFt || "n/d"} pi² • Linéaire de murs : ${model.activeEstimate.wallLinearFeet.toFixed(1)} pi • ${model.activeEstimate.pricingTierLabel}` : "",
            isContractorView ? model.activeEstimate.supplierReference : "",
            isContractorView ? model.activeEstimate.merchantReference : ""
        ], { maxLength: 96 })
        : [];
    const compactClientBudgetNote = compactStudioText(model.activeClientBudgetScenario?.note || "", 140);
    const modificationEstimateContextNotes = model.shouldFocusOnModificationEstimate && displayedModificationEstimate
        ? compactStudioTextItems([
            model.activeModificationEstimate?.requestText
                ? `${language === "en" ? "Request" : "Demande"}: ${model.activeModificationEstimate.requestText}. ${language === "en" ? "Profile" : "Profil"}: ${model.activeModificationEstimate.profileLabel}.`
                : `${language === "en" ? "Analysis based on detected differences." : "Analyse basée sur les écarts détectés."} ${language === "en" ? "Profile" : "Profil"}: ${model.activeModificationEstimate?.profileLabel || ""}.`,
            isContractorView && model.activeModificationEstimate?.targetElements?.length > 0 ? `${language === "en" ? "Elements counted" : "Éléments comptés"}: ${model.activeModificationEstimate.targetElements.join(", ")}.` : "",
            isContractorView && model.generationResult?.requestSummary?.visualComparison?.comparisons?.length ? (language === "en" ? "Comparative visual detection measured the gap between the source photo and the current target." : "La comparaison visuelle a mesuré l'écart entre la photo source et la cible courante.") : "",
            isContractorView && model.activeModificationEstimate?.visualInsights?.length > 0 ? `${language === "en" ? "Difference analysis" : "Analyse des écarts"}: ${model.activeModificationEstimate.visualInsights.map((entry) => `${entry.element} (${entry.summaryLabel})`).join(" • ")}.` : "",
            isContractorView && displayedModificationEstimate.taskPlanSummary ? `${language === "en" ? "Structured task plan" : "Plan de tâches structuré"}: ${displayedModificationEstimate.taskPlanSummary}` : "",
            isContractorView && displayedModificationEstimate.measurementSummary?.length > 0 ? `${language === "en" ? "Measured quantities" : "Quantités mesurées"}: ${displayedModificationEstimate.measurementSummary.join(" • ")}.` : "",
            isContractorView && displayedModificationEstimate.estimateDecisionContext?.transitionContext ? `${language === "en" ? "Transformation type" : "Type de transformation"}: ${formatStudioTransitionKind(displayedModificationEstimate.estimateDecisionContext.transitionContext.kind, language)}.` : "",
            isContractorView && displayedModificationEstimate.estimateDecisionContext?.pricingScenario ? `${language === "en" ? "Detected pricing scenario" : "Scénario de prix détecté"}: ${displayedModificationEstimate.estimateDecisionContext.pricingScenario.label}. ${displayedModificationEstimate.estimateDecisionContext.pricingScenario.summary}` : "",
            isContractorView && displayedModificationEstimate.estimateDecisionContext?.pricingScenario?.includedScopeLabels?.length > 0 ? `${language === "en" ? "Included scope posts" : "Postes inclus au scénario"}: ${displayedModificationEstimate.estimateDecisionContext.pricingScenario.includedScopeLabels.join(" • ")}.` : "",
            isContractorView && displayedModificationEstimate.estimateDecisionContext?.primaryPriceDrivers?.length > 0 ? `${language === "en" ? "Main price drivers" : "Principaux moteurs de prix"}: ${displayedModificationEstimate.estimateDecisionContext.primaryPriceDrivers.map((entry) => `${entry.label}${entry.detail ? ` (${entry.detail})` : ""}`).join(" • ")}.` : "",
            isContractorView && displayedModificationEstimate.estimateDecisionContext?.decisionConfidence ? `${language === "en" ? "Decision confidence" : "Confiance du scénario"}: ${displayedModificationEstimate.estimateDecisionContext.decisionConfidence.label} • ${displayedModificationEstimate.estimateDecisionContext.decisionConfidence.summary}` : "",
            isContractorView && displayedModificationEstimate.transitionPricingAdjustment ? `${language === "en" ? "Transition pricing adjustment" : "Ajustement de transition chantier"}: ${displayedModificationEstimate.transitionPricingAdjustment.label} • ${helpers.formatCurrency(displayedModificationEstimate.transitionPricingAdjustment.low)} ${language === "en" ? "to" : "à"} ${helpers.formatCurrency(displayedModificationEstimate.transitionPricingAdjustment.high)}.` : "",
            isContractorView && displayedModificationEstimate.targetedBenchmarkEstimate ? `${language === "en" ? "Benchmark calibration" : "Calibration benchmark"}: ${displayedModificationEstimate.targetedBenchmarkEstimate.label} • ${Math.round((displayedModificationEstimate.benchmarkBlendWeight || 0) * 100)}% ${language === "en" ? "blend" : "de pondération"}${displayedModificationEstimate.targetedBenchmarkEstimate.quantityContext?.installedUnits > 0 ? ` • ${Math.round(displayedModificationEstimate.targetedBenchmarkEstimate.quantityContext.installedUnits)} ${displayedModificationEstimate.targetedBenchmarkEstimate.quantityContext.unitLabel}` : ""}.` : "",
            isContractorView && displayedModificationEstimate.targetedBenchmarkEstimate?.id ? `${language === "en" ? "Matched micro-scope" : "Micro-portée retenue"}: ${displayedModificationEstimate.targetedBenchmarkEstimate.id}.` : "",
            isContractorView && displayedModificationEstimate.targetedBenchmarkEstimate?.regionalAdjustmentProfile?.id ? `${language === "en" ? "Regional profile" : "Profil régional"}: ${displayedModificationEstimate.targetedBenchmarkEstimate.regionalAdjustmentProfile.id} • ${language === "en" ? "property" : "propriété"}: ${displayedModificationEstimate.propertyContext?.propertyType || "default"} • ${language === "en" ? "occupancy" : "occupation"}: ${displayedModificationEstimate.propertyContext?.occupancyState || "default"}.` : "",
            isContractorView && displayedModificationEstimate.targetedBenchmarkEstimate?.contractorActualSummary ? `${language === "en" ? "Comparable actuals" : "Historique comparable"}: ${displayedModificationEstimate.targetedBenchmarkEstimate.contractorActualSummary.count} ${language === "en" ? "projects" : "projets"} • ${helpers.formatCurrency(displayedModificationEstimate.targetedBenchmarkEstimate.contractorActualSummary.low)} ${language === "en" ? "to" : "à"} ${helpers.formatCurrency(displayedModificationEstimate.targetedBenchmarkEstimate.contractorActualSummary.high)}.` : "",
            isContractorView && ((displayedModificationEstimate.targetedBenchmarkEstimate?.hiddenWorkTriggers?.length || 0) > 0 || (displayedModificationEstimate.targetedBenchmarkEstimate?.permitAndLogisticsRules?.length || 0) > 0) ? `${language === "en" ? "Backend allowances applied" : "Provisions backend appliquées"}: ${(displayedModificationEstimate.targetedBenchmarkEstimate?.hiddenWorkTriggers?.length || 0)} ${language === "en" ? "hidden-work trigger(s)" : "déclencheur(s) caché(s)"} • ${(displayedModificationEstimate.targetedBenchmarkEstimate?.permitAndLogisticsRules?.length || 0)} ${language === "en" ? "logistics/code rule(s)" : "règle(s) logistique/code"}.` : "",
            isContractorView && displayedModificationEstimate.estimateDecisionContext?.summaryLines?.length > 0 ? `${language === "en" ? "Estimate context" : "Contexte d'estimation"}: ${displayedModificationEstimate.estimateDecisionContext.summaryLines.join(" • ")}.` : "",
            isContractorView && displayedModificationEstimate.estimateConfidence ? `${language === "en" ? "Estimate confidence" : "Confiance de chiffrage"}: ${displayedModificationEstimate.estimateConfidence.label} • ${displayedModificationEstimate.estimateConfidence.summary}` : "",
            isContractorView && displayedModificationEstimate.hiddenWorkNotes?.length > 0 ? `${language === "en" ? "Hidden-work watch items" : "Points de vigilance cachés"}: ${displayedModificationEstimate.hiddenWorkNotes.join(" • ")}.` : "",
            isContractorView && model.generationResult?.requestSummary?.visualComparison?.error ? `${language === "en" ? "Visual comparison unavailable, falling back to the text request" : "Comparaison visuelle non disponible, repli sur la demande texte"}: ${model.generationResult.requestSummary.visualComparison.error}` : "",
            ...((isContractorView && Array.isArray(model.activeModificationEstimate?.supplierSignals))
                ? model.activeModificationEstimate.supplierSignals.map((entry) => `${language === "en" ? "Supplier markers" : "Repères fournisseurs"} ${entry.targetElement.toLowerCase()}: ${helpers.formatCurrency(entry.signal.low)} ${language === "en" ? "to" : "à"} ${helpers.formatCurrency(entry.signal.high)} ${language === "en" ? "across" : "sur"} ${entry.signal.sampleCount} ${language === "en" ? "comparable items" : "articles comparables"}.`)
                : [])
        ], { maxLength: 128 })
        : [];
    const primaryModificationEstimateContextNotes = modificationEstimateContextNotes.slice(0, 3);
    const overflowModificationEstimateContextNotes = modificationEstimateContextNotes.slice(3);
    const estimateClientFrameCard = canShowEstimateContent && !model.shouldFocusOnModificationEstimate ? (
        <div className="estimate-adjustment-card">
            <div className="estimate-breakdown-header">
                <p className="comparison-title">{language === "en" ? "Client frame" : "Cadre client"}</p>
            </div>
            <div className="estimate-contract-grid">
                <div className="estimate-contract-card">
                    <span className="estimate-total-label">{language === "en" ? "Warranty" : "Garantie"}</span>
                    <strong className="estimate-contract-value">{model.activeEstimate.clientTerms.warranty}</strong>
                </div>
                <div className="estimate-contract-card">
                    <span className="estimate-total-label">{language === "en" ? "Timeline" : "Délais"}</span>
                    <strong className="estimate-contract-value">{model.activeEstimate.clientTerms.timeline}</strong>
                </div>
                <div className="estimate-contract-card">
                    <span className="estimate-total-label">{language === "en" ? "Payment" : "Paiement"}</span>
                    <strong className="estimate-contract-value">{model.activeEstimate.paymentTermsSummary || (language === "en" ? "To define" : "À définir")}</strong>
                </div>
                <div className="estimate-contract-card estimate-contract-card-wide">
                    <span className="estimate-total-label">{language === "en" ? "Exclusions" : "Exclusions"}</span>
                    <strong className="estimate-contract-value">{model.activeEstimate.exclusionItems.length > 0 ? model.activeEstimate.exclusionItems.join(" • ") : (language === "en" ? "No additional exclusions declared" : "Aucune exclusion additionnelle déclarée")}</strong>
                </div>
                <div className="estimate-contract-card estimate-contract-card-wide">
                    <span className="estimate-total-label">{language === "en" ? "Terms" : "Conditions"}</span>
                    <strong className="estimate-contract-value">{model.activeEstimate.clientTerms.note}</strong>
                </div>
            </div>
            {Array.isArray(model.activeEstimate.exclusionAdjustments) && model.activeEstimate.exclusionAdjustments.length > 0 ? (
                <div className="estimate-line-list estimate-exclusion-adjustments">
                    {model.activeEstimate.exclusionAdjustments.map((item) => (
                        <div className="estimate-line-item" key={`${item.label}-${item.note}`}>
                            <div className="estimate-line-copy">
                                <span className="estimate-line-label">{item.label}</span>
                                {item.note ? <span className="estimate-line-note">{item.note}</span> : null}
                            </div>
                            <span className="estimate-line-value">{helpers.formatCostRange(item)}</span>
                        </div>
                    ))}
                </div>
            ) : null}
        </div>
    ) : null;

    return (
        <section className={sectionClassName}>
            {isStudioWorkspace ? (
                <div className="studio-board-topbar">
                    <div className="studio-board-topbar-copy">
                        <p className="panel-eyebrow">{language === "en" ? "Studio board" : "Planche studio"}</p>
                        <h2>{studioBoardHeading}</h2>
                        <p>{studioBoardCaption}</p>
                    </div>
                    <div className="studio-focus-strip studio-focus-strip-workbench">
                        {studioBoardFocusCards.map((card) => (
                            <StudioWorkbenchJumpCard
                                actionLabel={card.actionLabel}
                                detail={card.detail}
                                eyebrow={card.eyebrow}
                                isActive={normalizedStudioBoardView === card.viewKey}
                                key={`${card.targetId}-${card.title}`}
                                onAction={() => handleStudioBoardViewChange(card.viewKey, card.targetId)}
                                pill={card.pill}
                                targetId={card.targetId}
                                title={card.title}
                            />
                        ))}
                    </div>
                    <AideButton language={language} onClick={() => setIsStudioAideOpen(true)} />
                </div>
            ) : null}
            {isPreparationWorkspace ? (
                <div className="studio-board-topbar preparation-board-topbar">
                    <div className="studio-board-topbar-copy">
                        <p className="panel-eyebrow">{language === "en" ? "Materials board" : "Planche matériaux"}</p>
                        <h2>{preparationBoardHeading}</h2>
                        <p>{preparationBoardCaption}</p>
                    </div>
                    <div className="studio-focus-strip studio-focus-strip-workbench preparation-focus-strip">
                        {preparationBoardFocusCards.map((card) => (
                            <StudioWorkbenchJumpCard
                                actionLabel={card.actionLabel}
                                detail={card.detail}
                                eyebrow={card.eyebrow}
                                isActive={normalizedPreparationBoardView === card.viewKey}
                                key={`${card.targetId}-${card.title}`}
                                onAction={() => handlePreparationBoardViewChange(card.viewKey, card.targetId)}
                                pill={card.pill}
                                targetId={card.targetId}
                                title={card.title}
                            />
                        ))}
                    </div>
                    <AideButton language={language} onClick={() => setIsStudioAideOpen(true)} />
                </div>
            ) : null}
            <WorkspaceAide workspaceId={isPreparationWorkspace ? "prepare-estimate" : "studio"} language={language} isOpen={isStudioAideOpen} onClose={() => setIsStudioAideOpen(false)} />
            {activeRetainedGenerationDecision ? (
                <StudioRetainedDecisionCard
                    actionLabel={!model.hasFreshSubmissionAnalysis && activeRetainedGenerationDecision.mode !== "submission"
                        ? (language === "en" ? "Launch budget analysis from this visual" : "Lancer l'analyse budget depuis ce visuel")
                        : (language === "en" ? "Back to choice workspace" : "Retour à l'espace choix")}
                    decision={activeRetainedGenerationDecision}
                    language={language}
                    onPrimaryAction={!model.hasFreshSubmissionAnalysis && activeRetainedGenerationDecision.mode !== "submission"
                        ? actions.onUseRetainedDecisionAsBudgetModel
                        : actions.onOpenGeneratePanel}
                    onSecondaryAction={!model.hasFreshSubmissionAnalysis && activeRetainedGenerationDecision.mode !== "submission"
                        ? actions.onOpenGeneratePanel
                        : null}
                    secondaryActionLabel={!model.hasFreshSubmissionAnalysis && activeRetainedGenerationDecision.mode !== "submission"
                        ? (language === "en" ? "Back to choice workspace" : "Retour à l'espace choix")
                        : ""}
                />
            ) : null}
            <div className={isStudioWorkspace ? "studio-grid studio-grid-workbench" : "studio-grid"}>
                {isPreparationWorkspace ? (
                <article className={`studio-card material-board-shell preparation-board-main-card${isPreparationGroundingView ? " studio-board-card-hidden" : ""}`} id="studio-material-board">
                    <div className="studio-card-header-inline">
                        <div>
                            <h3>{isPreparationMarketView ? (language === "en" ? "Merchant references" : "Repères marchands") : (language === "en" ? "Material board" : "Planche matériaux")}</h3>
                            <p className="input-help studio-card-subcopy">{isPreparationMarketView
                                ? (language === "en"
                                    ? "Keep supplier proof and manual extras outside the core board until you need them."
                                    : "Garde la preuve fournisseur et les ajouts manuels hors du noyau planche tant que tu n'en as pas besoin.")
                                : (language === "en"
                                    ? "Refine finishes, compare products, and tighten the estimate only where it matters."
                                    : "Affine les finis, compare des produits et resserre l'estimé seulement là où ça vaut la peine.")}</p>
                        </div>
                        {isPreparationBoardCoreView ? (
                            <div className="studio-material-board-actions">
                                <button className="secondary-action-button" disabled={!model.canLockMaterialBoard} onClick={actions.onToggleMaterialBoardLock} type="button">
                                    {model.isMaterialBoardLocked
                                        ? (language === "en" ? "Unlock board" : "Déverrouiller la planche")
                                        : (language === "en" ? "Lock board" : "Verrouiller la planche")}
                                </button>
                                <button className="secondary-action-button" disabled={!model.canRefreshMaterialBoard} onClick={actions.onRefreshMaterialBoard} type="button">
                                    {language === "en" ? "Re-analyze board" : "Réanalyser la planche"}
                                </button>
                                <div className="studio-inline-pill-group">
                                    {model.isMaterialBoardLocked ? <span className="shape-indicator-pill">{language === "en" ? "Locked" : "Verrouillée"}</span> : null}
                                    {model.activeMaterialBoardProviderLabel ? <span className="shape-indicator-pill">{model.activeMaterialBoardProviderLabel}</span> : null}
                                    {model.activeMaterialBoardValidationLabel ? <span className="shape-indicator-pill">{model.activeMaterialBoardValidationLabel}</span> : null}
                                    <span className="shape-indicator-pill">{language === "en" ? `${materialBoardItems.length} items` : `${materialBoardItems.length} postes`}</span>
                                </div>
                                {config.roomTierHints?.[model.targetRoomKind] ? (
                                    <div style={{ display: "flex", alignItems: "center", gap: "6px", marginLeft: "auto", flexWrap: "wrap" }}>
                                        <span style={{ fontSize: "0.65rem", fontWeight: 700, color: "#34d399", textTransform: "uppercase", letterSpacing: "0.06em", whiteSpace: "nowrap" }}>
                                            {language === "en" ? "Tier:" : "Gamme :"}
                                        </span>
                                        {["economique", "milieu", "haut"].map((tierId) => {
                                            const hint = config.roomTierHints[model.targetRoomKind][tierId];
                                            const tierLabel = config.pricingTiers?.[tierId]?.label || tierId;
                                            return (
                                                <button
                                                    key={tierId}
                                                    className={`pdf-pricing-mode-btn${model.pricingTier === tierId ? " is-active" : ""}`}
                                                    onClick={() => actions.onPricingTierChange(tierId)}
                                                    type="button"
                                                    style={{ lineHeight: 1.3 }}
                                                    title={hint?.budgetHint || ""}
                                                >
                                                    {tierLabel}
                                                    {hint?.budgetHint ? <span style={{ display: "block", fontSize: "0.6rem", opacity: 0.65 }}>{hint.budgetHint}</span> : null}
                                                </button>
                                            );
                                        })}
                                    </div>
                                ) : null}
                            </div>
                        ) : (
                            <div className="studio-inline-pill-group">
                                <span className="shape-indicator-pill">{hasComparableProductContent
                                    ? (language === "en" ? `${preparationComparableProductCount} matched groups` : `${preparationComparableProductCount} groupes appariés`)
                                    : (language === "en" ? "Needs board context" : "Contexte à confirmer")}</span>
                                <span className="shape-indicator-pill">{language === "en" ? `${preparationComparableReferenceCount} supplier cues` : `${preparationComparableReferenceCount} repères`}</span>
                                {extraTrackedProducts.length > 0 ? <span className="shape-indicator-pill">{language === "en" ? `${extraTrackedProducts.length} extras` : `${extraTrackedProducts.length} ajouts`}</span> : null}
                            </div>
                        )}
                    </div>
                    {isPreparationBoardCoreView ? (
                        <>
                    {model.isMaterialBoardLoading ? (
                        <div className="studio-loading-banner" aria-live="polite">
                            <span className="studio-loading-dot" />
                            <strong>{language === "en" ? "Refreshing material board" : "Actualisation de la planche matériaux"}</strong>
                            <p>{tx("Mise à jour visuelle des matériaux...")}</p>
                        </div>
                    ) : null}
                    <div className="material-board-control-bar material-board-stage-reveal" style={{ "--board-reveal-delay": "20ms" }}>
                        <div className="material-board-control-copy">
                            <div className="material-board-control-topline">
                                <span className="material-board-hero-eyebrow">{language === "en" ? "Board status" : "Statut planche"}</span>
                                <span className="material-board-status-pill">{boardStatusLabel}</span>
                            </div>
                            <h4>{language === "en" ? "Review only what moves the budget" : "Ne garde visibles que les choix qui bougent le chiffrage"}</h4>
                            <p>{boardSourceLine}</p>
                        </div>
                        <div className="material-board-control-metrics">
                            <span className="material-board-metric-pill"><strong>{materialBoardItems.length}</strong>{language === "en" ? " postes".replace("postes","items") : " postes"}</span>
                            <span className="material-board-metric-pill"><strong>{trackedBoardLinkedCount}</strong>{language === "en" ? " liés".replace("liés"," linked") : " liés"}</span>
                            <span className="material-board-metric-pill is-accented"><strong>{trackedProductsAnalyzedCount}</strong>{language === "en" ? " prêts".replace("prêts"," ready") : " prêts"}</span>
                            <span className="material-board-metric-pill"><strong>{trackedProductsPendingCount + trackedProductsErrorCount}</strong>{language === "en" ? " à revoir".replace("à revoir"," to review") : " à revoir"}</span>
                            {extraTrackedProducts.length > 0 ? <span className="material-board-metric-pill"><strong>{extraTrackedProducts.length}</strong>{language === "en" ? " extras" : " hors planche"}</span> : null}
                        </div>
                    </div>
                        {isEstimateHeldForMeasurements ? (
                            <div className="studio-validation-card">
                                <strong>{language === "en" ? "Budget hidden until the room envelope is confirmed" : "Budget masqué tant que l'enveloppe n'est pas confirmée"}</strong>
                                <ul className="studio-validation-list">
                                    {(preparationMeasurementBaselineLines.length > 0 ? preparationMeasurementBaselineLines : [language === "en"
                                        ? "Enter or confirm the room envelope in the grounding view before the first amount is shown."
                                        : "Saisis ou confirme l'enveloppe de la pièce dans la vue d'ancrage avant d'afficher le premier montant."]).map((line) => (
                                        <li key={line}>{line}</li>
                                    ))}
                                </ul>
                                <div className="generation-actions compact-actions">
                                    <button className="secondary-action-button" onClick={() => handlePreparationBoardViewChange("grounding", "studio-room-dimensions")} type="button">
                                        {language === "en" ? "Review measurements" : "Vérifier les mesures"}
                                    </button>
                                </div>
                            </div>
                        ) : null}
                    {preparationBudgetSummaryCards.length > 0 ? (
                        <div className="material-board-budget-summary material-board-stage-reveal" style={{ "--board-reveal-delay": "36ms" }}>
                            {preparationBudgetSummaryCards.map((card) => (
                                <article className={`material-board-budget-card${card.key === "total" ? " is-accented" : ""}`} key={card.key}>
                                    <span>{card.label}</span>
                                    <strong>{card.value}</strong>
                                    <p>{card.detail}</p>
                                </article>
                            ))}
                        </div>
                    ) : null}
                    {multiRoomRollup ? (
                        <details className="multi-room-rollup-card material-board-stage-reveal" style={{ "--board-reveal-delay": "40ms" }}>
                            <summary className="multi-room-rollup-summary">
                                <strong className="multi-room-rollup-title">{language === "en" ? "Combined project total" : "Total projet combiné"}</strong>
                                <strong className="multi-room-rollup-total-inline">{helpers.formatCostRange(multiRoomRollup.totalRange)}</strong>
                            </summary>
                            <div className="multi-room-rollup-rooms">
                                {multiRoomRollup.rooms.map((room) => (
                                    <div className="multi-room-rollup-room" key={room.label}>
                                        <span>{room.label}</span>
                                        <strong>{helpers.formatCostRange({ low: room.low, high: room.high })}</strong>
                                    </div>
                                ))}
                            </div>
                            <div className="multi-room-rollup-total">
                                <span>{language === "en" ? "Full project" : "Projet complet"}</span>
                                <strong>{helpers.formatCostRange(multiRoomRollup.totalRange)}</strong>
                            </div>
                        </details>
                    ) : null}
                    {preparationLinkedBudgetTracker ? (
                        <div className="material-board-budget-tracker material-board-stage-reveal" style={{ "--board-reveal-delay": "42ms" }}>
                            <div className="budget-tracker-header">
                                <span className="budget-tracker-label">
                                    {language === "en" ? "Material budget tracking" : "Suivi budget matériaux"}
                                </span>
                                <span className="budget-tracker-counts">
                                    {preparationLinkedBudgetTracker.linkedCount}/{preparationLinkedBudgetTracker.totalItems} {language === "en" ? "linked" : "liés"}
                                </span>
                            </div>
                            <div className="budget-tracker-bar-container">
                                <div className="budget-tracker-bar-bg">
                                    <div
                                        className={`budget-tracker-bar-fill${preparationLinkedBudgetTracker.isOverBudget ? " is-over" : " is-under"}`}
                                        style={{ width: `${Math.min(preparationLinkedBudgetTracker.fillRatio * 100, 100)}%` }}
                                    />
                                    {preparationLinkedBudgetTracker.fillRatio > 1 ? (
                                        <div
                                            className="budget-tracker-bar-overflow"
                                            style={{ width: `${Math.min((preparationLinkedBudgetTracker.fillRatio - 1) * 100, 50)}%`, left: "100%" }}
                                        />
                                    ) : null}
                                </div>
                            </div>
                            <div className="budget-tracker-values">
                                <span className="budget-tracker-planned">
                                    {language === "en" ? "Planned" : "Prévu"}: {helpers.formatCostRange(preparationLinkedBudgetTracker.plannedRange)}
                                </span>
                                {preparationLinkedBudgetTracker.linkedCount > 0 ? (
                                    <span className={`budget-tracker-delta${preparationLinkedBudgetTracker.isOverBudget ? " is-over" : " is-under"}`}>
                                        {language === "en" ? "Linked" : "Lié"}: {helpers.formatCurrency(preparationLinkedBudgetTracker.linkedTotal)} CAD
                                        {" • "}
                                        {preparationLinkedBudgetTracker.delta === 0
                                            ? (language === "en" ? "On target" : "Dans le budget")
                                            : preparationLinkedBudgetTracker.isOverBudget
                                                ? `+${helpers.formatCurrency(preparationLinkedBudgetTracker.delta)} ${language === "en" ? "over" : "dépassement"}`
                                                : `${helpers.formatCurrency(Math.abs(preparationLinkedBudgetTracker.delta))} ${language === "en" ? "savings" : "économie"}`
                                        }
                                    </span>
                                ) : (
                                    <span className="budget-tracker-delta is-neutral">
                                        {language === "en" ? "Link products to track spending" : "Lie des produits pour suivre les dépenses"}
                                    </span>
                                )}
                            </div>
                        </div>
                    ) : null}
                    {model.activeMaterialBoardValidationHighlights?.length > 0 ? (
                        <div className="studio-validation-card">
                            <strong>{language === "en" ? "Checks before tightening" : "Points à confirmer pour resserrer"}</strong>
                            <ul className="studio-validation-list">
                                {model.activeMaterialBoardValidationHighlights.map((message) => (
                                    <li key={message}>{tx(message)}</li>
                                ))}
                            </ul>
                            <div className="generation-actions compact-actions">
                                <button className="secondary-action-button" onClick={actions.onOpenDesignPanel} type="button">
                                    {language === "en" ? "Open finishes" : "Voir finitions"}
                                </button>
                            </div>
                        </div>
                    ) : null}
                    {model.materialBoardError ? <p className="error-text">{tx(model.materialBoardError)}</p> : null}
                    <div className="tracked-material-inline-intro material-board-stage-reveal" style={{ "--board-reveal-delay": "55ms" }}>
                        <div className="material-board-filter-group" role="tablist" aria-label={language === "en" ? "Material board filters" : "Filtres de la planche matériaux"}>
                            {materialBoardFilterOptions.map((option) => (
                                <button
                                    aria-pressed={materialBoardFilter === option.key}
                                    className={`material-board-filter-pill${materialBoardFilter === option.key ? " is-active" : ""}`}
                                    key={option.key}
                                    onClick={() => setMaterialBoardFilter(option.key)}
                                    type="button"
                                >
                                    <span>{option.label}</span>
                                    <strong>{option.count}</strong>
                                </button>
                            ))}
                        </div>
                        <div className="studio-inline-pill-group tracked-material-pill-group">
                            {trackedProductsAnalyzingCount > 0 ? (
                                <span className="shape-indicator-pill">{language === "en" ? `${trackedProductsAnalyzingCount} analyzing` : `${trackedProductsAnalyzingCount} en analyse`}</span>
                            ) : null}
                            {trackedProductsErrorCount > 0 ? (
                                <span className="shape-indicator-pill">{language === "en" ? `${trackedProductsErrorCount} errors` : `${trackedProductsErrorCount} erreurs`}</span>
                            ) : null}
                            {hiddenMaterialBoardItems.length > 0 && typeof actions.onRestoreAllMaterialBoardItems === "function" ? (
                                <button
                                    className="shape-indicator-pill"
                                    onClick={() => actions.onRestoreAllMaterialBoardItems()}
                                    style={{ cursor: "pointer", color: "#fbbf24", borderColor: "rgba(251,191,36,0.35)" }}
                                    type="button"
                                    title={language === "en" ? "Restore hidden cards" : "Restaurer les cartes masquées"}
                                >
                                    ↩ {language === "en"
                                        ? `Restore ${hiddenMaterialBoardItems.length} hidden`
                                        : `Restaurer ${hiddenMaterialBoardItems.length} masquée(s)`}
                                </button>
                            ) : null}
                        </div>
                    </div>
                    {featuredTrackedProducts.length > 0 ? (
                        <div className="material-board-spotlight-strip">
                            {featuredTrackedProducts.map((entry, entryIndex) => (
                                <TrackedMaterialSpotlightCard
                                    apiBaseUrl={model.activeApiBaseUrl}
                                    entry={entry}
                                    helpers={helpers}
                                    key={entry.id}
                                    language={language}
                                    revealDelayMs={120 + (entryIndex * 55)}
                                />
                            ))}
                        </div>
                    ) : null}
                    {hasMaterialBoardContent ? (
                        <StudioDisclosure
                            caption={language === "en"
                                ? "Tracked finish cards — link products, confirm a finish, or correct a priced slot."
                                : "Cartes finitions suivies — lie un produit, confirme un fini ou corrige un poste chiffré."}
                            className="preparation-board-items-disclosure"
                            defaultOpen={true}
                            title={language === "en" ? `Tracked finish cards (${materialCoverageLabel} linked)` : `Cartes finitions suivies (${materialCoverageLabel} liées)`}
                            tone="secondary"
                        >
                        {trackedBoardUnlinkedItems.length > 0 ? (
                            <div className="material-coverage-gap-banner">
                                <span className="material-coverage-gap-icon" aria-hidden="true">⚠</span>
                                <div className="material-coverage-gap-copy">
                                    <strong>{language === "en" ? `${trackedBoardUnlinkedItems.length} finishes still unlinked` : `${trackedBoardUnlinkedItems.length} finitions sans produit lié`}</strong>
                                    <span>{trackedBoardUnlinkedItems.map((item) => item.categoryName).join(", ")}</span>
                                    <small>{language === "en"
                                        ? "Linking real products improves estimate accuracy and confidence."
                                        : "Lier des produits réels améliore la précision et la confiance de l\u2019estimé."}</small>
                                </div>
                            </div>
                        ) : null}
                        {filteredMaterialBoardItems.length === 0 && materialBoardItems.length > 0 ? (
                            <div className="material-coverage-gap-banner" role="status">
                                <span className="material-coverage-gap-icon" aria-hidden="true">ℹ</span>
                                <div className="material-coverage-gap-copy">
                                    <strong>{language === "en" ? "No finish cards visible in this view" : "Aucune carte de finition visible dans cette vue"}</strong>
                                    <span>
                                        {materialBoardFilter !== "all"
                                            ? (language === "en"
                                                ? `Filter “${(materialBoardFilterOptions.find((option) => option.key === materialBoardFilter) || {}).label || materialBoardFilter}” is active and no items match.`
                                                : `Le filtre « ${(materialBoardFilterOptions.find((option) => option.key === materialBoardFilter) || {}).label || materialBoardFilter} » est actif et aucun poste ne correspond.`)
                                            : hiddenMaterialBoardItems.length > 0
                                                ? (language === "en"
                                                    ? `${hiddenMaterialBoardItems.length} card(s) hidden — restore them to see linked products.`
                                                    : `${hiddenMaterialBoardItems.length} carte(s) masquée(s) — restaure-les pour voir les produits liés.`)
                                                : (language === "en"
                                                    ? "Cards may still be loading."
                                                    : "Les cartes sont peut-être encore en chargement.")}
                                    </span>
                                    <div className="material-coverage-gap-actions" style={{ display: "flex", gap: 8, marginTop: 6, flexWrap: "wrap" }}>
                                        {materialBoardFilter !== "all" ? (
                                            <button className="secondary-action-button" onClick={() => setMaterialBoardFilter("all")} type="button">
                                                {language === "en" ? "Show all" : "Tout afficher"}
                                            </button>
                                        ) : null}
                                        {hiddenMaterialBoardItems.length > 0 && typeof actions.onRestoreAllMaterialBoardItems === "function" ? (
                                            <button className="secondary-action-button" onClick={() => actions.onRestoreAllMaterialBoardItems()} type="button">
                                                {language === "en" ? `Restore ${hiddenMaterialBoardItems.length} hidden` : `Restaurer ${hiddenMaterialBoardItems.length} masquée(s)`}
                                            </button>
                                        ) : null}
                                    </div>
                                </div>
                            </div>
                        ) : null}
                        <div className="material-board-grid material-board-grid-compact">
                            {filteredMaterialBoardItems.map((item, itemIndex) => {
                                const isKitchenCountertopCard = model.activeMaterialBoardRoomKind === "kitchen" && item.categoryName === "Comptoirs";
                                const isBathroomCountertopCard = model.activeMaterialBoardRoomKind === "bathroom"
                                    && (item.categoryName === "Type de comptoir" || item.categoryName === "Comptoir lavabo");
                                const isCountertopBoardCard = isKitchenCountertopCard || isBathroomCountertopCard;
                                const trackedEntry = findTrackedMaterialEntryForCategory(trackedMaterialProducts, item.categoryName);
                                const trackedImageUrl = buildTrackedProductPreviewImageUrl(trackedEntry, model.activeApiBaseUrl);
                                const trackedDraftUrl = getTrackedDraftUrl(item.categoryName);
                                const trackedPriceLabel = buildTrackedMaterialPriceLabel(trackedEntry, helpers, language);
                                const trackedStatus = String(trackedEntry?.status || "pending").trim().toLowerCase();
                                const trackedCompactNote = buildTrackedProductCompactNote(trackedEntry, language);
                                const materialCardKey = normalizeTrackedBoardCategoryName(item.categoryName);
                                const materialBudgetEntry = preparationMaterialBudgetEntryMap.get(materialCardKey) || null;
                                const trackedSummaryPlaceholderMark = trackedEntry
                                    ? buildTrackedMaterialSummaryPlaceholderMark(trackedEntry, item.categoryName)
                                    : "+";
                                const trackedUploadInputId = `tracked-material-upload-${materialCardKey}`;
                                const isMaterialCardExpanded = expandedMaterialCategoryKey === materialCardKey;
                                const primaryRecommendation = primaryMaterialRecommendationMap.get(materialCardKey) || null;
                                const recommendationBudgetRange = normalizeComparableRange(primaryRecommendation?.suggestedMaterialPriceRange);
                                const materialCardBudgetRange = canShowEstimateContent ? (materialBudgetEntry?.budgetRange || recommendationBudgetRange) : null;
                                const materialCardUsesRecommendationBudget = canShowEstimateContent && !materialBudgetEntry && Boolean(recommendationBudgetRange);
                                const materialCardUsesLinkedExactPrice = Boolean(
                                    canShowEstimateContent
                                    && trackedEntry
                                    && hasTrackedMaterialPricingSignal(trackedEntry)
                                    && materialBudgetEntry
                                    && materialCardBudgetRange
                                    && materialCardBudgetRange.low === materialCardBudgetRange.high
                                );
                                const materialCardBudgetMid = getPreparationBudgetRangeMid(materialCardBudgetRange);
                                const materialCardBudgetMaterialShare = materialBudgetEntry?.materialShare || (
                                    getPreparationBudgetRangeMid(preparationMaterialBudgetModel.materialTotals) > 0 && materialCardBudgetMid > 0
                                        ? Number((materialCardBudgetMid / getPreparationBudgetRangeMid(preparationMaterialBudgetModel.materialTotals)).toFixed(4))
                                        : 0
                                );
                                const materialCardBudgetShareLabel = materialCardBudgetMaterialShare > 0
                                    ? (language === "en"
                                        ? `${Math.round(materialCardBudgetMaterialShare * 100)}% of materials budget`
                                        : `${Math.round(materialCardBudgetMaterialShare * 100)} % du budget matériaux`)
                                    : "";
                                const materialCardBudgetLineLabel = materialBudgetEntry?.budgetLabel || String(primaryRecommendation?.estimateMaterialLineLabel || "").trim();
                                const materialCardBudgetStatusLabel = !canShowEstimateContent
                                    ? (language === "en" ? "Measurements first" : "Mesures d'abord")
                                    : materialCardUsesLinkedExactPrice
                                        ? (language === "en" ? "Linked exact price" : "Prix exact lié")
                                    : materialCardBudgetRange
                                    ? (materialCardUsesRecommendationBudget
                                        ? (language === "en" ? "Linked allowance" : "Provision liée")
                                        : (language === "en" ? "Active allowance" : "Provision active"))
                                    : (language === "en" ? "To price" : "À chiffrer");
                                const materialCardBudgetNote = !canShowEstimateContent
                                    ? (language === "en"
                                        ? "Confirm the room envelope first. The finish allowance will appear after the measurement baseline is grounded."
                                        : "Confirme d'abord l'enveloppe de la pièce. La provision finition apparaîtra après ancrage de la base de mesures.")
                                    : materialCardUsesLinkedExactPrice
                                        ? (language === "en"
                                            ? "Estimate amount rebuilt from the linked merchant product."
                                            : "Montant d'estimé recalculé depuis le produit marchand lié.")
                                    : materialBudgetEntry?.budgetNote
                                    || (materialCardUsesRecommendationBudget
                                        ? (language === "en"
                                            ? "Allowance pulled from the matched estimate finish line."
                                            : "Provision reprise de la ligne finition correspondante dans l'estimé.")
                                        : materialCardBudgetRange
                                            ? (language === "en"
                                                ? "Allowance currently reserved for this finish slot."
                                                : "Provision actuellement réservée à ce poste de finition.")
                                            : (language === "en"
                                                ? "This finish slot is still outside the priced allowances."
                                                : "Ce poste de finition reste encore hors des provisions chiffrées."));
                                const materialCardBudgetSummaryNote = buildCompactMaterialBudgetNote(materialCardBudgetNote, language) || materialCardBudgetNote;
                                const materialCardNeedsAttention = !trackedEntry || trackedStatus === "pending" || trackedStatus === "error";
                                const materialCardStateClass = !trackedEntry
                                    ? "is-unlinked"
                                    : trackedStatus === "analyzed"
                                        ? "is-ready"
                                        : trackedStatus === "error"
                                            ? "is-error"
                                            : "is-pending";
                                const countertopSpecialistDisclaimer = String(model.activeCountertopMeasurementPreview?.specialistDisclaimer || "").trim();
                                const shouldShowCountertopSpecialistDisclosure = Boolean(
                                    isCountertopBoardCard
                                    && model.activeCountertopMeasurementPreview
                                    && (
                                        model.activeCountertopMeasurementPreview.usedManualMeasurements
                                        || countertopSpecialistDisclaimer
                                    )
                                );

                                return (
                                    <div className={`material-card material-card-premium material-board-stage-reveal ${materialCardStateClass}`} key={materialCardKey || item.categoryName} style={{ "--board-reveal-delay": `${200 + (itemIndex * 42)}ms` }}>
                                        <div className="material-card-hero">
                                            {trackedImageUrl ? (
                                                <img alt={trackedEntry?.productTitle || item.categoryName} className="material-card-hero-img" loading="lazy" referrerPolicy="no-referrer" src={trackedImageUrl} />
                                            ) : (
                                                <div className="material-card-hero-placeholder">
                                                    <span className="material-card-hero-icon" aria-hidden="true">{getMaterialCategoryIcon(item.categoryName)}</span>
                                                    <span className="material-card-hero-placeholder-text">{trackedEntry ? (language === "en" ? "Photo pending" : "Photo en attente") : (language === "en" ? "No product linked" : "Aucun produit lié")}</span>
                                                </div>
                                            )}
                                            <div className="material-card-hero-overlay">
                                                <span className="material-card-hero-category">
                                                    <span className="material-card-hero-category-icon" aria-hidden="true">{getMaterialCategoryIcon(item.categoryName)}</span>
                                                    {tx(item.categoryName)}
                                                </span>
                                                {trackedPriceLabel ? (
                                                    <span className="material-card-hero-price">{trackedPriceLabel}</span>
                                                ) : (
                                                    <span className="material-card-hero-price is-unpriced">{language === "en" ? "No price" : "Sans prix"}</span>
                                                )}
                                            </div>
                                            <button
                                                className="material-card-hide-button"
                                                onClick={() => {
                                                    /* Truly unlink: remove the tracked entry from the budget AND
                                                       hide the empty board slot so the count reflects reality. */
                                                    if (trackedEntry?.id && typeof actions.onRemoveTrackedMaterialProduct === "function") {
                                                        actions.onRemoveTrackedMaterialProduct(trackedEntry.id);
                                                    }
                                                    if (typeof actions.onHideMaterialBoardItem === "function") {
                                                        actions.onHideMaterialBoardItem(materialCardKey);
                                                    }
                                                }}
                                                style={{ position: "absolute", top: 8, right: 8, opacity: 0, zIndex: 2 }}
                                                title={trackedEntry
                                                    ? (language === "en" ? "Unlink and remove" : "Délier et retirer")
                                                    : (language === "en" ? "Remove from board" : "Retirer de la planche")}
                                                type="button"
                                            >✕</button>
                                            <button
                                                className="material-card-hide-button"
                                                onClick={() => editingMaterialCategoryKey === materialCardKey ? closeMaterialCardEditor() : openMaterialCardEditor(materialCardKey, trackedEntry)}
                                                style={{ position: "absolute", top: 8, right: 36, opacity: 0, zIndex: 2 }}
                                                title={language === "en" ? "Edit this card" : "Modifier cette carte"}
                                                type="button"
                                            >✏</button>
                                        </div>
                                        <div className="material-card-body">
                                        {editingMaterialCategoryKey === materialCardKey ? (
                                            <div
                                                className="material-card-edit-panel"
                                                style={{
                                                    display: "flex",
                                                    flexDirection: "column",
                                                    gap: 6,
                                                    padding: 10,
                                                    margin: "0 0 10px",
                                                    border: "1px dashed rgba(251, 191, 36, 0.35)",
                                                    borderRadius: 8,
                                                    background: "rgba(251, 191, 36, 0.05)"
                                                }}
                                            >
                                                <strong style={{ fontSize: "0.78rem", color: "#fbbf24" }}>
                                                    {language === "en" ? "Edit this card" : "Modifier cette carte"}
                                                </strong>
                                                <input
                                                    onChange={(e) => handleEditingDraftChange("productTitle", e.target.value)}
                                                    placeholder={language === "en" ? "Title / model" : "Titre / modèle"}
                                                    type="text"
                                                    value={editingDraft.productTitle}
                                                />
                                                <textarea
                                                    onChange={(e) => handleEditingDraftChange("summary", e.target.value)}
                                                    placeholder={language === "en" ? "Description (optional)" : "Description (optionnel)"}
                                                    rows={2}
                                                    value={editingDraft.summary}
                                                />
                                                <input
                                                    onChange={(e) => handleEditingDraftChange("price", e.target.value)}
                                                    placeholder={language === "en" ? "Price ($)" : "Prix ($)"}
                                                    type="text"
                                                    inputMode="decimal"
                                                    value={editingDraft.price}
                                                />
                                                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                                                    <label className="secondary-action-button" style={{ cursor: "pointer", margin: 0 }}>
                                                        {language === "en" ? "📷 Replace photo" : "📷 Photo"}
                                                        <input
                                                            accept="image/*"
                                                            onChange={handleEditingDraftImageFile}
                                                            style={{ display: "none" }}
                                                            type="file"
                                                        />
                                                    </label>
                                                    {editingDraft.sourceImage ? (
                                                        <img
                                                            alt=""
                                                            src={editingDraft.sourceImage}
                                                            style={{ height: 36, width: 36, objectFit: "cover", borderRadius: 6, border: "1px solid rgba(148,163,184,0.25)" }}
                                                        />
                                                    ) : null}
                                                </div>
                                                <div style={{ display: "flex", gap: 6 }}>
                                                    <button
                                                        className="secondary-action-button"
                                                        onClick={() => commitMaterialCardEditor(materialCardKey, item, trackedEntry)}
                                                        type="button"
                                                    >{language === "en" ? "Save" : "Enregistrer"}</button>
                                                    <button
                                                        className="secondary-action-button"
                                                        onClick={closeMaterialCardEditor}
                                                        type="button"
                                                    >{language === "en" ? "Cancel" : "Annuler"}</button>
                                                </div>
                                            </div>
                                        ) : null}
                                        <div className="material-card-finish-row">
                                            <span className="material-card-finish-name">{tx(item.value)}</span>
                                            {trackedEntry ? <TrackedMerchantBadge apiBaseUrl={model.activeApiBaseUrl} entry={trackedEntry} /> : null}
                                        </div>
                                        {(() => {
                                            const quantityBadges = buildMaterialCardQuantityBadges(item.categoryName, model, trackedEntry, helpers, language);
                                            const coverageSqFtPerUnit = Number(trackedEntry?.coverageSqFtPerUnit || 0) || 0;
                                            const packagePrice = Number(trackedEntry?.packagePrice || 0) || 0;
                                            const hasUnitPricing = coverageSqFtPerUnit > 0 && packagePrice > 0;
                                            const currentQtyOverride = Number(trackedEntry?.quantityOverride || 0) || 0;
                                            const showQtyInput = trackedEntry && (hasUnitPricing || Number(trackedEntry.exactPrice || trackedEntry.packagePrice || 0) > 0);
                                            const roomMeasOverrides = model.activeTrackedMaterialProductsState?.measurementOverrides || {};
                                            const currentMeasOverride = Number(roomMeasOverrides[materialCardKey] || 0) || 0;
                                            return (
                                                <div className="material-card-quantity-row">
                                                    {quantityBadges.map((badge, badgeIdx) => {
                                                        if (badge.isSurfaceArea) {
                                                            return (
                                                                <span className={`material-card-quantity-badge is-editable-surface${badge.isOverridden ? " is-overridden" : ""}`} key={badge.label}>
                                                                    <input
                                                                        className="material-card-surface-inline-input"
                                                                        min="0"
                                                                        onChange={(e) => actions.onMeasurementOverrideChange(materialCardKey, e.target.value)}
                                                                        placeholder={badge.value}
                                                                        step="0.1"
                                                                        type="number"
                                                                        value={currentMeasOverride > 0 ? currentMeasOverride : ""}
                                                                    />
                                                                    <span className="material-card-surface-inline-unit">{badge.label}</span>
                                                                </span>
                                                            );
                                                        }
                                                        return (
                                                            <span className={`material-card-quantity-badge${badge.tone ? ` tone-${badge.tone}` : ""}${badge.isOverridden ? " is-overridden" : ""}`} key={badge.label}>
                                                                <strong>{badge.value}</strong> {badge.label}
                                                            </span>
                                                        );
                                                    })}
                                                    {showQtyInput ? (
                                                        <span className="material-card-quantity-badge material-card-qty-input-badge">
                                                            <label className="material-card-qty-label">{hasUnitPricing ? (language === "en" ? "Boxes" : "Boîtes") : (language === "en" ? "Qty" : "Qté")}</label>
                                                            <input
                                                                className="material-card-qty-input"
                                                                min="0"
                                                                onChange={(e) => actions.onUpdateTrackedMaterialEntryField(trackedEntry.id, "quantityOverride", e.target.value)}
                                                                placeholder="auto"
                                                                step="1"
                                                                type="number"
                                                                value={currentQtyOverride > 0 ? currentQtyOverride : ""}
                                                            />
                                                        </span>
                                                    ) : null}
                                                </div>
                                            );
                                        })()}
                                        {(() => {
                                            const exactPrice = trackedEntry ? Number(trackedEntry.exactPrice || trackedEntry.packagePrice || 0) : 0;
                                            const qtyOverride = Number(trackedEntry?.quantityOverride || 0) || 0;
                                            const qty = qtyOverride > 0 ? qtyOverride : 1;
                                            const displayPrice = exactPrice * qty;
                                            return displayPrice > 0 ? (
                                                <div className="material-card-exact-price">{helpers.formatCurrency(displayPrice)}{qty > 1 ? ` (×${qty})` : ""}</div>
                                            ) : materialCardBudgetRange ? (
                                                <div className="material-card-exact-price is-unpriced">{helpers.formatCurrency(materialCardBudgetMid)}</div>
                                            ) : null;
                                        })()}
                                        {primaryRecommendation && isMaterialCardExpanded && !(
                                            /* Hide the AI "primary pick" recommendation card once
                                               the user has linked their own product to this
                                               category. Otherwise the user keeps seeing the OLD
                                               AI suggestion (different URL/photo than what they
                                               just pasted) and thinks the manual link didn't
                                               take. The user's choice is authoritative. */
                                            trackedEntry && (
                                                String(trackedEntry?.sourceUrl || trackedEntry?.url || "").trim()
                                                || String(trackedEntry?.productTitle || "").trim()
                                                || String(trackedEntry?.sourceImage || "").trim()
                                                || (Number(trackedEntry?.exactPrice || 0) || 0) > 0
                                            )
                                        ) && !hiddenMaterialCategoryKeys.has(materialCardKey) ? (
                                            <MaterialCardPrimaryRecommendationCard
                                                actions={actions}
                                                apiBaseUrl={model.activeApiBaseUrl}
                                                helpers={helpers}
                                                isMaterialCardExpanded={isMaterialCardExpanded}
                                                itemCategoryName={item.categoryName}
                                                language={language}
                                                recommendation={primaryRecommendation}
                                                trackedEntry={trackedEntry}
                                            />
                                        ) : null}
                                        <div className={trackedEntry ? `tracked-material-inline-summary${trackedImageUrl ? " has-image" : ""}` : "tracked-material-inline-summary is-empty"}>
                                            {!(primaryRecommendation && trackedImageUrl && primaryRecommendation.isAlreadyLinked && isMaterialCardExpanded) ? (
                                            <div className="tracked-material-inline-summary-media-shell">
                                                {trackedImageUrl ? (
                                                    <img alt={trackedEntry?.productTitle || item.categoryName} className="tracked-material-inline-summary-media" loading="lazy" referrerPolicy="no-referrer" src={trackedImageUrl} />
                                                ) : (
                                                    <span aria-hidden="true" className="tracked-material-inline-summary-media tracked-material-inline-summary-media-placeholder">
                                                        <span className="tracked-material-inline-summary-placeholder-mark">{trackedSummaryPlaceholderMark}</span>
                                                    </span>
                                                )}
                                            </div>
                                            ) : null}
                                            <div className="tracked-material-inline-summary-copy">
                                                {trackedEntry ? (
                                                    <>
                                                        <div className="tracked-material-card-topline">
                                                            <span className={`tracked-material-status-pill status-${trackedStatus || "pending"}`}>{buildTrackedProductStatusLabel(trackedEntry, language)}</span>
                                                            {trackedPriceLabel ? <span className="tracked-material-inline-price">{trackedPriceLabel}</span> : null}
                                                        </div>
                                                        <strong className="tracked-material-inline-summary-title">{trackedEntry.productTitle || tx(item.categoryName)}</strong>
                                                        {!trackedImageUrl ? <span className="tracked-material-inline-summary-meta">{language === "en" ? "Photo pending" : "Photo en attente"}</span> : null}
                                                        <a className="tracked-material-inline-summary-link" href={trackedEntry.sourceUrl || trackedEntry.url} rel="noreferrer" target="_blank">{shortenTrackedUrl(trackedEntry.sourceUrl || trackedEntry.url)}</a>
                                                        {(() => {
                                                            const warnings = getTrackedProductWarnings(trackedEntry);
                                                            return warnings.length > 0 ? (
                                                                <div className="tracked-material-warnings">
                                                                    {warnings.slice(0, 3).map((warning, warningIndex) => (
                                                                        <span className="tracked-material-warning-pill" key={warningIndex}>⚠ {warning}</span>
                                                                    ))}
                                                                </div>
                                                            ) : null;
                                                        })()}
                                                        {(() => {
                                                            const history = Array.isArray(trackedEntry.priceHistory) ? trackedEntry.priceHistory.filter((h) => h && h.price > 0) : [];
                                                            if (history.length === 0) return null;
                                                            const currentPrice = parseFloat(trackedEntry.exactPrice || trackedEntry.packagePrice || 0) || 0;
                                                            const lastHistoric = history[history.length - 1];
                                                            const delta = currentPrice > 0 && lastHistoric.price > 0 ? currentPrice - lastHistoric.price : 0;
                                                            const deltaLabel = delta > 0 ? `+${delta.toFixed(2)}$` : delta < 0 ? `${delta.toFixed(2)}$` : null;
                                                            return (
                                                                <div className="tracked-material-price-history">
                                                                    <span className="tracked-material-price-history-label">{language === "en" ? "Price history" : "Historique prix"}</span>
                                                                    {history.slice(-3).map((h, hi) => (
                                                                        <span className="tracked-material-price-history-entry" key={hi}>{h.price.toFixed(2)}$ <small>{h.date ? new Date(h.date).toLocaleDateString(language === "en" ? "en-CA" : "fr-CA") : ""}</small></span>
                                                                    ))}
                                                                    {deltaLabel ? <span className={`tracked-material-price-delta ${delta > 0 ? "is-up" : "is-down"}`}>{deltaLabel}</span> : null}
                                                                </div>
                                                            );
                                                        })()}
                                                    </>
                                                ) : (
                                                    <>
                                                        <strong className="tracked-material-inline-summary-title">{primaryRecommendation
                                                            ? (language === "en" ? "Suggestion available — link in one click" : "Suggestion disponible — lie en un clic")
                                                            : (language === "en" ? "No merchant product linked yet" : "Aucun produit marchand lié")}</strong>
                                                        <span className="tracked-material-inline-summary-empty">{primaryRecommendation
                                                            ? (language === "en" ? "Use the recommended product or paste your own URL." : "Utilise le produit recommandé ou colle ta propre URL.")
                                                            : (language === "en" ? "Add a product link to anchor a real-world price." : "Ajoute un lien produit pour ancrer un prix réel.")}</span>
                                                    </>
                                                )}
                                            </div>
                                            <button className={trackedEntry ? "secondary-action-button tracked-material-inline-trigger" : "secondary-action-button tracked-material-inline-trigger is-empty"} onClick={() => handleExpandMaterialCard(item.categoryName)} type="button">
                                                {trackedEntry
                                                    ? (isMaterialCardExpanded
                                                        ? (language === "en" ? "Close" : "Fermer")
                                                        : materialCardNeedsAttention
                                                            ? (language === "en" ? "Complete" : "Compléter")
                                                            : (language === "en" ? "Adjust" : "Ajuster"))
                                                    : (isMaterialCardExpanded
                                                        ? (language === "en" ? "Close" : "Fermer")
                                                        : primaryRecommendation
                                                            ? (language === "en" ? "Link product" : "Lier un produit")
                                                            : (language === "en" ? "Add product" : "Ajouter"))}
                                            </button>
                                        </div>
                                        {isMaterialCardExpanded ? (
                                            <div className="tracked-material-inline-panel">
                                                <div className="tracked-material-inline-editor">
                                                    <label className="tracked-material-inline-label" htmlFor={`tracked-material-${materialCardKey}`}>
                                                        {language === "en" ? "Product link" : "Lien produit"}
                                                    </label>
                                                    <div className="tracked-material-inline-form">
                                                        <input
                                                            className={trackedDraftUrl.trim() && !isTrackedDraftUrlValid(trackedDraftUrl) ? "is-invalid" : ""}
                                                            id={`tracked-material-${materialCardKey}`}
                                                            onChange={(event) => handleTrackedDraftUrlChange(item.categoryName, event.target.value)}
                                                            onKeyDown={(event) => {
                                                                if (event.key === "Enter" && trackedDraftUrl.trim() && isTrackedDraftUrlValid(trackedDraftUrl) && trackedStatus !== "analyzing") {
                                                                    handleTrackMaterialBoardProduct(item.categoryName);
                                                                }
                                                            }}
                                                            placeholder={language === "en" ? "Paste product URL (e.g. homedepot.ca, rona.ca)" : "Colle l\u2019URL du produit (ex. homedepot.ca, rona.ca)"}
                                                            type="url"
                                                            value={trackedDraftUrl}
                                                        />
                                                        <button
                                                            className="secondary-action-button"
                                                            disabled={!trackedDraftUrl.trim() || !isTrackedDraftUrlValid(trackedDraftUrl) || trackedStatus === "analyzing"}
                                                            onClick={() => handleTrackMaterialBoardProduct(item.categoryName)}
                                                            type="button"
                                                        >
                                                            {trackedStatus === "analyzing"
                                                                ? (language === "en" ? "Linking\u2026" : "Liaison\u2026")
                                                                : (language === "en" ? "Link product" : "Lier le produit")}
                                                        </button>
                                                    </div>
                                                    {trackedDraftUrl.trim() && !isTrackedDraftUrlValid(trackedDraftUrl) ? (
                                                        <span className="tracked-material-inline-url-hint">{language === "en" ? "Enter a valid URL starting with https://" : "Entre une URL valide commençant par https://"}</span>
                                                    ) : null}
                                                </div>
                                        {trackedEntry ? (
                                            <div className={`tracked-material-inline-preview${!trackedImageUrl ? " needs-image" : ""}`}>
                                                <input
                                                    accept="image/*"
                                                    className="tracked-material-inline-file-input"
                                                    id={trackedUploadInputId}
                                                    onChange={(event) => {
                                                        const selectedFile = event.target.files?.[0] || null;
                                                        if (selectedFile) {
                                                            actions.onAttachTrackedMaterialProductImage(item.categoryName, selectedFile);
                                                        }
                                                        event.target.value = "";
                                                    }}
                                                    type="file"
                                                />
                                                {trackedImageUrl ? (
                                                    <img alt={trackedEntry.productTitle || item.categoryName} className="tracked-material-inline-media" loading="lazy" referrerPolicy="no-referrer" src={trackedImageUrl} />
                                                ) : (
                                                    <label className="tracked-material-inline-media tracked-material-inline-media-placeholder tracked-material-inline-upload tracked-material-inline-upload-prominent" htmlFor={trackedUploadInputId}>
                                                        <span className="tracked-material-inline-upload-icon" aria-hidden="true">📷</span>
                                                        <span className="tracked-material-inline-upload-copy">{language === "en" ? "Add product photo" : "Ajouter la photo du produit"}</span>
                                                        <span className="tracked-material-inline-upload-hint">{language === "en" ? "Screenshot or saved image" : "Capture d\u2019écran ou image enregistrée"}</span>
                                                    </label>
                                                )}
                                                <div className="tracked-material-inline-copy">
                                                    <div className="tracked-material-card-topline">
                                                        <span className={`tracked-material-status-pill status-${trackedStatus || "pending"}`}>{buildTrackedProductStatusLabel(trackedEntry, language)}</span>
                                                        {trackedPriceLabel ? <span className="tracked-material-inline-price">{trackedPriceLabel}</span> : null}
                                                    </div>
                                                    <strong className="tracked-material-inline-title">{trackedEntry.productTitle || tx(item.categoryName)}</strong>
                                                    <a className="tracked-material-inline-link" href={trackedEntry.sourceUrl || trackedEntry.url} rel="noreferrer" target="_blank">{shortenTrackedUrl(trackedEntry.sourceUrl || trackedEntry.url)}</a>
                                                    {trackedCompactNote ? <span className="tracked-material-inline-note">{trackedCompactNote}</span> : null}
                                                    {(() => {
                                                        if (!materialCardBudgetRange || !hasTrackedMaterialPricingSignal(trackedEntry)) return null;
                                                        const trackedPrice = Number(trackedEntry.exactPrice || trackedEntry.packagePrice || 0);
                                                        if (!trackedPrice) return null;
                                                        const budgetHigh = Number(materialCardBudgetRange.high || 0);
                                                        const budgetLow = Number(materialCardBudgetRange.low || 0);
                                                        if (!budgetHigh) return null;
                                                        if (trackedPrice > budgetHigh * 1.3) {
                                                            return <span className="tracked-material-inline-note tone-above">{language === "en" ? `Above budget (+${Math.round(((trackedPrice - budgetHigh) / budgetHigh) * 100)}%)` : `Au-dessus du budget (+${Math.round(((trackedPrice - budgetHigh) / budgetHigh) * 100)} %)`}</span>;
                                                        }
                                                        if (trackedPrice < budgetLow * 0.6 && budgetLow > 0) {
                                                            return <span className="tracked-material-inline-note tone-below">{language === "en" ? `Well below budget` : `Bien sous le budget`}</span>;
                                                        }
                                                        return null;
                                                    })()}
                                                    <div className="tracked-material-inline-actions">
                                                        <button
                                                            className="secondary-action-button"
                                                            disabled={!String(trackedEntry.sourceUrl || trackedEntry.url || "").trim() || trackedStatus === "analyzing"}
                                                            onClick={() => actions.onAnalyzeTrackedMaterialProduct(item.categoryName)}
                                                            type="button"
                                                        >
                                                            {trackedStatus === "analyzing"
                                                                ? (language === "en" ? "Analyzing..." : "Analyse...")
                                                                : trackedStatus === "analyzed"
                                                                    ? (language === "en" ? "Re-analyze" : "Réanalyser")
                                                                    : (language === "en" ? "Analyze" : "Analyser")}
                                                        </button>
                                                        <label className="secondary-action-button tracked-material-upload-button" htmlFor={trackedUploadInputId}>
                                                            {buildTrackedMaterialImageActionLabel(Boolean(trackedImageUrl), language)}
                                                        </label>
                                                        {isTrackedMaterialCustomEligible(trackedEntry.categoryName) ? (
                                                            <label className="tracked-material-custom-toggle">
                                                                <input
                                                                    checked={Boolean(trackedEntry.isCustom)}
                                                                    onChange={(event) => actions.onToggleTrackedMaterialProductCustom(trackedEntry.id, event.target.checked)}
                                                                    type="checkbox"
                                                                />
                                                                <span>{language === "en" ? "Custom / made-to-measure" : "Sur mesure"}</span>
                                                            </label>
                                                        ) : null}
                                                        <button className="secondary-action-button" onClick={() => {
                                                            /* Banish the category as well so the AI primary
                                                               recommendation does not pop the old suggestion
                                                               back onto the now-empty card slot. */
                                                            if (trackedEntry?.id && typeof actions.onRemoveTrackedMaterialProduct === "function") {
                                                                actions.onRemoveTrackedMaterialProduct(trackedEntry.id);
                                                            }
                                                            if (typeof actions.onHideMaterialBoardItem === "function") {
                                                                actions.onHideMaterialBoardItem(materialCardKey);
                                                            }
                                                        }} type="button">
                                                            {language === "en" ? "Remove" : "Retirer"}
                                                        </button>
                                                    </div>
                                                </div>
                                            </div>
                                        ) : null}
                                            </div>
                                        ) : null}
                                        {shouldShowCountertopSpecialistDisclosure ? (
                                            <details className="tracked-countertop-specialist-note tracked-countertop-specialist-disclosure">
                                                <summary className="tracked-countertop-specialist-toggle">
                                                    {language === "en" ? "Specialist quote required" : "Soumission spécialisée requise"}
                                                </summary>
                                                <div className="tracked-countertop-specialist-content">
                                                    <p>{countertopSpecialistDisclaimer || (language === "en" ? "Indicative pricing only." : "Prix indicatif seulement.")}</p>
                                                    <p>{model.activeCountertopMeasurementPreview.detailLine}</p>
                                                    {trackedEntry?.derivedPricePerSqFt || trackedEntry?.price ? (
                                                        <p>{language === "en"
                                                            ? `Online sample matched to the estimate: ${trackedPriceLabel || "price signal detected"}.`
                                                            : `Échantillon en ligne raccordé à l'estimation : ${trackedPriceLabel || "signal de prix détecté"}.`}</p>
                                                    ) : null}
                                                </div>
                                            </details>
                                        ) : null}
                                        {isKitchenCountertopCard ? (
                                            <details className="material-card-confirmation">
                                                <summary className="secondary-action-button material-card-confirmation-toggle">
                                                    {model.activeCountertopMaterialConfirmation
                                                        ? (language === "en" ? "Adjust countertop material" : "Ajuster le matériau du comptoir")
                                                        : (language === "en" ? "Choose countertop material" : "Choisir le matériau du comptoir")}
                                                </summary>
                                                <div className="field material-card-confirmation-field">
                                                    <label htmlFor="studio-countertop-material-confirmation">
                                                        {language === "en" ? "Material used for pricing and comparables" : "Matériau utilisé pour le chiffrage et les comparables"}
                                                    </label>
                                                    <select
                                                        id="studio-countertop-material-confirmation"
                                                        onChange={(event) => actions.onCountertopMaterialConfirmationChange(event.target.value)}
                                                        value={model.activeCountertopMaterialConfirmation || ""}
                                                    >
                                                        <option value="">{language === "en" ? "Keep automatic detection" : "Garder la détection automatique"}</option>
                                                        {model.countertopMaterialConfirmationOptions.map((option) => (
                                                            <option key={option} value={option}>{tx(option)}</option>
                                                        ))}
                                                    </select>
                                                    <p className="input-help material-card-confirmation-help">
                                                        {language === "en"
                                                            ? "This keeps the analyzed color and description visible, while updating pricing and supplier matches."
                                                            : "Ce choix garde la couleur et la description analysées visibles, tout en ajustant le chiffrage et les fournisseurs comparables."}
                                                    </p>
                                                </div>
                                            </details>
                                        ) : null}
                                    </div>
                                    </div>
                                );
                            })}
                            <div className="material-card material-card-premium material-card-add material-board-stage-reveal" style={{ "--board-reveal-delay": `${200 + (filteredMaterialBoardItems.length * 42)}ms` }}>
                                {isExtraMerchantDockExpanded ? (
                                    <div className="material-card-add-form">
                                        <span className="material-card-hero-icon" aria-hidden="true">➕</span>
                                        <div className="merchant-reference-freeform-field">
                                            <input
                                                list="merchant-reference-category-suggestions"
                                                onChange={(event) => handleExtraTrackedProductDraftChange("categoryName", event.target.value)}
                                                placeholder={language === "en" ? "Category (e.g. Mirror)" : "Catégorie (ex. Miroir)"}
                                                type="text"
                                                value={extraTrackedProductDraft.categoryName}
                                            />
                                        </div>
                                        <div className="merchant-reference-freeform-field">
                                            <input
                                                onChange={(event) => handleExtraTrackedProductDraftChange("productTitle", event.target.value)}
                                                placeholder={language === "en" ? "Description / model (optional)" : "Description / modèle (optionnel)"}
                                                type="text"
                                                value={extraTrackedProductDraft.productTitle}
                                            />
                                        </div>
                                        <div className="merchant-reference-freeform-field">
                                            <input
                                                onChange={(event) => handleExtraTrackedProductDraftChange("price", event.target.value)}
                                                placeholder={language === "en" ? "Price ($, optional)" : "Prix ($, optionnel)"}
                                                type="text"
                                                inputMode="decimal"
                                                value={extraTrackedProductDraft.price}
                                            />
                                        </div>
                                        <div className="merchant-reference-freeform-field">
                                            <input
                                                onChange={(event) => handleExtraTrackedProductDraftChange("url", event.target.value)}
                                                placeholder={language === "en" ? "Merchant URL (optional)" : "URL du marchand (optionnel)"}
                                                type="url"
                                                value={extraTrackedProductDraft.url}
                                            />
                                        </div>
                                        <div className="merchant-reference-freeform-field" style={{ display: "flex", alignItems: "center", gap: 8 }}>
                                            <label className="secondary-action-button" style={{ cursor: "pointer", margin: 0 }}>
                                                {language === "en" ? "📷 Photo" : "📷 Photo"}
                                                <input
                                                    accept="image/*"
                                                    onChange={handleExtraTrackedProductImageFile}
                                                    style={{ display: "none" }}
                                                    type="file"
                                                />
                                            </label>
                                            {extraTrackedProductDraft.sourceImage ? (
                                                <img
                                                    alt=""
                                                    src={extraTrackedProductDraft.sourceImage}
                                                    style={{ height: 36, width: 36, objectFit: "cover", borderRadius: 6, border: "1px solid rgba(148,163,184,0.25)" }}
                                                />
                                            ) : (
                                                <small style={{ color: "rgba(148,163,184,0.7)" }}>
                                                    {language === "en" ? "Optional" : "Optionnel"}
                                                </small>
                                            )}
                                        </div>
                                        <button
                                            className="secondary-action-button"
                                            disabled={
                                                !String(extraTrackedProductDraft.categoryName || "").trim()
                                                || (
                                                    !String(extraTrackedProductDraft.url || "").trim()
                                                    && !String(extraTrackedProductDraft.productTitle || "").trim()
                                                    && !String(extraTrackedProductDraft.price || "").trim()
                                                    && !String(extraTrackedProductDraft.sourceImage || "").trim()
                                                )
                                            }
                                            onClick={handleTrackExtraMerchantReference}
                                            type="button"
                                        >{language === "en" ? "Add" : "Ajouter"}</button>
                                        <button
                                            className="secondary-action-button"
                                            onClick={() => setIsExtraMerchantDockExpanded(false)}
                                            type="button"
                                        >{language === "en" ? "Cancel" : "Annuler"}</button>
                                    </div>
                                ) : (
                                    <button className="material-card-add-trigger" onClick={() => setIsExtraMerchantDockExpanded(true)} type="button">
                                        <span className="material-card-hero-icon" aria-hidden="true">➕</span>
                                        <span>{language === "en" ? "Add a finish" : "Ajouter une finition"}</span>
                                    </button>
                                )}
                            </div>
                        </div>
                        {hiddenMaterialBoardItems.length > 0 ? (
                            <details className="material-board-hidden-section">
                                <summary className="material-board-hidden-toggle">
                                    {language === "en"
                                        ? `${hiddenMaterialBoardItems.length} removed item${hiddenMaterialBoardItems.length > 1 ? "s" : ""}`
                                        : `${hiddenMaterialBoardItems.length} élément${hiddenMaterialBoardItems.length > 1 ? "s" : ""} retiré${hiddenMaterialBoardItems.length > 1 ? "s" : ""}`}
                                </summary>
                                <div className="material-board-hidden-list">
                                    {hiddenMaterialBoardItems.map((item) => {
                                        const hiddenKey = normalizeTrackedBoardCategoryName(item.categoryName);
                                        return (
                                            <div className="material-board-hidden-item" key={hiddenKey}>
                                                <span className="material-board-hidden-item-label">{tx(item.categoryName)}</span>
                                                <span className="material-board-hidden-item-value">{tx(item.value)}</span>
                                                <button className="secondary-action-button material-board-hidden-restore" onClick={() => actions.onRestoreMaterialBoardItem(hiddenKey)} type="button">
                                                    {language === "en" ? "Restore" : "Restaurer"}
                                                </button>
                                            </div>
                                        );
                                    })}
                                    {hiddenMaterialBoardItems.length > 1 ? (
                                        <button className="secondary-action-button material-board-hidden-restore-all" onClick={() => actions.onRestoreAllMaterialBoardItems()} type="button">
                                            {language === "en" ? "Restore all" : "Tout restaurer"}
                                        </button>
                                    ) : null}
                                </div>
                            </details>
                        ) : null}
                        </StudioDisclosure>
                    ) : model.isMaterialBoardLoading ? (
                        <div className="studio-loading-grid" aria-hidden="true">
                            {[0, 1, 2].map((item) => (
                                <div className="studio-loading-card" key={`material-loading-${item}`}>
                                    <span className="studio-loading-line studio-loading-line-short" />
                                    <span className="studio-loading-line" />
                                    <span className="studio-loading-line studio-loading-line-soft" />
                                </div>
                            ))}
                        </div>
                    ) : (
                        <div className="empty-state-card empty-state-card-inline">
                            <h4>{tx("La planche matériaux apparaîtra ici.")}</h4>
                            <p>{model.hasGeneratedImageEstimate
                                ? tx("Elle se remplit automatiquement dès qu'une image active peut être analysée.")
                                : tx("Elle se remplit à partir du visuel actif ou, à défaut, des choix et mesures déjà définis dans le projet.")}</p>
                        </div>
                    )}
                        </>
                    ) : null}
                    {isPreparationMarketView ? (
                    <section className="merchant-reference-dock material-board-stage-reveal" id="studio-market-references" style={{ "--board-reveal-delay": "340ms" }}>
                        <div className="merchant-reference-dock-bar">
                            <div className="merchant-reference-dock-header">
                                <div>
                                    <div className="merchant-reference-eyebrow-row">
                                        <span className="material-board-hero-eyebrow">{language === "en" ? "Merchant references" : "Repères marchands"}</span>
                                        <span className="merchant-reference-locator-pill">
                                            {hasComparableProductContent
                                                ? (language === "en" ? `${preparationComparableProductCount} matched finish groups` : `${preparationComparableProductCount} groupes finitions appariés`)
                                                : (language === "en" ? "Waiting for stronger board cues" : "En attente de signaux planche plus nets")}
                                        </span>
                                    </div>
                                    <h5>{language === "en" ? "Recommended merchant products for detected board items" : "Produits marchands recommandés pour les objets détectés"}</h5>
                                    <p>{language === "en"
                                        ? "These references are generated from the active finishes, room type, and price signals. The visual shortlist surfaces first, then the detailed supplier grid stays available for alternates and validation."
                                        : "Ces références sont générées depuis les finis actifs, le type de pièce et les signaux de prix. La shortlist visuelle remonte d'abord, puis la grille fournisseurs détaillée reste disponible pour les variantes et la validation."}</p>
                                </div>
                            </div>
                            {preparationComparablePreviewTitles.length > 0 && merchantRecommendationShowcaseItems.length === 0 ? (
                                <div className="merchant-reference-compact-list">
                                    {preparationComparablePreviewTitles.map((label) => (
                                        <span className="merchant-reference-summary-pill" key={`market-preview-${label}`}>{label}</span>
                                    ))}
                                </div>
                            ) : null}
                        </div>
                        {hasComparableProductContent ? (
                            <div className="merchant-reference-market-shell">
                                {merchantRecommendationShowcaseItems.length > 0 ? (
                                    <div className="merchant-reference-showcase-grid" aria-label={language === "en" ? "Merchant shortlist" : "Shortlist marchande"}>
                                        {merchantRecommendationShowcaseItems.map((recommendation) => (
                                            <MerchantRecommendationShowcaseCard
                                                actions={actions}
                                                apiBaseUrl={model.activeApiBaseUrl}
                                                helpers={helpers}
                                                key={`${recommendation.categoryName || "market"}-${recommendation.href}`}
                                                language={language}
                                                recommendation={recommendation}
                                            />
                                        ))}
                                    </div>
                                ) : null}
                                <div className="merchant-reference-market-metrics" aria-label={language === "en" ? "Merchant cue summary" : "Résumé repères marchands"}>
                                    <article className="merchant-reference-market-metric">
                                        <span>{language === "en" ? "Matched categories" : "Catégories appariées"}</span>
                                        <strong>{preparationComparableProductCount}</strong>
                                        <p>{language === "en" ? "Board objects with generated supplier context" : "Objets de la planche avec contexte fournisseur généré"}</p>
                                    </article>
                                    <article className="merchant-reference-market-metric">
                                        <span>{language === "en" ? "Supplier cues" : "Repères fournisseurs"}</span>
                                        <strong>{preparationComparableReferenceCount}</strong>
                                        <p>{language === "en" ? "Sample products and direct merchant links ready to review" : "Échantillons produits et liens marchands directs prêts à revoir"}</p>
                                    </article>
                                    <article className="merchant-reference-market-metric">
                                        <span>{language === "en" ? "Manual extras" : "Ajouts manuels"}</span>
                                        <strong>{extraTrackedProducts.length}</strong>
                                        <p>{language === "en" ? "Off-board or one-off references kept outside the main board" : "Références hors planche ou ponctuelles gardées hors du noyau principal"}</p>
                                    </article>
                                </div>
                                {preparationMerchantGapItems.length > 0 || preparationUnpricedBoardItems.length > 0 ? (
                                    <div className="merchant-reference-gap-grid">
                                        {preparationMerchantGapItems.length > 0 ? (
                                            <article className="merchant-reference-gap-card">
                                                <span>{language === "en" ? "Still missing merchant proof" : "Preuve marchande encore absente"}</span>
                                                <strong>{preparationMerchantGapItems.length}</strong>
                                                <div className="merchant-reference-gap-pill-row">
                                                    {preparationMerchantGapItems.slice(0, 4).map((categoryName) => (
                                                        <span className="merchant-reference-gap-pill" key={`merchant-gap-${categoryName}`}>{categoryName}</span>
                                                    ))}
                                                </div>
                                            </article>
                                        ) : null}
                                        {preparationUnpricedBoardItems.length > 0 ? (
                                            <article className="merchant-reference-gap-card">
                                                <span>{language === "en" ? "Still outside priced scope" : "Encore hors scope chiffré"}</span>
                                                <strong>{preparationUnpricedBoardItems.length}</strong>
                                                <div className="merchant-reference-gap-pill-row">
                                                    {preparationUnpricedBoardItems.slice(0, 4).map((categoryName) => (
                                                        <span className="merchant-reference-gap-pill" key={`pricing-gap-${categoryName}`}>{categoryName}</span>
                                                    ))}
                                                </div>
                                            </article>
                                        ) : null}
                                    </div>
                                ) : null}
                                <StudioDisclosure
                                    caption={language === "en"
                                        ? "Open the full supplier grid only when you want to inspect or link a reference."
                                        : "Ouvre la grille fournisseurs complète seulement quand tu veux inspecter ou lier une référence."}
                                    className="merchant-reference-grid-disclosure"
                                    defaultOpen={false}
                                    title={language === "en" ? "Supplier grid" : "Grille fournisseurs"}
                                    tone="secondary"
                                >
                                    <ComparableMarketGrid
                                        actions={actions}
                                        apiBaseUrl={model.activeApiBaseUrl}
                                        gridClassName="material-board-grid merchant-reference-market-grid"
                                        helpers={helpers}
                                        language={language}
                                        products={comparableProducts}
                                        roomKind={model.targetRoomKind}
                                    />
                                </StudioDisclosure>
                            </div>
                        ) : (
                            <p className="merchant-reference-empty-copy">{language === "en" ? "Merchant recommendations will appear here as soon as the board has enough material context or confirmed finish cues." : "Les recommandations marchandes apparaîtront ici dès que la planche aura assez de contexte matière ou de repères finis confirmés."}</p>
                        )}
                        <div className="merchant-reference-manual-shell">
                            <div className="merchant-reference-manual-header">
                                <div className="merchant-reference-manual-copy">
                                    <p className="merchant-reference-manual-label">{language === "en" ? "Manual extras" : "Ajouts manuels"}</p>
                                    <p>{language === "en"
                                        ? "Use this lane for off-board objects, client alternates, or one-off merchant references that should not crowd the main finish cards."
                                        : "Utilise cette voie pour les objets hors planche, les variantes client ou les références marchandes ponctuelles qui ne doivent pas encombrer les cartes finitions."}</p>
                                </div>
                                <button className="secondary-action-button merchant-reference-toggle" onClick={() => setIsExtraMerchantDockExpanded((current) => !current)} type="button">
                                    {isExtraMerchantDockExpanded
                                        ? (language === "en" ? "Hide manual extras" : "Réduire les ajouts manuels")
                                        : extraTrackedProducts.length > 0
                                            ? (language === "en" ? `Manage ${extraTrackedProducts.length} extras` : `Gérer ${extraTrackedProducts.length} ajouts`)
                                            : (language === "en" ? "Add a manual product" : "Ajouter un produit manuel")}
                                </button>
                            </div>
                            {extraTrackedProducts.length > 0 ? (
                                <div className="merchant-reference-compact-list">
                                    {extraTrackedProducts.slice(0, 4).map((entry) => (
                                        <span className="merchant-reference-summary-pill" key={`extra-summary-${entry.id}`}>{entry.categoryName}</span>
                                    ))}
                                </div>
                            ) : null}
                            {isExtraMerchantDockExpanded ? (
                                <>
                                <div className="merchant-reference-suggestion-row">
                                    {availableExtraTrackedCategorySuggestions.map((categoryName) => (
                                        <button
                                            className={`merchant-reference-suggestion-button${normalizeTrackedBoardCategoryName(extraTrackedProductDraft.categoryName) === normalizeTrackedBoardCategoryName(categoryName) ? " is-selected" : ""}`}
                                            key={categoryName}
                                            onClick={() => handleExtraTrackedCategorySuggestion(categoryName)}
                                            type="button"
                                        >
                                            <span>+</span>
                                            {categoryName}
                                        </button>
                                    ))}
                                </div>
                                <div className="merchant-reference-add-panel">
                                    <div className="merchant-reference-freeform-field">
                                        <label htmlFor="merchant-reference-freeform-category">{language === "en" ? "Object or category" : "Objet ou catégorie"}</label>
                                        <input
                                            id="merchant-reference-freeform-category"
                                            list="merchant-reference-category-suggestions"
                                            onChange={(event) => handleExtraTrackedProductDraftChange("categoryName", event.target.value)}
                                            placeholder={language === "en" ? "Example: mirror cabinet, linen tower, storage bench" : "Exemple : pharmacie miroir, colonne lingerie, banc rangement"}
                                            type="text"
                                            value={extraTrackedProductDraft.categoryName}
                                        />
                                    </div>
                                    <datalist id="merchant-reference-category-suggestions">
                                        {extraTrackedCategorySuggestions.map((categoryName) => (
                                            <option key={categoryName} value={categoryName} />
                                        ))}
                                    </datalist>
                                    <div className="merchant-reference-freeform-field">
                                        <label htmlFor="merchant-reference-freeform-url">URL</label>
                                        <input
                                            id="merchant-reference-freeform-url"
                                            onChange={(event) => handleExtraTrackedProductDraftChange("url", event.target.value)}
                                            placeholder={language === "en" ? "Paste the merchant URL" : "Colle l'URL du produit"}
                                            type="url"
                                            value={extraTrackedProductDraft.url}
                                        />
                                    </div>
                                    <button
                                        className="secondary-action-button merchant-reference-add-button"
                                        disabled={!String(extraTrackedProductDraft.categoryName || "").trim() || !String(extraTrackedProductDraft.url || "").trim()}
                                        onClick={handleTrackExtraMerchantReference}
                                        type="button"
                                    >
                                        {language === "en" ? "Add reference" : "Ajouter le repère"}
                                    </button>
                                </div>
                                <p className="merchant-reference-freeform-note">{language === "en" ? "You can type your own object name here. It does not need to match the suggested options." : "Tu peux écrire toi-même l'objet à ajouter ici. Il n'a pas besoin de correspondre aux suggestions."}</p>
                                {extraTrackedProducts.length > 0 ? (
                                    <div className="tracked-material-grid merchant-reference-extra-grid">
                                        {extraTrackedProducts.map((entry, entryIndex) => {
                                            const trackedImageUrl = buildTrackedProductPreviewImageUrl(entry, model.activeApiBaseUrl);
                                            const trackedStatus = String(entry?.status || "pending").trim().toLowerCase();
                                            const trackedPriceLabel = buildTrackedMaterialPriceLabel(entry, helpers, language);
                                            const trackedCompactNote = buildTrackedProductCompactNote(entry, language);
                                                    const trackedUploadInputId = `tracked-extra-upload-${entry.id}`;

                                            return (
                                                <article className="tracked-material-card material-board-stage-reveal" key={entry.id} style={{ "--board-reveal-delay": `${380 + (entryIndex * 45)}ms` }}>
                                                    <div className="tracked-material-card-image-shell">
                                                        <input
                                                            accept="image/*"
                                                            className="tracked-material-inline-file-input"
                                                            id={trackedUploadInputId}
                                                            onChange={(event) => {
                                                                const selectedFile = event.target.files?.[0] || null;
                                                                if (selectedFile) {
                                                                    actions.onAttachTrackedMaterialProductImage(entry.categoryName, selectedFile);
                                                                }
                                                                event.target.value = "";
                                                            }}
                                                            type="file"
                                                        />
                                                        {trackedImageUrl ? (
                                                            <img alt={entry.productTitle || entry.categoryName} className="tracked-material-card-image" loading="lazy" referrerPolicy="no-referrer" src={trackedImageUrl} />
                                                        ) : (
                                                            <label className="tracked-material-inline-media tracked-material-inline-media-placeholder tracked-material-inline-upload tracked-material-card-image" htmlFor={trackedUploadInputId}>
                                                                <span>{language === "en" ? "Photo pending" : "Photo en attente"}</span>
                                                                <span className="tracked-material-inline-upload-copy">{language === "en" ? "Add a screenshot" : "Ajouter une capture"}</span>
                                                            </label>
                                                        )}
                                                        {trackedPriceLabel ? <span className="tracked-material-price-badge">{trackedPriceLabel}</span> : null}
                                                    </div>
                                                    <div className="tracked-material-card-copy">
                                                        <div className="tracked-material-card-topline">
                                                            <span className="material-board-spotlight-category">{tx(entry.categoryName || (language === "en" ? "Extra reference" : "Repère libre"))}</span>
                                                            <span className={`tracked-material-status-pill status-${trackedStatus || "pending"}`}>{buildTrackedProductStatusLabel(entry, language)}</span>
                                                        </div>
                                                        <strong className="tracked-material-inline-title">{entry.productTitle || tx(entry.categoryName || "Produit lié")}</strong>
                                                        <div className="material-card-header-badges">
                                                            <TrackedMerchantBadge apiBaseUrl={model.activeApiBaseUrl} entry={entry} />
                                                        </div>
                                                        <a className="tracked-material-inline-link tracked-material-link-button" href={entry.sourceUrl || entry.url} rel="noreferrer" target="_blank">{shortenTrackedUrl(entry.sourceUrl || entry.url)}</a>
                                                        {trackedCompactNote ? <span className="tracked-material-inline-note">{trackedCompactNote}</span> : null}
                                                        <div className="tracked-material-inline-actions">
                                                            <button
                                                                className="secondary-action-button"
                                                                disabled={!String(entry.sourceUrl || entry.url || "").trim() || trackedStatus === "analyzing"}
                                                                onClick={() => actions.onAnalyzeTrackedMaterialProduct(entry.categoryName)}
                                                                type="button"
                                                            >
                                                                {trackedStatus === "analyzing"
                                                                    ? (language === "en" ? "Analyzing..." : "Analyse...")
                                                                    : trackedStatus === "analyzed"
                                                                        ? (language === "en" ? "Re-analyze" : "Réanalyser")
                                                                        : (language === "en" ? "Analyze" : "Analyser")}
                                                            </button>
                                                            <label className="secondary-action-button tracked-material-upload-button" htmlFor={trackedUploadInputId}>
                                                                {buildTrackedMaterialImageActionLabel(Boolean(trackedImageUrl), language)}
                                                            </label>
                                                            {isTrackedMaterialCustomEligible(entry.categoryName) ? (
                                                                <label className="tracked-material-custom-toggle">
                                                                    <input
                                                                        checked={Boolean(entry.isCustom)}
                                                                        onChange={(event) => actions.onToggleTrackedMaterialProductCustom(entry.id, event.target.checked)}
                                                                        type="checkbox"
                                                                    />
                                                                    <span>{language === "en" ? "Custom / made-to-measure" : "Sur mesure"}</span>
                                                                </label>
                                                            ) : null}
                                                            <button className="secondary-action-button" onClick={() => {
                                                                /* Ban the category too, so the AI suggestion
                                                                   doesn't repopulate the slot. */
                                                                actions.onRemoveTrackedMaterialProduct(entry.id);
                                                                if (typeof actions.onHideMaterialBoardItem === "function") {
                                                                    actions.onHideMaterialBoardItem(normalizeTrackedBoardCategoryName(entry.categoryName || ""));
                                                                }
                                                            }} type="button">
                                                                {language === "en" ? "Remove" : "Retirer"}
                                                            </button>
                                                        </div>
                                                    </div>
                                                </article>
                                            );
                                        })}
                                    </div>
                                ) : (
                                    <p className="merchant-reference-empty-copy">{language === "en" ? "No extra merchant references yet. Add one only if it helps the estimate." : "Aucun repère marchand hors planche pour l'instant. Ajoute-en un seulement s'il aide l'estimation."}</p>
                                )}
                                </>
                            ) : null}
                        </div>
                    </section>
                    ) : null}
                </article>
                ) : null}

                {isPreparationWorkspace ? (
                <article className={`studio-card preparation-traceability-shell preparation-board-side-card${!isPreparationGroundingView ? " studio-board-card-hidden" : ""}`} id="studio-preparation-traceability">
                    <div className="studio-card-header-inline">
                        <div>
                            <h3>{isContractorView ? (language === "en" ? "Material and pricing traceability" : "Traçabilité matériaux et prix") : (language === "en" ? "What helps tighten the estimate" : "Ce qui aide à resserrer l'estimé")}</h3>
                            <p className="input-help studio-card-subcopy">{isContractorView
                                ? (language === "en" ? "Keep the material choices, merchant cues, and pricing logic visible while refining the budget." : "Garde visibles les choix matériaux, les repères marchands et la logique de prix pendant l'affinage du budget.")
                                : (language === "en" ? "Show what can sharpen the budget and what can still stay turnkey if the client prefers simplicity." : "Montre ce qui peut affiner le budget et ce qui peut aussi rester clé en main si le client préfère la simplicité.")}</p>
                        </div>
                        <div className="preparation-traceability-pill-row">
                            <span className="shape-indicator-pill">{preparationDecisionConfidence?.label || (language === "en" ? "Confidence building" : "Confiance en construction")}</span>
                            <span className="shape-indicator-pill">{preparationSourceLabels.length} {language === "en" ? "source labels" : "sources"}</span>
                            <span className="shape-indicator-pill">{preparationPendingConfirmations.length} {language === "en" ? "to confirm" : "à confirmer"}</span>
                        </div>
                    </div>
                    <div className="preparation-reinforcement-grid">
                        {preparationReinforcementCards.map((item) => (
                            <article className="preparation-reinforcement-card" key={`${item.label}-${item.value}`}>
                                <span>{item.label}</span>
                                <strong>{item.value}</strong>
                                <p>{item.detail}</p>
                            </article>
                        ))}
                    </div>
                    {preparationCoverageAlerts.length > 0 ? (
                        <div className="preparation-reinforcement-alerts">
                            {preparationCoverageAlerts.map((item) => (
                                <p className="preparation-reinforcement-alert" key={item}>{item}</p>
                            ))}
                        </div>
                    ) : null}
                    <div className="studio-client-commitment-grid preparation-traceability-summary-grid">
                        {preparationTrustCards.map((item) => (
                            <article className="studio-client-commitment-card preparation-traceability-card" key={`${item.label}-${item.value}`}>
                                <span>{item.label}</span>
                                <strong>{item.value}</strong>
                                <p>{item.detail}</p>
                            </article>
                        ))}
                    </div>
                    <StudioDisclosure
                        caption={isContractorView
                            ? (language === "en" ? "Internal pricing logic, source stack, and remaining confirmations." : "Logique interne de prix, pile de sources et confirmations restantes.")
                            : (language === "en" ? "Details that can sharpen the budget if needed." : "Détails qui peuvent affiner le budget si nécessaire.")}
                        defaultOpen={false}
                        title={isContractorView ? (language === "en" ? "Internal pricing reasoning" : "Raisonnement interne de prix") : (language === "en" ? "Estimate tightening signals" : "Signaux d'affinage de l'estimé")}
                        tone={isContractorView ? "technical" : "secondary"}
                    >
                        <div className="preparation-traceability-grid">
                            {preparationReasoningSections.map((section) => (
                                <article className="preparation-traceability-section" key={section.title}>
                                    <p className="preparation-traceability-section-title">{section.title}</p>
                                    {section.items.length > 0 ? (
                                        <div className="preparation-traceability-list">
                                            {section.items.map((item) => (
                                                <p className="preparation-traceability-list-item" key={`${section.title}-${item}`}>{item}</p>
                                            ))}
                                        </div>
                                    ) : (
                                        <p className="input-help preparation-traceability-empty">{section.empty}</p>
                                    )}
                                </article>
                            ))}
                        </div>
                    </StudioDisclosure>
                </article>
                ) : null}

                {isPreparationWorkspace ? (
                <article className={`studio-card studio-card-wide quebec-intelligence-shell${!isPreparationQuebecView ? " studio-board-card-hidden" : ""}`} id="studio-quebec-intelligence">
                    <div className="studio-card-header-inline">
                        <div>
                            <h3>{language === "en" ? "Quebec renovation intelligence" : "Intelligence rénovation Québec"}</h3>
                            <p className="input-help studio-card-subcopy">{language === "en"
                                ? "Rebates, permits, hidden cost alerts, and contract protection — all matched to this room and region."
                                : "Subventions, permis, alertes de coûts cachés et protection contractuelle — ajustés à cette pièce et région."}</p>
                        </div>
                        <div className="quebec-intelligence-pill-row">
                            <span className="shape-indicator-pill">{quebecIntelligence.region}</span>
                            {quebecIntelligence.seasonalTip ? <span className={`shape-indicator-pill quebec-seasonal-pill-${quebecIntelligence.seasonalTip.urgency}`}>{quebecIntelligence.seasonalTip.season}</span> : null}
                            <span className="shape-indicator-pill">{language === "en" ? `${quebecIntelligence.rebateProgramCount} programs` : `${quebecIntelligence.rebateProgramCount} programmes`}</span>
                        </div>
                    </div>

                    {quebecIntelligence.seasonalTip ? (
                        <div className={`quebec-seasonal-banner quebec-seasonal-banner-${quebecIntelligence.seasonalTip.urgency}`}>
                            <strong>{quebecIntelligence.seasonalTip.season}</strong>
                            <p>{quebecIntelligence.seasonalTip.tip}</p>
                        </div>
                    ) : null}

                    <div className="quebec-section-block">
                        <div className="quebec-section-heading">
                            <h4>{language === "en" ? "Available rebates and subventions" : "Subventions et aides disponibles"}</h4>
                            <span className="quebec-max-rebate-pill">{language === "en" ? `Up to ${helpers.formatCurrency(quebecIntelligence.maxPotentialRebate)}` : `Jusqu'à ${helpers.formatCurrency(quebecIntelligence.maxPotentialRebate)}`}</span>
                        </div>
                        <div className="quebec-rebate-grid">
                            {quebecIntelligence.rebatePrograms.map((program) => (
                                <article className="quebec-rebate-card" key={program.id}>
                                    <div className="quebec-rebate-card-top">
                                        <strong className="quebec-rebate-program-name">{program.programName}</strong>
                                        <span className="quebec-rebate-range">{program.rebateRange.low}$ – {program.rebateRange.high}$</span>
                                    </div>
                                    <p className="quebec-rebate-provider">{program.provider}</p>
                                    <p className="quebec-rebate-summary">{program.summary}</p>
                                    <div className="quebec-rebate-action-block">
                                        <p className="quebec-rebate-action"><strong>→</strong> {program.action}</p>
                                        {program.warning ? <p className="quebec-rebate-warning">⚠ {program.warning}</p> : null}
                                    </div>
                                    <div className="quebec-rebate-meta">
                                        {program.requiresPreAudit ? <span className="shape-indicator-pill quebec-pill-audit">{language === "en" ? "Pre-audit required" : "Audit pré-travaux requis"}</span> : null}
                                        <span className="shape-indicator-pill">{program.applicationTiming === "before-work-starts" ? (language === "en" ? "Apply before work" : "Inscrire avant travaux") : (language === "en" ? "Apply after work" : "Après travaux")}</span>
                                    </div>
                                    {program.sourceUrl ? (
                                        <a className="quebec-rebate-source-link" href={program.sourceUrl} target="_blank" rel="noopener noreferrer">
                                            {language === "en" ? "See program details and application →" : "Voir les détails et faire la demande →"}
                                        </a>
                                    ) : null}
                                </article>
                            ))}
                        </div>
                    </div>

                    <div className="quebec-section-block">
                        <div className="quebec-section-heading">
                            <h4>{language === "en" ? "Hidden cost risk alerts" : "Alertes de coûts cachés"}</h4>
                            <span className="quebec-risk-range-pill">{language === "en" ? `${quebecIntelligence.totalHiddenCostRange.low}$ – ${quebecIntelligence.totalHiddenCostRange.high}$ potential` : `${quebecIntelligence.totalHiddenCostRange.low}$ – ${quebecIntelligence.totalHiddenCostRange.high}$ potentiel`}</span>
                        </div>
                        <div className="quebec-risk-grid">
                            {quebecIntelligence.hiddenCostAlerts.map((alert) => (
                                <div className={`quebec-risk-row quebec-risk-${alert.probability}`} key={alert.id}>
                                    <span className={`quebec-risk-probability quebec-risk-probability-${alert.probability}`}>{alert.probability === "high" ? "●●●" : alert.probability === "medium" ? "●●○" : "●○○"}</span>
                                    <span className="quebec-risk-label">{alert.label}</span>
                                    <strong className="quebec-risk-impact">{alert.impactLabel}</strong>
                                </div>
                            ))}
                        </div>
                    </div>

                    <StudioDisclosure
                        caption={language === "en"
                            ? "Essential verification steps before signing any renovation contract in Quebec."
                            : "Étapes de vérification essentielles avant de signer un contrat de rénovation au Québec."}
                        className="quebec-contract-disclosure"
                        defaultOpen={false}
                        title={language === "en" ? "Contract protection checklist" : "Liste de protection contractuelle"}
                        tone="secondary"
                    >
                        <div className="quebec-checklist-grid">
                            {quebecIntelligence.contractChecklist.map((item) => (
                                <label className={`quebec-checklist-item quebec-checklist-${item.priority}`} key={item.id}>
                                    <input type="checkbox" />
                                    <div className="quebec-checklist-content">
                                        <strong>{item.title}</strong>
                                        <p>{item.description}</p>
                                        {item.checkUrl ? (
                                            <a className="quebec-checklist-link" href={item.checkUrl} target="_blank" rel="noopener noreferrer">
                                                {language === "en" ? "Verify online →" : "Vérifier en ligne →"}
                                            </a>
                                        ) : null}
                                    </div>
                                    <span className={`shape-indicator-pill quebec-priority-pill-${item.priority}`}>{item.priority === "critical" ? (language === "en" ? "Critical" : "Critique") : (language === "en" ? "Important" : "Important")}</span>
                                </label>
                            ))}
                        </div>
                    </StudioDisclosure>

                    <StudioDisclosure
                        caption={language === "en"
                            ? "Enter a contractor's price beside the app's benchmark to see if the quote is fair."
                            : "Entre le prix d'un entrepreneur à côté du repère de l'app pour voir si la soumission est juste."}
                        className="quebec-quote-disclosure"
                        defaultOpen={false}
                        title={language === "en" ? "Quote comparison tool" : "Outil de comparaison de soumission"}
                        tone="secondary"
                    >
                        <QuoteComparisonTool
                            estimate={model.activeEstimate}
                            formatCurrency={helpers.formatCurrency}
                            language={language}
                        />
                    </StudioDisclosure>
                </article>
                ) : null}

                {isPreparationWorkspace && isContractorView ? (
                    <article className={`studio-card studio-card-wide preparation-measurement-shell${!isPreparationGroundingView ? " studio-board-card-hidden" : ""}`}>
                        <div className="studio-card-header-inline">
                            <div>
                                <h3>{language === "en" ? "Site dimensions and measurements" : "Dimensions et mesures chantier"}</h3>
                                <p className="input-help studio-card-subcopy">{language === "en" ? "Capture the room envelope first, then add detailed field measurements only when needed." : "Saisis d'abord l'enveloppe de la pièce, puis ajoute les mesures terrain détaillées seulement si nécessaire."}</p>
                            </div>
                            <div className="preparation-measurement-pill-row">
                                <span className="shape-indicator-pill">{measurementPillLabel}</span>
                                <span className="shape-indicator-pill">{hasDetailedMeasurements ? (language === "en" ? "Detailed measures added" : "Mesures détaillées ajoutées") : (language === "en" ? "Detailed measures optional" : "Mesures détaillées optionnelles")}</span>
                            </div>
                        </div>
                        {preparationMeasurementBaselineLines.length > 0 ? (
                            <div className="studio-validation-card">
                                <strong>{language === "en" ? "Draft baseline already inferred from the active plan" : "Base brouillon déjà déduite du plan actif"}</strong>
                                <ul className="studio-validation-list">
                                    {preparationMeasurementBaselineLines.map((line) => (
                                        <li key={line}>{line}</li>
                                    ))}
                                </ul>
                            </div>
                        ) : null}
                        <StudioDisclosure
                            caption={language === "en"
                                ? "Keep the detailed chantier controls collapsed until a room, cabinet, countertop, or tile override is actually needed."
                                : "Garde les contrôles chantier détaillés repliés tant qu'un ajustement pièce, armoires, comptoir ou tuiles n'est pas réellement nécessaire."}
                            className="preparation-measurement-disclosure"
                            defaultOpen={false}
                            title={language === "en" ? "Detailed measurement controls" : "Contrôles de mesures détaillés"}
                            tone="secondary"
                        >
                            <div className="estimate-adjustment-card countertop-measurement-card preparation-measurement-primary-card" id="studio-room-dimensions">
                            <div className="estimate-breakdown-header">
                                <p className="comparison-title">{language === "en" ? "Room dimensions" : "Dimensions de la pièce"}</p>
                                {helpers.hasManualRoomDimensions(model.activeRoomDimensionState)
                                    ? <p className="estimate-breakdown-total">{language === "en" ? "Manual envelope active" : "Enveloppe manuelle active"}</p>
                                    : (isPlannerAnchoredMeasurementSource
                                        ? <p className="estimate-breakdown-total">{language === "en" ? "Active plan envelope" : "Enveloppe du plan active"}</p>
                                        : null)}
                            </div>
                            <p className="input-help estimate-adjustment-note">
                                {model.activeEstimate?.metricSourceSummary || (language === "en"
                                    ? "Add the room envelope first to stabilize areas, linear footage, and base labor quantities."
                                    : "Ajoute d'abord l'enveloppe de la pièce pour stabiliser les surfaces, linéaires et quantités de base.")}
                            </p>
                            {(() => {
                                const dims = model.activeRoomDimensionState;
                                const planM = model.planDerivedMetrics;
                                if (!dims?.useManual || !planM || planM.areaSqFt <= 0) return null;
                                const manualW = parseFloat(dims.widthFeet) || 0;
                                const manualL = parseFloat(dims.lengthFeet) || 0;
                                const manualArea = manualW * manualL;
                                if (manualArea <= 0) return null;
                                const ratio = manualArea / planM.areaSqFt;
                                if (ratio > 0.75 && ratio < 1.35) return null;
                                const planLabel = `${planM.widthFeet.toFixed(1)} × ${planM.depthFeet.toFixed(1)} pi (${planM.areaSqFt} pi²)`;
                                const manualLabel = `${manualW.toFixed(1)} × ${manualL.toFixed(1)} pi (${Math.round(manualArea)} pi²)`;
                                return (
                                    <div className="measurement-conflict-alert">
                                        <span className="measurement-conflict-icon">⚠</span>
                                        <div className="measurement-conflict-copy">
                                            <strong>{language === "en" ? "Dimension mismatch" : "Écart de dimensions"}</strong>
                                            <span>{language === "en"
                                                ? `Plan: ${planLabel} vs Manual: ${manualLabel} — ${ratio > 1 ? "manual is larger" : "manual is smaller"} (${Math.round(Math.abs(ratio - 1) * 100)}%).`
                                                : `Plan : ${planLabel} vs Manuel : ${manualLabel} — ${ratio > 1 ? "le manuel est plus grand" : "le manuel est plus petit"} (${Math.round(Math.abs(ratio - 1) * 100)}%).`}</span>
                                            <button className="secondary-action-button measurement-conflict-nav" onClick={actions.onOpenPlannerPanel} type="button">
                                                {language === "en" ? "Open planner" : "Ouvrir le plan"}
                                            </button>
                                        </div>
                                    </div>
                                );
                            })()}
                            <label className="countertop-measurement-toggle">
                                <input
                                    checked={model.activeRoomDimensionState.useManual}
                                    onChange={(event) => actions.onRoomDimensionToggle(event.target.checked)}
                                    type="checkbox"
                                />
                                <span>{language === "en" ? "Use manual room dimensions" : "Utiliser des dimensions manuelles"}</span>
                            </label>
                            <div className="generation-actions compact-actions">
                                <button className="secondary-action-button" onClick={actions.onResetRoomDimensions} type="button">
                                    {language === "en" ? "Reset" : "Réinitialiser"}
                                </button>
                            </div>
                            {model.activeRoomDimensionState.useManual ? (
                                <div className="countertop-measurement-grid">
                                    <div className="field field-full">
                                        <label htmlFor="room-dimensions-quick">{language === "en" ? "Quick entry" : "Saisie rapide"}</label>
                                        <input
                                            id="room-dimensions-quick"
                                            onChange={(event) => actions.onRoomDimensionQuickEntryChange(event.target.value)}
                                            placeholder={language === "en" ? "Example: 5 x 8 x 8 ft" : "Exemple : 5 x 8 x 8 pi"}
                                            type="text"
                                            value={model.activeRoomDimensionState.quickEntry}
                                        />
                                    </div>
                                    <div className="options-grid countertop-measurement-subgrid">
                                        <div className="field">
                                            <label htmlFor="room-width">{language === "en" ? "Width (ft)" : "Largeur (pi)"}</label>
                                            <input
                                                id="room-width"
                                                min="0"
                                                onChange={(event) => actions.onRoomDimensionFieldChange("widthFeet", event.target.value)}
                                                step="0.1"
                                                type="number"
                                                value={model.activeRoomDimensionState.widthFeet}
                                            />
                                        </div>
                                        <div className="field">
                                            <label htmlFor="room-length">{language === "en" ? "Length (ft)" : "Longueur (pi)"}</label>
                                            <input
                                                id="room-length"
                                                min="0"
                                                onChange={(event) => actions.onRoomDimensionFieldChange("lengthFeet", event.target.value)}
                                                step="0.1"
                                                type="number"
                                                value={model.activeRoomDimensionState.lengthFeet}
                                            />
                                        </div>
                                        <div className="field">
                                            <label htmlFor="room-height">{language === "en" ? "Height (ft)" : "Hauteur (pi)"}</label>
                                            <input
                                                id="room-height"
                                                min="0"
                                                onChange={(event) => actions.onRoomDimensionFieldChange("heightFeet", event.target.value)}
                                                step="0.1"
                                                type="number"
                                                value={model.activeRoomDimensionState.heightFeet}
                                            />
                                        </div>
                                    </div>
                                    <p className="input-help estimate-adjustment-note">{language === "en" ? "Format accepted: width x length x height. Example: 5 x 8 x 8." : "Format accepté : largeur x longueur x hauteur. Exemple : 5 x 8 x 8."}</p>
                                </div>
                            ) : null}
                        </div>
                        {model.targetRoomKind === "kitchen" ? (
                            <StudioDisclosure
                                caption={language === "en" ? "Cabinet, countertop, and tile measurements only if you need to override the automatic calculation." : "Mesures armoires, comptoir et tuiles seulement si tu dois corriger le calcul automatique."}
                                defaultOpen={helpers.hasManualCabinetMeasurements(model.activeCabinetMeasurementState, model.targetRoomKind) || helpers.hasManualCountertopMeasurements(model.activeCountertopMeasurementState) || helpers.hasManualTileMeasurements(model.activeTileMeasurementState, model.targetRoomKind)}
                                title={language === "en" ? "Kitchen site measurements" : "Mesures chantier cuisine"}
                                tone="technical"
                            >
                                <div className="estimate-adjustment-card countertop-measurement-card">
                                    <div className="estimate-breakdown-header">
                                        <p className="comparison-title">{language === "en" ? "Cabinet measurements" : "Prise de mesures armoires"}</p>
                                        {helpers.hasManualCabinetMeasurements(model.activeCabinetMeasurementState, model.targetRoomKind) ? <p className="estimate-breakdown-total">{language === "en" ? "Manual measurements active" : "Mesures manuelles actives"}</p> : null}
                                    </div>
                                    <p className="input-help estimate-adjustment-note">
                                        {language === "en"
                                            ? "Enter exact lower and upper cabinet linear footage. Add the kitchen island only if it carries cabinetry."
                                            : "Entre le linéaire exact des armoires basses et hautes. Ajoute l'îlot seulement s'il contient des armoires."}
                                    </p>
                                    {model.activeAutoCabinetSuggestion ? <p className="input-help estimate-adjustment-note">{buildMeasurementSuggestionEyebrow(model.activeAutoCabinetSuggestion)} {model.activeAutoCabinetSuggestion.detailLine}.</p> : null}
                                    {cabinetMeasurementSummary.length > 0 ? <p className="input-help estimate-adjustment-note">{cabinetMeasurementSummary.join(" • ")}.</p> : null}
                                    <label className="countertop-measurement-toggle">
                                        <input
                                            checked={model.activeCabinetMeasurementState.useManual}
                                            onChange={(event) => actions.onCabinetMeasurementToggle(event.target.checked)}
                                            type="checkbox"
                                        />
                                        <span>{language === "en" ? "Use manual cabinet measurements" : "Utiliser des mesures manuelles armoires"}</span>
                                    </label>
                                    <div className="generation-actions compact-actions">
                                        {model.activeAutoCabinetSuggestion ? (
                                            <button className="secondary-action-button" onClick={actions.onAutofillCabinetMeasurements} type="button">
                                                {buildMeasurementSuggestionActionLabel(model.activeAutoCabinetSuggestion)}
                                            </button>
                                        ) : null}
                                        <button className="secondary-action-button" onClick={actions.onResetCabinetMeasurements} type="button">
                                            {language === "en" ? "Reset" : "Réinitialiser"}
                                        </button>
                                    </div>
                                    {model.activeCabinetMeasurementState.useManual ? (
                                        <div className="countertop-measurement-grid">
                                            <div className="options-grid countertop-measurement-subgrid">
                                                <div className="field">
                                                    <label htmlFor="cabinet-lower-linear-feet">{language === "en" ? "Lower cabinets (lin ft)" : "Armoires basses (pi lin.)"}</label>
                                                    <input
                                                        id="cabinet-lower-linear-feet"
                                                        min="0"
                                                        onChange={(event) => actions.onCabinetMeasurementFieldChange("lowerLinearFeet", event.target.value)}
                                                        step="0.1"
                                                        type="number"
                                                        value={model.activeCabinetMeasurementState.lowerLinearFeet || ""}
                                                    />
                                                </div>
                                                <div className="field">
                                                    <label htmlFor="cabinet-upper-linear-feet">{language === "en" ? "Upper cabinets (lin ft)" : "Armoires hautes (pi lin.)"}</label>
                                                    <input
                                                        id="cabinet-upper-linear-feet"
                                                        min="0"
                                                        onChange={(event) => actions.onCabinetMeasurementFieldChange("upperLinearFeet", event.target.value)}
                                                        step="0.1"
                                                        type="number"
                                                        value={model.activeCabinetMeasurementState.upperLinearFeet || ""}
                                                    />
                                                </div>
                                            </div>
                                            <label className="countertop-measurement-toggle countertop-measurement-toggle-inline">
                                                <input
                                                    checked={model.activeCabinetMeasurementState.islandEnabled}
                                                    onChange={(event) => actions.onCabinetMeasurementFieldChange("islandEnabled", event.target.checked)}
                                                    type="checkbox"
                                                />
                                                <span>{language === "en" ? "Kitchen island with cabinets" : "Îlot de cuisine avec armoires"}</span>
                                            </label>
                                            {model.activeCabinetMeasurementState.islandEnabled ? (
                                                <div className="options-grid countertop-measurement-subgrid">
                                                    <div className="field">
                                                        <label htmlFor="cabinet-island-linear-feet">{language === "en" ? "Island cabinetry (lin ft)" : "Armoires d'îlot (pi lin.)"}</label>
                                                        <input
                                                            id="cabinet-island-linear-feet"
                                                            min="0"
                                                            onChange={(event) => actions.onCabinetMeasurementFieldChange("islandLinearFeet", event.target.value)}
                                                            step="0.1"
                                                            type="number"
                                                            value={model.activeCabinetMeasurementState.islandLinearFeet || ""}
                                                        />
                                                    </div>
                                                </div>
                                            ) : null}
                                            <div className="field field-full">
                                                <label htmlFor="cabinet-additional-sets-entry">{language === "en" ? "Additional cabinet sets" : "Ensembles d'armoires additionnels"}</label>
                                                <textarea
                                                    id="cabinet-additional-sets-entry"
                                                    onChange={(event) => actions.onCabinetMeasurementFieldChange("additionalSetsEntry", event.target.value)}
                                                    placeholder={language === "en" ? "One set per line. Example: lower 8, upper 4\nlower 6, upper 2, island 3" : "Un ensemble par ligne. Exemple : bas 8, hauts 4\nbas 6, hauts 2, îlot 3"}
                                                    rows={3}
                                                    value={model.activeCabinetMeasurementState.additionalSetsEntry || ""}
                                                />
                                            </div>
                                            <p className="input-help estimate-adjustment-note">
                                                {language === "en"
                                                    ? "Use real built cabinet footage. Add extra runs one line at a time if the room has more than one cabinet set."
                                                    : "Utilise le linéaire réel construit en armoires. Ajoute les autres ensembles une ligne à la fois si la pièce comprend plusieurs séries d'armoires."}
                                            </p>
                                        </div>
                                    ) : null}
                                </div>

                                <div className="estimate-adjustment-card countertop-measurement-card">
                                    <div className="estimate-breakdown-header">
                                        <p className="comparison-title">{language === "en" ? "Countertop measurements" : "Prise de mesures comptoir"}</p>
                                        {helpers.hasManualCountertopMeasurements(model.activeCountertopMeasurementState) ? <p className="estimate-breakdown-total">{language === "en" ? "Manual measurements active" : "Mesures manuelles actives"}</p> : null}
                                    </div>
                                    <p className="input-help estimate-adjustment-note">{language === "en" ? "Measurements taken on site. They override the plan." : "Mesures relevées sur place. Prioritaires sur le plan."}</p>
                                    {model.activeAutoCountertopSuggestion ? <p className="input-help estimate-adjustment-note">{buildMeasurementSuggestionEyebrow(model.activeAutoCountertopSuggestion)} {model.activeAutoCountertopSuggestion.detailLine}.</p> : null}
                                    <label className="countertop-measurement-toggle">
                                        <input
                                            checked={model.activeCountertopMeasurementState.useManual}
                                            onChange={(event) => actions.onCountertopMeasurementToggle(event.target.checked)}
                                            type="checkbox"
                                        />
                                        <span>{language === "en" ? "Use manual measurements" : "Utiliser des mesures manuelles"}</span>
                                    </label>
                                    <div className="generation-actions compact-actions">
                                        {model.activeAutoCountertopSuggestion ? (
                                            <button className="secondary-action-button" onClick={actions.onAutofillCountertopMeasurements} type="button">
                                                {buildMeasurementSuggestionActionLabel(model.activeAutoCountertopSuggestion)}
                                            </button>
                                        ) : null}
                                        <button className="secondary-action-button" onClick={actions.onResetCountertopMeasurements} type="button">
                                            {language === "en" ? "Reset" : "Réinitialiser"}
                                        </button>
                                    </div>
                                    {model.activeCountertopMeasurementState.useManual ? (
                                        <div className="countertop-measurement-grid">
                                            <div className="options-grid countertop-measurement-subgrid">
                                                <div className="field">
                                                    <label htmlFor="countertop-width">{language === "en" ? "Width (ft)" : "Largeur (pi)"}</label>
                                                    <input
                                                        id="countertop-width"
                                                        min="0"
                                                        onChange={(event) => actions.onCountertopMeasurementFieldChange("widthFeet", event.target.value)}
                                                        step="0.1"
                                                        type="number"
                                                        value={model.activeCountertopMeasurementState.widthFeet || ""}
                                                    />
                                                </div>
                                                <div className="field">
                                                    <label htmlFor="countertop-length">{language === "en" ? "Length (ft)" : "Longueur (pi)"}</label>
                                                    <input
                                                        id="countertop-length"
                                                        min="0"
                                                        onChange={(event) => actions.onCountertopMeasurementFieldChange("lengthFeet", event.target.value)}
                                                        step="0.1"
                                                        type="number"
                                                        value={model.activeCountertopMeasurementState.lengthFeet || ""}
                                                    />
                                                </div>
                                                <div className="field">
                                                    <label htmlFor="countertop-surface-area">{language === "en" ? "Calculated area (sq ft)" : "Surface calculée (pi²)"}</label>
                                                    <input
                                                        id="countertop-surface-area"
                                                        min="0"
                                                        step="0.1"
                                                        readOnly
                                                        type="number"
                                                        value={countertopAreaPreviewValue}
                                                    />
                                                </div>
                                                <div className="field">
                                                    <label htmlFor="countertop-material-type">{language === "en" ? "Countertop material" : "Matériau du comptoir"}</label>
                                                    <input
                                                        id="countertop-material-type"
                                                        onChange={(event) => actions.onCountertopMeasurementFieldChange("materialType", event.target.value)}
                                                        placeholder={language === "en" ? "Quartz, laminate, granite..." : "Quartz, stratifié, granite..."}
                                                        type="text"
                                                        value={model.activeCountertopMeasurementState.materialType || ""}
                                                    />
                                                </div>
                                                <div className="field">
                                                    <label htmlFor="countertop-price-per-sqft">{language === "en" ? "Material price ($/sq ft)" : "Prix matériau ($/pi²)"}</label>
                                                    <input
                                                        id="countertop-price-per-sqft"
                                                        min="0"
                                                        onChange={(event) => actions.onCountertopMeasurementFieldChange("materialPricePerSqFt", event.target.value)}
                                                        step="0.1"
                                                        type="number"
                                                        value={model.activeCountertopMeasurementState.materialPricePerSqFt}
                                                    />
                                                </div>
                                                <div className="field">
                                                    <label htmlFor="countertop-cutouts">{language === "en" ? "Cutouts" : "Découpes"}</label>
                                                    <input
                                                        id="countertop-cutouts"
                                                        min="0"
                                                        onChange={(event) => actions.onCountertopMeasurementFieldChange("cutoutCount", event.target.value)}
                                                        step="1"
                                                        type="number"
                                                        value={model.activeCountertopMeasurementState.cutoutCount || ""}
                                                    />
                                                </div>
                                                <div className="field">
                                                    <label htmlFor="countertop-faucet-holes">{language === "en" ? "Sink / faucet holes" : "Trous lavabo / robinet"}</label>
                                                    <input
                                                        id="countertop-faucet-holes"
                                                        min="0"
                                                        onChange={(event) => actions.onCountertopMeasurementFieldChange("faucetHoleCount", event.target.value)}
                                                        step="1"
                                                        type="number"
                                                        value={model.activeCountertopMeasurementState.faucetHoleCount || ""}
                                                    />
                                                </div>
                                                <div className="field">
                                                    <label htmlFor="countertop-seams">{language === "en" ? "Seams / joints" : "Joints"}</label>
                                                    <input
                                                        id="countertop-seams"
                                                        min="0"
                                                        onChange={(event) => actions.onCountertopMeasurementFieldChange("seamCount", event.target.value)}
                                                        step="1"
                                                        type="number"
                                                        value={model.activeCountertopMeasurementState.seamCount || ""}
                                                    />
                                                </div>
                                            </div>
                                            <label className="countertop-measurement-toggle countertop-measurement-toggle-inline">
                                                <input
                                                    checked={model.activeCountertopMeasurementState.islandEnabled}
                                                    onChange={(event) => actions.onCountertopMeasurementFieldChange("islandEnabled", event.target.checked)}
                                                    type="checkbox"
                                                />
                                                <span>{language === "en" ? "Kitchen island countertop" : "Comptoir d'îlot"}</span>
                                            </label>
                                            {model.activeCountertopMeasurementState.islandEnabled ? (
                                                <div className="options-grid countertop-measurement-subgrid">
                                                    <div className="field">
                                                        <label htmlFor="countertop-island-length">{language === "en" ? "Island length (ft)" : "Longueur îlot (pi)"}</label>
                                                        <input
                                                            id="countertop-island-length"
                                                            min="0"
                                                            onChange={(event) => actions.onCountertopMeasurementFieldChange("islandLengthFeet", event.target.value)}
                                                            step="0.1"
                                                            type="number"
                                                            value={model.activeCountertopMeasurementState.islandLengthFeet || ""}
                                                        />
                                                    </div>
                                                    <div className="field">
                                                        <label htmlFor="countertop-island-depth">{language === "en" ? "Island depth (ft)" : "Profondeur îlot (pi)"}</label>
                                                        <input
                                                            id="countertop-island-depth"
                                                            min="0"
                                                            onChange={(event) => actions.onCountertopMeasurementFieldChange("islandDepthFeet", event.target.value)}
                                                            step="0.1"
                                                            type="number"
                                                            value={model.activeCountertopMeasurementState.islandDepthFeet || ""}
                                                        />
                                                    </div>
                                                </div>
                                            ) : null}
                                            <p className="input-help estimate-adjustment-note">{language === "en" ? "Enter width and length in feet. Add cutouts, sink holes, and seams to build an approximate specialized countertop estimate." : "Entre la largeur et la longueur en pieds. Ajoute découpes, trous lavabo et joints pour bâtir une estimation approximative de comptoir spécialisé."}</p>
                                        </div>
                                    ) : null}
                                </div>

                                <div className="estimate-adjustment-card countertop-measurement-card">
                                    <div className="estimate-breakdown-header">
                                        <p className="comparison-title">{language === "en" ? "Kitchen tile measurements" : "Mesures tuiles cuisine"}</p>
                                        {helpers.hasManualTileMeasurements(model.activeTileMeasurementState, model.targetRoomKind) ? <p className="estimate-breakdown-total">{language === "en" ? "Manual measurements active" : "Mesures manuelles actives"}</p> : null}
                                    </div>
                                    <p className="input-help estimate-adjustment-note">{language === "en" ? "Split backsplash and floor so area and material cost can be corrected independently." : "Sépare le dosseret du plancher pour corriger la surface et le coût matériau indépendamment."}</p>
                                    {model.activeAutoTileSuggestion ? <p className="input-help estimate-adjustment-note">{buildMeasurementSuggestionEyebrow(model.activeAutoTileSuggestion)} {model.activeAutoTileSuggestion.detailLine}.</p> : null}
                                    <label className="countertop-measurement-toggle">
                                        <input
                                            checked={model.activeTileMeasurementState.useManual}
                                            onChange={(event) => actions.onTileMeasurementToggle(event.target.checked)}
                                            type="checkbox"
                                        />
                                        <span>{language === "en" ? "Use manual measurements" : "Utiliser des mesures manuelles"}</span>
                                    </label>
                                    <div className="generation-actions compact-actions">
                                        <button className="secondary-action-button" onClick={actions.onAutofillTileMeasurements} type="button">
                                            {buildMeasurementSuggestionActionLabel(model.activeAutoTileSuggestion)}
                                        </button>
                                        <button className="secondary-action-button" onClick={actions.onResetTileMeasurements} type="button">
                                            {language === "en" ? "Reset" : "Réinitialiser"}
                                        </button>
                                        {model.activeTilePricingImportCandidate ? (
                                            <button className="secondary-action-button" onClick={actions.onImportAnalyzedProductPricing} type="button">
                                                {tilePricingImportLabel}
                                            </button>
                                        ) : null}
                                    </div>
                                    {model.activeTilePricingImportCandidate ? <p className="input-help estimate-adjustment-note">{language === "en" ? "The analyzed product can populate the tile cost and keep the merchant source in the estimate." : "Le produit analysé peut remplir le coût tuile et conserver la source marchande dans le chiffrage."}</p> : null}
                                </div>
                                {model.activeTileMeasurementState.useManual ? (
                                    <>
                                        <div className="estimate-adjustment-card countertop-measurement-card">
                                            <div className="estimate-breakdown-header">
                                                <p className="comparison-title">{language === "en" ? "Backsplash area" : "Surface dosseret"}</p>
                                            </div>
                                            <p className="input-help estimate-adjustment-note">{language === "en" ? "Wall measurement and tile cost reserved for the backsplash." : "Mesure murale et coût de tuile réservés au dosseret."}</p>
                                            <div className="options-grid countertop-measurement-subgrid">
                                                <div className="field">
                                                    <label htmlFor="backsplash-area">{language === "en" ? "Backsplash (sq ft)" : "Dosseret (pi²)"}</label>
                                                    <input
                                                        id="backsplash-area"
                                                        min="0"
                                                        onChange={(event) => actions.onTileMeasurementFieldChange("backsplashAreaSqFt", event.target.value)}
                                                        step="0.1"
                                                        type="number"
                                                        value={model.activeTileMeasurementState.backsplashAreaSqFt}
                                                    />
                                                </div>
                                                <div className="field">
                                                    <label htmlFor="backsplash-price-per-sqft">{language === "en" ? "Wall tile ($/sq ft)" : "Tuile murale ($/pi²)"}</label>
                                                    <input
                                                        id="backsplash-price-per-sqft"
                                                        min="0"
                                                        onChange={(event) => actions.onTileMeasurementFieldChange("wallTilePricePerSqFt", event.target.value)}
                                                        step="0.1"
                                                        type="number"
                                                        value={model.activeTileMeasurementState.wallTilePricePerSqFt}
                                                    />
                                                </div>
                                            </div>
                                            {wallTilePricingSourceSummary ? <p className="input-help estimate-adjustment-note">{language === "en" ? "Wall tile source:" : "Source tuile murale:"} {wallTilePricingSourceSummary}</p> : null}
                                        </div>
                                        <div className="estimate-adjustment-card countertop-measurement-card">
                                            <div className="estimate-breakdown-header">
                                                <p className="comparison-title">{language === "en" ? "Floor area" : "Surface plancher"}</p>
                                            </div>
                                            <p className="input-help estimate-adjustment-note">{language === "en" ? "Dedicated floor section for area and material cost." : "Section dédiée au plancher pour la surface et le coût matériau."}</p>
                                            <div className="options-grid countertop-measurement-subgrid">
                                                <div className="field">
                                                    <label htmlFor="kitchen-floor-area">{language === "en" ? "Floor (sq ft)" : "Plancher (pi²)"}</label>
                                                    <input
                                                        id="kitchen-floor-area"
                                                        min="0"
                                                        onChange={(event) => actions.onTileMeasurementFieldChange("floorAreaSqFt", event.target.value)}
                                                        step="0.1"
                                                        type="number"
                                                        value={model.activeTileMeasurementState.floorAreaSqFt}
                                                    />
                                                </div>
                                                <div className="field">
                                                    <label htmlFor="kitchen-floor-price-per-sqft">{language === "en" ? "Floor tile ($/sq ft)" : "Tuile plancher ($/pi²)"}</label>
                                                    <input
                                                        id="kitchen-floor-price-per-sqft"
                                                        min="0"
                                                        onChange={(event) => actions.onTileMeasurementFieldChange("floorTilePricePerSqFt", event.target.value)}
                                                        step="0.1"
                                                        type="number"
                                                        value={model.activeTileMeasurementState.floorTilePricePerSqFt}
                                                    />
                                                </div>
                                            </div>
                                            {floorTilePricingSourceSummary ? <p className="input-help estimate-adjustment-note">{language === "en" ? "Floor tile source:" : "Source tuile plancher:"} {floorTilePricingSourceSummary}</p> : null}
                                        </div>
                                        <div className="estimate-adjustment-card countertop-measurement-card">
                                            <details className="inline-mini-disclosure" open={Boolean(model.activeTileMeasurementState.complexCutCount || model.activeTileMeasurementState.thresholdCount)}>
                                                <summary>{language === "en" ? "Advanced tile options" : "Options tuile avancées"}</summary>
                                                <div className="inline-mini-disclosure-content options-grid countertop-measurement-subgrid">
                                                    <div className="field">
                                                        <label htmlFor="backsplash-cuts">{language === "en" ? "Complex cuts" : "Coupes complexes"}</label>
                                                        <input
                                                            id="backsplash-cuts"
                                                            min="0"
                                                            onChange={(event) => actions.onTileMeasurementFieldChange("complexCutCount", event.target.value)}
                                                            step="1"
                                                            type="number"
                                                            value={model.activeTileMeasurementState.complexCutCount}
                                                        />
                                                    </div>
                                                    <div className="field">
                                                        <label htmlFor="backsplash-transitions">{language === "en" ? "Transitions" : "Transitions"}</label>
                                                        <input
                                                            id="backsplash-transitions"
                                                            min="0"
                                                            onChange={(event) => actions.onTileMeasurementFieldChange("thresholdCount", event.target.value)}
                                                            step="1"
                                                            type="number"
                                                            value={model.activeTileMeasurementState.thresholdCount}
                                                        />
                                                    </div>
                                                </div>
                                            </details>
                                        </div>
                                    </>
                                ) : null}
                            </StudioDisclosure>
                        ) : null}
                        {model.targetRoomKind === "bathroom" ? (
                            <StudioDisclosure
                                caption={language === "en" ? "Use manual surfaces only if the plan is not enough." : "Surfaces manuelles uniquement si le plan ne suffit pas."}
                                defaultOpen={helpers.hasManualTileMeasurements(model.activeTileMeasurementState, model.targetRoomKind) || helpers.hasManualCountertopMeasurements(model.activeCountertopMeasurementState)}
                                title={language === "en" ? "Bathroom site measurements" : "Mesures chantier salle de bain"}
                                tone="technical"
                            >
                                <div className="estimate-adjustment-card countertop-measurement-card">
                                    <div className="estimate-breakdown-header">
                                        <p className="comparison-title">{language === "en" ? "Vanity countertop measurements" : "Prise de mesures comptoir lavabo"}</p>
                                        {helpers.hasManualCountertopMeasurements(model.activeCountertopMeasurementState) ? <p className="estimate-breakdown-total">{language === "en" ? "Manual measurements active" : "Mesures manuelles actives"}</p> : null}
                                    </div>
                                    <p className="input-help estimate-adjustment-note">{language === "en" ? "Measured vanity countertop taken on site. It overrides plan assumptions for the bathroom countertop allowance." : "Mesures du comptoir lavabo relevées sur place. Elles remplacent les hypothèses du plan pour le poste comptoir salle de bain."}</p>
                                    <label className="countertop-measurement-toggle">
                                        <input
                                            checked={model.activeCountertopMeasurementState.useManual}
                                            onChange={(event) => actions.onCountertopMeasurementToggle(event.target.checked)}
                                            type="checkbox"
                                        />
                                        <span>{language === "en" ? "Use manual vanity countertop measurements" : "Utiliser des mesures manuelles comptoir lavabo"}</span>
                                    </label>
                                    <div className="generation-actions compact-actions">
                                        <button className="secondary-action-button" onClick={actions.onResetCountertopMeasurements} type="button">
                                            {language === "en" ? "Reset" : "Réinitialiser"}
                                        </button>
                                    </div>
                                    {model.activeCountertopMeasurementState.useManual ? (
                                        <div className="countertop-measurement-grid">
                                            <div className="options-grid countertop-measurement-subgrid">
                                                <div className="field">
                                                    <label htmlFor="bathroom-countertop-width">{language === "en" ? "Width (ft)" : "Largeur (pi)"}</label>
                                                    <input
                                                        id="bathroom-countertop-width"
                                                        min="0"
                                                        onChange={(event) => actions.onCountertopMeasurementFieldChange("widthFeet", event.target.value)}
                                                        step="0.1"
                                                        type="number"
                                                        value={model.activeCountertopMeasurementState.widthFeet || ""}
                                                    />
                                                </div>
                                                <div className="field">
                                                    <label htmlFor="bathroom-countertop-length">{language === "en" ? "Length (ft)" : "Longueur (pi)"}</label>
                                                    <input
                                                        id="bathroom-countertop-length"
                                                        min="0"
                                                        onChange={(event) => actions.onCountertopMeasurementFieldChange("lengthFeet", event.target.value)}
                                                        step="0.1"
                                                        type="number"
                                                        value={model.activeCountertopMeasurementState.lengthFeet || ""}
                                                    />
                                                </div>
                                                <div className="field">
                                                    <label htmlFor="bathroom-countertop-surface-area">{language === "en" ? "Calculated area (sq ft)" : "Surface calculée (pi²)"}</label>
                                                    <input
                                                        id="bathroom-countertop-surface-area"
                                                        min="0"
                                                        step="0.1"
                                                        readOnly
                                                        type="number"
                                                        value={countertopAreaPreviewValue}
                                                    />
                                                </div>
                                                <div className="field">
                                                    <label htmlFor="bathroom-countertop-material-type">{language === "en" ? "Countertop material" : "Matériau du comptoir"}</label>
                                                    <input
                                                        id="bathroom-countertop-material-type"
                                                        onChange={(event) => actions.onCountertopMeasurementFieldChange("materialType", event.target.value)}
                                                        placeholder={language === "en" ? "Quartz, laminate, granite..." : "Quartz, stratifié, granite..."}
                                                        type="text"
                                                        value={model.activeCountertopMeasurementState.materialType || ""}
                                                    />
                                                </div>
                                                <div className="field">
                                                    <label htmlFor="bathroom-countertop-price-per-sqft">{language === "en" ? "Material price ($/sq ft)" : "Prix matériau ($/pi²)"}</label>
                                                    <input
                                                        id="bathroom-countertop-price-per-sqft"
                                                        min="0"
                                                        onChange={(event) => actions.onCountertopMeasurementFieldChange("materialPricePerSqFt", event.target.value)}
                                                        step="0.1"
                                                        type="number"
                                                        value={model.activeCountertopMeasurementState.materialPricePerSqFt}
                                                    />
                                                </div>
                                                <div className="field">
                                                    <label htmlFor="bathroom-countertop-cutouts">{language === "en" ? "Cutouts" : "Découpes"}</label>
                                                    <input
                                                        id="bathroom-countertop-cutouts"
                                                        min="0"
                                                        onChange={(event) => actions.onCountertopMeasurementFieldChange("cutoutCount", event.target.value)}
                                                        step="1"
                                                        type="number"
                                                        value={model.activeCountertopMeasurementState.cutoutCount || ""}
                                                    />
                                                </div>
                                                <div className="field">
                                                    <label htmlFor="bathroom-countertop-faucet-holes">{language === "en" ? "Sink / faucet holes" : "Trous lavabo / robinet"}</label>
                                                    <input
                                                        id="bathroom-countertop-faucet-holes"
                                                        min="0"
                                                        onChange={(event) => actions.onCountertopMeasurementFieldChange("faucetHoleCount", event.target.value)}
                                                        step="1"
                                                        type="number"
                                                        value={model.activeCountertopMeasurementState.faucetHoleCount || ""}
                                                    />
                                                </div>
                                                <div className="field">
                                                    <label htmlFor="bathroom-countertop-seams">{language === "en" ? "Seams / joints" : "Joints"}</label>
                                                    <input
                                                        id="bathroom-countertop-seams"
                                                        min="0"
                                                        onChange={(event) => actions.onCountertopMeasurementFieldChange("seamCount", event.target.value)}
                                                        step="1"
                                                        type="number"
                                                        value={model.activeCountertopMeasurementState.seamCount || ""}
                                                    />
                                                </div>
                                            </div>
                                            <p className="input-help estimate-adjustment-note">{language === "en" ? "Enter the vanity countertop width and length in feet. Add openings and seams to tighten the bathroom countertop allowance." : "Entre la largeur et la longueur du comptoir lavabo en pieds. Ajoute ouvertures et joints pour resserrer l'allocation comptoir salle de bain."}</p>
                                        </div>
                                    ) : null}
                                </div>

                                <div className="estimate-adjustment-card countertop-measurement-card">
                                    <div className="estimate-breakdown-header">
                                        <p className="comparison-title">{language === "en" ? "Tile surfaces" : "Surfaces céramique"}</p>
                                        {helpers.hasManualTileMeasurements(model.activeTileMeasurementState, model.targetRoomKind) ? <p className="estimate-breakdown-total">{language === "en" ? "Manual measurements active" : "Mesures manuelles actives"}</p> : null}
                                    </div>
                                    <p className="input-help estimate-adjustment-note">{language === "en" ? "Measured surfaces to correct wall and floor quantities." : "Surfaces mesurées pour corriger murs et plancher."}</p>
                                    {model.activeAutoTileSuggestion ? <p className="input-help estimate-adjustment-note">{buildMeasurementSuggestionEyebrow(model.activeAutoTileSuggestion)} {model.activeAutoTileSuggestion.detailLine}.</p> : null}
                                    <label className="countertop-measurement-toggle">
                                        <input
                                            checked={model.activeTileMeasurementState.useManual}
                                            onChange={(event) => actions.onTileMeasurementToggle(event.target.checked)}
                                            type="checkbox"
                                        />
                                        <span>{language === "en" ? "Use manual surfaces" : "Utiliser des surfaces manuelles"}</span>
                                    </label>
                                    <div className="generation-actions compact-actions">
                                        <button className="secondary-action-button" onClick={actions.onAutofillTileMeasurements} type="button">
                                            {buildMeasurementSuggestionActionLabel(model.activeAutoTileSuggestion)}
                                        </button>
                                        <button className="secondary-action-button" onClick={actions.onResetTileMeasurements} type="button">
                                            {language === "en" ? "Reset" : "Réinitialiser"}
                                        </button>
                                        {model.activeTilePricingImportCandidate ? (
                                            <button className="secondary-action-button" onClick={actions.onImportAnalyzedProductPricing} type="button">
                                                {tilePricingImportLabel}
                                            </button>
                                        ) : null}
                                    </div>
                                    {model.activeTilePricingImportCandidate ? <p className="input-help estimate-adjustment-note">{language === "en" ? "The analyzed product can populate the tile cost and keep the merchant source in the estimate." : "Le produit analysé peut remplir le coût tuile et conserver la source marchande dans le chiffrage."}</p> : null}
                                    {model.activeTileMeasurementState.useManual ? (
                                        <div className="countertop-measurement-grid">
                                            <div className="options-grid countertop-measurement-subgrid">
                                            <div className="field">
                                                <label htmlFor="tile-wall-area">Murs carrelés (pi²)</label>
                                                <input
                                                    id="tile-wall-area"
                                                    min="0"
                                                    onChange={(event) => actions.onTileMeasurementFieldChange("wallAreaSqFt", event.target.value)}
                                                    step="0.1"
                                                    type="number"
                                                    value={model.activeTileMeasurementState.wallAreaSqFt}
                                                />
                                            </div>
                                            <div className="field">
                                                <label htmlFor="tile-shower-wall-area">Murs douche (pi²)</label>
                                                <input
                                                    id="tile-shower-wall-area"
                                                    min="0"
                                                    onChange={(event) => actions.onTileMeasurementFieldChange("showerWallAreaSqFt", event.target.value)}
                                                    step="0.1"
                                                    type="number"
                                                    value={model.activeTileMeasurementState.showerWallAreaSqFt}
                                                />
                                            </div>
                                            <div className="field">
                                                <label htmlFor="tile-floor-area">Plancher (pi²)</label>
                                                <input
                                                    id="tile-floor-area"
                                                    min="0"
                                                    onChange={(event) => actions.onTileMeasurementFieldChange("floorAreaSqFt", event.target.value)}
                                                    step="0.1"
                                                    type="number"
                                                    value={model.activeTileMeasurementState.floorAreaSqFt}
                                                />
                                            </div>
                                            <div className="field">
                                                <label htmlFor="tile-wall-price-per-sqft">Tuile murale ($/pi²)</label>
                                                <input
                                                    id="tile-wall-price-per-sqft"
                                                    min="0"
                                                    onChange={(event) => actions.onTileMeasurementFieldChange("wallTilePricePerSqFt", event.target.value)}
                                                    step="0.1"
                                                    type="number"
                                                    value={model.activeTileMeasurementState.wallTilePricePerSqFt}
                                                />
                                            </div>
                                            <div className="field">
                                                <label htmlFor="tile-floor-price-per-sqft">Tuile plancher ($/pi²)</label>
                                                <input
                                                    id="tile-floor-price-per-sqft"
                                                    min="0"
                                                    onChange={(event) => actions.onTileMeasurementFieldChange("floorTilePricePerSqFt", event.target.value)}
                                                    step="0.1"
                                                    type="number"
                                                    value={model.activeTileMeasurementState.floorTilePricePerSqFt}
                                                />
                                            </div>
                                        </div>
                                        {wallTilePricingSourceSummary ? <p className="input-help estimate-adjustment-note">{language === "en" ? "Wall tile source:" : "Source tuile murale:"} {wallTilePricingSourceSummary}</p> : null}
                                        {floorTilePricingSourceSummary ? <p className="input-help estimate-adjustment-note">{language === "en" ? "Floor tile source:" : "Source tuile plancher:"} {floorTilePricingSourceSummary}</p> : null}
                                        <details className="inline-mini-disclosure" open={Boolean(model.activeTileMeasurementState.nicheCount || model.activeTileMeasurementState.complexCutCount || model.activeTileMeasurementState.thresholdCount || model.activeTileMeasurementState.antiFractureEnabled || model.activeTileMeasurementState.floorLevelingEnabled || model.activeTileMeasurementState.heatedFloorEnabled)}>
                                            <summary>Options céramique avancées</summary>
                                            <div className="inline-mini-disclosure-content">
                                                <div className="options-grid countertop-measurement-subgrid">
                                                    <div className="field">
                                                        <label htmlFor="tile-niche-count">Niches</label>
                                                        <input
                                                            id="tile-niche-count"
                                                            min="0"
                                                            onChange={(event) => actions.onTileMeasurementFieldChange("nicheCount", event.target.value)}
                                                            step="1"
                                                            type="number"
                                                            value={model.activeTileMeasurementState.nicheCount}
                                                        />
                                                    </div>
                                                    <div className="field">
                                                        <label htmlFor="tile-cut-count">Coupes complexes</label>
                                                        <input
                                                            id="tile-cut-count"
                                                            min="0"
                                                            onChange={(event) => actions.onTileMeasurementFieldChange("complexCutCount", event.target.value)}
                                                            step="1"
                                                            type="number"
                                                            value={model.activeTileMeasurementState.complexCutCount}
                                                        />
                                                    </div>
                                                    <div className="field">
                                                        <label htmlFor="tile-threshold-count">Transitions</label>
                                                        <input
                                                            id="tile-threshold-count"
                                                            min="0"
                                                            onChange={(event) => actions.onTileMeasurementFieldChange("thresholdCount", event.target.value)}
                                                            step="1"
                                                            type="number"
                                                            value={model.activeTileMeasurementState.thresholdCount}
                                                        />
                                                    </div>
                                                </div>
                                                <label className="countertop-measurement-toggle countertop-measurement-toggle-inline">
                                                    <input
                                                        checked={model.activeTileMeasurementState.antiFractureEnabled}
                                                        onChange={(event) => actions.onTileMeasurementFieldChange("antiFractureEnabled", event.target.checked)}
                                                        type="checkbox"
                                                    />
                                                    <span>Membrane anti-fracture</span>
                                                </label>
                                                <label className="countertop-measurement-toggle countertop-measurement-toggle-inline">
                                                    <input
                                                        checked={model.activeTileMeasurementState.floorLevelingEnabled}
                                                        onChange={(event) => actions.onTileMeasurementFieldChange("floorLevelingEnabled", event.target.checked)}
                                                        type="checkbox"
                                                    />
                                                    <span>Nivellement sous-plancher</span>
                                                </label>
                                                <label className="countertop-measurement-toggle countertop-measurement-toggle-inline">
                                                    <input
                                                        checked={model.activeTileMeasurementState.heatedFloorEnabled}
                                                        onChange={(event) => actions.onTileMeasurementFieldChange("heatedFloorEnabled", event.target.checked)}
                                                        type="checkbox"
                                                    />
                                                    <span>Plancher chauffant</span>
                                                </label>
                                                {model.activeTileMeasurementState.heatedFloorEnabled ? (
                                                    <div className="options-grid countertop-measurement-subgrid">
                                                        <div className="field">
                                                            <label htmlFor="tile-heated-floor-area">Surface chauffante (pi²)</label>
                                                            <input
                                                                id="tile-heated-floor-area"
                                                                min="0"
                                                                onChange={(event) => actions.onTileMeasurementFieldChange("heatedFloorAreaSqFt", event.target.value)}
                                                                step="0.1"
                                                                type="number"
                                                                value={model.activeTileMeasurementState.heatedFloorAreaSqFt}
                                                            />
                                                        </div>
                                                    </div>
                                                ) : null}
                                            </div>
                                        </details>
                                        </div>
                                    ) : null}
                                </div>
                            </StudioDisclosure>
                        ) : null}
                        </StudioDisclosure>
                    </article>
                ) : null}

                {isStudioWorkspace ? (
                <div className={`studio-board-stage studio-board-stage-${normalizedStudioBoardView}`}>
                    <div className="studio-board-main-column">
                {normalizedStudioBoardView === "budget" ? (
                    <nav className="studio-progress-stepper" aria-label={language === "en" ? "Project progress" : "Progression du projet"}>
                        {[
                            { key: "analysis", label: language === "en" ? "Analysis" : "Analyse", done: Boolean(model.hasSubmissionAnalysis) },
                            { key: "dimensions", label: language === "en" ? "Dimensions" : "Dimensions", done: hasRequiredMeasurements && !isUsingTypicalDefaults, approx: isUsingTypicalDefaults },
                            { key: "materials", label: language === "en" ? "Materials" : "Matériaux", done: hasValidatedMaterialBoard },
                            { key: "estimate", label: language === "en" ? "Estimate" : "Estimé", done: canShowEstimateContent },
                            { key: "dossier", label: "PDF", done: Boolean(model.activeStudioDossier?.exportVisual) }
                        ].map((step, i) => (
                            <div key={step.key} className={`studio-step${step.done ? " is-done" : step.approx ? " is-approx" : ""}`}>
                                <span className="studio-step-index">{step.done ? "✓" : step.approx ? "~" : i + 1}</span>
                                <span className="studio-step-label">{step.label}</span>
                            </div>
                        ))}
                    </nav>
                ) : null}
                <article className={`studio-card studio-card-wide estimate-card${normalizedStudioBoardView !== "budget" ? " studio-board-card-hidden" : ""}`} id="studio-budget-estimator">
                    <div className="studio-estimate-card-header">
                        <h3>{tx(isClientView ? "Budget et présentation" : "Estimateur de coûts")}</h3>
                        <div className="studio-estimate-card-header-actions" style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
                            {!isClientView && actions.onPrepareEstimateFromPlan ? (
                                <button
                                    className="secondary-action-button"
                                    onClick={actions.onPrepareEstimateFromPlan}
                                    type="button"
                                    title={language === "en" ? "Rebuild the estimate from current plan materials and quantities (every line stays editable)." : "Reconstruit l'estimé depuis les matériaux et quantités du plan (chaque ligne reste éditable)."}
                                >
                                    {language === "en" ? "↻ Re-estimate from plan" : "↻ Relancer l'estimation depuis le plan"}
                                </button>
                            ) : null}
                            {isStudioWorkspace ? (
                                <button
                                    className="secondary-action-button studio-swap-photo-btn studio-swap-photo-btn--inline"
                                    onClick={() => swapPhotoInputRef.current?.click()}
                                    title={language === "en" ? "Replace the reference photo without resetting your analysis" : "Remplacer la photo de référence sans effacer l'analyse"}
                                    type="button"
                                >
                                    {model.activeReferencePhotoDataUrl ? (
                                        <img alt="" aria-hidden="true" className="studio-swap-photo-thumb" src={model.activeReferencePhotoDataUrl} />
                                    ) : null}
                                    {language === "en" ? "Change photo" : "Changer la photo"}
                                </button>
                            ) : null}
                        </div>
                    </div>
                    <p className="estimate-contractor-context-note" style={{ borderLeftColor: "rgba(148,163,184,0.45)", background: "rgba(148,163,184,0.06)", color: "rgba(203,213,225,0.85)" }}>
                        {language === "en"
                            ? "Useful only for the photo-analysis workflow (before/after). If you go straight to a Soumission, this step is optional."
                            : "Utile uniquement pour le parcours d'analyse photo (avant/après). Si tu passes directement à une Soumission, cette étape est facultative."}
                    </p>
                    {config.roomTierHints?.[model.targetRoomKind] ? (
                        <div style={{ margin: "0 0 12px 0", padding: "8px 12px", borderRadius: "10px", border: "1px solid rgba(52,211,153,0.15)", background: "rgba(52,211,153,0.05)", display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
                            <span style={{ fontSize: "0.65rem", fontWeight: 700, color: "#34d399", textTransform: "uppercase", letterSpacing: "0.06em", whiteSpace: "nowrap" }}>
                                {language === "en" ? "Tier:" : "Gamme :"}
                            </span>
                            {["economique", "milieu", "haut"].map((tierId) => {
                                const hint = config.roomTierHints[model.targetRoomKind][tierId];
                                const tierLabel = config.pricingTiers?.[tierId]?.label || tierId;
                                return (
                                    <button
                                        key={tierId}
                                        className={`pdf-pricing-mode-btn${model.pricingTier === tierId ? " is-active" : ""}`}
                                        onClick={() => actions.onPricingTierChange(tierId)}
                                        type="button"
                                        style={{ lineHeight: 1.3 }}
                                    >
                                        {tierLabel}
                                        {hint?.budgetHint ? <span style={{ display: "block", fontSize: "0.6rem", opacity: 0.65 }}>{hint.budgetHint}</span> : null}
                                    </button>
                                );
                            })}
                            {(() => {
                                const activeHint = config.roomTierHints[model.targetRoomKind][model.pricingTier];
                                return activeHint?.constructionLabel ? (
                                    <span style={{ marginLeft: "4px", fontSize: "0.66rem", color: "rgba(148,163,184,0.7)", fontStyle: "italic" }}>
                                        — {activeHint.constructionLabel}
                                    </span>
                                ) : null;
                            })()}
                        </div>
                    ) : null}
                    {!isClientView ? (
                        <p className="estimate-contractor-context-note">
                            {language === "en"
                                ? "Calibration tool for contractors — provides the scopes, ranges, and data needed to prepare your quote faster. Not a final price."
                                : "Outil de calibration pour entrepreneurs — fournit les portées, fourchettes et données pour préparer votre soumission plus vite. Pas un prix final."}
                        </p>
                    ) : null}
                    {!model.hasSubmissionAnalysis ? (
                        <div className="empty-state-card empty-state-card-studio">
                            <p className="panel-eyebrow">
                                {model.estimateFromSnapshot
                                    ? (language === "en" ? "Snapshot reference" : "Référence instantanée")
                                    : (language === "en" ? "Fresh analysis required" : "Analyse fraîche requise")}
                            </p>
                            {model.estimateFromSnapshot && model.activeEstimate ? (
                                <div className="studio-snapshot-budget-banner">
                                    <span className="studio-snapshot-budget-label">
                                        {language === "en" ? "Last saved estimate" : "Dernier estimé sauvegardé"}
                                    </span>
                                    <strong className="studio-snapshot-budget-range">
                                        {helpers.formatCurrency(model.activeEstimate.low)} — {helpers.formatCurrency(model.activeEstimate.high)}
                                    </strong>
                                    {model.activeSavedEstimateSnapshot?.savedAt ? (
                                        <span className="studio-snapshot-budget-date">
                                            {language === "en" ? "Saved " : "Sauvegardé "}{model.activeSavedEstimateSnapshot.savedAt ? new Date(model.activeSavedEstimateSnapshot.savedAt).toLocaleDateString(language === "en" ? "en-CA" : "fr-CA", { year: "numeric", month: "short", day: "numeric" }) : ""}
                                        </span>
                                    ) : null}
                                </div>
                            ) : (
                                <h4>{language === "en" ? "No estimate is shown before a matching analysis is launched." : "Aucun chiffrage n'est affiché avant le lancement d'une analyse correspondante."}</h4>
                            )}
                            <p>{model.analysisEstimateStatusMessage || (canLaunchBudgetAnalysisFromRetainedDecision
                                ? (language === "en"
                                    ? "The retained visual direction is ready. Use it as the model photo, then complete or refresh the current-room analysis from the same flow."
                                    : "La direction visuelle retenue est prête. Utilise-la comme photo modèle, puis complète ou relance l'analyse de la pièce actuelle dans le même flux.")
                                : (language === "en"
                                    ? "Launch a new photo analysis to compute a case-specific estimate tied to the active photos, plan, and chantier measurements."
                                    : "Lance une nouvelle analyse photo pour calculer un chiffrage propre aux photos actives, au plan et aux mesures chantier saisies."))}</p>
                            <div className="generation-actions compact-actions">
                                <button className="generate-button" onClick={canLaunchBudgetAnalysisFromRetainedDecision ? actions.onUseRetainedDecisionAsBudgetModel : actions.onOpenBudgetAnalysisPanel} type="button">
                                    {canLaunchBudgetAnalysisFromRetainedDecision
                                        ? (language === "en" ? "Analyze from the retained visual" : "Analyser depuis le visuel retenu")
                                        : (language === "en" ? "Open analysis workspace" : "Ouvrir l'espace analyse")}
                                </button>
                                <button className="secondary-action-button" onClick={actions.onBypassSubmissionAnalysis} type="button">
                                    {language === "en" ? "Quick estimate without photo" : "Estimation rapide sans photo"}
                                </button>
                                {actions.onPrepareEstimateFromPlan ? (
                                    <button className="secondary-action-button" onClick={actions.onPrepareEstimateFromPlan} type="button" title={language === "en" ? "Build the estimate directly from materials and quantities of the plan (every line stays editable)." : "Construit l'estimé directement depuis les matériaux et quantités du plan (chaque ligne reste éditable)."}>
                                        {language === "en" ? "Estimate from the plan" : "Estimer depuis le plan"}
                                    </button>
                                ) : null}
                                <button className="secondary-action-button studio-swap-photo-btn" onClick={() => swapPhotoInputRef.current?.click()} type="button">
                                    {model.activeReferencePhotoDataUrl
                                        ? (language === "en" ? "Change reference photo" : "Changer la photo de référence")
                                        : (language === "en" ? "Import a reference photo" : "Importer une photo de référence")}
                                </button>
                                {canLaunchBudgetAnalysisFromRetainedDecision ? (
                                    <button className="secondary-action-button" onClick={actions.onOpenGeneratePanel} type="button">
                                        {language === "en" ? "Back to choice workspace" : "Retour à l'espace choix"}
                                    </button>
                                ) : null}
                            </div>
                        </div>
                    ) : null}
                    {model.hasSubmissionAnalysis && !isBudgetTightened ? (
                        <div className="empty-state-card empty-state-card-studio">
                            <p className="panel-eyebrow">{isEstimateHeldForMeasurements
                                ? (language === "en" ? "Measurement gate" : "Verrou de mesures")
                                : (language === "en" ? "Budget tightening" : "Affinage budget")}</p>
                            <h4>{isEstimateHeldForMeasurements
                                ? (language === "en" ? "The budget stays hidden until the room envelope is confirmed." : "Le budget reste masqué tant que l'enveloppe de la pièce n'est pas confirmée.")
                                : (language === "en" ? "The first budget is already visible. Add chantier dimensions and confirm the material board to tighten it." : "Le premier budget est déjà visible. Ajoute les dimensions chantier et confirme la planche matériaux pour le resserrer.")}</h4>
                            <p>{isEstimateHeldForMeasurements
                                ? (language === "en"
                                    ? "The app can already read a draft baseline from the active plan. Confirm that envelope in Budget before the first amount is revealed."
                                    : "L'app peut déjà lire une base brouillon depuis le plan actif. Confirme cette enveloppe dans Budget avant de révéler le premier montant.")
                                : (language === "en"
                                    ? "The analysis context is already good. These confirmations now serve to move from a first working budget to a tighter, more defensible number."
                                    : "Le contexte d'analyse est déjà bon. Ces confirmations servent maintenant à passer d'un premier budget de travail à un montant plus serré et plus défendable.")}</p>
                            <div className="studio-validation-card studio-readiness-card">
                                <strong>{isEstimateHeldForMeasurements
                                    ? (language === "en" ? "What unlocks the first budget" : "Ce qui débloque le premier budget")
                                    : (language === "en" ? "What still sharpens the budget" : "Ce qui affine encore le budget")}</strong>
                                <ul className="studio-validation-list studio-readiness-list">
                                    <li className={hasRequiredMeasurements && !isUsingTypicalDefaults ? "studio-readiness-item is-complete" : isUsingTypicalDefaults ? "studio-readiness-item is-approximate" : "studio-readiness-item"}>
                                        <span className="studio-readiness-state">{hasRequiredMeasurements && !isUsingTypicalDefaults ? (language === "en" ? "Done" : "Fait") : isUsingTypicalDefaults ? (language === "en" ? "Approx" : "Approx") : (language === "en" ? "Pending" : "À faire")}</span>
                                        <span>{measurementChecklistCopy}</span>
                                    </li>
                                    <li className={hasValidatedMaterialBoard ? "studio-readiness-item is-complete" : "studio-readiness-item"}>
                                        <span className="studio-readiness-state">{hasValidatedMaterialBoard ? (language === "en" ? "Done" : "Fait") : (language === "en" ? "Pending" : "À faire")}</span>
                                        <span>{language === "en" ? "Lock the material board once the analyzed finishes look right." : "Verrouiller la planche matériaux une fois les finis analysés confirmés."}</span>
                                    </li>
                                    <li className={hasDetailedMeasurements ? "studio-readiness-item is-complete is-optional" : "studio-readiness-item is-optional"}>
                                        <span className="studio-readiness-state">{hasDetailedMeasurements ? (language === "en" ? "Added" : "Ajouté") : (language === "en" ? "Optional" : "Optionnel")}</span>
                                        <span>{language === "en" ? "Add detailed countertop, cabinet, or tile measurements if you need a tighter result." : "Ajoute les mesures détaillées comptoir, armoires ou tuiles si tu veux resserrer encore le résultat."}</span>
                                    </li>
                                </ul>
                                {!hasValidatedMaterialBoard ? (
                                    <div className="generation-actions compact-actions">
                                        <button className="secondary-action-button" onClick={actions.onOpenDesignPanel} type="button">
                                            {language === "en" ? "Open finishes" : "Ouvrir les finitions"}
                                        </button>
                                    </div>
                                ) : null}
                            </div>
                        </div>
                    ) : null}
                    {model.hasSubmissionAnalysis && !model.hasFreshSubmissionAnalysis ? (
                        <div className="empty-state-card empty-state-card-studio">
                            <p className="panel-eyebrow">{language === "en" ? "Recalculation recommended" : "Recalcul recommandé"}</p>
                            <h4>{language === "en" ? "The last estimate remains visible, but the current photos, plan, or chantier measurements no longer match it exactly." : "Le dernier chiffrage reste visible, mais les photos, le plan ou les mesures chantier actuels ne correspondent plus exactement."}</h4>
                            <p>{model.analysisEstimateStatusMessage || (language === "en" ? "Launch a new photo analysis to refresh the estimate and work description for the current case." : "Relance une nouvelle analyse photo pour rafraîchir le chiffrage et la description des travaux pour le cas courant.")}</p>
                            <div className="generation-actions compact-actions">
                                <button className="generate-button" onClick={canLaunchBudgetAnalysisFromRetainedDecision ? actions.onUseRetainedDecisionAsBudgetModel : actions.onOpenBudgetAnalysisPanel} type="button">
                                    {canLaunchBudgetAnalysisFromRetainedDecision
                                        ? (language === "en" ? "Refresh from the retained visual" : "Rafraîchir depuis le visuel retenu")
                                        : (language === "en" ? "Open analysis workspace" : "Ouvrir l'espace analyse")}
                                </button>
                                <button className="secondary-action-button studio-swap-photo-btn" onClick={() => swapPhotoInputRef.current?.click()} type="button">
                                    {language === "en" ? "Change reference photo" : "Changer la photo de référence"}
                                </button>
                            </div>
                        </div>
                    ) : null}
                    {estimateTrustCards.length > 0 && !isEstimateHeldForMeasurements ? (
                        <details className="studio-trust-cards-drawer" open={isUsingTypicalDefaults}>
                            <summary className="studio-trust-cards-summary">
                                <span>{language === "en" ? "Estimate basis" : "Base de chiffrage"}</span>
                                <span className="studio-trust-cards-summary-count">{estimateTrustCards.length} {language === "en" ? "signals" : "signaux"}</span>
                            </summary>
                            <div className="studio-client-commitment-grid">
                                {isUsingTypicalDefaults ? (
                                    <article className="studio-client-commitment-card" style={{ borderLeft: "3px solid #f0ad4e", background: "rgba(240, 173, 78, 0.08)" }}>
                                        <span>{language === "en" ? "⚠ Approximate envelope" : "⚠ Enveloppe approximative"}</span>
                                        <strong>{language === "en" ? "Standard room dimensions used" : "Dimensions standard utilisées"}</strong>
                                        <p>{language === "en"
                                            ? "This first budget is based on typical room dimensions. Enter actual measurements or draw the plan to tighten the estimate."
                                            : "Ce premier budget utilise des dimensions standard. Saisis les mesures réelles ou dessine le plan pour resserrer l'estimé."}</p>
                                    </article>
                                ) : null}
                                {estimateTrustCards.map((item) => (
                                    <article className="studio-client-commitment-card" key={`estimate-trust-${item.label}`}>
                                        <span>{item.label}</span>
                                        <strong>{item.value}</strong>
                                        {item.detail ? <p>{item.detail}</p> : null}
                                    </article>
                                ))}
                            </div>
                        </details>
                    ) : null}
                    {canShowEstimateContent ? (
                        <StudioHeroCard
                            budgetLabel={model.shouldFocusOnModificationEstimate && displayedModificationEstimate
                                ? formatLocalizedRange(language, helpers.formatCurrency(displayedModificationEstimate.low), helpers.formatCurrency(displayedModificationEstimate.high))
                                : clientBudgetHeadline}
                            ctaLabel={studioDeliveryPrimaryAction.heroLabel}
                            note={studioHeroNote}
                            onPrimaryAction={studioDeliveryPrimaryAction.usesPdfAction ? actions.onExportPresentationPdf : actions.onOpenGeneratePanel}
                            rangeLabel={tx(model.shouldFocusOnModificationEstimate ? "Cadrage ciblé" : (isBudgetTightened ? "Budget resserré" : "Budget de départ"))}
                            statusPill={tx(isContractorView ? (isBudgetTightened ? "Vue entrepreneur validée" : "Vue entrepreneur initiale") : (isBudgetTightened ? "Vue client validée" : "Vue client initiale"))}
                        />
                    ) : null}
                    {canShowEstimateContent ? (
                        <div className="estimate-summary-grid estimate-summary-grid-compact studio-summary-strip">
                            <div className="estimate-total-card">
                                <span className="estimate-total-label">{tx("Vue")}</span>
                                <strong className="estimate-total-value studio-summary-value">{tx(model.shouldFocusOnModificationEstimate ? "Ciblée" : "Complète")}</strong>
                            </div>
                            <div className="estimate-total-card estimate-total-card-featured">
                                <span className="estimate-total-label">{tx("Repère principal")}</span>
                                <strong className="estimate-total-value studio-summary-value">
                                    {model.shouldFocusOnModificationEstimate && displayedModificationEstimate
                                        ? formatLocalizedRange(language, helpers.formatCurrency(displayedModificationEstimate.low), helpers.formatCurrency(displayedModificationEstimate.high))
                                        : clientBudgetHeadline}
                                </strong>
                            </div>
                            <div className="estimate-total-card">
                                <span className="estimate-total-label">{tx("Sortie")}</span>
                                <strong className="estimate-total-value studio-summary-value">{isBudgetTightened
                                    ? (model.hasGeneratedImageEstimate ? (language === "en" ? "Tightened PDF + brief + materials" : "PDF resserré + brief + matériaux") : (language === "en" ? "Tightened estimate + brief + materials" : "Estimé resserré + brief + matériaux"))
                                    : (model.hasGeneratedImageEstimate ? (language === "en" ? "Initial PDF + brief + materials" : "PDF initial + brief + matériaux") : (language === "en" ? "Initial estimate + brief + materials" : "Estimé initial + brief + matériaux"))}</strong>
                            </div>
                        </div>
                    ) : null}
                    {canShowEstimateContent ? (
                        <p className="input-help" style={{ textAlign: "center", fontSize: "11.5px", lineHeight: 1.5, margin: "6px 0 10px", color: "var(--muted-text, #9a8e7f)" }}>
                            {language === "en"
                                ? "These estimates are for informational and planning purposes only. They do not replace a formal quote from a licensed contractor following a site visit."
                                : "Ces estimations sont à titre indicatif et de planification uniquement. Elles ne remplacent pas une soumission formelle d'un entrepreneur licencié suite à une visite de chantier."}
                        </p>
                    ) : null}
                    {isContractorView ? (
                        <StudioDisclosure
                            caption={`${config.pricingTiers?.[model.pricingTier]?.label || (language === "en" ? "Pricing tier" : "Gamme de prix")} • ${model.activePropertyContext?.postalCode || model.activePropertyContext?.city || "Montreal"} • ${model.activePropertyContext?.supplierRadiusKm || 50} km`}
                            className="studio-calibration-disclosure"
                            defaultOpen={!canShowEstimateContent}
                            title={language === "en" ? "Estimate calibration context" : "Contexte de calibration"}
                            tone="secondary"
                        >
                        <div className="estimate-adjustment-card countertop-measurement-card">
                            <div className="estimate-breakdown-header">
                                <p className="comparison-title">{language === "en" ? "Estimate calibration context" : "Contexte de calibration"}</p>
                                <p className="estimate-breakdown-total">{language === "en" ? "Contractor only" : "Entrepreneur seulement"}</p>
                            </div>
                            <p className="input-help estimate-adjustment-note">{language === "en" ? "These settings drive the backend regional profile, borough-sensitive permit prompts, and logistics allowances used by targeted budgets." : "Ces réglages pilotent le profil régional backend, les rappels de permis sensibles à l'arrondissement et les provisions logistiques utilisées par les chiffrages ciblés."}</p>
                            <div className="options-grid">
                                <div className="field">
                                    <label htmlFor="pricing-tier">{language === "en" ? "Montreal price range" : "Gamme de prix Montréal"}</label>
                                    <select
                                        id="pricing-tier"
                                        onChange={(event) => actions.onPricingTierChange(event.target.value)}
                                        value={model.pricingTier}
                                    >
                                        {Object.values(config.pricingTiers).map((tier) => (
                                            <option key={tier.id} value={tier.id}>{tier.label}</option>
                                        ))}
                                    </select>
                                </div>
                                <div className="field">
                                    <label htmlFor="property-type">{language === "en" ? "Property type" : "Type de propriété"}</label>
                                    <select
                                        id="property-type"
                                        onChange={(event) => actions.onPropertyContextChange("propertyType", event.target.value)}
                                        value={model.activePropertyContext?.propertyType || "default"}
                                    >
                                        <option value="default">{language === "en" ? "Default" : "Par défaut"}</option>
                                        <option value="condo">{language === "en" ? "Condo" : "Condo"}</option>
                                        <option value="house">{language === "en" ? "House" : "Maison"}</option>
                                    </select>
                                </div>
                                <div className="field">
                                    <label htmlFor="occupancy-state">{language === "en" ? "Occupancy" : "Occupation"}</label>
                                    <select
                                        id="occupancy-state"
                                        onChange={(event) => actions.onPropertyContextChange("occupancyState", event.target.value)}
                                        value={model.activePropertyContext?.occupancyState || "default"}
                                    >
                                        <option value="default">{language === "en" ? "Default" : "Par défaut"}</option>
                                        <option value="occupied">{language === "en" ? "Occupied" : "Occupé"}</option>
                                        <option value="vacant">{language === "en" ? "Vacant" : "Vacant"}</option>
                                    </select>
                                </div>
                                <div className="field">
                                    <label htmlFor="construction-period">{language === "en" ? "Construction period" : "Période de construction"}</label>
                                    <select
                                        id="construction-period"
                                        onChange={(event) => actions.onPropertyContextChange("constructionPeriod", event.target.value)}
                                        value={model.activePropertyContext?.constructionPeriod || "unknown"}
                                    >
                                        <option value="unknown">{language === "en" ? "Unknown / to confirm" : "Inconnue / à confirmer"}</option>
                                        <option value="pre-1960">{language === "en" ? "Before 1960" : "Avant 1960"}</option>
                                        <option value="1960-1989">{language === "en" ? "1960 to 1989" : "1960 à 1989"}</option>
                                        <option value="1990-plus">{language === "en" ? "1990 and later" : "1990 et plus"}</option>
                                    </select>
                                </div>
                                <div className="field">
                                    <label htmlFor="property-region">{language === "en" ? "Region" : "Région"}</label>
                                    <input
                                        id="property-region"
                                        onChange={(event) => actions.onPropertyContextChange("region", event.target.value)}
                                        type="text"
                                        value={model.activePropertyContext?.region || "Grand Montreal"}
                                    />
                                </div>
                                <div className="field">
                                    <label htmlFor="property-city">{language === "en" ? "City" : "Ville"}</label>
                                    <input
                                        id="property-city"
                                        onChange={(event) => actions.onPropertyContextChange("city", event.target.value)}
                                        placeholder={language === "en" ? "Montreal, Quebec, Sherbrooke..." : "Montreal, Quebec, Sherbrooke..."}
                                        type="text"
                                        value={model.activePropertyContext?.city || "Montreal"}
                                    />
                                </div>
                                <div className="field">
                                    <label htmlFor="property-postal-code">{language === "en" ? "Jobsite postal code" : "Code postal chantier"}</label>
                                    <input
                                        id="property-postal-code"
                                        maxLength="7"
                                        onChange={(event) => actions.onPropertyContextChange("postalCode", event.target.value)}
                                        placeholder={language === "en" ? "H2X 1Y4" : "H2X 1Y4"}
                                        spellCheck={false}
                                        type="text"
                                        value={model.activePropertyContext?.postalCode || ""}
                                    />
                                </div>
                                <div className="field">
                                    <label htmlFor="property-borough">{language === "en" ? "Montreal borough" : "Arrondissement Montréal"}</label>
                                    <input
                                        id="property-borough"
                                        onChange={(event) => actions.onPropertyContextChange("borough", event.target.value)}
                                        placeholder={language === "en" ? "Rosemont-La Petite-Patrie" : "Rosemont-La Petite-Patrie"}
                                        type="text"
                                        value={model.activePropertyContext?.borough || ""}
                                    />
                                </div>
                                <div className="field">
                                    <label htmlFor="property-protected-sector">{language === "en" ? "Protected-sector context" : "Contexte secteur protégé"}</label>
                                    <select
                                        id="property-protected-sector"
                                        onChange={(event) => actions.onPropertyContextChange("protectedSectorState", event.target.value)}
                                        value={model.activePropertyContext?.protectedSectorState || "default"}
                                    >
                                        <option value="default">{language === "en" ? "Default / not flagged" : "Par défaut / non signalé"}</option>
                                        <option value="protected">{language === "en" ? "Protected or significant sector" : "Secteur protégé ou significatif"}</option>
                                        <option value="heritage">{language === "en" ? "Heritage building" : "Bâtiment patrimonial"}</option>
                                        <option value="ppu">{language === "en" ? "PPU / special planning sector" : "PPU / secteur de planification"}</option>
                                    </select>
                                </div>
                                <div className="field">
                                    <label htmlFor="renovation-scope">{language === "en" ? "Renovation scope" : "Envergure de la rénovation"}</label>
                                    <select
                                        id="renovation-scope"
                                        onChange={(event) => actions.onPropertyContextChange("renovationScope", event.target.value)}
                                        value={model.activePropertyContext?.renovationScope || "auto"}
                                    >
                                        <option value="auto">{language === "en" ? "Auto (detect from analysis)" : "Auto (détecté par l'analyse)"}</option>
                                        <option value="cosmetic">{language === "en" ? "Cosmetic — paint, trim, hardware" : "Cosmétique — peinture, moulures, quincaillerie"}</option>
                                        <option value="fixture-swap">{language === "en" ? "Fixture swap — vanity, faucet, lighting" : "Remplacement — vanité, robinetterie, éclairage"}</option>
                                        <option value="partial">{language === "en" ? "Partial — cabinets, counters, backsplash" : "Partielle — armoires, comptoirs, dosseret"}</option>
                                        <option value="full">{language === "en" ? "Full gut — layout, plumbing, electrical" : "Complète — layout, plomberie, électricité"}</option>
                                    </select>
                                </div>
                                <div className="field">
                                    <label htmlFor="plumbing-scope">{language === "en" ? "Plumbing scope" : "Portée plomberie"}</label>
                                    <select
                                        id="plumbing-scope"
                                        onChange={(event) => actions.onPropertyContextChange("plumbingScope", event.target.value)}
                                        value={model.activePropertyContext?.plumbingScope || "auto"}
                                    >
                                        <option value="auto">{language === "en" ? "Auto (detect from analysis)" : "Auto (détecté par l'analyse)"}</option>
                                        <option value="none">{language === "en" ? "None — no plumbing work" : "Aucune — pas de plomberie"}</option>
                                        <option value="fixtures-only">{language === "en" ? "Fixtures only — swap faucet, drain, supply" : "Appareils seuls — robinet, drain, alimentation"}</option>
                                        <option value="partial-relocation">{language === "en" ? "Partial relocation — move 1-2 fixtures" : "Déplacement partiel — 1-2 appareils déplacés"}</option>
                                        <option value="full-relocation">{language === "en" ? "Full relocation — reroute pipes, new layout" : "Déplacement complet — rerouter tuyaux, nouveau plan"}</option>
                                    </select>
                                </div>
                                <div className="field">
                                    <label htmlFor="electrical-scope">{language === "en" ? "Electrical scope" : "Portée électricité"}</label>
                                    <select
                                        id="electrical-scope"
                                        onChange={(event) => actions.onPropertyContextChange("electricalScope", event.target.value)}
                                        value={model.activePropertyContext?.electricalScope || "auto"}
                                    >
                                        <option value="auto">{language === "en" ? "Auto (detect from analysis)" : "Auto (détecté par l'analyse)"}</option>
                                        <option value="none">{language === "en" ? "None — no electrical work" : "Aucune — pas d'électricité"}</option>
                                        <option value="fixtures-only">{language === "en" ? "Fixtures only — swap lights, outlets" : "Appareils seuls — luminaires, prises"}</option>
                                        <option value="partial-relocation">{language === "en" ? "Partial — add circuits, move some outlets" : "Partiel — ajout circuits, déplacer prises"}</option>
                                        <option value="full-relocation">{language === "en" ? "Full rewire — new panel, all circuits" : "Refaire au complet — panneau, tous circuits"}</option>
                                    </select>
                                </div>
                                <div className="field">
                                    <label htmlFor="property-supplier-radius">{language === "en" ? "Merchant radius (km)" : "Rayon marchands (km)"}</label>
                                    <input
                                        id="property-supplier-radius"
                                        min="10"
                                        max="250"
                                        onChange={(event) => actions.onPropertyContextChange("supplierRadiusKm", event.target.value)}
                                        step="5"
                                        type="number"
                                        value={model.activePropertyContext?.supplierRadiusKm || 50}
                                    />
                                </div>
                            </div>
                            {activeMerchantCategoryRecommendations.categories.length > 0 ? (
                                <div className="studio-calibration-merchant-directory">
                                    <div className="studio-calibration-merchant-directory-header">
                                        <div>
                                            <p className="comparison-title">{language === "en" ? "Local merchant network" : "Reseau marchand local"}</p>
                                            <p className="input-help estimate-adjustment-note">
                                                {activeMerchantCategoryRecommendations.selectedCity
                                                    ? (language === "en"
                                                        ? `Suggested around ${activeMerchantCategoryRecommendations.selectedCity} from the jobsite city or postal code.`
                                                        : `Suggestions autour de ${activeMerchantCategoryRecommendations.selectedCity} a partir de la ville ou du code postal du chantier.`)
                                                    : (language === "en"
                                                        ? "Add a city or postal code to tighten local merchant recommendations."
                                                        : "Ajoute une ville ou un code postal pour resserrer les recommandations marchandes locales.")}
                                            </p>
                                        </div>
                                    </div>
                                    <div className="studio-calibration-merchant-directory-grid">
                                        {activeMerchantCategoryRecommendations.categories.map((category) => (
                                            <section className="studio-calibration-merchant-card" key={category.key}>
                                                <div className="studio-calibration-merchant-card-header">
                                                    <strong>{category.label}</strong>
                                                    <span>{category.hasLocalEntries
                                                        ? (language === "en" ? "Local" : "Local")
                                                        : (language === "en" ? "Province fallback" : "Relais provincial")}</span>
                                                </div>
                                                <div className="studio-calibration-merchant-links">
                                                    {category.entries.map((entry) => (
                                                        <a
                                                            className="studio-calibration-merchant-link"
                                                            href={entry.website}
                                                            key={entry.id}
                                                            rel="noreferrer"
                                                            target="_blank"
                                                        >
                                                            <span className="studio-calibration-merchant-link-label">{entry.label}</span>
                                                            <span className="studio-calibration-merchant-link-meta">{[entry.localityLabel, entry.distanceLabel, entry.postalCode].filter(Boolean).join(" • ")}</span>
                                                        </a>
                                                    ))}
                                                </div>
                                            </section>
                                        ))}
                                    </div>
                                </div>
                            ) : null}
                        </div>
                        </StudioDisclosure>
                    ) : (
                        <p className="input-help estimate-adjustment-note">{tx("Version partagée: réglages internes masqués.")}</p>
                    )}
                    {canShowEstimateContent && isContractorView ? (
                        <StudioDisclosure caption={language === "en" ? "Terms, exclusions, and commercial settings grouped in one block." : "Conditions, exclusions et réglages commerciaux réunis dans un seul bloc."} title={language === "en" ? "Submission frame" : "Cadre de soumission"} tone="secondary">
                            <div className="estimate-adjustment-card">
                                <div className="estimate-breakdown-header">
                                    <p className="comparison-title">{language === "en" ? "Configurable exclusions" : "Exclusions configurables"}</p>
                                </div>
                                <p className="input-help estimate-adjustment-note">{language === "en" ? "These exclusions are repeated in the shared summary and the PDF." : "Exclusions reprises dans le résumé partagé et le PDF."}</p>
                                <div className="estimate-checkbox-list">
                                    {(config.projectExclusionOptions[model.targetRoomKind] || []).map((option) => (
                                        <label className="estimate-checkbox-item" key={option.key}>
                                            <input
                                                checked={Boolean(model.activeProjectExclusionState[option.key])}
                                                onChange={(event) => actions.onProjectExclusionToggle(option.key, event.target.checked)}
                                                type="checkbox"
                                            />
                                            <span>{option.label}</span>
                                        </label>
                                    ))}
                                </div>
                                <div className="field field-full estimate-inline-field">
                                    <label htmlFor="project-exclusions-custom">{language === "en" ? "Other exclusions" : "Autres exclusions"}</label>
                                    <textarea
                                        id="project-exclusions-custom"
                                        onChange={(event) => actions.onProjectExclusionCustomText(event.target.value)}
                                        placeholder={language === "en" ? "One exclusion per line, for example: special permits or after-hours work." : "Une exclusion par ligne, par exemple : permis spéciaux ou travaux hors heures normales."}
                                        rows="3"
                                        value={model.activeProjectExclusionState.customText}
                                    />
                                </div>
                            </div>
                            <div className="estimate-adjustment-card">
                                <div className="estimate-breakdown-header">
                                    <p className="comparison-title">{language === "en" ? "Shared terms" : "Conditions partagées"}</p>
                                </div>
                                <p className="input-help estimate-adjustment-note">{language === "en" ? "Warranty, timeline, and payment settings for the shared version." : "Garantie, délais et paiements pour la version partagée."}</p>
                                <div className="estimate-form-grid">
                                    <div className="field">
                                        <label htmlFor="client-warranty">{language === "en" ? "Warranty" : "Garantie"}</label>
                                        <input id="client-warranty" onChange={(event) => actions.onClientTermChange("warranty", event.target.value)} type="text" value={model.activeClientTermsState.warranty} />
                                    </div>
                                    <div className="field">
                                        <label htmlFor="client-timeline">{language === "en" ? "Timeline" : "Délais"}</label>
                                        <input id="client-timeline" onChange={(event) => actions.onClientTermChange("timeline", event.target.value)} type="text" value={model.activeClientTermsState.timeline} />
                                    </div>
                                    <div className="field">
                                        <label htmlFor="client-deposit">{language === "en" ? "Deposit %" : "Dépôt %"}</label>
                                        <input id="client-deposit" min="0" onChange={(event) => actions.onClientTermChange("depositPercent", event.target.value)} step="1" type="number" value={model.activeClientTermsState.depositPercent} />
                                    </div>
                                    <div className="field">
                                        <label htmlFor="client-progress">{language === "en" ? "Start %" : "Début %"}</label>
                                        <input id="client-progress" min="0" onChange={(event) => actions.onClientTermChange("progressPercent", event.target.value)} step="1" type="number" value={model.activeClientTermsState.progressPercent} />
                                    </div>
                                    <div className="field">
                                        <label htmlFor="client-substantial">{language === "en" ? "Mid-project %" : "Mi-chantier %"}</label>
                                        <input id="client-substantial" min="0" onChange={(event) => actions.onClientTermChange("substantialPercent", event.target.value)} step="1" type="number" value={model.activeClientTermsState.substantialPercent} />
                                    </div>
                                    <div className="field">
                                        <label htmlFor="client-final">{language === "en" ? "Final %" : "Fin %"}</label>
                                        <input id="client-final" min="0" onChange={(event) => actions.onClientTermChange("finalPercent", event.target.value)} step="1" type="number" value={model.activeClientTermsState.finalPercent} />
                                    </div>
                                    <div className="field field-full">
                                        <label htmlFor="client-note">{language === "en" ? "Terms" : "Conditions"}</label>
                                        <textarea id="client-note" onChange={(event) => actions.onClientTermChange("note", event.target.value)} rows="3" value={model.activeClientTermsState.note} />
                                    </div>
                                </div>
                            </div>
                            <div className="estimate-adjustment-card">
                                <div className="estimate-breakdown-header">
                                    <p className="comparison-title">{language === "en" ? "Company overhead, profit, and reserve" : "Frais généraux, profit et réserve chantier"}</p>
                                </div>
                                <p className="input-help estimate-adjustment-note">{language === "en" ? "Applied as explicit business items so the submission reads like a real contractor estimate." : "Appliqués comme postes d'entreprise explicites pour que la soumission se lise comme un vrai estimé d'entrepreneur."}</p>
                                <label className="countertop-measurement-toggle">
                                    <input
                                        checked={model.activeCommercialAdjustmentState.enabled}
                                        onChange={(event) => actions.onCommercialAdjustmentChange("enabled", event.target.checked)}
                                        type="checkbox"
                                    />
                                    <span>{language === "en" ? "Enable company business frame" : "Activer le cadre entreprise"}</span>
                                </label>
                                <div className="estimate-form-grid">
                                    <div className="field">
                                        <label htmlFor="commercial-overhead">{language === "en" ? "Overhead %" : "Frais généraux %"}</label>
                                        <input id="commercial-overhead" min="0" onChange={(event) => actions.onCommercialAdjustmentChange("overheadPercent", event.target.value)} step="0.5" type="number" value={model.activeCommercialAdjustmentState.overheadPercent} />
                                    </div>
                                    <div className="field">
                                        <label htmlFor="commercial-profit">{language === "en" ? "Profit %" : "Profit %"}</label>
                                        <input id="commercial-profit" min="0" onChange={(event) => actions.onCommercialAdjustmentChange("profitPercent", event.target.value)} step="0.5" type="number" value={model.activeCommercialAdjustmentState.profitPercent} />
                                    </div>
                                    <div className="field">
                                        <label htmlFor="commercial-reserve">{language === "en" ? "Site reserve %" : "Réserve chantier %"}</label>
                                        <input id="commercial-reserve" min="0" onChange={(event) => actions.onCommercialAdjustmentChange("reservePercent", event.target.value)} step="0.5" type="number" value={model.activeCommercialAdjustmentState.reservePercent} />
                                    </div>
                                </div>
                            </div>
                        </StudioDisclosure>
                    ) : null}

                    {!canShowEstimateContent ? null : (model.shouldFocusOnModificationEstimate && !isContractorView) ? (
                        <p className="input-help estimate-adjustment-note">{language === "en" ? "Targeted mode: only the changes are counted." : "Mode ciblé: seuls les changements sont comptés."}</p>
                    ) : (
                        <>
                            <p className="comparison-title">{model.activeEstimate.scopeLabel}</p>
                            {activeEstimateMetaPills.length > 0 ? (
                                <div className="studio-compact-pill-list studio-compact-pill-list-budget">
                                    {activeEstimateMetaPills.map((item) => (
                                        <span className="studio-compact-pill" key={item}>{item}</span>
                                    ))}
                                </div>
                            ) : null}
                            <div className="estimate-adjustment-card estimate-client-card">
                                <div className="estimate-breakdown-header">
                                    <div>
                                        <p className="comparison-title">{language === "en" ? "Recommended shared budget" : "Budget partagé conseillé"}</p>
                                        <p className="input-help" style={{ marginTop: "0.1rem", opacity: 0.65, fontSize: "0.72rem" }}>{language === "en" ? "Planning range · Varies with site conditions" : "Fourchette de planification · Varie selon les conditions du chantier"}</p>
                                    </div>
                                    <p className="estimate-breakdown-total">{clientBudgetHeadline}</p>
                                </div>
                                <p className="input-help estimate-adjustment-note">{compactClientBudgetNote}</p>
                                {model.activeClientBudgetScenario?.wasClamped ? (
                                    <p className="input-help estimate-adjustment-note" style={{ color: "var(--accent-yellow, #f5a623)", marginTop: "0.25rem" }}>
                                        {model.activeClientBudgetScenario.clampNote}
                                    </p>
                                ) : null}
                                <div className="estimate-summary-grid estimate-summary-grid-compact">
                                    <div className="estimate-total-card">
                                        <span className="estimate-total-label">{language === "en" ? "Start" : "Départ"}</span>
                                        <strong className="estimate-total-value">{helpers.formatCurrency(model.activeClientBudgetScenario.low)}</strong>
                                    </div>
                                    <div className="estimate-total-card estimate-total-card-featured">
                                            <span className="estimate-total-label">{showClientRangeOnly ? (language === "en" ? "High" : "Haut") : (language === "en" ? "Target" : "Cible")}</span>
                                            <strong className="estimate-total-value">{helpers.formatCurrency(showClientRangeOnly ? model.activeClientBudgetScenario.high : (model.activeClientBudgetScenario.target || model.activeClientBudgetScenario.mid || model.activeClientBudgetScenario.high))}</strong>
                                    </div>
                                    <div className="estimate-total-card">
                                            <span className="estimate-total-label">{model.activeClientBudgetScenario.isPrecise ? (language === "en" ? "Confirmed amount" : "Montant confirmé") : (language === "en" ? "Client range" : "Fourchette client")}</span>
                                            <strong className="estimate-total-value">{model.activeClientBudgetScenario.isPrecise ? helpers.formatCurrency(model.activeClientBudgetScenario.target || model.activeClientBudgetScenario.mid || model.activeClientBudgetScenario.high) : formatLocalizedRange(language, helpers.formatCurrency(model.activeClientBudgetScenario.low), helpers.formatCurrency(model.activeClientBudgetScenario.high))}</strong>
                                    </div>
                                </div>
                                <p className="input-help" style={{ marginTop: "0.6rem", opacity: 0.55, fontSize: "0.7rem", lineHeight: 1.4 }}>
                                    {language === "en"
                                        ? "This estimate is a planning aid, not a formal quote. Actual costs depend on existing site conditions, unforeseen work, and final selections."
                                        : "Cet estimé est un outil de planification et ne constitue pas une soumission. Les coûts réels dépendent de l'état du chantier, des imprévus et des choix finaux."}
                                </p>
                            </div>
                            {compactActiveEstimateBudgetRouteCards.length > 0 ? (
                                <div className="studio-client-commitment-grid studio-budget-route-grid">
                                    {compactActiveEstimateBudgetRouteCards.map((item) => (
                                        <article className="studio-client-commitment-card studio-budget-route-card" key={`estimate-route-${item.id}`}>
                                            <div className="studio-budget-route-topline">
                                                <span className="studio-budget-route-label">{item.label}</span>
                                                {item.badge ? <span className="studio-budget-route-badge">{item.badge}</span> : null}
                                            </div>
                                            <strong>{item.value}</strong>
                                            <p>{item.detail}</p>
                                        </article>
                                    ))}
                                </div>
                            ) : null}
                            {activeEstimateScenarios ? (
                                <EstimateScenarioBlock scenarios={activeEstimateScenarios} language={language} />
                            ) : null}
                            {isContractorView ? (
                                <EstimateAssumptionsPanel estimate={model.activeEstimate} language={language} />
                            ) : null}
                            {isClientView ? (
                                <div className="studio-client-commitment-grid">
                                    {clientCommitmentCards.map((item) => (
                                        <article className="studio-client-commitment-card" key={item.label}>
                                            <span>{item.label}</span>
                                            <strong>{item.value}</strong>
                                            <p>{item.detail}</p>
                                        </article>
                                    ))}
                                </div>
                            ) : null}
                            {hasContractorPricingRows ? (
                                <div className="estimate-adjustment-card estimate-premium-table-card">
                                    <div className="estimate-breakdown-header">
                                        <p className="comparison-title">{language === "en" ? "Estimated pre-submission" : "Pré-soumission estimée"}</p>
                                        <div className="estimate-premium-table-toolbar">
                                            <p className="estimate-breakdown-total">{helpers.formatCurrency(contractorPricingDraft.exactTotal)}</p>
                                            <button
                                                className={contractorPricingDraft.isConfirmed ? "secondary-action-button estimate-premium-table-confirm is-confirmed" : "secondary-action-button estimate-premium-table-confirm"}
                                                onClick={actions.onConfirmContractorPricing}
                                                type="button"
                                            >
                                                {contractorPricingDraft.isConfirmed
                                                    ? (language === "en" ? "Price confirmed" : "Prix confirmé")
                                                    : (language === "en" ? "Confirm price" : "Confirmer prix")}
                                            </button>
                                            <button className="secondary-action-button estimate-premium-table-reset" onClick={() => actions.onResetContractorPricing("")} type="button">
                                                {language === "en" ? "Reset" : "Réinit. prix"}
                                            </button>
                                        </div>
                                    </div>
                                    <p className="input-help estimate-adjustment-note">{contractorPricingStatus}</p>
                                    <div className="estimate-summary-grid estimate-summary-grid-compact studio-premium-table-summary">
                                        <div className="estimate-total-card">
                                            <span className="estimate-total-label">{language === "en" ? "Lines" : "Postes"}</span>
                                            <strong className="estimate-total-value">{contractorPricingDraft.rows.length}</strong>
                                        </div>
                                        <div className="estimate-total-card estimate-total-card-featured">
                                            <span className="estimate-total-label">{language === "en" ? "Exact total" : "Total exact"}</span>
                                            <strong className="estimate-total-value">{helpers.formatCurrency(contractorPricingDraft.exactTotal)}</strong>
                                        </div>
                                        <div className="estimate-total-card">
                                            <span className="estimate-total-label">{language === "en" ? "State" : "Statut"}</span>
                                            <strong className="estimate-total-value studio-summary-value">{contractorPricingStateLabel}</strong>
                                        </div>
                                    </div>
                                    <StudioDisclosure
                                        caption={language === "en"
                                            ? `${contractorPricingDraft.rows.length} editable lines — adjust amounts per line or confirm the total.`
                                            : `${contractorPricingDraft.rows.length} lignes modifiables — ajustez les montants par poste ou confirmez le total.`}
                                        className="studio-premium-table-disclosure"
                                        defaultOpen={true}
                                        title={language === "en" ? "Line-by-line pricing editor" : "Éditeur de prix poste par poste"}
                                        tone="technical"
                                    >
                                    <div className="estimate-premium-table">
                                        <div className="estimate-premium-table-head">
                                            <span>No</span>
                                            <span>Type</span>
                                            <span>{language === "en" ? "Included line and detail" : "Poste et détail inclus"}</span>
                                            <span>{language === "en" ? "Suggested range" : "Fourchette suggérée"}</span>
                                            <span>{language === "en" ? "Proposed price" : "Prix proposé"}</span>
                                            <span></span>
                                        </div>
                                        {contractorPricingDraft.rows.map((item, index) => {
                                            const typeMeta = helpers.getEstimateCategoryTypeMeta(item.label, item);
                                            const customItemId = item.isCustom ? item.itemKey.replace("custom-", "") : null;

                                            return (
                                                <div className={item.isCustom ? "estimate-premium-table-row estimate-premium-table-row-custom" : "estimate-premium-table-row"} key={item.itemKey}>
                                                    <div className="estimate-premium-table-cell estimate-premium-table-cell-index">
                                                        <span className="estimate-premium-table-index">{String(index + 1).padStart(2, "0")}</span>
                                                    </div>
                                                    <div className="estimate-premium-table-cell estimate-premium-table-cell-type">
                                                        {item.isCustom ? (
                                                            <select
                                                                className="estimate-premium-badge-select"
                                                                onChange={(e) => actions.onContractorPricingCustomItemChange(customItemId, "categoryType", e.target.value)}
                                                                value={item.categoryType || "labor"}
                                                            >
                                                                <option value="labor">Main-d'oeuvre</option>
                                                                <option value="materials">Matériaux</option>
                                                                <option value="accessoires">Accessoires</option>
                                                            </select>
                                                        ) : (
                                                            <span className={`estimate-premium-badge estimate-premium-badge-${typeMeta.key}`}>{typeMeta.label}</span>
                                                        )}
                                                    </div>
                                                    <div className="estimate-premium-table-cell estimate-premium-table-cell-label">
                                                        {item.isCustom ? (
                                                            <ContractorLabelInput
                                                                itemKey={customItemId}
                                                                labelOverride={item.label}
                                                                language={language}
                                                                onCommit={(id, label) => actions.onContractorPricingCustomItemChange(id, "label", label)}
                                                                originalLabel={language === "en" ? "New custom line" : "Nouveau poste personnalisé"}
                                                            />
                                                        ) : (
                                                            <ContractorLabelInput
                                                                itemKey={item.itemKey}
                                                                labelOverride={item.labelOverride}
                                                                language={language}
                                                                onCommit={actions.onContractorPricingLabelChange}
                                                                originalLabel={item.label}
                                                            />
                                                        )}
                                                        {/* Chips BOM : qty + unité + catégorie copiés EXACTEMENT depuis le métré du plan */}
                                                        {item.bomQty && item.bomUnit ? (
                                                            <div className="estimate-premium-bom-chips">
                                                                <span className="estimate-premium-bom-chip estimate-premium-bom-chip-qty">
                                                                    {item.bomQtyDisplay || item.bomQty} {item.bomUnit}
                                                                </span>
                                                                {item.bomUnitPriceLow > 0 || item.bomUnitPriceHigh > 0 ? (
                                                                    <span className="estimate-premium-bom-chip estimate-premium-bom-chip-price">
                                                                        {Number(item.bomUnitPriceLow).toFixed(2)}–{Number(item.bomUnitPriceHigh).toFixed(2)} $/{item.bomUnit}
                                                                    </span>
                                                                ) : null}
                                                                {item.bomCategory ? (
                                                                    <span className="estimate-premium-bom-chip estimate-premium-bom-chip-cat">{item.bomCategory}</span>
                                                                ) : null}
                                                            </div>
                                                        ) : null}
                                                        {item.isCustom ? (
                                                            <ContractorNoteInput
                                                                defaultNote={language === "en" ? "Custom line item added by contractor." : "Poste personnalisé ajouté par l'entrepreneur."}
                                                                itemKey={customItemId}
                                                                language={language}
                                                                noteOverride={item.note}
                                                                onCommit={(id, note) => actions.onContractorPricingCustomItemChange(id, "note", note)}
                                                                originalNote=""
                                                            />
                                                        ) : (
                                                            <ContractorNoteInput
                                                                defaultNote={language === "en" ? "Detailed scope to be confirmed during the final site measure." : "Portée détaillée à confirmer au relevé final."}
                                                                itemKey={item.itemKey}
                                                                language={language}
                                                                noteOverride={item.noteOverride}
                                                                onCommit={actions.onContractorPricingNoteChange}
                                                                originalNote={item.note}
                                                            />
                                                        )}
                                                    </div>
                                                    <div className="estimate-premium-table-cell estimate-premium-table-cell-value">
                                                        {item.isCustom
                                                            ? <span className="estimate-line-value estimate-line-value-muted">—</span>
                                                            : <span className="estimate-line-value">{helpers.formatCostRange(item)}</span>}
                                                    </div>
                                                    <div className="estimate-premium-table-cell estimate-premium-table-cell-exact">
                                                        <div className="estimate-premium-table-input-heading">
                                                            <span>{language === "en" ? "Editable amount" : "Montant modifiable"}</span>
                                                            <strong>CAD</strong>
                                                        </div>
                                                        <label className="estimate-premium-table-input-wrap">
                                                            <span className="sr-only">{language === "en" ? `Proposed price for ${item.label}` : `Prix proposé pour ${item.label}`}</span>
                                                            {item.isCustom ? (
                                                                <ContractorPriceInput
                                                                    className="estimate-premium-table-input"
                                                                    exactAmount={item.exactAmount}
                                                                    hasDraftInput={item.hasDraftInput}
                                                                    itemKey={customItemId}
                                                                    manualAmountInput={item.manualAmountInput}
                                                                    onCommit={(id, value) => actions.onContractorPricingCustomItemChange(id, "amount", value)}
                                                                    suggestedExactAmount={0}
                                                                />
                                                            ) : (
                                                                <ContractorPriceInput
                                                                    className={item.isOutsideSuggestedRange ? "estimate-premium-table-input is-outside-range" : "estimate-premium-table-input"}
                                                                    exactAmount={item.exactAmount}
                                                                    hasDraftInput={item.hasDraftInput}
                                                                    itemKey={item.itemKey}
                                                                    manualAmountInput={item.manualAmountInput}
                                                                    onCommit={actions.onContractorPricingItemChange}
                                                                    suggestedExactAmount={item.suggestedExactAmount}
                                                                />
                                                            )}
                                                        </label>
                                                        {item.isCustom ? null : (
                                                            <div className="estimate-premium-table-input-meta">
                                                                <span>{language === "en" ? "Suggested base" : "Base suggérée"}: {helpers.formatCurrency(item.suggestedExactAmount)}</span>
                                                                {item.hasManualOverride ? (
                                                                    <button className="estimate-premium-table-inline-reset" onClick={() => actions.onResetContractorPricing(item.itemKey)} type="button">
                                                                        {language === "en" ? "Reset" : "Réinit."}
                                                                    </button>
                                                                ) : null}
                                                            </div>
                                                        )}
                                                        {item.isOutsideSuggestedRange ? <span className="estimate-premium-table-input-warning">{language === "en" ? "Custom amount outside the suggested range" : "Montant libre hors fourchette suggérée"}</span> : null}
                                                    </div>
                                                    <div className="estimate-premium-table-cell estimate-premium-table-cell-remove">
                                                        <button
                                                            className="estimate-premium-table-remove-button"
                                                            onClick={() => item.isCustom ? actions.onRemoveContractorPricingCustomItem(customItemId) : actions.onContractorPricingItemRemove(item.itemKey)}
                                                            title={language === "en" ? "Remove this line" : "Retirer ce poste"}
                                                            type="button"
                                                        >
                                                            ✕
                                                        </button>
                                                    </div>
                                                </div>
                                            );
                                        })}
                                        <div className="estimate-premium-table-row estimate-premium-table-total-row">
                                            <div className="estimate-premium-table-cell estimate-premium-table-cell-index" />
                                            <div className="estimate-premium-table-cell estimate-premium-table-cell-type" />
                                            <div className="estimate-premium-table-cell estimate-premium-table-cell-label estimate-premium-table-total-copy">
                                                <span className="estimate-line-label estimate-premium-table-total-label">{language === "en" ? "Pre-submission total to validate" : "Total pré-soumission à valider"}</span>
                                            </div>
                                            <div className="estimate-premium-table-cell estimate-premium-table-cell-value estimate-premium-table-total-value-wrap">
                                                <span className="estimate-line-value estimate-premium-table-total-value">{helpers.formatCostRange(model.activeEstimate.categoryBudgetTotals)}</span>
                                            </div>
                                            <div className="estimate-premium-table-cell estimate-premium-table-cell-exact estimate-premium-table-total-value-wrap">
                                                <span className="estimate-line-value estimate-premium-table-total-value">{helpers.formatCurrency(contractorPricingDraft.exactTotal)}</span>
                                            </div>
                                            <div className="estimate-premium-table-cell estimate-premium-table-cell-remove" />
                                        </div>
                                        <div className="estimate-premium-table-add-row">
                                            <button
                                                className="secondary-action-button estimate-premium-table-add-button"
                                                onClick={() => actions.onAddContractorPricingCustomItem("labor")}
                                                type="button"
                                            >
                                                {language === "en" ? "+ Add labor line" : "+ Ajouter poste main-d'oeuvre"}
                                            </button>
                                            <button
                                                className="secondary-action-button estimate-premium-table-add-button"
                                                onClick={() => actions.onAddContractorPricingCustomItem("materials")}
                                                type="button"
                                            >
                                                {language === "en" ? "+ Add materials line" : "+ Ajouter poste matériaux"}
                                            </button>
                                        </div>
                                        <div className="estimate-option-b-section">
                                            <label className="estimate-option-b-toggle">
                                                <input
                                                    checked={contractorPricingDraft.optionB?.enabled || false}
                                                    onChange={(e) => actions.onContractorPricingOptionBChange("enabled", e.target.checked)}
                                                    type="checkbox"
                                                />
                                                <span>{language === "en" ? "Add Option B (alternate scope/price)" : "Ajouter une Option B (variante de portée/prix)"}</span>
                                            </label>
                                            {contractorPricingDraft.optionB?.enabled ? (
                                                <div className="estimate-option-b-fields">
                                                    <label className="estimate-option-b-field">
                                                        <span className="estimate-option-b-field-label">{language === "en" ? "Option B title" : "Titre de l'option B"}</span>
                                                        <input
                                                            className="estimate-option-b-input"
                                                            onChange={(e) => actions.onContractorPricingOptionBChange("label", e.target.value)}
                                                            placeholder={language === "en" ? "e.g., Enhanced scope with upgraded finishes" : "ex. Portée élargie avec finis rehaussés"}
                                                            type="text"
                                                            value={contractorPricingDraft.optionB?.label || ""}
                                                        />
                                                    </label>
                                                    <label className="estimate-option-b-field">
                                                        <span className="estimate-option-b-field-label">{language === "en" ? "Description" : "Description"}</span>
                                                        <textarea
                                                            className="estimate-option-b-textarea"
                                                            onChange={(e) => actions.onContractorPricingOptionBChange("description", e.target.value)}
                                                            placeholder={language === "en" ? "Describe what changes in this option..." : "Décrivez ce qui change dans cette option..."}
                                                            rows={3}
                                                            value={contractorPricingDraft.optionB?.description || ""}
                                                        />
                                                    </label>
                                                    <label className="estimate-option-b-field">
                                                        <span className="estimate-option-b-field-label">{language === "en" ? "Option B total ($)" : "Total Option B ($)"}</span>
                                                        <input
                                                            className="estimate-option-b-input estimate-option-b-input-amount"
                                                            onChange={(e) => actions.onContractorPricingOptionBChange("amount", e.target.value)}
                                                            placeholder="0"
                                                            type="text"
                                                            value={contractorPricingDraft.optionB?.amount || ""}
                                                        />
                                                    </label>
                                                </div>
                                            ) : null}
                                        </div>
                                    </div>
                                    {contractorPricingDraft.removedRows.length > 0 ? (
                                        <details className="estimate-premium-removed-section">
                                            <summary className="estimate-premium-removed-toggle">
                                                {language === "en"
                                                    ? `${contractorPricingDraft.removedRows.length} removed line${contractorPricingDraft.removedRows.length > 1 ? "s" : ""}`
                                                    : `${contractorPricingDraft.removedRows.length} poste${contractorPricingDraft.removedRows.length > 1 ? "s" : ""} retiré${contractorPricingDraft.removedRows.length > 1 ? "s" : ""}`}
                                            </summary>
                                            <div className="estimate-premium-removed-list">
                                                {contractorPricingDraft.removedRows.map((item) => (
                                                    <div className="estimate-premium-removed-item" key={item.itemKey}>
                                                        <span className="estimate-premium-removed-label">{item.labelOverride || item.label}</span>
                                                        <span className="estimate-premium-removed-amount">{helpers.formatCurrency(item.suggestedExactAmount)}</span>
                                                        <button
                                                            className="secondary-action-button estimate-premium-removed-restore"
                                                            onClick={() => actions.onContractorPricingItemRestore(item.itemKey)}
                                                            type="button"
                                                        >
                                                            {language === "en" ? "Restore" : "Restaurer"}
                                                        </button>
                                                    </div>
                                                ))}
                                            </div>
                                        </details>
                                    ) : null}
                                    </StudioDisclosure>
                                </div>
                            ) : null}
                            {isContractorView ? (
                                <StudioDisclosure
                                    caption={language === "en" ? "Warranty, timing, payment frame, and exclusions kept out of the main budget read until needed." : "Garantie, délais, cadre de paiement et exclusions gardés hors de la lecture budget principale jusqu'au besoin."}
                                    className="studio-client-frame-disclosure"
                                    defaultOpen={false}
                                    title={language === "en" ? "Client frame and exclusions" : "Cadre client et exclusions"}
                                    tone="secondary"
                                >
                                    {estimateClientFrameCard}
                                </StudioDisclosure>
                            ) : estimateClientFrameCard}
                            <StudioEstimateTrustSummaryCard language={language} summary={activeEstimateTrustSummary} />
                            {isContractorView ? (
                                <StudioDisclosure caption={language === "en" ? "Full breakdown of materials, labor, and included scope." : "Ventilation complète matériaux, main-d'oeuvre et portée incluse."} defaultOpen={false} title={language === "en" ? "Technical estimate detail" : "Détail technique du chiffrage"} tone="technical">
                                    {model.activeTechnicalPhotoAnalysis ? (
                                        <div className="estimate-adjustment-card estimate-scope-card">
                                            <div className="estimate-breakdown-header">
                                                <p className="comparison-title">{model.activeTechnicalPhotoAnalysis.title}</p>
                                                <p className="estimate-breakdown-total">{model.activeTechnicalPhotoAnalysis.sourceLabel}</p>
                                            </div>
                                            <p className="input-help estimate-adjustment-note">{model.activeTechnicalPhotoAnalysis.summary}</p>
                                            <div className="estimate-scope-sections">
                                                {model.activeTechnicalPhotoAnalysis.sections.map((section) => (
                                                    <div className="estimate-scope-section" key={section.title}>
                                                        <p className="estimate-scope-title">{section.title}</p>
                                                        <div className="estimate-scope-items">
                                                            {section.items.map((item) => (
                                                                <p className="estimate-scope-item" key={`${section.title}-${item}`}>{item}</p>
                                                            ))}
                                                        </div>
                                                    </div>
                                                ))}
                                            </div>
                                        </div>
                                    ) : null}
                                    <div className="estimate-summary-grid">
                                        <div className="estimate-total-card">
                                            <span className="estimate-total-label">{language === "en" ? "Low" : "Bas"}</span>
                                            <strong className="estimate-total-value">{helpers.formatCurrency(model.activeEstimate.low)}</strong>
                                        </div>
                                        <div className="estimate-total-card estimate-total-card-featured">
                                            <span className="estimate-total-label">{language === "en" ? "Mid" : "Médian"}</span>
                                            <strong className="estimate-total-value">{helpers.formatCurrency(model.activeEstimate.mid)}</strong>
                                        </div>
                                        <div className="estimate-total-card">
                                            <span className="estimate-total-label">{language === "en" ? "High" : "Haut"}</span>
                                            <strong className="estimate-total-value">{helpers.formatCurrency(model.activeEstimate.high)}</strong>
                                        </div>
                                    </div>
                                    <div className="cost-breakdown-grid">
                                        <div className="estimate-breakdown-card">
                                            <div className="estimate-breakdown-header">
                                                <p className="comparison-title">{language === "en" ? "Materials" : "Matériaux"}</p>
                                                <p className="estimate-breakdown-total">{helpers.formatCostRange(model.activeEstimate.materialTotals)}</p>
                                            </div>
                                            <div className="estimate-line-list">
                                                {activeEstimateMaterialDisplayItems.map((item) => (
                                                    <div className="estimate-line-item" key={`${item.label}-${item.note}-${item.valueLabel}`}>
                                                        <div className="estimate-line-copy">
                                                            <span className="estimate-line-label">{item.label}</span>
                                                            {item.note ? <span className="estimate-line-note">{item.note}</span> : null}
                                                        </div>
                                                        <span className="estimate-line-value">{item.pricedItem ? helpers.formatCostRange(item.pricedItem) : item.valueLabel}</span>
                                                    </div>
                                                ))}
                                            </div>
                                        </div>
                                        <div className="estimate-breakdown-card">
                                            <div className="estimate-breakdown-header">
                                                <p className="comparison-title">{language === "en" ? "Labor" : "Main-d'œuvre"}</p>
                                                <p className="estimate-breakdown-total">{helpers.formatCostRange(model.activeEstimate.laborTotals)}</p>
                                            </div>
                                            <div className="estimate-line-list">
                                                {model.activeEstimate.laborItems.map((item) => (
                                                    <div className="estimate-line-item" key={`${item.label}-${item.note}`}>
                                                        <div className="estimate-line-copy">
                                                            <span className="estimate-line-label">{item.label}</span>
                                                            {item.note ? <span className="estimate-line-note">{item.note}</span> : null}
                                                        </div>
                                                        <span className="estimate-line-value">{helpers.formatCostRange(item)}</span>
                                                    </div>
                                                ))}
                                            </div>
                                        </div>
                                        {Array.isArray(model.activeEstimate.businessItems) && model.activeEstimate.businessItems.length > 0 ? (
                                            <div className="estimate-breakdown-card">
                                                <div className="estimate-breakdown-header">
                                                    <p className="comparison-title">{language === "en" ? "Business frame" : "Cadre entreprise"}</p>
                                                    <p className="estimate-breakdown-total">{helpers.formatCostRange(model.activeEstimate.businessTotals)}</p>
                                                </div>
                                                <div className="estimate-line-list">
                                                    {model.activeEstimate.businessItems.map((item) => (
                                                        <div className="estimate-line-item" key={`business-${item.label}-${item.note}`}>
                                                            <div className="estimate-line-copy">
                                                                <span className="estimate-line-label">{item.label}</span>
                                                                {item.note ? <span className="estimate-line-note">{item.note}</span> : null}
                                                            </div>
                                                            <span className="estimate-line-value">{helpers.formatCostRange(item)}</span>
                                                        </div>
                                                    ))}
                                                </div>
                                            </div>
                                        ) : null}
                                    </div>
                                    {Array.isArray(model.activeEstimate.scopeSections) && model.activeEstimate.scopeSections.length > 0 ? (
                                        <div className="estimate-adjustment-card estimate-scope-card">
                                            <div className="estimate-breakdown-header">
                                                <p className="comparison-title">{language === "en" ? "Scope included in the estimate" : "Portée incluse dans l'estimation"}</p>
                                            </div>
                                            <div className="estimate-scope-sections">
                                                {model.activeEstimate.scopeSections.map((section) => (
                                                    <div className="estimate-scope-section" key={section.title}>
                                                        <p className="estimate-scope-title">{section.title}</p>
                                                        <div className="estimate-scope-items">
                                                            {section.items.map((item) => (
                                                                <p className="estimate-scope-item" key={`${section.title}-${item}`}>{item}</p>
                                                            ))}
                                                        </div>
                                                    </div>
                                                ))}
                                            </div>
                                        </div>
                                    ) : null}
                                    {activeEstimateDecisionSections.length > 0 ? (
                                        <div className="estimate-adjustment-card estimate-scope-card">
                                            <div className="estimate-breakdown-header">
                                                <p className="comparison-title">{language === "en" ? "Assumptions and confidence" : "Hypothèses et confiance"}</p>
                                                <p className="estimate-breakdown-total">{activeEstimateDecisionSections.reduce((total, section) => total + section.items.length, 0)}</p>
                                            </div>
                                            <div className="estimate-scope-sections">
                                                {activeEstimateDecisionSections.map((section) => (
                                                    <div className="estimate-scope-section" key={`contractor-estimate-${section.title}`}>
                                                        <p className="estimate-scope-title">{section.title}</p>
                                                        <div className="estimate-scope-items">
                                                            {section.items.map((item) => (
                                                                <p className="estimate-scope-item" key={`${section.title}-${item}`}>{item}</p>
                                                            ))}
                                                        </div>
                                                    </div>
                                                ))}
                                            </div>
                                        </div>
                                    ) : null}
                                </StudioDisclosure>
                            ) : (
                                <>
                                    <p className="input-help estimate-adjustment-note">{language === "en" ? "Shared version: budget, contract frame, and work scope stay front and center." : "Version partagée: budget, cadre contractuel et portée des travaux mis de l'avant."}</p>
                                    {activeClientEstimatePresentation.sections.length > 0 ? (
                                        <div className="estimate-adjustment-card estimate-scope-card">
                                            <div className="estimate-breakdown-header">
                                                <p className="comparison-title">{language === "en" ? "Estimate overview" : "Vue d'ensemble de l'estimation"}</p>
                                                <p className="estimate-breakdown-total">{activeClientEstimatePresentation.sections.reduce((total, section) => total + section.items.length, 0)}</p>
                                            </div>
                                            <div className="estimate-scope-sections">
                                                {activeClientEstimatePresentation.sections.map((section) => (
                                                    <div className="estimate-scope-section" key={`client-scope-${section.title}`}>
                                                        <p className="estimate-scope-title">{section.title}</p>
                                                        <div className="estimate-scope-items">
                                                            {section.items.map((item) => (
                                                                <p className="estimate-scope-item" key={`${section.title}-${item}`}>{item}</p>
                                                            ))}
                                                        </div>
                                                    </div>
                                                ))}
                                            </div>
                                        </div>
                                    ) : null}
                                    {isContractorView && displayedModificationDecisionSections.length > 0 ? (
                                        <div className="estimate-adjustment-card estimate-scope-card">
                                            <div className="estimate-breakdown-header">
                                                <p className="comparison-title">{language === "en" ? "Assumptions and confidence" : "Hypothèses et confiance"}</p>
                                                <p className="estimate-breakdown-total">{displayedModificationDecisionSections.reduce((total, section) => total + section.items.length, 0)}</p>
                                            </div>
                                            <div className="estimate-scope-sections">
                                                {displayedModificationDecisionSections.map((section) => (
                                                    <div className="estimate-scope-section" key={`contractor-mod-estimate-${section.title}`}>
                                                        <p className="estimate-scope-title">{section.title}</p>
                                                        <div className="estimate-scope-items">
                                                            {section.items.map((item) => (
                                                                <p className="estimate-scope-item" key={`${section.title}-${item}`}>{item}</p>
                                                            ))}
                                                        </div>
                                                    </div>
                                                ))}
                                            </div>
                                        </div>
                                    ) : null}
                                </>
                            )}
                        </>
                    )}

                    {model.shouldFocusOnModificationEstimate && model.activeModificationEstimate ? (
                        <div className="estimate-adjustment-card">
                            {(() => {
                                return (
                                    <>
                                        <div className="estimate-breakdown-header">
                                            <p className="comparison-title">{displayedModificationEstimate.scopeLabel}</p>
                                            <p className="estimate-breakdown-total">{helpers.formatCurrency(displayedModificationEstimate.low)} à {helpers.formatCurrency(displayedModificationEstimate.high)}</p>
                                        </div>
                                        {estimateMidDelta ? (
                                            <EstimateDeltaBanner
                                                delta={estimateMidDelta}
                                                formatCurrency={helpers.formatCurrency}
                                                language={language}
                                            />
                                        ) : null}
                                        {primaryModificationEstimateContextNotes.length > 0 ? (
                                            <div className="studio-compact-note-grid studio-compact-note-grid-estimate">
                                                {primaryModificationEstimateContextNotes.map((item) => (
                                                    <p className="studio-compact-note" key={item}>{item}</p>
                                                ))}
                                            </div>
                                        ) : null}
                                        {overflowModificationEstimateContextNotes.length > 0 ? (
                                            <StudioDisclosure
                                                caption={language === "en" ? "Scenario, calibration, and backend proof only when you need the full reasoning." : "Scénario, calibration et preuves backend seulement quand tu veux tout le raisonnement."}
                                                className="studio-inline-estimate-disclosure"
                                                defaultOpen={false}
                                                title={language === "en" ? "Calculation context" : "Contexte de calcul"}
                                                tone="secondary"
                                            >
                                                <div className="studio-compact-note-grid studio-compact-note-grid-secondary">
                                                    {overflowModificationEstimateContextNotes.map((item) => (
                                                        <p className="studio-compact-note studio-compact-note-secondary" key={item}>{item}</p>
                                                    ))}
                                                </div>
                                            </StudioDisclosure>
                                        ) : null}
                                        <div className="estimate-summary-grid estimate-summary-grid-compact">
                                            <div className="estimate-total-card">
                                                <span className="estimate-total-label">{language === "en" ? "Low" : "Bas"}</span>
                                                <strong className="estimate-total-value">{helpers.formatCurrency(displayedModificationEstimate.low)}</strong>
                                            </div>
                                            <div className="estimate-total-card estimate-total-card-featured">
                                                <span className="estimate-total-label">{language === "en" ? "Mid" : "Médian"}</span>
                                                <strong className="estimate-total-value">{helpers.formatCurrency(displayedModificationEstimate.mid)}</strong>
                                            </div>
                                            <div className="estimate-total-card">
                                                <span className="estimate-total-label">{language === "en" ? "High" : "Haut"}</span>
                                                <strong className="estimate-total-value">{helpers.formatCurrency(displayedModificationEstimate.high)}</strong>
                                            </div>
                                        </div>
                                        {compactModificationBudgetRouteCards.length > 0 ? (
                                            <div className="studio-client-commitment-grid studio-budget-route-grid">
                                                {compactModificationBudgetRouteCards.map((item) => (
                                                    <article className="studio-client-commitment-card studio-budget-route-card" key={`mod-estimate-route-${item.id}`}>
                                                        <div className="studio-budget-route-topline">
                                                            <span className="studio-budget-route-label">{item.label}</span>
                                                            {item.badge ? <span className="studio-budget-route-badge">{item.badge}</span> : null}
                                                        </div>
                                                        <strong>{item.value}</strong>
                                                        <p>{item.detail}</p>
                                                    </article>
                                                ))}
                                            </div>
                                        ) : null}
                                        {modificationEstimateScenarios ? (
                                            <EstimateScenarioBlock scenarios={modificationEstimateScenarios} language={language} />
                                        ) : null}
                                    </>
                                );
                            })()}
                            <StudioEstimateTrustSummaryCard language={language} summary={displayedModificationTrustSummary} />
                            {isClientView ? (
                                <>
                                    <div className="studio-client-commitment-grid">
                                        {clientCommitmentCards.map((item) => (
                                            <article className="studio-client-commitment-card" key={item.label}>
                                                <span>{item.label}</span>
                                                <strong>{item.value}</strong>
                                                <p>{item.detail}</p>
                                            </article>
                                        ))}
                                    </div>
                                    {displayedModificationClientPresentation.sections.length > 0 ? (
                                        <div className="estimate-adjustment-card estimate-scope-card">
                                            <div className="estimate-breakdown-header">
                                                <p className="comparison-title">{language === "en" ? "Adjustment overview" : "Vue d'ensemble de l'ajustement"}</p>
                                                <p className="estimate-breakdown-total">{displayedModificationClientPresentation.sections.reduce((total, section) => total + section.items.length, 0)}</p>
                                            </div>
                                            <div className="estimate-scope-sections">
                                                {displayedModificationClientPresentation.sections.map((section) => (
                                                    <div className="estimate-scope-section" key={`client-mod-scope-${section.title}`}>
                                                        <p className="estimate-scope-title">{section.title}</p>
                                                        <div className="estimate-scope-items">
                                                            {section.items.map((item) => (
                                                                <p className="estimate-scope-item" key={`${section.title}-${item}`}>{item}</p>
                                                            ))}
                                                        </div>
                                                    </div>
                                                ))}
                                            </div>
                                        </div>
                                    ) : null}
                                </>
                            ) : null}
                            {isContractorView ? (
                                <StudioDisclosure caption={language === "en" ? "Detailed breakdown limited to the modified elements." : "Ventilation détaillée des seuls éléments modifiés."} title={language === "en" ? "Technical detail of the modifications" : "Détail technique des modifications"} tone="technical">
                                    {displayedModificationEstimate.taskBreakdown?.length > 0 || displayedModificationEstimate.estimateAssumptions?.length > 0 ? (
                                        <div className="estimate-task-grid">
                                            <div className="estimate-breakdown-card">
                                                <div className="estimate-breakdown-header">
                                                    <p className="comparison-title">{language === "en" ? "Triggered chantier steps" : "Étapes chantier déclenchées"}</p>
                                                    <p className="estimate-breakdown-total">{displayedModificationEstimate.taskBreakdown?.length || 0}</p>
                                                </div>
                                                <div className="estimate-line-list">
                                                    {displayedModificationEstimate.taskBreakdown?.map((task) => (
                                                        <div className="estimate-line-item" key={`mod-task-${task.id}`}>
                                                            <div className="estimate-line-copy">
                                                                <span className="estimate-line-label">{task.label}</span>
                                                                <span className="estimate-line-note">{task.tradeLabel} • {task.stageLabel}{task.hiddenWork ? ` • ${language === "en" ? "hidden-work" : "travail caché"}` : ""}</span>
                                                                {task.note ? <span className="estimate-line-note">{task.note}</span> : null}
                                                            </div>
                                                            <span className="estimate-line-value">{helpers.formatCostRange(task)}</span>
                                                        </div>
                                                    ))}
                                                </div>
                                            </div>
                                            <div className="estimate-breakdown-card">
                                                <div className="estimate-breakdown-header">
                                                    <p className="comparison-title">{language === "en" ? "Assumptions and trades" : "Hypothèses et métiers"}</p>
                                                    <p className="estimate-breakdown-total">{displayedModificationEstimate.taskTradeSummary?.length || 0}</p>
                                                </div>
                                                <div className="estimate-line-list">
                                                    {displayedModificationEstimate.taskTradeSummary?.map((item) => (
                                                        <div className="estimate-line-item" key={`mod-trade-${item.label}`}>
                                                            <div className="estimate-line-copy">
                                                                <span className="estimate-line-label">{item.label}</span>
                                                            </div>
                                                            <span className="estimate-line-value">{helpers.formatCostRange(item)}</span>
                                                        </div>
                                                    ))}
                                                    {displayedModificationEstimate.estimateAssumptions?.map((assumption, index) => (
                                                        <div className="estimate-line-item estimate-line-item-assumption" key={`mod-assumption-${index}`}>
                                                            <div className="estimate-line-copy">
                                                                <span className="estimate-line-note">{assumption}</span>
                                                            </div>
                                                        </div>
                                                    ))}
                                                </div>
                                            </div>
                                        </div>
                                    ) : null}
                                    <div className="cost-breakdown-grid">
                                        <div className="estimate-breakdown-card">
                                            <div className="estimate-breakdown-header">
                                                <p className="comparison-title">{language === "en" ? "Modified materials" : "Matériaux modifiés"}</p>
                                                <p className="estimate-breakdown-total">{helpers.formatCostRange(displayedModificationEstimate.materialTotals)}</p>
                                            </div>
                                            <div className="estimate-line-list">
                                                {displayedModificationMaterialDisplayItems.map((item) => (
                                                    <div className="estimate-line-item" key={`mod-material-${item.label}-${item.note}-${item.valueLabel}`}>
                                                        <div className="estimate-line-copy">
                                                            <span className="estimate-line-label">{item.label}</span>
                                                            {item.note ? <span className="estimate-line-note">{item.note}</span> : null}
                                                        </div>
                                                        <span className="estimate-line-value">{item.pricedItem ? helpers.formatCostRange(item.pricedItem) : item.valueLabel}</span>
                                                    </div>
                                                ))}
                                            </div>
                                        </div>
                                        <div className="estimate-breakdown-card">
                                            <div className="estimate-breakdown-header">
                                                <p className="comparison-title">{language === "en" ? "Modified labor" : "Main-d'oeuvre modifiée"}</p>
                                                <p className="estimate-breakdown-total">{helpers.formatCostRange(displayedModificationEstimate.laborTotals)}</p>
                                            </div>
                                            <div className="estimate-line-list">
                                                {displayedModificationEstimate.laborItems.map((item) => (
                                                    <div className="estimate-line-item" key={`mod-labor-${item.label}-${item.note}`}>
                                                        <div className="estimate-line-copy">
                                                            <span className="estimate-line-label">{item.label}</span>
                                                            {item.note ? <span className="estimate-line-note">{item.note}</span> : null}
                                                        </div>
                                                        <span className="estimate-line-value">{helpers.formatCostRange(item)}</span>
                                                    </div>
                                                ))}
                                            </div>
                                        </div>
                                        {Array.isArray(displayedModificationEstimate.businessItems) && displayedModificationEstimate.businessItems.length > 0 ? (
                                            <div className="estimate-breakdown-card">
                                                <div className="estimate-breakdown-header">
                                                    <p className="comparison-title">{language === "en" ? "Business frame" : "Cadre entreprise"}</p>
                                                    <p className="estimate-breakdown-total">{helpers.formatCostRange(displayedModificationEstimate.businessTotals)}</p>
                                                </div>
                                                <div className="estimate-line-list">
                                                    {displayedModificationEstimate.businessItems.map((item) => (
                                                        <div className="estimate-line-item" key={`mod-business-${item.label}-${item.note}`}>
                                                            <div className="estimate-line-copy">
                                                                <span className="estimate-line-label">{item.label}</span>
                                                                {item.note ? <span className="estimate-line-note">{item.note}</span> : null}
                                                            </div>
                                                            <span className="estimate-line-value">{helpers.formatCostRange(item)}</span>
                                                        </div>
                                                    ))}
                                                </div>
                                            </div>
                                        ) : null}
                                    </div>
                                </StudioDisclosure>
                            ) : null}
                        </div>
                    ) : model.shouldFocusOnModificationEstimate ? (
                        <p className="input-help estimate-adjustment-note">{language === "en" ? "Add a targeted modification request to get an estimate limited to the elements that were actually changed instead of a full renovation." : "Ajoute une demande de modification ciblée pour obtenir un chiffrage limité aux éléments réellement modifiés plutôt qu'une rénovation complète."}</p>
                    ) : null}
                </article>
                    </div>
                    <aside className="studio-board-side-column">
                <article className={`studio-card renovation-brief-card${normalizedStudioBoardView !== "delivery" ? " studio-board-card-hidden" : ""}`} id="studio-client-delivery">
                    <div className="studio-card-header-inline">
                        <div>
                            <h3>{language === "en" ? (isClientView ? "What the client will receive" : (hasClientReadyDossier ? "What you are about to send" : "What you are assembling")) : (isClientView ? "Ce que le client recevra" : (hasClientReadyDossier ? "Ce que tu t'apprêtes à envoyer" : "Ce que tu consolides"))}</h3>
                            <p className="input-help studio-card-subcopy">{language === "en" ? "Short version first, full text on demand." : "Version courte d'abord, texte complet sur demande."}</p>
                        </div>
                        <button className="secondary-action-button renovation-brief-button" disabled={!studioDeliveryPrimaryAction.usesPdfAction} onClick={actions.onExportPresentationPdf} type="button">
                            {studioDeliveryPrimaryAction.buttonLabel}
                        </button>
                        <button className="secondary-action-button renovation-brief-button csv-export-button" disabled={trackedProductsAnalyzedCount === 0} onClick={handleExportShoppingListCsv} type="button">
                            {language === "en" ? "Shopping list CSV" : "Liste d'achats CSV"}
                        </button>
                    </div>
                    {canShowEstimateContent ? (
                        <div className="pdf-pricing-mode-toggle">
                            <span className="pdf-pricing-mode-label">{language === "en" ? "PDF format:" : "Format PDF :"}</span>
                            <button
                                className={`pdf-pricing-mode-btn${model.pdfPricingMode === "client" ? " is-active" : ""}`}
                                onClick={() => actions.onPdfPricingModeChange("client")}
                                type="button"
                            >
                                {language === "en" ? "Client (total only)" : "Client (total global)"}
                            </button>
                            <button
                                className={`pdf-pricing-mode-btn${model.pdfPricingMode === "grouped" ? " is-active" : ""}`}
                                onClick={() => actions.onPdfPricingModeChange("grouped")}
                                type="button"
                            >
                                {language === "en" ? "Pro (3 categories)" : "Pro (3 catégories)"}
                            </button>
                            {hasContractorPricingRows ? (
                                <button
                                    className={`pdf-pricing-mode-btn${model.pdfPricingMode === "detailed" ? " is-active" : ""}`}
                                    onClick={() => actions.onPdfPricingModeChange("detailed")}
                                    type="button"
                                >
                                    {language === "en" ? "Pro (line by line)" : "Pro (détaillé)"}
                                </button>
                            ) : null}
                        </div>
                    ) : null}
                    <div className="studio-export-summary-strip" aria-label={language === "en" ? "Export status" : "Statut export"}>
                        <div className="studio-export-summary-card">
                            <span>{language === "en" ? "Document" : "Document"}</span>
                            <strong>{tx("Présentation partagée") || (language === "en" ? "Shared presentation" : "Présentation partagée")}</strong>
                        </div>
                        <div className="studio-export-summary-card">
                            <span>{language === "en" ? "Contents" : "Contenu"}</span>
                            <strong>{language === "en" ? "Budget + summary + materials" : "Budget + résumé + matériaux"}</strong>
                        </div>
                        <div className="studio-export-summary-card">
                            <span>{language === "en" ? "Status" : "État"}</span>
                            <strong>{language === "en" ? (hasClientReadyDossier ? "Ready to export" : (hasExportDraft ? "Draft to review" : "Waiting for a visual")) : (hasClientReadyDossier ? "Prêt à exporter" : (hasExportDraft ? "Brouillon à vérifier" : "En attente d'un visuel"))}</strong>
                        </div>
                    </div>
                    <div className="studio-next-step-strip" aria-label={language === "en" ? "Next actions" : "Prochaines actions"}>
                        {clientNextStepItems.map((item) => (
                            <span className="studio-next-step-pill" key={item}>{tx(item)}</span>
                        ))}
                    </div>
                    <div className="renovation-brief-preview-card">
                        <p>{briefPreview}</p>
                    </div>
                    <details className="app-disclosure app-disclosure-inline app-disclosure-secondary" open={!hasBriefContent}>
                        <summary className="app-disclosure-summary">
                            <div>
                                <strong>{language === "en" ? "Full text" : "Texte complet"}</strong>
                                <span>{language === "en" ? (hasClientReadyDossier ? "Detailed reading ready to export" : (hasExportDraft ? "Detailed reading under review" : "Detailed reading pending a visual")) : (hasClientReadyDossier ? "Lecture détaillée prête à exporter" : (hasExportDraft ? "Lecture détaillée en revue" : "Lecture détaillée en attente d'un visuel"))}</span>
                            </div>
                            <span className="app-disclosure-toggle">{tx("Afficher")}</span>
                        </summary>
                        <div className="app-disclosure-content">
                            <textarea className="renovation-brief-textarea" readOnly rows="8" value={model.activeBrief}></textarea>
                        </div>
                    </details>
                    {model.pdfExportError ? <p className="error-text">{tx(model.pdfExportError)}</p> : null}

                    <StudioDisclosure
                        caption={language === "en"
                            ? "Your business info appears on the PDF cover, footer, and QR code. Fill in once, reused everywhere."
                            : "Tes infos d'entreprise apparaissent sur la couverture, le pied de page et le code QR du PDF. Remplis une fois, réutilisé partout."}
                        className="company-profile-disclosure"
                        defaultOpen={model.isCompanyProfileOpen}
                        title={language === "en" ? "My company profile" : "Mon profil entreprise"}
                        tone="secondary"
                    >
                        <div className="company-profile-editor">
                            <div className="company-profile-logo-row">
                                <div className="company-profile-logo-preview">
                                    {model.companyProfile?.logoUrl ? (
                                        <img alt="Logo" src={model.companyProfile.logoUrl} />
                                    ) : (
                                        <span className="company-profile-logo-placeholder">{language === "en" ? "No logo" : "Aucun logo"}</span>
                                    )}
                                </div>
                                <label className="company-profile-logo-upload secondary-action-button">
                                    {language === "en" ? "Upload logo" : "Téléverser le logo"}
                                    <input accept="image/*" hidden onChange={(e) => actions.onCompanyLogoUpload(e.target.files?.[0])} type="file" />
                                </label>
                            </div>
                            <div className="company-profile-fields">
                                <div className="company-profile-field">
                                    <label>{language === "en" ? "Legal name" : "Raison sociale"}</label>
                                    <input onChange={(e) => actions.onCompanyProfileChange("legalName", e.target.value)} type="text" value={model.companyProfile?.legalName || ""} />
                                </div>
                                <div className="company-profile-field">
                                    <label>RBQ</label>
                                    <input onChange={(e) => actions.onCompanyProfileChange("rbq", e.target.value)} placeholder="0000-0000-00" type="text" value={model.companyProfile?.rbq || ""} />
                                </div>
                                <div className="company-profile-field">
                                    <label>NEQ</label>
                                    <input onChange={(e) => actions.onCompanyProfileChange("neq", e.target.value)} placeholder="1234567890" type="text" value={model.companyProfile?.neq || ""} />
                                </div>
                                <div className="company-profile-field">
                                    <label>{language === "en" ? "Phone" : "Téléphone"}</label>
                                    <input onChange={(e) => actions.onCompanyProfileChange("phone", e.target.value)} placeholder="(450) 000-0000" type="tel" value={model.companyProfile?.phone || ""} />
                                </div>
                                <div className="company-profile-field">
                                    <label>{language === "en" ? "Email" : "Courriel"}</label>
                                    <input onChange={(e) => actions.onCompanyProfileChange("email", e.target.value)} placeholder="info@entreprise.ca" type="email" value={model.companyProfile?.email || ""} />
                                </div>
                                <div className="company-profile-field">
                                    <label>{language === "en" ? "Address" : "Adresse"}</label>
                                    <input onChange={(e) => actions.onCompanyProfileChange("address", e.target.value)} placeholder="123 rue Principale, Ville, QC" type="text" value={model.companyProfile?.address || ""} />
                                </div>
                                <div className="company-profile-field">
                                    <label>{language === "en" ? "Website" : "Site web"}</label>
                                    <input onChange={(e) => actions.onCompanyProfileChange("website", e.target.value)} placeholder="https://www.entreprise.ca" type="url" value={model.companyProfile?.website || ""} />
                                </div>
                            </div>
                            <h4 className="company-profile-social-heading">{language === "en" ? "Social media" : "Réseaux sociaux"}</h4>
                            <div className="company-profile-fields">
                                <div className="company-profile-field">
                                    <label>Facebook</label>
                                    <input onChange={(e) => actions.onCompanyProfileChange("facebook", e.target.value)} placeholder="https://facebook.com/..." type="url" value={model.companyProfile?.facebook || ""} />
                                </div>
                                <div className="company-profile-field">
                                    <label>Instagram</label>
                                    <input onChange={(e) => actions.onCompanyProfileChange("instagram", e.target.value)} placeholder="https://instagram.com/..." type="url" value={model.companyProfile?.instagram || ""} />
                                </div>
                                <div className="company-profile-field">
                                    <label>TikTok</label>
                                    <input onChange={(e) => actions.onCompanyProfileChange("tiktok", e.target.value)} placeholder="https://tiktok.com/@..." type="url" value={model.companyProfile?.tiktok || ""} />
                                </div>
                                <div className="company-profile-field">
                                    <label>YouTube</label>
                                    <input onChange={(e) => actions.onCompanyProfileChange("youtube", e.target.value)} placeholder="https://youtube.com/@..." type="url" value={model.companyProfile?.youtube || ""} />
                                </div>
                            </div>
                            <div className="company-profile-fields">
                                <div className="company-profile-field">
                                    <label>{language === "en" ? "Quote validity (days)" : "Validité devis (jours)"}</label>
                                    <input min="1" onChange={(e) => actions.onCompanyProfileChange("quoteValidityDays", parseInt(e.target.value, 10) || 30)} type="number" value={model.companyProfile?.quoteValidityDays || 30} />
                                </div>
                                <div className="company-profile-field">
                                    <label>{language === "en" ? "Tax rate" : "Taux de taxe"}</label>
                                    <input max="0.3" min="0" onChange={(e) => actions.onCompanyProfileChange("taxRate", parseFloat(e.target.value) || 0.14975)} step="0.00001" type="number" value={model.companyProfile?.taxRate || 0.14975} />
                                </div>
                            </div>
                        </div>
                    </StudioDisclosure>

                    <StudioDisclosure
                        caption={language === "en"
                            ? "Break the project down step by step, adjust durations, and keep the renovation schedule visible."
                            : "Découpe le projet étape par étape, ajuste les durées et garde l'échéancier du chantier bien visible."}
                        className="renovation-timeline-disclosure"
                        defaultOpen={true}
                        title={language === "en" ? "Detail project timeline" : "Détailler l'échéancier du projet"}
                        tone="secondary"
                    >
                        <RenovationTimeline
                            customDurations={model.timelineCustomDurations}
                            estimate={model.activeEstimate}
                            language={language}
                            onStepDurationChange={actions.onTimelineStepDurationChange}
                            onToggleStep={actions.onToggleRenovationStep}
                            progress={model.renovationProgress}
                            roomKind={model.targetRoomKind}
                        />
                    </StudioDisclosure>

                    <StudioDisclosure
                        caption={language === "en"
                            ? "Generate a link that a contractor or advisor can open to review the active project scope."
                            : "Génère un lien qu'un entrepreneur ou conseiller peut ouvrir pour relire la portée du projet actif."}
                        className="share-project-disclosure"
                        defaultOpen={false}
                        title={language === "en" ? "Share with contractor" : "Partager avec un entrepreneur"}
                        tone="secondary"
                    >
                        <ShareProjectTool
                            estimate={model.activeEstimate}
                            formatCurrency={helpers.formatCurrency}
                            language={language}
                            projectName={model.activeProjectSummary?.projectName || ""}
                            roomKind={model.targetRoomKind}
                        />
                    </StudioDisclosure>

                    <StudioDisclosure
                        caption={language === "en"
                            ? "Enter a contractor's RBQ license number to verify it is active and covers the work category."
                            : "Entre le numéro de licence RBQ d'un entrepreneur pour vérifier qu'elle est active et couvre la catégorie de travaux."}
                        className="rbq-verify-disclosure"
                        defaultOpen={false}
                        title={language === "en" ? "Verify RBQ license" : "Vérifier la licence RBQ"}
                        tone="secondary"
                    >
                        <RbqLicenseVerifier language={language} />
                    </StudioDisclosure>

                    <StudioDisclosure
                        caption={language === "en"
                            ? "Estimate your monthly payment based on the total budget and a financing scenario."
                            : "Estime ton paiement mensuel selon le budget total et un scénario de financement."}
                        className="financing-calc-disclosure"
                        defaultOpen={false}
                        title={language === "en" ? "Financing calculator" : "Calculateur de financement"}
                        tone="secondary"
                    >
                        <FinancingCalculator
                            estimate={model.activeEstimate}
                            formatCurrency={helpers.formatCurrency}
                            language={language}
                        />
                    </StudioDisclosure>

                    <StudioDisclosure
                        caption={language === "en" ? "Quebec merchant directory" : "Répertoire marchand Québec"}
                        defaultOpen={false}
                        title={language === "en" ? "Local merchants" : "Marchands locaux"}
                        tone="secondary"
                    >
                        <LocalMerchantDirectory
                            language={language}
                            propertyContext={model.activePropertyContext}
                            roomKind={model.targetRoomKind}
                        />
                    </StudioDisclosure>
                </article>

                {isPreparationWorkspace ? (
                <article className={preparationRecommendationCardClassName} id="studio-smart-recommendations">
                    <div className="studio-card-header-inline">
                        <div>
                            <h3>{isContractorView ? (language === "en" ? "Submission recommendations" : "Recommandations de soumission") : (language === "en" ? "Project recommendations" : "Recommandations projet")}</h3>
                            <p className="input-help studio-card-subcopy">{isContractorView ? (language === "en" ? "Advice oriented toward a cleaner quote, a stronger walkthrough, and a better first impression." : "Conseils orientés vers une soumission plus claire, une meilleure présentation et une première impression plus forte.") : (language === "en" ? "Advice oriented toward the final project, the right decisions, and a room that stays coherent." : "Conseils orientés vers le projet final, les bonnes décisions et une pièce qui reste cohérente.")}</p>
                            {isContractorView ? <p className="input-help studio-card-subcopy">{recommendationUsageLead}</p> : null}
                        </div>
                        <div className="studio-recommendation-header-metrics" aria-label={language === "en" ? "Recommendation summary" : "Résumé recommandations"}>
                            <div className="studio-recommendation-header-stat">
                                <span>{language === "en" ? "Active list" : "Liste active"}</span>
                                <strong>{formattedRecommendationCount}</strong>
                            </div>
                            <div className="studio-recommendation-header-stat studio-recommendation-header-stat-wide">
                                <span>{language === "en" ? "Focus" : "Focus"}</span>
                                <strong>{isContractorView ? (language === "en" ? "Quote quality and closing" : "Qualité de soumission et closing") : (language === "en" ? "Project coherence" : "Cohérence projet")}</strong>
                            </div>
                        </div>
                    </div>
                    <StudioDisclosure
                        caption={isContractorView
                            ? (language === "en" ? "Keep the active recommendation stack visible, but collapsible when you want a cleaner preparation screen." : "Garde la pile active de recommandations visible, mais repliable quand tu veux une préparation plus lisible.")
                            : (language === "en" ? "Open the recommendation stack only when you want to review the next project moves." : "Ouvre la pile de recommandations seulement quand tu veux relire les prochains mouvements projet.")}
                        className="studio-recommendation-disclosure"
                        defaultOpen={displayedRecommendations.length > 0}
                        title={isContractorView ? (language === "en" ? "Active recommendation stack" : "Pile active de recommandations") : (language === "en" ? "Project recommendation stack" : "Pile de recommandations projet")}
                        tone="secondary"
                    >
                        {displayedRecommendations.length > 0 ? (
                            <div className="studio-recommendation-grid">
                                {displayedRecommendations.map((recommendation, index) => (
                                    <article className="studio-recommendation-card" key={recommendation.id || recommendation.title}>
                                        <div className="studio-recommendation-card-top">
                                            <div className="studio-recommendation-rank-block">
                                                <span className="studio-recommendation-rank-label">{language === "en" ? "Recommendation" : "Reco"}</span>
                                                <strong className="studio-recommendation-rank-value">{String(index + 1).padStart(2, "0")}</strong>
                                            </div>
                                            <div className="studio-recommendation-pill-row">
                                                <span className="shape-indicator-pill studio-recommendation-pill studio-recommendation-pill-priority">{recommendation.priorityLabel}</span>
                                                <span className={`shape-indicator-pill studio-recommendation-pill studio-recommendation-pill-impact-${recommendation.impactLevel || "medium"}`}>{recommendation.impactLabel}</span>
                                                <span className={`shape-indicator-pill studio-recommendation-pill studio-recommendation-pill-confidence-${recommendation.confidenceLevel || "good"}`}>{recommendation.confidenceLabel}</span>
                                            </div>
                                        </div>
                                        <div className="studio-recommendation-main">
                                            <div className="studio-recommendation-copy-stack">
                                                <h4 className="studio-recommendation-title">{recommendation.title}</h4>
                                                <p className="studio-recommendation-summary">{recommendation.summary}</p>
                                                {recommendation.reason ? (
                                                    <div className="studio-recommendation-detail-block">
                                                        <p className="studio-recommendation-detail-title">{language === "en" ? "Why it matters" : "Pourquoi c'est important"}</p>
                                                        <p className="studio-recommendation-detail-copy">{recommendation.reason}</p>
                                                    </div>
                                                ) : null}
                                                {recommendation.action ? (
                                                    <div className="studio-recommendation-detail-block">
                                                        <p className="studio-recommendation-detail-title">{language === "en" ? "Recommended move" : "Action recommandée"}</p>
                                                        <p className="studio-recommendation-detail-copy">{recommendation.action}</p>
                                                    </div>
                                                ) : null}
                                                <div className="studio-recommendation-detail-block studio-recommendation-trust-block">
                                                    <p className="studio-recommendation-detail-title">{language === "en" ? "Trust signal" : "Signal de confiance"}</p>
                                                    <p className="studio-recommendation-detail-copy">{isContractorView
                                                        ? (language === "en" ? "Built from the active scope, room measurements, material board, and recommendation usage in this room." : "Construit depuis la portée active, les mesures de pièce, la planche matériaux et l'usage des recommandations dans cette pièce.")
                                                        : (language === "en" ? "Built from the active materials, room coherence, and the latest project context." : "Construit depuis les matériaux actifs, la cohérence de la pièce et le contexte projet le plus récent.")}</p>
                                                </div>
                                                <div className="studio-recommendation-detail-block studio-recommendation-trust-block">
                                                    <p className="studio-recommendation-detail-title">{language === "en" ? "Still to confirm" : "Reste à confirmer"}</p>
                                                    <p className="studio-recommendation-detail-copy">{!hasRequiredMeasurements
                                                        ? (language === "en" ? "Enter room dimensions before carrying this recommendation into pricing." : "Saisis les dimensions de la pièce avant de porter cette recommandation dans le chiffrage.")
                                                        : !hasValidatedMaterialBoard
                                                            ? (language === "en" ? "Lock the material board before freezing this recommendation into the budget." : "Verrouille la planche matériaux avant de figer cette recommandation dans le budget.")
                                                            : recommendation.confidenceLevel === "watch"
                                                                ? (language === "en" ? "Confirm this point visually or on site before pricing it as a firm move." : "Confirme ce point visuellement ou sur chantier avant de le chiffrer comme un levier ferme.")
                                                                : recommendation.confidenceLevel === "good" && isContractorView
                                                                    ? (language === "en" ? "Validate this against the final visual or chantier notes before sending the quote." : "Valide ce point contre le visuel final ou les notes chantier avant l'envoi de la soumission.")
                                                                    : (language === "en" ? "This recommendation is ready to guide the next step." : "Cette recommandation est prête à guider la prochaine étape.")}</p>
                                                </div>
                                            </div>
                                            <aside className="studio-recommendation-side">
                                                {isContractorView ? (
                                                    <div className="studio-recommendation-metric-stack">
                                                        <div className="studio-recommendation-metric-card">
                                                            <span>{language === "en" ? "Views" : "Vues"}</span>
                                                            <strong>{recommendation.viewCount || 0}</strong>
                                                        </div>
                                                        <div className="studio-recommendation-metric-card">
                                                            <span>{language === "en" ? "Used" : "Utilisée"}</span>
                                                            <strong>{recommendation.usageCount || 0}</strong>
                                                        </div>
                                                        <div className="studio-recommendation-metric-card">
                                                            <span>{language === "en" ? "Ignored" : "Ignorée"}</span>
                                                            <strong>{recommendation.ignoredCount || 0}</strong>
                                                        </div>
                                                    </div>
                                                ) : (
                                                    <p className="studio-recommendation-usage">{language === "en" ? "Prepared for the client project view." : "Préparé pour la vue projet client."}</p>
                                                )}
                                                <button className="secondary-action-button studio-recommendation-action-button" onClick={() => actions.onRecommendationAction(recommendation)} type="button">
                                                    {recommendation.actionLabel || (language === "en" ? "Open action" : "Ouvrir l'action")}
                                                </button>
                                            </aside>
                                        </div>
                                        <div className="studio-recommendation-footer">
                                            {isContractorView ? (
                                                <p className="studio-recommendation-usage">
                                                    {language === "en"
                                                        ? `${recommendation.viewCount || 0} view${recommendation.viewCount > 1 ? "s" : ""} logged, ${recommendation.usageCount || 0} action${recommendation.usageCount > 1 ? "s" : ""} triggered.`
                                                        : `${recommendation.viewCount || 0} vue${recommendation.viewCount > 1 ? "s" : ""} relevée${recommendation.viewCount > 1 ? "s" : ""}, ${recommendation.usageCount || 0} action${recommendation.usageCount > 1 ? "s" : ""} déclenchée${recommendation.usageCount > 1 ? "s" : ""}.`}
                                                </p>
                                            ) : (
                                                <p className="studio-recommendation-usage">{language === "en" ? "Prepared for the client project view." : "Préparé pour la vue projet client."}</p>
                                            )}
                                        </div>
                                    </article>
                                ))}
                            </div>
                        ) : (
                            <div className="empty-state-card empty-state-card-inline">
                                <h4>{isContractorView ? (language === "en" ? "Submission advice will sharpen as the file gets more precise." : "Les conseils de soumission vont se renforcer quand le dossier sera plus précis.") : (language === "en" ? "Project advice will sharpen as the room gets more precise." : "Les conseils projet vont se renforcer quand la pièce sera plus précise.")}</h4>
                                <p>{isContractorView ? (language === "en" ? "Confirm dimensions, scope, and the active visual to unlock stronger bid guidance." : "Confirme les dimensions, la portée et le visuel actif pour débloquer un guidage de soumission plus fort.") : (language === "en" ? "Confirm dimensions, finishes, or the active visual to unlock stronger project moves." : "Confirme les dimensions, les finis ou le visuel actif pour débloquer des prochaines actions projet plus fortes.")}</p>
                            </div>
                        )}
                    </StudioDisclosure>
                    {isContractorView ? (
                        <StudioDisclosure
                            caption={language === "en" ? "Usage and ignored signals stay available, but outside the main decision flow." : "Les signaux d'usage et d'ignorance restent disponibles, mais hors du flux principal de decision."}
                            defaultOpen={false}
                            title={language === "en" ? "Recommendation analytics" : "Analytics des recommandations"}
                            tone="secondary"
                        >
                            <div className="studio-client-commitment-grid studio-recommendation-analytics-summary">
                                <article className="studio-client-commitment-card studio-guidance-card">
                                    <span>{language === "en" ? "Top activated" : "Plus activee"}</span>
                                    <strong>{model.recommendationUsageSummary?.title || (language === "en" ? "No action yet" : "Aucune action encore")}</strong>
                                    <p>{model.recommendationUsageSummary ? (language === "en" ? `${model.recommendationUsageSummary.usageCount} activations recorded.` : `${model.recommendationUsageSummary.usageCount} activations enregistrees.`) : (language === "en" ? "The panel will rank recommendations as soon as they are used." : "Le panneau classera les recommandations des qu'elles seront utilisees.")}</p>
                                </article>
                                <article className="studio-client-commitment-card studio-guidance-card">
                                    <span>{language === "en" ? "Most ignored" : "Plus ignoree"}</span>
                                    <strong>{model.recommendationIgnoredSummary?.title || (language === "en" ? "No ignored signal yet" : "Aucun signal ignore encore")}</strong>
                                    <p>{model.recommendationIgnoredSummary ? (language === "en" ? `${model.recommendationIgnoredSummary.ignoredCount} ignored views across ${model.recommendationIgnoredSummary.views} views.` : `${model.recommendationIgnoredSummary.ignoredCount} vues ignorees sur ${model.recommendationIgnoredSummary.views} vues.`) : (language === "en" ? "Ignored counts appear once users see but skip a recommendation." : "Le comptage ignore apparait quand une recommandation est vue mais non activee.")}</p>
                                </article>
                            </div>
                            {topRecommendationAnalytics.length > 0 ? (
                                <div className="studio-recommendation-analytics-table">
                                    <div className="studio-recommendation-analytics-head">
                                        <span>{language === "en" ? "Recommendation" : "Recommandation"}</span>
                                        <span>{language === "en" ? "Views" : "Vues"}</span>
                                        <span>{language === "en" ? "Used" : "Utilisee"}</span>
                                        <span>{language === "en" ? "Ignored" : "Ignoree"}</span>
                                    </div>
                                    {topRecommendationAnalytics.map((entry) => (
                                        <div className="studio-recommendation-analytics-row" key={entry.key}>
                                            <span className="studio-recommendation-analytics-title">{entry.title}</span>
                                            <span>{entry.views}</span>
                                            <span>{entry.count}</span>
                                            <span>{entry.ignoredCount}</span>
                                        </div>
                                    ))}
                                </div>
                            ) : <p className="input-help">{language === "en" ? "No analytics yet for this room." : "Pas encore d'analytics pour cette piece."}</p>}
                        </StudioDisclosure>
                    ) : null}
                </article>
                ) : null}

                {isContractorView ? (
                <article className={`studio-card studio-secondary-shelf${normalizedStudioBoardView !== "support" ? " studio-board-card-hidden" : ""}`} id="studio-support-shelf">
                    <div className="studio-card-header-inline studio-card-header-inline-compact">
                        <div>
                            <h3>{studioSupportShelfTitle}</h3>
                            <p className="input-help studio-card-subcopy">{studioSupportShelfCaption}</p>
                        </div>
                    </div>
                    <div className="studio-support-rail-summary" aria-label={language === "en" ? "Support module summary" : "Résumé modules support"}>
                        {compactSupportShelfSummaryItems.map((item) => (
                            <article className="studio-support-rail-metric" key={item.label}>
                                <span>{item.label}</span>
                                <strong>{item.value}</strong>
                                <p>{item.detail}</p>
                            </article>
                        ))}
                    </div>
                    <div className="studio-support-shelf-grid">
                        <StudioDisclosure caption={language === "en" ? "Supplier links and market markers only when you want to dig deeper." : "Liens fournisseurs et repères marché seulement quand tu veux creuser."} className="studio-support-shelf-disclosure" defaultOpen={false} title={language === "en" ? "Market proof" : "Repères marché"} tone="secondary">
                            {hasComparableProductContent ? (
                                <ComparableMarketGrid
                                    actions={actions}
                                    helpers={helpers}
                                    language={language}
                                    products={comparableProducts}
                                    roomKind={model.targetRoomKind}
                                />
                            ) : (
                                <div className="empty-state-card empty-state-card-inline">
                                    <h4>{language === "en" ? "Merchant references will appear here." : "Les repères marchands apparaîtront ici."}</h4>
                                    <p>{language === "en" ? "Confirm the target materials or project scope to generate supplier links and market markers." : "Confirme les matériaux ciblés ou la portée du projet pour générer les liens fournisseurs et les repères de marché."}</p>
                                </div>
                            )}
                        </StudioDisclosure>

                        {decisionStages.length > 0 ? (
                            <StudioDisclosure
                                caption={language === "en" ? "The same five-stage decision flow stays visible here even when estimate and dossier work share the same workspace." : "Le même flux de décision en 5 étapes reste visible ici même quand l'estimation et le dossier partagent le même espace."}
                                className="studio-support-shelf-disclosure"
                                title={language === "en" ? "Decision stages" : "Étapes de décision"}
                                tone="secondary"
                            >
                                <div className="studio-client-commitment-grid studio-guidance-grid">
                                    {decisionStages.map((stage) => (
                                        <article className="studio-client-commitment-card studio-guidance-card" key={stage.id}>
                                            <span>{`${stage.index} · ${stage.statusLabel}`}</span>
                                            <strong>{stage.label}</strong>
                                            <p>{stage.detail}</p>
                                        </article>
                                    ))}
                                </div>
                            </StudioDisclosure>
                        ) : null}

                        <StudioDisclosure caption={language === "en" ? "Key dossier signals first, deeper notes only when needed." : "Les signaux clés d'abord, le détail seulement si nécessaire."} className="studio-support-shelf-disclosure studio-support-shelf-disclosure-wide studio-dossier-essentials-disclosure" title={language === "en" ? "Dossier essentials" : "Essentiel dossier"} tone="secondary">
                            {primaryDossierConfidenceCards.length > 0 ? (
                                <div className="studio-client-commitment-grid studio-dossier-confidence-grid studio-dossier-confidence-grid-compact">
                                    {primaryDossierConfidenceCards.map((item) => (
                                        <article className="studio-client-commitment-card studio-dossier-confidence-card studio-dossier-confidence-card-compact" key={item.label}>
                                            <span>{item.label}</span>
                                            <strong>{item.value}</strong>
                                            <p>{item.detail}</p>
                                        </article>
                                    ))}
                                </div>
                            ) : null}
                            {(compactDossierPendingItems.length > 0 || compactDossierReinforcementItems.length > 0) ? (
                                <div className="studio-dossier-priority-grid">
                                    {compactDossierPendingItems.length > 0 ? (
                                        <article className="studio-dossier-priority-card is-pending">
                                            <div className="studio-dossier-priority-head">
                                                <p className="studio-dossier-priority-title">{language === "en" ? "Now" : "Maintenant"}</p>
                                                <span className="studio-dossier-priority-count">{language === "en" ? `${compactDossierPendingItems.length} to close` : `${compactDossierPendingItems.length} à fermer`}</span>
                                            </div>
                                            <div className="studio-dossier-priority-list">
                                                {compactDossierPendingItems.map((item) => (
                                                    <p className="studio-dossier-priority-item" key={item}>{item}</p>
                                                ))}
                                            </div>
                                        </article>
                                    ) : null}
                                </div>
                            ) : null}
                            <div className="studio-client-commitment-grid studio-guidance-grid studio-guidance-grid-compact">
                                {primaryGuidanceSnapshotItems.map((item) => (
                                    <article className="studio-client-commitment-card studio-guidance-card" key={item.label}>
                                        <span>{item.label}</span>
                                        <strong>{item.value}</strong>
                                        {item.detail ? <p>{item.detail}</p> : null}
                                    </article>
                                ))}
                            </div>
                            {(overflowDossierConfidenceCards.length > 0 || overflowGuidanceSnapshotItems.length > 0 || compactDossierReinforcementItems.length > 0) ? (
                                <StudioDisclosure
                                    caption={language === "en" ? "Lower-priority dossier signals stay available without crowding the first view." : "Les repères secondaires restent disponibles sans charger la première vue."}
                                    className="studio-dossier-inline-disclosure"
                                    defaultOpen={false}
                                    title={language === "en" ? "More signals" : "Autres repères"}
                                    tone="secondary"
                                >
                                    {compactDossierReinforcementItems.length > 0 ? (
                                        <article className="studio-dossier-priority-card is-ready">
                                            <div className="studio-dossier-priority-head">
                                                <p className="studio-dossier-priority-title">{language === "en" ? "Already solid" : "Déjà solide"}</p>
                                                <span className="studio-dossier-priority-count">{language === "en" ? `${compactDossierReinforcementItems.length} anchors` : `${compactDossierReinforcementItems.length} ancrages`}</span>
                                            </div>
                                            <div className="studio-dossier-priority-list">
                                                {compactDossierReinforcementItems.map((item) => (
                                                    <p className="studio-dossier-priority-item" key={item}>{item}</p>
                                                ))}
                                            </div>
                                        </article>
                                    ) : null}
                                    {overflowDossierConfidenceCards.length > 0 ? (
                                        <div className="studio-client-commitment-grid studio-dossier-confidence-grid studio-dossier-confidence-grid-compact">
                                            {overflowDossierConfidenceCards.map((item) => (
                                                <article className="studio-client-commitment-card studio-dossier-confidence-card studio-dossier-confidence-card-compact" key={item.label}>
                                                    <span>{item.label}</span>
                                                    <strong>{item.value}</strong>
                                                    <p>{item.detail}</p>
                                                </article>
                                            ))}
                                        </div>
                                    ) : null}
                                    {overflowGuidanceSnapshotItems.length > 0 ? (
                                        <div className="studio-client-commitment-grid studio-guidance-grid studio-guidance-grid-compact">
                                            {overflowGuidanceSnapshotItems.map((item) => (
                                                <article className="studio-client-commitment-card studio-guidance-card" key={item.label}>
                                                    <span>{item.label}</span>
                                                    <strong>{item.value}</strong>
                                                    {item.detail ? <p>{item.detail}</p> : null}
                                                </article>
                                            ))}
                                        </div>
                                    ) : null}
                                </StudioDisclosure>
                            ) : null}
                            {model.activeProductGuidance?.diy?.items?.length ? (
                                <StudioDisclosure
                                    caption={language === "en" ? "A first-pass read of what can stay DIY and what should remain professional." : "Lecture rapide de ce qui peut rester DIY et de ce qui devrait rester pro."}
                                    className="studio-dossier-inline-disclosure"
                                    defaultOpen={false}
                                    title={language === "en" ? "DIY" : "DIY"}
                                    tone="secondary"
                                >
                                    <ul className="insight-list insight-list-compact">
                                        {model.activeProductGuidance.diy.items.map((item) => (
                                            <li key={`${item.label}-${item.level}`}>
                                                <strong>{item.label}:</strong> {item.level} - {item.detail}
                                            </li>
                                        ))}
                                    </ul>
                                </StudioDisclosure>
                            ) : null}
                            {model.activeProductGuidance?.realism?.evidence?.length ? (
                                <StudioDisclosure
                                    caption={language === "en" ? "Shows what currently increases or weakens confidence in the result." : "Montre ce qui renforce ou affaiblit la confiance actuelle."}
                                    className="studio-dossier-inline-disclosure"
                                    defaultOpen={false}
                                    title={language === "en" ? "Realism" : "Réalisme"}
                                    tone="secondary"
                                >
                                    <ul className="insight-list insight-list-compact">
                                        {model.activeProductGuidance.realism.evidence.map((item) => (
                                            <li key={item}>{item}</li>
                                        ))}
                                    </ul>
                                </StudioDisclosure>
                            ) : null}
                            {model.activeProductGuidance?.education?.length ? (
                                <StudioDisclosure
                                    caption={language === "en" ? "Short explanations that make the material and style choices easier to scan." : "Explications courtes pour relire les choix matière et style plus vite."}
                                    className="studio-dossier-inline-disclosure"
                                    defaultOpen={false}
                                    title={language === "en" ? "Material notes" : "Notes matière"}
                                    tone="secondary"
                                >
                                    <div className="studio-learning-note-list">
                                        {model.activeProductGuidance.education.map((item) => (
                                            <article className="studio-learning-note" key={item.title}>
                                                <strong>{item.title}</strong>
                                                <p>{item.detail}</p>
                                            </article>
                                        ))}
                                    </div>
                                </StudioDisclosure>
                            ) : null}
                        </StudioDisclosure>

                        <StudioDisclosure caption={language === "en" ? "Guided upgrade presets with budget, DIY, and realism cues before you apply them." : "Presets d'amélioration guidés avec repères budget, DIY et réalisme avant application."} className="studio-support-shelf-disclosure studio-support-shelf-disclosure-wide" title={language === "en" ? "Guided upgrades" : "Améliorations guidées"} tone="secondary">
                            <p className="input-help studio-card-subcopy">{ignoredRecommendationLead}</p>
                            {model.hiddenFixtureLibraryCount > 0 ? <p className="fixture-library-filter-note">{language === "en" ? `${model.hiddenFixtureLibraryCount} preset${model.hiddenFixtureLibraryCount > 1 ? "s were" : " was"} hidden because the current room fit looks weak.` : `${model.hiddenFixtureLibraryCount} preset${model.hiddenFixtureLibraryCount > 1 ? "s ont été masqués" : " a été masqué"} car le fit avec la pièce actuelle semble faible.`}</p> : null}
                            {fixtureLibraryGroups.length === 0 ? <p className="input-help">{language === "en" ? "No guided upgrade is a strong fit yet. Tighten the room selections or dimensions first." : "Aucune amélioration guidée n'est assez solide pour l'instant. Précise d'abord les choix ou les dimensions de la pièce."}</p> : null}
                            <div className="fixture-library-group-list">
                                {fixtureLibraryGroups.map((group) => (
                                    <section className="fixture-library-group" key={group.key}>
                                        <div className="fixture-library-group-header">
                                            <h4 className="fixture-library-group-title">{group.label}</h4>
                                            <span className="shape-indicator-pill fixture-group-count">{language === "en" ? `${group.items.length} option${group.items.length > 1 ? "s" : ""}` : `${group.items.length} option${group.items.length > 1 ? "s" : ""}`}</span>
                                        </div>
                                        <div className="fixture-library fixture-library-grid">
                                            {group.items.map((fixture) => (
                                                <button
                                                    aria-pressed={helpers.isFixtureApplied(model.targetRoomKind, fixture, model.selections)}
                                                    className={`fixture-card fixture-card-button premium-media-card${helpers.isFixtureApplied(model.targetRoomKind, fixture, model.selections) ? " is-active" : ""}`}
                                                    key={fixture.id}
                                                    onClick={() => actions.onApplyFixture(fixture)}
                                                    type="button"
                                                >
                                                    <p className="comparison-title">{fixture.name}</p>
                                                    <p className="history-meta">{fixture.category} • {fixture.style} • {fixture.finish}</p>
                                                    <div className="fixture-card-pill-row">
                                                        {fixture.confidenceLabel ? <span className={`shape-indicator-pill fixture-card-pill fixture-card-confidence-${fixture.confidenceLevel || "good"}`}>{fixture.confidenceLabel}</span> : null}
                                                        {fixture.budgetImpactLabel ? <span className="shape-indicator-pill fixture-card-pill">{fixture.budgetImpactLabel}</span> : null}
                                                        {fixture.budgetDeltaLabel ? <span className={`shape-indicator-pill fixture-card-pill fixture-card-pill-${fixture.budgetDeltaTone || "neutral"}`}>{fixture.budgetDeltaLabel}</span> : null}
                                                        {fixture.diyLevel ? <span className="shape-indicator-pill fixture-card-pill">{fixture.diyLevel}</span> : null}
                                                        {fixture.realismLevel ? <span className="shape-indicator-pill fixture-card-pill">{fixture.realismLevel}</span> : null}
                                                    </div>
                                                    {fixture.learningTitle ? <p className="fixture-card-rationale-title">{fixture.learningTitle}</p> : null}
                                                    {fixture.rationale ? <p className="fixture-card-rationale">{fixture.rationale}</p> : null}
                                                    {fixture.whyItWorks ? (
                                                        <div className="fixture-card-detail-block">
                                                            <p className="fixture-card-detail-title">{language === "en" ? "Why this works" : "Pourquoi ca marche"}</p>
                                                            <p className="fixture-card-detail-copy">{fixture.whyItWorks}</p>
                                                        </div>
                                                    ) : null}
                                                    {fixture.bestPairedWith ? (
                                                        <div className="fixture-card-detail-block">
                                                            <p className="fixture-card-detail-title">{language === "en" ? "Best paired with" : "A mieux associer avec"}</p>
                                                            <p className="fixture-card-detail-copy">{fixture.bestPairedWith}</p>
                                                        </div>
                                                    ) : null}
                                                    {fixture.budgetDeltaSummary ? <p className="fixture-card-budget-summary">{fixture.budgetDeltaSummary}</p> : null}
                                                    {fixture.warningNotes?.length ? (
                                                        <ul className="fixture-warning-list">
                                                            {fixture.warningNotes.map((warning) => (
                                                                <li key={warning}>{warning}</li>
                                                            ))}
                                                        </ul>
                                                    ) : null}
                                                    <p className="fixture-card-status">{helpers.isFixtureApplied(model.targetRoomKind, fixture, model.selections) ? (language === "en" ? "Applied to the project and reflected in the image" : "Applique au projet et refleter dans l'image") : (language === "en" ? "Click to apply and update the image" : "Cliquer pour appliquer et mettre a jour l'image")}</p>
                                                </button>
                                            ))}
                                        </div>
                                    </section>
                                ))}
                            </div>
                        </StudioDisclosure>

                        <StudioDisclosure caption={language === "en" ? "The selected account keeps the active project's saved versions and advisor help here." : "Le compte sélectionné garde ici les versions sauvegardées du projet actif et l'aide conseiller."} title={language === "en" ? "Project versions and advisor" : "Versions projet et conseiller"} tone="secondary">
                            <div className="generation-actions compact-actions">
                                <button className="secondary-action-button" onClick={actions.onSaveProjectVersion} type="button">
                                    {language === "en" ? "Save active project" : "Sauvegarder le projet actif"}
                                </button>
                            </div>
                            {model.activeProjectUser ? <p className="input-help">{language === "en" ? `Account: ${model.activeProjectUser.displayName}` : `Compte: ${model.activeProjectUser.displayName}`}</p> : null}
                            {model.activeProjectSummary ? <p className="input-help">{language === "en" ? `Project: ${model.activeProjectSummary.projectName} • ${model.activeProjectSummary.versionCount} saved versions` : `Projet: ${model.activeProjectSummary.projectName} • ${model.activeProjectSummary.versionCount} versions sauvegardées`}</p> : null}
                            {model.projectStorageError ? <p className="error-text">{tx(model.projectStorageError)}</p> : null}
                            {model.projectVersions.length > 0 ? (
                                <div className="project-version-list">
                                    {model.projectVersions.map((versionEntry) => {
                                        const estimateSnapshotSummary = buildProjectVersionEstimateSnapshotSummary(versionEntry, helpers, language);

                                        return (
                                            <div className="project-version-card project-version-card-premium" key={versionEntry.id}>
                                                <div>
                                                    <p className="comparison-title">{versionEntry.projectName || config.defaultProjectName}</p>
                                                    <p className="history-meta">{helpers.formatHistoryTimestamp(versionEntry.createdAt)} • {versionEntry.targetRoomKind === "bathroom" ? (language === "en" ? "Bathroom" : "Salle de bain") : (language === "en" ? "Kitchen" : "Cuisine")}</p>
                                                    {estimateSnapshotSummary ? <p className="input-help">{estimateSnapshotSummary}</p> : null}
                                                </div>
                                                <div className="project-version-actions">
                                                    <button className="secondary-action-button" onClick={() => actions.onLoadProjectVersion(versionEntry)} type="button">
                                                        {language === "en" ? "Load" : "Charger"}
                                                    </button>
                                                    <button className="secondary-action-button danger-action-button" onClick={() => actions.onDeleteProjectVersion(versionEntry.id)} type="button">
                                                        {language === "en" ? "Delete" : "Effacer"}
                                                    </button>
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>
                            ) : <p className="input-help">{language === "en" ? "No saved version yet for the selected project." : "Aucune version sauvegardée pour le projet sélectionné pour l'instant."}</p>}
                            <div className="advisor-thread advisor-thread-premium">
                                {model.advisorMessages.length > 0 ? model.advisorMessages.map((message) => (
                                    <div className={message.role === "assistant" ? "advisor-bubble advisor-bubble-assistant" : "advisor-bubble advisor-bubble-user"} key={message.id}>
                                        {message.content}
                                    </div>
                                )) : <p className="input-help">{language === "en" ? "Ask about style, budget, materials, or overall consistency." : "Question sur style, budget, matériaux ou cohérence."}</p>}
                            </div>
                            <div className="field field-full">
                                <label htmlFor="advisor-question">{language === "en" ? "Question" : "Question"}</label>
                                <textarea id="advisor-question" onChange={(event) => actions.onAdvisorQuestionChange(event.target.value)} rows="3" value={model.advisorQuestion}></textarea>
                            </div>
                            <div className="generation-actions compact-actions">
                                <button className="generate-button" disabled={model.isAdvisorLoading || !model.advisorQuestion.trim()} onClick={actions.onAskAdvisor} type="button">
                                    {model.isAdvisorLoading ? (language === "en" ? "Analyzing..." : "Analyse en cours...") : (language === "en" ? "Ask for advice" : "Demander un conseil")}
                                </button>
                            </div>
                        </StudioDisclosure>
                    </div>
                </article>
                ) : null}
                    </aside>
                </div>
                ) : null}
            </div>
            <input
                accept="image/*"
                aria-hidden="true"
                hidden
                onChange={actions.onReferencePhotoChange}
                ref={swapPhotoInputRef}
                tabIndex="-1"
                type="file"
            />
        </section>
    );
}

export default memo(StudioWorkspaceSection);