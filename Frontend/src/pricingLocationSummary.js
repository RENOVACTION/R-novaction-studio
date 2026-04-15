function normalizePricingLocationValue(value = "") {
    return String(value || "")
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()
        .trim();
}

function uniquePricingLocationValues(values = []) {
    return (Array.isArray(values) ? values : [])
        .map((value) => String(value || "").trim())
        .filter(Boolean)
        .filter((value, index, entries) => entries.findIndex((candidate) => normalizePricingLocationValue(candidate) === normalizePricingLocationValue(value)) === index);
}

function getEstimatePricingLocationSummary(estimate = null) {
    const laborRateReference = estimate?.estimateDecisionContext?.laborRateReference;
    const materialPriceBaskets = Array.isArray(estimate?.estimateDecisionContext?.materialPriceBaskets)
        ? estimate.estimateDecisionContext.materialPriceBaskets
        : [];
    const sourceEntries = [
        laborRateReference && typeof laborRateReference === "object" ? laborRateReference : null,
        ...materialPriceBaskets.filter((entry) => entry && typeof entry === "object")
    ].filter(Boolean);

    if (sourceEntries.length === 0) {
        return null;
    }

    const resolvedCity = uniquePricingLocationValues(sourceEntries.map((entry) => entry?.resolvedCity))[0] || "";
    const resolvedRegion = uniquePricingLocationValues(sourceEntries.map((entry) => entry?.resolvedRegion || entry?.region))[0] || "";
    const resolutionSource = String(sourceEntries.find((entry) => entry?.locationResolutionSource)?.locationResolutionSource || "").trim();

    if (!resolvedCity && !resolvedRegion) {
        return null;
    }

    return {
        resolvedCity,
        resolvedRegion,
        resolutionSource
    };
}

function getPricingCoverageLabel(sourceEntries = [], language = "fr") {
    const coverageTypes = uniquePricingLocationValues(sourceEntries.map((entry) => entry?.pricingCoverageType || ""));

    if (coverageTypes.some((entry) => entry.includes("adjusted-fallback"))) {
        return language === "en" ? "Pricing coverage: adjusted fallback" : "Couverture prix: repli ajusté";
    }

    if (coverageTypes.some((entry) => entry.includes("exact-regional-derived"))) {
        return language === "en" ? "Pricing coverage: exact regional variant" : "Couverture prix: variante régionale exacte";
    }

    if (coverageTypes.some((entry) => entry.includes("exact-regional"))) {
        return language === "en" ? "Pricing coverage: exact regional book" : "Couverture prix: repère régional exact";
    }

    return "";
}

function getPricingLocationResolutionLabel(resolutionSource = "", language = "fr") {
    const normalizedSource = String(resolutionSource || "").trim().toLowerCase();

    if (normalizedSource === "postalcode") {
        return language === "en" ? "resolved from postal code" : "résolue par code postal";
    }

    if (normalizedSource === "city") {
        return language === "en" ? "resolved from city" : "résolue par ville";
    }

    if (normalizedSource === "region") {
        return language === "en" ? "aligned to declared region" : "alignée sur la région déclarée";
    }

    return "";
}

export function buildEstimatePricingLocationCardDetail(estimate = null, language = "fr") {
    const pricingLocationSummary = getEstimatePricingLocationSummary(estimate);

    if (!pricingLocationSummary) {
        return "";
    }

    const zoneParts = uniquePricingLocationValues([
        pricingLocationSummary.resolvedCity,
        pricingLocationSummary.resolvedRegion
    ]);

    if (zoneParts.length === 0) {
        return "";
    }

    return `${language === "en" ? "Zone" : "Zone"} ${zoneParts.join(" • ")}`;
}

export function buildEstimatePricingCoverageDetail(estimate = null, language = "fr") {
    const laborRateReference = estimate?.estimateDecisionContext?.laborRateReference;
    const materialPriceBaskets = Array.isArray(estimate?.estimateDecisionContext?.materialPriceBaskets)
        ? estimate.estimateDecisionContext.materialPriceBaskets
        : [];
    const sourceEntries = [
        laborRateReference && typeof laborRateReference === "object" ? laborRateReference : null,
        ...materialPriceBaskets.filter((entry) => entry && typeof entry === "object")
    ].filter(Boolean);

    if (sourceEntries.length === 0) {
        return "";
    }

    return getPricingCoverageLabel(sourceEntries, language);
}

export function buildEstimatePricingLocationSectionLine(estimate = null, language = "fr") {
    const pricingLocationSummary = getEstimatePricingLocationSummary(estimate);

    if (!pricingLocationSummary) {
        return "";
    }

    const zoneParts = uniquePricingLocationValues([
        pricingLocationSummary.resolvedCity,
        pricingLocationSummary.resolvedRegion
    ]);
    const zoneValue = zoneParts.join(" • ");
    const resolutionLabel = getPricingLocationResolutionLabel(pricingLocationSummary.resolutionSource, language);

    if (!zoneValue) {
        return "";
    }

    return [
        `${language === "en" ? "Jobsite zone" : "Zone chantier"}: ${zoneValue}`,
        resolutionLabel
    ].filter(Boolean).join(" • ");
}