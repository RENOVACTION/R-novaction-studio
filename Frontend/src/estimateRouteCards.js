function normalizeCurrencyValue(value) {
    const numericValue = Number(value);
    return Number.isFinite(numericValue) ? numericValue : 0;
}

function normalizeLanguage(language = "fr") {
    return String(language || "fr").trim().toLowerCase() === "en" ? "en" : "fr";
}

function normalizeConceptDirectionId(value = "") {
    const normalizedValue = String(value || "").trim().toLowerCase();

    if (["budget-friendly", "balanced", "premium"].includes(normalizedValue)) {
        return normalizedValue;
    }

    return "";
}

// ─── Scenario builder ────────────────────────────────────────────────────────
// Produces 3 scenarios (optimistic / probable / pessimistic) from an estimate
// object. All computation is pure client-side — no backend call needed.
export function buildEstimateScenarios({
    estimate = {},
    formatCurrency = (v) => String(v || 0),
    language = "fr"
} = {}) {
    const lang = normalizeLanguage(language);
    const low  = normalizeCurrencyValue(estimate?.clientFacingRange?.low  || estimate?.low);
    const high = normalizeCurrencyValue(estimate?.clientFacingRange?.high || estimate?.high);
    const mid  = normalizeCurrencyValue(estimate?.clientFacingMid || estimate?.mid || ((low + high) / 2));

    if (low <= 0 && high <= 0) return null;

    const ctx = estimate?.estimateDecisionContext || {};

    // — Reserve guidance (already on the estimate)
    const reserveHigh = normalizeCurrencyValue(ctx?.reserveGuidance?.recommendedRange?.high) || 0.18;
    const reserveAdjustments = Array.isArray(ctx?.reserveGuidance?.adjustments) ? ctx.reserveGuidance.adjustments : [];

    // — Hidden work triggers
    const hiddenWorkTriggers = Array.isArray(ctx?.hiddenWorkTriggers) ? ctx.hiddenWorkTriggers : [];
    const hiddenWorkCount = hiddenWorkTriggers.length;

    // — Municipal permit fee (minimum residential from fee profile)
    const municipalProfiles = Array.isArray(ctx?.municipalPermitContext?.profiles) ? ctx.municipalPermitContext.profiles : [];
    const feeProfile = municipalProfiles.find((p) => String(p?.category || "").toLowerCase() === "permit-fee") || null;
    const permitMinFee = normalizeCurrencyValue(feeProfile?.feeModel?.minimumResidential) || 0;
    const permitRequired = permitMinFee > 0;

    // — Compute the 3 totals
    const optimisticTotal = Math.round(low);
    const probableTotal   = Math.round(mid);
    // Pessimistic = high + reserve cushion on top + permit fee if triggered
    const hiddenWorkExtra = hiddenWorkCount >= 3 ? Math.round(high * 0.12) : hiddenWorkCount > 0 ? Math.round(high * 0.06) : 0;
    const reserveExtra    = Math.round(high * Math.max(0, reserveHigh - 0.08)); // reserve above built-in 8%
    const pessimisticTotal = Math.round(high + hiddenWorkExtra + reserveExtra + permitMinFee);

    // — Reasons per scenario
    const optimisticReasons = lang === "en"
        ? ["No hidden-work surprises detected", "Site access straightforward", "No permit required for this scope"]
        : ["Aucun travail caché détecté", "Accès chantier simple", "Pas de permis requis pour cette portée"];

    const probableReasons = lang === "en"
        ? [
            hiddenWorkCount > 0 ? `${hiddenWorkCount} hidden-work risk(s) provisioned` : "Standard contingency applied",
            permitRequired ? "Permit fee provisioned" : "No permit fee triggered",
            "Central estimate with typical coordination"
          ]
        : [
            hiddenWorkCount > 0 ? `${hiddenWorkCount} risque(s) caché(s) provisionné(s)` : "Contingence standard appliquée",
            permitRequired ? "Frais de permis provisionnés" : "Pas de frais de permis déclenché",
            "Estimé central avec coordination typique"
          ];

    const pessimisticReasons = [];
    if (hiddenWorkCount > 0) {
        const label = hiddenWorkCount >= 3
            ? (lang === "en" ? `${hiddenWorkCount} hidden-work risks materialise` : `${hiddenWorkCount} risques cachés se concrétisent`)
            : (lang === "en" ? "Hidden-work risk triggers reserves" : "Risques cachés déclenchent la réserve");
        pessimisticReasons.push(label);
    }
    for (const adj of reserveAdjustments.slice(0, 2)) {
        if (adj?.label) pessimisticReasons.push(lang === "en" ? adj.label : adj.label);
    }
    if (permitRequired) {
        pessimisticReasons.push(lang === "en" ? `Municipal permit fee +${formatCurrency(permitMinFee)}` : `Frais permis municipal +${formatCurrency(permitMinFee)}`);
    }
    if (pessimisticReasons.length === 0) {
        pessimisticReasons.push(lang === "en" ? "All risk factors fully activated" : "Tous les facteurs de risque activés");
    }

    return {
        optimistic: {
            label: lang === "en" ? "Optimistic" : "Optimiste",
            total: optimisticTotal,
            value: formatCurrency(optimisticTotal),
            reasons: optimisticReasons.slice(0, 3),
            color: "#4ade80"
        },
        probable: {
            label: lang === "en" ? "Probable" : "Probable",
            total: probableTotal,
            value: formatCurrency(probableTotal),
            reasons: probableReasons.slice(0, 3),
            color: "#c8960c",
            highlighted: true
        },
        pessimistic: {
            label: lang === "en" ? "Worst-case" : "Cas défavorable",
            total: pessimisticTotal,
            value: formatCurrency(pessimisticTotal),
            reasons: pessimisticReasons.slice(0, 3),
            color: "#f87171",
            permitLine: permitRequired ? { fee: permitMinFee, formatted: formatCurrency(permitMinFee) } : null
        }
    };
}

export function buildBudgetRouteCards({
    estimate = {},
    activeConceptDirectionId = "",
    formatCurrency = (value) => String(value || 0),
    language = "fr",
    variant = "full"
} = {}) {
    const normalizedLanguage = normalizeLanguage(language);
    const low = normalizeCurrencyValue(estimate?.clientFacingRange?.low || estimate?.low);
    const high = normalizeCurrencyValue(estimate?.clientFacingRange?.high || estimate?.high);
    const mid = normalizeCurrencyValue(estimate?.clientFacingMid || estimate?.mid || ((low + high) / 2));

    if (low <= 0 && mid <= 0 && high <= 0) {
        return [];
    }

    const activeRouteId = normalizeConceptDirectionId(activeConceptDirectionId || estimate?.conceptDirection);
    const isModificationVariant = variant === "modification";
    const routeDefinitions = [
        {
            id: "budget-friendly",
            amount: low,
            label: normalizedLanguage === "en" ? "Lower-cost route" : "Route plus serrée",
            detail: normalizedLanguage === "en"
                ? (isModificationVariant
                    ? "Keep the intervention narrow, avoid pulling adjacent elements into scope, and preserve more of the existing room shell."
                    : "Hold more of the current shell, standardize finish choices, and trim optional upgrades before they widen the scope.")
                : (isModificationVariant
                    ? "Garder l'intervention serrée, éviter d'entraîner les éléments adjacents et conserver davantage l'enveloppe existante."
                    : "Conserver plus de l'existant, standardiser les choix de finition et couper les options qui élargissent la portée."),
            inactiveBadge: ""
        },
        {
            id: "balanced",
            amount: mid,
            label: normalizedLanguage === "en" ? "Balanced route" : "Route équilibrée",
            detail: normalizedLanguage === "en"
                ? (isModificationVariant
                    ? "Protect the visible result without reopening the whole room, and keep enough budget room for normal coordination."
                    : "Use the middle of the range to keep the finish direction coherent while protecting durability and normal chantier coordination.")
                : (isModificationVariant
                    ? "Protéger le résultat visible sans rouvrir toute la pièce, avec assez de marge pour la coordination normale du chantier."
                    : "Prendre le milieu de fourchette pour garder une direction cohérente tout en protégeant la durabilité et la coordination normale du chantier."),
            inactiveBadge: normalizedLanguage === "en" ? "Recommended base" : "Base recommandée"
        },
        {
            id: "premium",
            amount: high,
            label: normalizedLanguage === "en" ? "Premium route" : "Route premium",
            detail: normalizedLanguage === "en"
                ? (isModificationVariant
                    ? "Leave room for adjacent refinements, deeper prep, and heavier remediation if field conditions turn out less forgiving."
                    : "Leave room for richer finishes, more prep, and less compromise on detailing if the project wants a stronger upgrade.")
                : (isModificationVariant
                    ? "Garder de la marge pour les raffinements adjacents, une préparation plus poussée et des reprises plus lourdes si le chantier l'exige."
                    : "Garder de la marge pour des finis plus riches, plus de préparation et moins de compromis sur le détail si le projet vise une montée en gamme."),
            inactiveBadge: ""
        }
    ];

    return routeDefinitions.map((route) => ({
        id: route.id,
        label: route.label,
        value: formatCurrency(route.amount),
        detail: route.detail,
        badge: activeRouteId === route.id
            ? (normalizedLanguage === "en" ? "Active direction" : "Direction active")
            : route.inactiveBadge
    }));
}