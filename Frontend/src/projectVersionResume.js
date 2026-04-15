function hasImagePayload(imageLike) {
    if (!imageLike || typeof imageLike !== "object") {
        return false;
    }

    return [imageLike.dataUrl, imageLike.url, imageLike.imageUrl].some((value) => typeof value === "string" && value.trim());
}

function hasGeneratedVisualPayload(versionEntry = {}) {
    if (typeof versionEntry?.generationResult?.imageUrl === "string" && versionEntry.generationResult.imageUrl.trim()) {
        return true;
    }

    if (Array.isArray(versionEntry?.generationHistory) && versionEntry.generationHistory.some((entry) => (
        typeof entry?.imageUrl === "string" && entry.imageUrl.trim()
    ))) {
        return true;
    }

    return hasImagePayload(versionEntry?.comparisonImage);
}

export function hasProjectVersionBeforeAfterPair(versionEntry = {}) {
    return hasImagePayload(versionEntry?.referencePhoto) && hasImagePayload(versionEntry?.submissionAfterPhoto);
}

function hasPlanContent(versionEntry = {}) {
    return Array.isArray(versionEntry?.plan?.walls) && versionEntry.plan.walls.length > 0;
}

export function hasProjectVersionResumeContent(versionEntry = {}) {
    return hasImagePayload(versionEntry?.referencePhoto)
        || hasImagePayload(versionEntry?.submissionAfterPhoto)
        || hasImagePayload(versionEntry?.roomInspirationImage)
        || hasGeneratedVisualPayload(versionEntry)
        || hasPlanContent(versionEntry);
}

function getProjectVersionResumePriority(versionEntry = {}, latestVersionId = "") {
    const hasAnalysisPair = hasProjectVersionBeforeAfterPair(versionEntry);
    const hasResumeContent = hasProjectVersionResumeContent(versionEntry);
    const hasGeneratedVisual = hasGeneratedVisualPayload(versionEntry);
    const isLatestVersion = String(versionEntry?.id || "").trim() === String(latestVersionId || "").trim();

    return (hasAnalysisPair ? 500 : 0)
        + (hasResumeContent ? 220 : 0)
        + (hasGeneratedVisual ? 80 : 0)
        + (isLatestVersion && hasResumeContent ? 30 : 0)
        - (isLatestVersion && !hasResumeContent ? 120 : 0);
}

function getVersionCreatedAtTimestamp(versionEntry = {}) {
    const parsedTimestamp = Date.parse(String(versionEntry?.createdAt || ""));
    return Number.isFinite(parsedTimestamp) ? parsedTimestamp : 0;
}

export function selectProjectVersionForResume(projectVersions = [], { latestVersionId = "", projectId = "" } = {}) {
    const normalizedProjectId = String(projectId || "").trim();
    const scopedVersions = (Array.isArray(projectVersions) ? projectVersions : []).filter((versionEntry) => {
        if (!normalizedProjectId) {
            return true;
        }

        return String(versionEntry?.projectId || "").trim() === normalizedProjectId;
    });

    if (scopedVersions.length === 0) {
        return null;
    }

    const sortedVersions = [...scopedVersions].sort((leftVersion, rightVersion) => {
        const priorityDelta = getProjectVersionResumePriority(rightVersion, latestVersionId) - getProjectVersionResumePriority(leftVersion, latestVersionId);

        if (priorityDelta !== 0) {
            return priorityDelta;
        }

        return getVersionCreatedAtTimestamp(rightVersion) - getVersionCreatedAtTimestamp(leftVersion);
    });

    if (hasProjectVersionResumeContent(sortedVersions[0])) {
        return sortedVersions[0];
    }

    return sortedVersions.find((versionEntry) => String(versionEntry?.id || "").trim() === String(latestVersionId || "").trim())
        || sortedVersions[0]
        || null;
}