function normalizeEvidenceLabel(value = "") {
    return String(value || "")
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()
        .trim();
}

function uniqueEvidenceLabels(labels = []) {
    return (Array.isArray(labels) ? labels : [])
        .map((label) => String(label || "").trim())
        .filter(Boolean)
        .filter((label, index, items) => items.findIndex((candidate) => normalizeEvidenceLabel(candidate) === normalizeEvidenceLabel(label)) === index);
}

function buildEvidenceLabels(estimate = {}, predicate) {
    const technicalEvidenceLines = Array.isArray(estimate?.technicalEvidenceLines) ? estimate.technicalEvidenceLines : [];

    return uniqueEvidenceLabels(
        technicalEvidenceLines
            .filter((entry) => entry?.label && predicate(entry))
            .map((entry) => entry.label)
    ).slice(0, 6);
}

export function isKnownEstimateInputSource(inputSource = "") {
    return ["selection-material", "selection-fixture"].includes(String(inputSource || "").trim().toLowerCase());
}

export function buildKnownEvidenceLabels(estimate = {}) {
    return buildEvidenceLabels(estimate, (entry) => isKnownEstimateInputSource(entry?.inputSource));
}

export function buildInferredEvidenceLabels(estimate = {}) {
    return buildEvidenceLabels(estimate, (entry) => !isKnownEstimateInputSource(entry?.inputSource));
}