function createCostRange(low = 0, high = 0) {
    const normalizedLow = Math.max(0, Number(low) || 0);
    const normalizedHigh = Math.max(normalizedLow, Number(high) || normalizedLow);

    return {
        low: Math.round(normalizedLow),
        high: Math.round(normalizedHigh)
    };
}

function clampNumber(value, min, max) {
    return Math.min(Math.max(Number.isFinite(value) ? value : min, min), max);
}

export function computeTargetedRangeCompression({
    kind = "labor",
    confidenceScore = 0,
    hasVisualComparison = false,
    hasSupplierEvidence = false,
    hasMeasurementEvidence = false,
    hiddenWorkCount = 0
}) {
    let compression = 0;

    if (confidenceScore >= 0.84) {
        compression += kind === "material" ? 0.18 : 0.15;
    } else if (confidenceScore >= 0.76) {
        compression += kind === "material" ? 0.12 : 0.1;
    } else if (confidenceScore >= 0.68) {
        compression += 0.06;
    }

    if (hasVisualComparison) {
        compression += 0.03;
    }

    if (hasMeasurementEvidence) {
        compression += kind === "material" ? 0.05 : 0.07;
    }

    if (hasSupplierEvidence) {
        compression += kind === "material" ? 0.09 : 0.03;
    }

    if (hiddenWorkCount >= 3) {
        compression -= 0.05;
    } else if (hiddenWorkCount > 0) {
        compression -= 0.02;
    }

    return clampNumber(compression, 0, kind === "material" ? 0.34 : 0.28);
}

export function tightenTargetedEstimateLineItemRange(lineItem, options = {}) {
    const spread = Math.max((lineItem?.high || 0) - (lineItem?.low || 0), 0);

    if (spread <= 0) {
        return lineItem;
    }

    const compression = computeTargetedRangeCompression(options);

    if (compression <= 0) {
        return lineItem;
    }

    const totalReduction = spread * compression;
    const lowWeight = options.kind === "material" ? 0.34 : 0.28;
    const tightenedRange = createCostRange(
        (lineItem?.low || 0) + (totalReduction * lowWeight),
        (lineItem?.high || 0) - (totalReduction * (1 - lowWeight))
    );

    return {
        ...lineItem,
        low: tightenedRange.low,
        high: tightenedRange.high,
        note: lineItem?.note
            ? `${lineItem.note} • Fourchette resserrée par données ciblées`
            : "Fourchette resserrée par données ciblées"
    };
}

export function adjustTargetedContingencyMultiplier(baseMultiplier, { confidenceScore = 0, hasMeasurementEvidence = false }) {
    const baseline = Math.max(Number(baseMultiplier) || 0, 0);

    if (baseline <= 0) {
        return 0;
    }

    let factor = 1;

    if (confidenceScore >= 0.84) {
        factor -= 0.2;
    } else if (confidenceScore >= 0.76) {
        factor -= 0.12;
    }

    if (hasMeasurementEvidence) {
        factor -= 0.08;
    }

    return clampNumber(baseline * factor, 0.03, 0.22);
}