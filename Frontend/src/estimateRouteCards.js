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