import { resolveCountertopMaterialSelectionFromText } from "./countertopRules.js";

const COMPARABLE_DESCRIPTOR_KEYWORDS = [
    "quartz", "marbre", "granite", "granit", "dekton", "stratif", "bois", "noyer", "chene", "chêne",
    "farmhouse", "simple", "double", "sous plan", "undermount", "hex", "mosaïque", "mosaique", "grand format",
    "metro", "métro", "laiton", "chrome", "nickel", "doré", "dore", "noir mat", "blanc", "gris"
];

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

function extractMaterialKeywords(sourceText = "", allowedKeywords = []) {
    const normalizedText = normalizeForMatching(sourceText);

    if (!normalizedText) {
        return "";
    }

    return allowedKeywords.reduce((entries, keyword) => {
        const normalizedKeyword = normalizeForMatching(keyword);

        if (!normalizedKeyword || !normalizedText.includes(normalizedKeyword)) {
            return entries;
        }

        if (!entries.some((entry) => normalizeForMatching(entry) === normalizedKeyword)) {
            entries.push(keyword);
        }

        return entries;
    }, []).join(" ");
}

function collectUniqueMaterialBoardParts(parts = []) {
    return parts.reduce((entries, part) => {
        const trimmedPart = String(part || "").trim();

        if (!trimmedPart) {
            return entries;
        }

        if (!entries.some((entry) => normalizeForMatching(entry) === normalizeForMatching(trimmedPart))) {
            entries.push(trimmedPart);
        }

        return entries;
    }, []);
}

function joinUniqueMaterialBoardParts(parts = []) {
    return collectUniqueMaterialBoardParts(parts).join(" • ");
}

function normalizeMaterialBoardSearchKeywords(value = []) {
    if (Array.isArray(value)) {
        return collectUniqueMaterialBoardParts(value);
    }

    return collectUniqueMaterialBoardParts(String(value || "").split(/[•,;|]/g));
}

export function buildMaterialBoardItemVisualText(item = {}, options = {}) {
    const includeNotes = Boolean(options?.includeNotes);
    const searchKeywords = normalizeMaterialBoardSearchKeywords(item?.searchKeywords);

    return joinUniqueMaterialBoardParts([
        item?.value,
        item?.details,
        item?.material,
        item?.color,
        item?.finish,
        item?.style,
        item?.pattern,
        item?.shape,
        item?.appearanceSignature,
        item?.finishReflectance,
        item?.patternScale,
        item?.surfaceVariation,
        item?.edgeProfile,
        ...searchKeywords,
        includeNotes ? item?.notes : ""
    ]);
}

export function buildMaterialBoardItemVisualProfile(item = {}) {
    const searchKeywords = normalizeMaterialBoardSearchKeywords(item?.searchKeywords);
    const profile = {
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
        searchKeywords
    };

    return {
        ...profile,
        text: buildMaterialBoardItemVisualText({
            ...item,
            searchKeywords
        }),
        keywords: collectUniqueMaterialBoardParts([
            profile.material,
            profile.color,
            profile.finish,
            profile.style,
            profile.count,
            profile.format,
            profile.pattern,
            profile.shape,
            profile.appearanceSignature,
            profile.finishReflectance,
            profile.patternScale,
            profile.surfaceVariation,
            profile.edgeProfile,
            ...searchKeywords,
            item?.details,
            item?.value
        ])
    };
}

function sanitizeCabinetMaterialBoardValue(value = "") {
    const cleanedValue = normalizeComparableText(String(value || "").replace(/[.;:,\s]+$/g, ""));
    const normalizedValue = normalizeForMatching(cleanedValue);
    const descriptorParts = [];
    const pushUniquePart = (part) => {
        const trimmedPart = String(part || "").trim();

        if (!trimmedPart) {
            return;
        }

        if (!descriptorParts.some((entry) => normalizeForMatching(entry) === normalizeForMatching(trimmedPart))) {
            descriptorParts.push(trimmedPart);
        }
    };

    [
        "armoires basses",
        "armoires hautes",
        "armoires murales",
        "base cabinets",
        "lower cabinets",
        "upper cabinets",
        "wall cabinets",
        "shaker",
        "mdf",
        "laqué",
        "laque",
        "mélamine",
        "melamine",
        "polyester",
        "thermoplastique",
        "bois",
        "wood",
        "noyer",
        "walnut",
        "chêne",
        "chene",
        "oak",
        "mat",
        "ultra-mat",
        "brillant",
        "gris",
        "gray",
        "grey",
        "white",
        "black",
        "greige",
        "cachemire"
    ].forEach((keyword) => {
        if (normalizedValue.includes(normalizeForMatching(keyword))) {
            pushUniquePart(keyword);
        }
    });

    const cabinetZoneMeasurements = cleanedValue.match(/\b(?:hautes?|basses?|murales?|upper|lower|wall|base)\s+\d+(?:[\.,]\d+)?\s*(?:pi|pieds?|ft|po|pouces|in)\b/gi) || [];
    const finishDescriptors = cleanedValue.match(/\b(?:mat|ultra-mat|brillant|shaker|gris(?:e)?|greige|cachemire|blanc(?:he)?|noir(?:e)?)\b/gi) || [];

    const linearMeasurements = cleanedValue.match(/(?:armoires?\s+(?:hautes?|basses?|murales?)|(?:upper|lower|wall|base)\s+cabinets?)[^\d]{0,18}\d+(?:[\.,]\d+)?\s*(?:pi|pieds?|ft|po|pouces|in)/gi) || [];
    const genericMeasurements = cleanedValue.match(/\b\d+(?:[\.,]\d+)?\s*(?:pi|pieds?|ft|po|pouces|in)\s*(?:lin(?:é|e)aires?)?\b/gi) || [];

    [...finishDescriptors, ...cabinetZoneMeasurements, ...linearMeasurements, ...genericMeasurements].forEach((measurement) => pushUniquePart(measurement));

    const compactDescriptor = descriptorParts.join(" • ");

    if (compactDescriptor) {
        return compactDescriptor;
    }

    return cleanedValue;
}

export function sanitizeMaterialBoardValue(categoryName = "", value = "") {
    const cleanedValue = normalizeComparableText(String(value || "").replace(/[.;:,\s]+$/g, ""));

    if (!cleanedValue) {
        return "";
    }

    const normalizedCategory = normalizeForMatching(categoryName);
    const normalizedValue = normalizeForMatching(cleanedValue);
    const noisySceneKeywords = [
        "table", "plant", "plante", "chair", "chaise", "decor", "deco", "room", "piece", "mur", "wall", "ceiling",
        "window", "fenetre", "curtain", "rideau", "sofa", "canape", "coussin", "lamp", "lampe", "photo", "image"
    ];
    const genericMaterialKeywords = [
        ...COMPARABLE_DESCRIPTOR_KEYWORDS,
        "white", "black", "grey", "gray", "beige", "wood", "oak", "walnut", "mdf", "lacquer", "laque", "melamine",
        "polyester", "thermoplastique", "brillant", "gloss", "matte", "mat", "ultra-mat", "ceramic", "ceramique", "porcelain", "porcelaine", "brass", "subway"
    ];
    const hasNoisySceneCue = noisySceneKeywords.some((keyword) => normalizedValue.includes(normalizeForMatching(keyword)));
    const hasMaterialCue = genericMaterialKeywords.some((keyword) => normalizedValue.includes(normalizeForMatching(keyword)));
    const hasTileFormatCue = /\b\d{1,3}\s*[x×]\s*\d{1,3}\b/.test(cleanedValue)
        || /(hex|hexag|hexagon|grand format|large format|metro|m[ée]tro|mosa[iï]que|encastre)/i.test(cleanedValue);

    if (normalizedCategory.includes("comptoir")) {
        return resolveCountertopMaterialSelectionFromText(cleanedValue)
            || extractMaterialKeywords(cleanedValue, ["quartz", "marbre", "marble", "granit", "granite", "dekton", "stratif", "bois", "wood", "noyer", "oak", "walnut"])
            || (hasNoisySceneCue && !hasMaterialCue ? "" : cleanedValue);
    }

    if (normalizedCategory.includes("robinetterie") || normalizedCategory.includes("poignee")) {
        return extractMaterialKeywords(cleanedValue, ["noir mat", "matte black", "chrome", "laiton", "brass", "nickel", "nickel brosse", "nickel brushed", "doré", "gold", "inox", "stainless"])
            || (hasNoisySceneCue && !hasMaterialCue ? "" : cleanedValue);
    }

    if (normalizedCategory.includes("evier") || normalizedCategory.includes("lavabo")) {
        return extractMaterialKeywords(cleanedValue, ["simple", "double", "farmhouse", "sous plan", "undermount", "inox", "stainless", "composite", "noir mat", "blanc", "white"])
            || (hasNoisySceneCue && !hasMaterialCue ? "" : cleanedValue);
    }

    if (normalizedCategory.includes("dosseret") || normalizedCategory.includes("tuile") || normalizedCategory.includes("plancher")) {
        if (hasTileFormatCue && !(hasNoisySceneCue && !hasMaterialCue)) {
            return cleanedValue;
        }

        return extractMaterialKeywords(cleanedValue, ["metro", "métro", "subway", "hex", "hexagon", "hexagonale", "mosaïque", "mosaique", "grand format", "large format", "blanc", "white", "gris", "gray", "beige", "marbre", "marble", "pierre naturelle"])
            || (hasNoisySceneCue && !hasMaterialCue ? "" : cleanedValue);
    }

    if (normalizedCategory.includes("armoire") || normalizedCategory.includes("base")) {
        return sanitizeCabinetMaterialBoardValue(cleanedValue)
            || (hasNoisySceneCue && !hasMaterialCue ? "" : cleanedValue);
    }

    if (hasNoisySceneCue && !hasMaterialCue) {
        return "";
    }

    return cleanedValue;
}

export function sanitizeMaterialBoard(materialBoard = []) {
    if (!Array.isArray(materialBoard)) {
        return [];
    }

    return materialBoard
        .map((item) => {
            const categoryName = String(item?.categoryName || "").trim();
            const sanitizedValue = sanitizeMaterialBoardValue(categoryName, item?.value);

            if (!categoryName || !sanitizedValue) {
                return null;
            }

            return {
                ...item,
                categoryName,
                value: sanitizedValue
            };
        })
        .filter(Boolean)
        .reduce((entries, item) => {
            const alreadyIncluded = entries.some((entry) => normalizeForMatching(entry.categoryName) === normalizeForMatching(item.categoryName));

            if (!alreadyIncluded) {
                entries.push(item);
            }

            return entries;
        }, []);
}

export function getAnalyzedMaterialBoardMatch(analyzedBoard = [], categoryNames = []) {
    if (!Array.isArray(analyzedBoard) || categoryNames.length === 0) {
        return "";
    }

    const normalizedCandidates = categoryNames.map((categoryName) => normalizeForMatching(categoryName));
    const match = analyzedBoard.find((item) => normalizedCandidates.includes(normalizeForMatching(item?.categoryName)) && item?.value);
    const mergedValue = joinUniqueMaterialBoardParts([match?.value, match?.details]);

    return sanitizeMaterialBoardValue(match?.categoryName || categoryNames[0] || "", mergedValue || "");
}

export function isAnalyzedMaterialBoardItemReliableForEstimate(item, categoryName = "") {
    if (!item || typeof item !== "object") {
        return false;
    }

    if (String(item?.confidence || "").trim().toLowerCase() === "low") {
        return false;
    }

    const normalizedNotes = normalizeForMatching([
        item?.notes,
        item?.validationNote,
        item?.details
    ].filter(Boolean).join(" "));

    if (["a confirmer", "a valider", "avant chiffrage", "incertain", "incertaine", "non fiable"].some((keyword) => normalizedNotes.includes(keyword))) {
        return false;
    }

    const resolvedCategoryName = String(categoryName || item?.categoryName || "").trim();
    const mergedValue = joinUniqueMaterialBoardParts([item?.value, item?.details]);
    const sanitizedValue = sanitizeMaterialBoardValue(resolvedCategoryName, mergedValue);

    return Boolean(sanitizedValue);
}

export function getReliableAnalyzedMaterialBoardMatch(analyzedBoard = [], categoryNames = []) {
    if (!Array.isArray(analyzedBoard) || categoryNames.length === 0) {
        return "";
    }

    const normalizedCandidates = categoryNames.map((categoryName) => normalizeForMatching(categoryName));
    const match = analyzedBoard.find((item) => normalizedCandidates.includes(normalizeForMatching(item?.categoryName)) && isAnalyzedMaterialBoardItemReliableForEstimate(item, item?.categoryName));
    const mergedValue = joinUniqueMaterialBoardParts([match?.value, match?.details]);

    return sanitizeMaterialBoardValue(match?.categoryName || categoryNames[0] || "", mergedValue || "");
}

export function buildTileMaterialBoardValue(formatValue, colorValue) {
    return [String(formatValue || "").trim(), String(colorValue || "").trim()].filter(Boolean).join(" • ");
}

export function getVisualComparisonTextForElement(visualComparison = null, elementName = "") {
    if (!Array.isArray(visualComparison?.comparisons) || !elementName) {
        return "";
    }

    return visualComparison.comparisons
        .filter((entry) => normalizeForMatching(entry?.element) === normalizeForMatching(elementName))
        .map((entry) => [entry?.after, entry?.before].filter(Boolean).join(" "))
        .filter(Boolean)
        .join(" ");
}

export function resolveFocusedMaterialBoardValue({ roomKind, elementName, estimate = null, selections, analyzedBoard = [], helpers }) {
    const {
        getEffectiveRoomSelections,
        formatSelectionValue,
        getDisplayCategoryName,
        extractComparableDescriptor
    } = helpers;
    const roomSelections = getEffectiveRoomSelections(roomKind, selections);
    const selectionAliases = roomKind === "kitchen" && elementName === "Armoires"
        ? ["Armoires"]
        : roomKind === "kitchen" && elementName === "Dosseret"
        ? ["Dosserets"]
        : roomKind === "bathroom" && elementName === "Comptoir lavabo"
            ? ["Type de comptoir"]
            : [elementName];
    const selectionValue = selectionAliases
        .map((categoryName) => {
            const rawValue = formatSelectionValue(roomSelections?.[categoryName]);

            if (!rawValue) {
                return "";
            }

            return rawValue;
        })
        .filter(Boolean)
        .join(" • ");

    if ((roomKind === "kitchen" && elementName === "Comptoirs") || (roomKind === "bathroom" && elementName === "Comptoir lavabo")) {
        return resolveCountertopMaterialSelectionFromText(selectionValue) || selectionValue || String(estimate?.resolvedMaterialSelections?.[elementName] || "").trim();
    }

    if (estimate?.resolvedMaterialSelections?.[elementName]) {
        return String(estimate.resolvedMaterialSelections[elementName]).trim();
    }

    const comparisonText = getVisualComparisonTextForElement(estimate?.visualComparison, elementName);
    const analyzedValue = getAnalyzedMaterialBoardMatch(analyzedBoard, [
        elementName,
        getDisplayCategoryName(roomKind, elementName),
        roomKind === "kitchen" && elementName === "Dosseret" ? "Dosserets" : null,
        roomKind === "bathroom" && elementName === "Comptoir lavabo" ? getDisplayCategoryName(roomKind, "Type de comptoir") : null
    ].filter(Boolean));
    const descriptorSource = [comparisonText, analyzedValue, selectionValue].filter(Boolean).join(" ");

    if (!descriptorSource) {
        return "";
    }

    if (roomKind === "kitchen" && elementName === "Évier") {
        return extractComparableDescriptor(descriptorSource, ["double", "simple", "farmhouse", "sous plan", "composite", "inox", "noir mat", "noir", "blanc"]) || analyzedValue || selectionValue;
    }

    if (elementName === "Robinetterie") {
        return extractComparableDescriptor(descriptorSource, ["noir mat", "noir", "chrome", "laiton", "nickel", "brosse", "doré", "dore", "inox", "stainless"]) || analyzedValue || selectionValue;
    }

    if (roomKind === "kitchen" && elementName === "Hotte") {
        return extractComparableDescriptor(descriptorSource, ["murale", "cheminée", "cheminee", "intégrée", "integree", "sous-armoire", "sous armoire", "plafond", "inox", "acier inox", "noir", "blanc"]) || analyzedValue || selectionValue;
    }

    if (roomKind === "kitchen" && elementName === "Poignées") {
        return sanitizeMaterialBoardValue("Poignées", extractComparableDescriptor(descriptorSource, ["noir mat", "noir", "chrome", "laiton", "nickel", "brosse", "doré", "dore", "inox", "stainless", "sans poignées", "poignées intégrées"]) || analyzedValue || selectionValue || comparisonText)
            || analyzedValue
            || selectionValue;
    }

    if (roomKind === "kitchen" && elementName === "Armoires") {
        return sanitizeMaterialBoardValue("Armoires", joinUniqueMaterialBoardParts([
            analyzedValue,
            selectionValue,
            comparisonText
        ])) || analyzedValue || selectionValue;
    }

    if (elementName === "Dosseret" || elementName === "Tuiles murales" || elementName === "Plancher") {
        return sanitizeMaterialBoardValue(elementName, analyzedValue || descriptorSource)
            || extractComparableDescriptor(descriptorSource, ["marbre", "quartz", "blanc", "noir", "gris", "beige", "grand format", "metro", "métro", "hex", "hexagonale", "mosaique", "mosaïque"])
            || analyzedValue
            || selectionValue;
    }

    return analyzedValue || selectionValue || comparisonText;
}

export function buildMaterialBoard({ roomKind, selections, analyzedBoard = [], estimate = null, helpers }) {
    const {
        getEffectiveRoomSelections,
        formatSelectionValue,
        getDisplayCategoryName,
        getOrderedRoomSelectionEntries,
        extractComparableDescriptor
    } = helpers;
    const canonicalMaterialCategoryName = (categoryName) => {
        if (roomKind === "kitchen" && normalizeForMatching(categoryName) === normalizeForMatching("Dosseret")) {
            return getDisplayCategoryName(roomKind, "Dosserets");
        }

        return categoryName;
    };
    const roomSelections = getEffectiveRoomSelections(roomKind, selections);
    const buildBoardValue = (categoryName, ...analysisAliases) => {
        const selectionValue = formatSelectionValue(roomSelections?.[categoryName]);

        if (selectionValue) {
            return selectionValue;
        }

        const analyzedValue = getAnalyzedMaterialBoardMatch(analyzedBoard, [categoryName, ...analysisAliases]);

        return String(analyzedValue || "").trim();
    };
    const formattedSelectionValue = (categoryName) => formatSelectionValue(roomSelections?.[categoryName]);
    const hasModificationScope = Array.isArray(estimate?.targetElements) && estimate.targetElements.length > 0;
    const resolveFocusedValue = (elementName) => resolveFocusedMaterialBoardValue({
        roomKind,
        elementName,
        estimate,
        selections,
        analyzedBoard,
        helpers: {
            getEffectiveRoomSelections,
            formatSelectionValue,
            getDisplayCategoryName,
            extractComparableDescriptor
        }
    });
    const estimateDrivenBoard = Array.isArray(estimate?.materialItems)
        ? estimate.materialItems
            .map((item) => {
                const label = String(item?.label || "").trim();

                if (!label) {
                    return null;
                }

                if (roomKind === "kitchen") {
                    if (label === "Armoires") {
                        return {
                            categoryName: canonicalMaterialCategoryName(getDisplayCategoryName(roomKind, "Armoires")),
                            value: resolveFocusedValue("Armoires") || formattedSelectionValue("Armoires")
                        };
                    }

                    if (label === "Comptoirs") {
                        return {
                            categoryName: canonicalMaterialCategoryName(getDisplayCategoryName(roomKind, "Comptoirs")),
                            value: formattedSelectionValue("Comptoirs")
                                || String(estimate?.resolvedMaterialSelections?.Comptoirs || estimate?.countertopProject?.materialSelection || "").trim()
                                || getAnalyzedMaterialBoardMatch(analyzedBoard, ["Comptoirs"])
                        };
                    }

                    if (label === "Dosseret") {
                        return {
                            categoryName: canonicalMaterialCategoryName(getDisplayCategoryName(roomKind, "Dosserets")),
                            value: formattedSelectionValue("Dosserets") || getAnalyzedMaterialBoardMatch(analyzedBoard, ["Dosseret", "Dosserets"])
                        };
                    }

                    if (["Évier", "Robinetterie", "Poignées", "Éclairage", "Hotte"].includes(label)) {
                        return {
                            categoryName: canonicalMaterialCategoryName(getDisplayCategoryName(roomKind, label)),
                            value: hasModificationScope ? resolveFocusedValue(label) : buildBoardValue(label)
                        };
                    }
                }

                if (roomKind === "bathroom") {
                    if (["Meuble lavabo avec évier intégré", "Base de meuble lavabo", "Base de comptoir suspendu"].includes(label)) {
                        return {
                            categoryName: canonicalMaterialCategoryName(getDisplayCategoryName(roomKind, "Type de base")),
                            value: formattedSelectionValue("Type de base")
                        };
                    }

                    if (label === "Comptoir meuble lavabo") {
                        return {
                            categoryName: canonicalMaterialCategoryName(getDisplayCategoryName(roomKind, "Type de comptoir")),
                            value: formattedSelectionValue("Type de comptoir") || String(estimate?.resolvedMaterialSelections?.["Comptoir lavabo"] || "").trim()
                        };
                    }

                    if (["Matériau lavabo", "Type de lavabo", "Douche", "Bain", "Robinetterie", "Toilette", "Éclairage"].includes(label)) {
                        const resolvedValue = hasModificationScope ? resolveFocusedValue(label) : buildBoardValue(label);
                        const normalizedValue = normalizeForMatching(resolvedValue);
                        if (normalizedValue === normalizeForMatching("Aucune douche") || normalizedValue === normalizeForMatching("Aucun bain")) {
                            return null;
                        }
                        return {
                            categoryName: canonicalMaterialCategoryName(getDisplayCategoryName(roomKind, label)),
                            value: resolvedValue
                        };
                    }

                    if (label === "Tuiles murales") {
                        return {
                            categoryName: canonicalMaterialCategoryName(getDisplayCategoryName(roomKind, label)),
                            value: buildTileMaterialBoardValue(roomSelections?.["Tuiles murales - format"], roomSelections?.["Couleur tuiles murales"]) || getAnalyzedMaterialBoardMatch(analyzedBoard, ["Tuiles murales"])
                        };
                    }

                    if (label === "Tuiles de sol") {
                        return {
                            categoryName: canonicalMaterialCategoryName(getDisplayCategoryName(roomKind, label)),
                            value: buildTileMaterialBoardValue(roomSelections?.["Tuiles de sol - format"], roomSelections?.["Couleur tuiles de sol"]) || getAnalyzedMaterialBoardMatch(analyzedBoard, ["Tuiles de sol", "Plancher"])
                        };
                    }
                }

                return null;
            })
            .filter((item) => item?.categoryName && item?.value)
        : [];
    const supplementalEstimateBoard = roomKind === "kitchen" && Array.isArray(estimate?.targetElements)
        ? estimate.targetElements
            .map((elementName) => {
                if (!["Hotte", "Robinetterie"].includes(elementName)) {
                    return null;
                }

                const selectionValue = formattedSelectionValue(elementName);

                if (!selectionValue) {
                    return null;
                }

                return {
                    categoryName: canonicalMaterialCategoryName(getDisplayCategoryName(roomKind, elementName)),
                    value: selectionValue
                };
            })
            .filter(Boolean)
        : [];
    const deduplicatedEstimateBoard = [...estimateDrivenBoard, ...supplementalEstimateBoard].reduce((entries, item) => {
        const alreadyIncluded = entries.some((entry) => normalizeForMatching(entry.categoryName) === normalizeForMatching(item.categoryName));

        if (!alreadyIncluded) {
            entries.push(item);
        }

        return entries;
    }, []);
    const focusedFallbackBoard = hasModificationScope
        ? estimate.targetElements
            .map((elementName) => {
                const selectionValue = resolveFocusedValue(elementName)
                    || buildBoardValue(elementName, getDisplayCategoryName(roomKind, elementName));

                if (!selectionValue) {
                    return null;
                }

                return {
                    categoryName: canonicalMaterialCategoryName(getDisplayCategoryName(roomKind, elementName)),
                    value: selectionValue
                };
            })
            .filter(Boolean)
            .reduce((entries, item) => {
                const alreadyIncluded = entries.some((entry) => normalizeForMatching(entry.categoryName) === normalizeForMatching(item.categoryName));

                if (!alreadyIncluded) {
                    entries.push(item);
                }

                return entries;
            }, [])
        : [];
    const focusedBoard = deduplicatedEstimateBoard.length > 0 ? deduplicatedEstimateBoard : focusedFallbackBoard;

    if (hasModificationScope) {
        return focusedBoard;
    }

    const fallbackBoard = getOrderedRoomSelectionEntries(roomKind, selections, { allowNoneValue: false })
        .slice(0, 8)
        .map(([categoryName, value]) => ({
            categoryName: canonicalMaterialCategoryName(getDisplayCategoryName(roomKind, categoryName)),
            value: formatSelectionValue(value)
        }));
    const kitchenHandleFallbackEntry = roomKind === "kitchen"
        ? (() => {
            const handleValue = formattedSelectionValue("Poignées");

            if (!handleValue) {
                return null;
            }

            const categoryName = canonicalMaterialCategoryName(getDisplayCategoryName(roomKind, "Poignées"));
            const alreadyIncluded = fallbackBoard.some((item) => normalizeForMatching(item.categoryName) === normalizeForMatching(categoryName));

            if (alreadyIncluded) {
                return null;
            }

            return {
                categoryName,
                value: handleValue
            };
        })()
        : null;

    const analyzedItems = Array.isArray(analyzedBoard)
        ? analyzedBoard
            .filter((item) => item?.categoryName && item?.value)
            .slice(0, 10)
            .map((item) => ({
                categoryName: canonicalMaterialCategoryName(item.categoryName),
                value: item.value
            }))
        : [];

    const primaryBoard = deduplicatedEstimateBoard.length > 0
        ? deduplicatedEstimateBoard
        : (kitchenHandleFallbackEntry ? [...fallbackBoard, kitchenHandleFallbackEntry] : fallbackBoard);

    if (analyzedItems.length === 0) {
        return primaryBoard;
    }

    const mergedBoard = [...primaryBoard];

    analyzedItems.forEach((analyzedItem) => {
        const alreadyIncluded = mergedBoard.some((boardItem) => normalizeForMatching(boardItem.categoryName) === normalizeForMatching(analyzedItem.categoryName));

        if (!alreadyIncluded && mergedBoard.length < 10) {
            mergedBoard.push(analyzedItem);
        }
    });

    return mergedBoard;
}