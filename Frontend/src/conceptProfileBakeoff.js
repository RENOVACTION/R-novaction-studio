import { buildConceptProfileCostEstimate } from "./conceptProfileCostModel.js";
import { buildConceptProfileBakeoffScenarioCoverage } from "./conceptProfileBakeoffScenarios.js";

function clampScore(value, fallbackValue = 0) {
    const parsedValue = Number(value);

    if (!Number.isFinite(parsedValue)) {
        return fallbackValue;
    }

    return Math.max(0, Math.min(100, Math.round(parsedValue)));
}

function resolveAssessmentScore(assessment, fallbackScores) {
    if (Number.isFinite(Number(assessment?.score))) {
        return clampScore(assessment.score, fallbackScores.accept);
    }

    const recommendedAction = String(assessment?.recommendedAction || "").trim().toLowerCase();

    if (recommendedAction === "retry") {
        return fallbackScores.retry;
    }

    if (recommendedAction === "review") {
        return fallbackScores.review;
    }

    if (recommendedAction === "refine") {
        return fallbackScores.refine;
    }

    return fallbackScores.accept;
}

function buildLatencyScore(latencyMs = 0) {
    const safeLatencyMs = Math.max(0, Number(latencyMs) || 0);

    if (safeLatencyMs <= 15000) {
        return 100;
    }

    if (safeLatencyMs <= 25000) {
        return 90;
    }

    if (safeLatencyMs <= 40000) {
        return 80;
    }

    if (safeLatencyMs <= 60000) {
        return 68;
    }

    if (safeLatencyMs <= 90000) {
        return 55;
    }

    if (safeLatencyMs <= 120000) {
        return 45;
    }

    return 30;
}

function formatLatencyLabel(latencyMs = 0) {
    const safeLatencyMs = Math.max(0, Math.round(Number(latencyMs) || 0));

    if (safeLatencyMs >= 60000) {
        const minutes = Math.floor(safeLatencyMs / 60000);
        const seconds = Math.round((safeLatencyMs % 60000) / 1000);

        return `${minutes} min ${String(seconds).padStart(2, "0")} s`;
    }

    if (safeLatencyMs >= 1000) {
        return `${(safeLatencyMs / 1000).toFixed(safeLatencyMs >= 10000 ? 0 : 1)} s`;
    }

    return `${safeLatencyMs} ms`;
}

function normalizeConceptProfileBakeoffProfile(entry = {}) {
    const profileId = String(entry?.profileId || entry?.modelProfile || "").trim().toLowerCase();

    if (!profileId) {
        return null;
    }

    const latencyMs = Math.max(0, Math.round(Number(entry?.latencyMs) || 0));

    return {
        profileId,
        profileLabel: String(entry?.profileLabel || profileId).trim(),
        modelIdentifier: String(entry?.modelIdentifier || "").trim(),
        provider: String(entry?.provider || "").trim().toLowerCase(),
        providerLabel: String(entry?.providerLabel || "").trim(),
        rank: Math.max(1, Math.round(Number(entry?.rank) || 999)),
        overallScore: clampScore(entry?.overallScore, 0),
        sourceLockScore: clampScore(entry?.sourceLockScore, 0),
        qualityScore: clampScore(entry?.qualityScore, 0),
        latencyMs,
        latencyLabel: String(entry?.latencyLabel || formatLatencyLabel(latencyMs)).trim(),
        estimatedCostUsd: Math.max(0, Number(entry?.estimatedCostUsd) || 0),
        estimatedCostLabel: String(entry?.estimatedCostLabel || "").trim(),
        billingSource: String(entry?.billingSource || "").trim().toLowerCase(),
        qualityLabel: String(entry?.qualityLabel || "").trim(),
        sourceLockLabel: String(entry?.sourceLockLabel || "").trim()
    };
}

export function buildConceptProfileBakeoffEntry({
    profileId = "",
    profileLabel = "",
    modelIdentifier = "",
    provider = "",
    imageSize = "",
    latencyMs = 0,
    billingEstimate = null,
    qualityAssessment = null,
    driftAssessment = null
} = {}) {
    const safeLatencyMs = Math.max(0, Math.round(Number(latencyMs) || 0));
    const qualityScore = resolveAssessmentScore(qualityAssessment, {
        retry: 34,
        review: 48,
        refine: 70,
        accept: 88
    });
    const sourceLockScore = resolveAssessmentScore(driftAssessment, {
        retry: 28,
        review: 44,
        refine: 68,
        accept: 92
    });
    const latencyScore = buildLatencyScore(safeLatencyMs);
    const frontendCostEstimate = buildConceptProfileCostEstimate({
        profileId,
        modelIdentifier,
        provider,
        imageSize
    });
    const hasBackendBillingEstimate = Number.isFinite(Number(billingEstimate?.estimatedCostUsd));
    const costEstimate = hasBackendBillingEstimate
        ? {
            provider: String(billingEstimate?.provider || frontendCostEstimate.provider || provider || "").trim().toLowerCase(),
            providerLabel: String(billingEstimate?.providerLabel || frontendCostEstimate.providerLabel || "").trim(),
            imageMegapixels: Number.isFinite(Number(billingEstimate?.imageMegapixels))
                ? Math.max(0, Number(billingEstimate.imageMegapixels))
                : frontendCostEstimate.imageMegapixels,
            estimatedCostUsd: Math.max(0, Number(billingEstimate?.estimatedCostUsd) || 0),
            estimatedCostLabel: String(billingEstimate?.estimatedCostLabel || "").trim(),
            billingSource: String(billingEstimate?.source || "server-rate-card").trim().toLowerCase()
        }
        : {
            ...frontendCostEstimate,
            billingSource: "frontend-profile-estimate"
        };

    return {
        profileId: String(profileId || "").trim().toLowerCase(),
        profileLabel: String(profileLabel || "").trim(),
        modelIdentifier: String(modelIdentifier || "").trim(),
        provider: costEstimate.provider,
        providerLabel: costEstimate.providerLabel,
        latencyMs: safeLatencyMs,
        latencyLabel: formatLatencyLabel(safeLatencyMs),
        latencyScore,
        imageMegapixels: costEstimate.imageMegapixels,
        estimatedCostUsd: costEstimate.estimatedCostUsd,
        estimatedCostLabel: costEstimate.estimatedCostLabel,
        billingSource: costEstimate.billingSource,
        qualityScore,
        qualityLabel: String(qualityAssessment?.label || "").trim(),
        qualityRecommendedAction: String(qualityAssessment?.recommendedAction || "").trim().toLowerCase(),
        sourceLockScore,
        sourceLockLabel: String(driftAssessment?.label || "").trim(),
        sourceLockRecommendedAction: String(driftAssessment?.recommendedAction || "").trim().toLowerCase(),
        overallScore: clampScore((sourceLockScore * 0.5) + (qualityScore * 0.35) + (latencyScore * 0.15), 0),
        rank: 0
    };
}

export function rankConceptProfileBakeoffEntries(entries = [], preferredProfile = "") {
    const normalizedPreferredProfile = String(preferredProfile || "").trim().toLowerCase();

    return [...(Array.isArray(entries) ? entries : [])]
        .filter((entry) => entry && typeof entry === "object")
        .sort((leftEntry, rightEntry) => {
            if ((rightEntry.overallScore || 0) !== (leftEntry.overallScore || 0)) {
                return (rightEntry.overallScore || 0) - (leftEntry.overallScore || 0);
            }

            if ((rightEntry.sourceLockScore || 0) !== (leftEntry.sourceLockScore || 0)) {
                return (rightEntry.sourceLockScore || 0) - (leftEntry.sourceLockScore || 0);
            }

            if ((rightEntry.qualityScore || 0) !== (leftEntry.qualityScore || 0)) {
                return (rightEntry.qualityScore || 0) - (leftEntry.qualityScore || 0);
            }

            if ((leftEntry.latencyMs || 0) !== (rightEntry.latencyMs || 0)) {
                return (leftEntry.latencyMs || 0) - (rightEntry.latencyMs || 0);
            }

            if (leftEntry.profileId === normalizedPreferredProfile && rightEntry.profileId !== normalizedPreferredProfile) {
                return -1;
            }

            if (rightEntry.profileId === normalizedPreferredProfile && leftEntry.profileId !== normalizedPreferredProfile) {
                return 1;
            }

            return String(leftEntry.profileLabel || leftEntry.profileId || "").localeCompare(
                String(rightEntry.profileLabel || rightEntry.profileId || "")
            );
        })
        .map((entry, index) => ({
            ...entry,
            rank: index + 1
        }));
}

export function collectConceptProfileBakeoffGroups(entries = []) {
    const groupsById = new Map();

    (Array.isArray(entries) ? entries : []).forEach((entry) => {
        const requestSummary = entry?.requestSummary;

        if (String(requestSummary?.compareVariantType || "").trim().toLowerCase() !== "concept-profile") {
            return;
        }

        const groupId = String(
            requestSummary?.compareVariantGroupId
            || entry?.compareVariantGroupId
            || entry?.imageUrl
            || ""
        ).trim();

        if (!groupId || groupsById.has(groupId)) {
            return;
        }

        const profiles = (Array.isArray(requestSummary?.compareVariantProfiles) ? requestSummary.compareVariantProfiles : [])
            .map((profileEntry) => normalizeConceptProfileBakeoffProfile(profileEntry))
            .filter(Boolean);

        if (profiles.length < 2) {
            return;
        }

        groupsById.set(groupId, {
            groupId,
            roomKind: String(requestSummary?.roomKind || entry?.roomKind || "").trim().toLowerCase(),
            conceptDirection: String(
                requestSummary?.conceptDirection
                || entry?.conceptDirection
                || ""
            ).trim().toLowerCase(),
            preferredProfileId: String(
                requestSummary?.compareVariantProfile
                || profiles.find((profileEntry) => profileEntry.rank === 1)?.profileId
                || ""
            ).trim().toLowerCase(),
            profiles
        });
    });

    return Array.from(groupsById.values());
}

export function summarizeConceptProfileBakeoffHistory(entries = [], options = {}) {
    const normalizedPreferredProfile = String(options?.preferredProfile || "").trim().toLowerCase();
    const minimumGroupCount = Math.max(1, Math.round(Number(options?.minimumGroupCount) || 3));
    const minimumScoreMargin = Math.max(1, Number(options?.minimumScoreMargin) || 4);
    const minimumScenarioCount = Math.max(1, Math.round(Number(options?.minimumScenarioCount) || 4));
    const language = String(options?.language || "fr").trim().toLowerCase() === "en" ? "en" : "fr";
    const comparisonGroups = collectConceptProfileBakeoffGroups(entries);
    const aggregateByProfileId = new Map();

    comparisonGroups.forEach((groupEntry) => {
        groupEntry.profiles.forEach((profileEntry) => {
            const existingSummary = aggregateByProfileId.get(profileEntry.profileId) || {
                profileId: profileEntry.profileId,
                profileLabel: profileEntry.profileLabel,
                modelIdentifiers: new Set(),
                providers: new Set(),
                billingSources: new Set(),
                comparisonCount: 0,
                winCount: 0,
                overallScoreTotal: 0,
                sourceLockScoreTotal: 0,
                qualityScoreTotal: 0,
                latencyMsTotal: 0,
                estimatedCostUsdTotal: 0
            };

            existingSummary.profileLabel = existingSummary.profileLabel || profileEntry.profileLabel;
            existingSummary.comparisonCount += 1;
            existingSummary.winCount += profileEntry.rank === 1 ? 1 : 0;
            existingSummary.overallScoreTotal += profileEntry.overallScore || 0;
            existingSummary.sourceLockScoreTotal += profileEntry.sourceLockScore || 0;
            existingSummary.qualityScoreTotal += profileEntry.qualityScore || 0;
            existingSummary.latencyMsTotal += profileEntry.latencyMs || 0;
            existingSummary.estimatedCostUsdTotal += profileEntry.estimatedCostUsd || 0;

            if (profileEntry.modelIdentifier) {
                existingSummary.modelIdentifiers.add(profileEntry.modelIdentifier);
            }

            if (profileEntry.providerLabel) {
                existingSummary.providers.add(profileEntry.providerLabel);
            }

            if (profileEntry.billingSource) {
                existingSummary.billingSources.add(profileEntry.billingSource);
            }

            aggregateByProfileId.set(profileEntry.profileId, existingSummary);
        });
    });

    const profileSummaries = Array.from(aggregateByProfileId.values())
        .map((profileEntry) => {
            const comparisonCount = Math.max(1, profileEntry.comparisonCount);
            const averageLatencyMs = Math.round(profileEntry.latencyMsTotal / comparisonCount);
            const averageEstimatedCostUsd = Math.max(0, Math.round((profileEntry.estimatedCostUsdTotal / comparisonCount) * 1000) / 1000);
            const totalEstimatedCostUsd = Math.max(0, Math.round(profileEntry.estimatedCostUsdTotal * 1000) / 1000);

            return {
                profileId: profileEntry.profileId,
                profileLabel: profileEntry.profileLabel || profileEntry.profileId,
                modelIdentifiers: Array.from(profileEntry.modelIdentifiers),
                providers: Array.from(profileEntry.providers),
                billingSources: Array.from(profileEntry.billingSources),
                comparisonCount,
                winCount: profileEntry.winCount,
                winRate: comparisonGroups.length > 0
                    ? Math.round((profileEntry.winCount / comparisonGroups.length) * 100)
                    : 0,
                averageOverallScore: clampScore(profileEntry.overallScoreTotal / comparisonCount, 0),
                averageSourceLockScore: clampScore(profileEntry.sourceLockScoreTotal / comparisonCount, 0),
                averageQualityScore: clampScore(profileEntry.qualityScoreTotal / comparisonCount, 0),
                averageLatencyMs,
                averageLatencyLabel: formatLatencyLabel(averageLatencyMs),
                averageEstimatedCostUsd,
                averageEstimatedCostLabel: averageEstimatedCostUsd > 0 ? `~US$${averageEstimatedCostUsd.toFixed(3)}` : "",
                totalEstimatedCostUsd,
                totalEstimatedCostLabel: totalEstimatedCostUsd > 0 ? `~US$${totalEstimatedCostUsd.toFixed(3)}` : ""
            };
        })
        .sort((leftEntry, rightEntry) => {
            if ((rightEntry.averageOverallScore || 0) !== (leftEntry.averageOverallScore || 0)) {
                return (rightEntry.averageOverallScore || 0) - (leftEntry.averageOverallScore || 0);
            }

            if ((rightEntry.winCount || 0) !== (leftEntry.winCount || 0)) {
                return (rightEntry.winCount || 0) - (leftEntry.winCount || 0);
            }

            if ((rightEntry.averageSourceLockScore || 0) !== (leftEntry.averageSourceLockScore || 0)) {
                return (rightEntry.averageSourceLockScore || 0) - (leftEntry.averageSourceLockScore || 0);
            }

            if ((rightEntry.averageQualityScore || 0) !== (leftEntry.averageQualityScore || 0)) {
                return (rightEntry.averageQualityScore || 0) - (leftEntry.averageQualityScore || 0);
            }

            if ((leftEntry.averageLatencyMs || 0) !== (rightEntry.averageLatencyMs || 0)) {
                return (leftEntry.averageLatencyMs || 0) - (rightEntry.averageLatencyMs || 0);
            }

            if (leftEntry.profileId === normalizedPreferredProfile && rightEntry.profileId !== normalizedPreferredProfile) {
                return -1;
            }

            if (rightEntry.profileId === normalizedPreferredProfile && leftEntry.profileId !== normalizedPreferredProfile) {
                return 1;
            }

            return String(leftEntry.profileLabel || leftEntry.profileId || "").localeCompare(
                String(rightEntry.profileLabel || rightEntry.profileId || "")
            );
        })
        .map((profileEntry, index) => ({
            ...profileEntry,
            rank: index + 1
        }));

    const leadingProfile = profileSummaries[0] || null;
    const runnerUpProfile = profileSummaries[1] || null;
    const scenarioCoverage = buildConceptProfileBakeoffScenarioCoverage(comparisonGroups, language);
    const coveredScenarioCount = scenarioCoverage.filter((scenarioEntry) => scenarioEntry.covered).length;
    const totalScenarioCount = scenarioCoverage.length;
    const providerLabels = Array.from(new Set(profileSummaries.flatMap((profileEntry) => Array.isArray(profileEntry.providers) ? profileEntry.providers : [])));
    const totalEstimatedCostUsd = Math.max(0, Math.round(profileSummaries.reduce(
        (total, profileEntry) => total + (Number(profileEntry.totalEstimatedCostUsd) || 0),
        0
    ) * 1000) / 1000);
    const requiresScenarioCoverage = coveredScenarioCount > 0;
    const scenarioCoverageReady = !requiresScenarioCoverage || coveredScenarioCount >= minimumScenarioCount;
    const scoreMargin = leadingProfile && runnerUpProfile
        ? Math.max(0, Math.round((leadingProfile.averageOverallScore || 0) - (runnerUpProfile.averageOverallScore || 0)))
        : 0;
    const stableRecommendation = Boolean(
        leadingProfile
        && comparisonGroups.length >= minimumGroupCount
        && scenarioCoverageReady
        && (
            !runnerUpProfile
            || scoreMargin >= minimumScoreMargin
            || (leadingProfile.winRate || 0) >= 60
        )
    );

    return {
        comparisonGroupCount: comparisonGroups.length,
        minimumGroupCount,
        minimumScoreMargin,
        minimumScenarioCount,
        leadingProfileId: leadingProfile?.profileId || "",
        leadingProfileLabel: leadingProfile?.profileLabel || "",
        leadingProfileAverageEstimatedCostLabel: leadingProfile?.averageEstimatedCostLabel || "",
        coveredScenarioCount,
        totalScenarioCount,
        requiresScenarioCoverage,
        scenarioCoverageReady,
        scenarioCoverage,
        providerLabels,
        totalEstimatedCostUsd,
        totalEstimatedCostLabel: totalEstimatedCostUsd > 0 ? `~US$${totalEstimatedCostUsd.toFixed(3)}` : "",
        scoreMargin,
        stableRecommendation,
        recommendedProfileId: stableRecommendation ? leadingProfile?.profileId || "" : "",
        recommendedProfileLabel: stableRecommendation ? leadingProfile?.profileLabel || "" : "",
        profileSummaries
    };
}