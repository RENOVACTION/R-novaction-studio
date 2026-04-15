const CONCEPT_DIRECTION_DEFINITIONS = Object.freeze({
    "budget-friendly": {
        id: "budget-friendly",
        labels: {
            en: "Budget-friendly",
            fr: "Budget maîtrisé"
        },
        summaries: {
            en: "Cost-aware direction with standard sizing, restrained detailing, and value-conscious material choices.",
            fr: "Direction attentive au budget avec formats standards, détails sobres et matériaux à bon rendement visuel."
        }
    },
    balanced: {
        id: "balanced",
        labels: {
            en: "Balanced",
            fr: "Équilibrée"
        },
        summaries: {
            en: "Mid-range direction balancing visual impact, durability, and budget discipline.",
            fr: "Direction intermédiaire qui équilibre impact visuel, durabilité et maîtrise budgétaire."
        }
    },
    premium: {
        id: "premium",
        labels: {
            en: "Premium",
            fr: "Premium"
        },
        summaries: {
            en: "Elevated direction with richer materials, stronger detailing, and a more bespoke renovation feel.",
            fr: "Direction plus haut de gamme avec matières plus riches, détails plus poussés et rendu plus sur mesure."
        }
    }
});

export const CONCEPT_DIRECTION_ORDER = Object.freeze([
    "budget-friendly",
    "balanced",
    "premium"
]);

export const DEFAULT_CONCEPT_DIRECTION_ID = "balanced";

function normalizeUiLanguage(language = "fr") {
    return String(language || "fr").trim().toLowerCase() === "en" ? "en" : "fr";
}

export function normalizeConceptDirectionId(value) {
    const normalizedValue = String(value || "").trim().toLowerCase();
    return CONCEPT_DIRECTION_ORDER.includes(normalizedValue)
        ? normalizedValue
        : "";
}

export function getConceptDirectionDefinition(directionId, language = "fr") {
    const normalizedDirectionId = normalizeConceptDirectionId(directionId);

    if (!normalizedDirectionId) {
        return null;
    }

    const definition = CONCEPT_DIRECTION_DEFINITIONS[normalizedDirectionId];
    const normalizedLanguage = normalizeUiLanguage(language);

    return {
        id: definition.id,
        label: definition.labels[normalizedLanguage],
        summary: definition.summaries[normalizedLanguage]
    };
}

export function getConceptDirectionRequestPlan(language = "fr") {
    return CONCEPT_DIRECTION_ORDER
        .map((directionId) => getConceptDirectionDefinition(directionId, language))
        .filter(Boolean);
}