import { CONCEPT_DIRECTION_ORDER, getConceptDirectionDefinition, normalizeConceptDirectionId } from "./conceptDirections.js";
import { formatRoomKindLabel } from "./roomKindMetadata.js";
import { SUPPORTED_PROJECT_ROOM_KINDS } from "./roomKindRegistry.js";

const SUPPORTED_SCENARIO_ROOM_KINDS = Object.freeze([...SUPPORTED_PROJECT_ROOM_KINDS]);

function normalizeScenarioRoomKind(roomKind = "") {
    const normalizedRoomKind = String(roomKind || "").trim().toLowerCase();

    return SUPPORTED_SCENARIO_ROOM_KINDS.includes(normalizedRoomKind)
        ? normalizedRoomKind
        : "";
}

export function buildConceptProfileBakeoffScenarioId(roomKind = "", conceptDirection = "") {
    const normalizedRoomKind = normalizeScenarioRoomKind(roomKind);
    const normalizedConceptDirection = normalizeConceptDirectionId(conceptDirection);

    if (!normalizedRoomKind || !normalizedConceptDirection) {
        return "";
    }

    return `${normalizedRoomKind}:${normalizedConceptDirection}`;
}

export function resolveConceptProfileBakeoffScenario(roomKind = "", conceptDirection = "", language = "fr") {
    const normalizedRoomKind = normalizeScenarioRoomKind(roomKind);
    const normalizedConceptDirection = normalizeConceptDirectionId(conceptDirection);

    if (!normalizedRoomKind || !normalizedConceptDirection) {
        return null;
    }

    const directionDefinition = getConceptDirectionDefinition(normalizedConceptDirection, language);
    const roomLabel = formatRoomKindLabel(normalizedRoomKind, language);
    const directionLabel = directionDefinition?.label || normalizedConceptDirection;

    return {
        id: buildConceptProfileBakeoffScenarioId(normalizedRoomKind, normalizedConceptDirection),
        roomKind: normalizedRoomKind,
        conceptDirection: normalizedConceptDirection,
        roomLabel,
        directionLabel,
        label: `${roomLabel} · ${directionLabel}`
    };
}

export function listConceptProfileBakeoffScenarios(language = "fr") {
    return SUPPORTED_SCENARIO_ROOM_KINDS.flatMap((roomKind) => CONCEPT_DIRECTION_ORDER.map((conceptDirection) => (
        resolveConceptProfileBakeoffScenario(roomKind, conceptDirection, language)
    ))).filter(Boolean);
}

export function buildConceptProfileBakeoffRoomPlan({ roomKind = "", scenarioCoverage = [], language = "fr" } = {}) {
    const normalizedRoomKind = normalizeScenarioRoomKind(roomKind);

    if (!normalizedRoomKind) {
        return null;
    }

    const coverageByScenarioId = new Map(
        (Array.isArray(scenarioCoverage) ? scenarioCoverage : [])
            .filter((entry) => entry && typeof entry === "object")
            .map((entry) => [String(entry.id || "").trim(), entry])
    );
    const scenarioEntries = listConceptProfileBakeoffScenarios(language)
        .filter((entry) => entry.roomKind === normalizedRoomKind)
        .map((entry) => {
            const coverageEntry = coverageByScenarioId.get(entry.id);

            return {
                ...entry,
                comparisonGroupCount: Math.max(0, Math.round(Number(coverageEntry?.comparisonGroupCount) || 0)),
                covered: Boolean(coverageEntry?.covered)
            };
        });
    const pendingScenarioEntries = scenarioEntries.filter((entry) => !entry.covered);
    const coveredScenarioCount = scenarioEntries.filter((entry) => entry.covered).length;

    return {
        roomKind: normalizedRoomKind,
        roomLabel: formatRoomKindLabel(normalizedRoomKind, language),
        scenarioEntries,
        pendingScenarioEntries,
        coveredScenarioCount,
        totalScenarioCount: scenarioEntries.length,
        ready: pendingScenarioEntries.length === 0,
        nextScenarioEntry: pendingScenarioEntries[0] || null
    };
}

export function buildConceptProfileBakeoffScenarioCoverage(groups = [], language = "fr") {
    const coverageCountByScenarioId = new Map();

    (Array.isArray(groups) ? groups : []).forEach((groupEntry) => {
        const scenarioId = buildConceptProfileBakeoffScenarioId(groupEntry?.roomKind, groupEntry?.conceptDirection);

        if (!scenarioId) {
            return;
        }

        coverageCountByScenarioId.set(scenarioId, (coverageCountByScenarioId.get(scenarioId) || 0) + 1);
    });

    return listConceptProfileBakeoffScenarios(language).map((scenarioEntry) => ({
        ...scenarioEntry,
        comparisonGroupCount: coverageCountByScenarioId.get(scenarioEntry.id) || 0,
        covered: coverageCountByScenarioId.has(scenarioEntry.id)
    }));
}