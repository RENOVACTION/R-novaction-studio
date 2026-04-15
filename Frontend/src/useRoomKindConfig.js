/**
 * useRoomKindConfig — React hook providing room-kind configuration
 * through the central registry.
 *
 * Reduces direct dependency on inline App.jsx room config structures
 * by providing a stable, memoized room config object for any supported room.
 */

import { useMemo } from "react";
import {
    isSupportedProjectRoomKind,
    getBoardCategories,
    getAccessoryConfigs,
    getModificationScope,
    getCostReference,
    getSignaturePresets,
    getDominantBriefFields,
    getEstimateScenarioLabel,
    getTypicalTotalRange,
    getRoomPromptFocus,
    getRoomRenderLabel
} from "./roomKindRegistry.js";
import { formatRoomKindLabel, getRoomKindFamily } from "./roomKindMetadata.js";

export function useRoomKindConfig(roomKind, language = "fr") {
    return useMemo(() => ({
        roomKind,
        isSupported: isSupportedProjectRoomKind(roomKind),
        family: getRoomKindFamily(roomKind),
        label: formatRoomKindLabel(roomKind, language),
        boardCategories: getBoardCategories(roomKind),
        accessoryConfigs: getAccessoryConfigs(roomKind),
        modificationScope: getModificationScope(roomKind),
        costReference: getCostReference(roomKind),
        signaturePresets: getSignaturePresets(roomKind),
        dominantBriefFields: getDominantBriefFields(roomKind),
        estimateScenarioLabel: getEstimateScenarioLabel(roomKind),
        typicalTotalRange: getTypicalTotalRange(roomKind),
        promptFocus: getRoomPromptFocus(roomKind),
        renderLabel: getRoomRenderLabel(roomKind)
    }), [roomKind, language]);
}
