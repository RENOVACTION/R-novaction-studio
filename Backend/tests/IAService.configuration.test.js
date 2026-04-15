const test = require("node:test");
const assert = require("node:assert/strict");

const IAService = require("../services/IAService");

const {
    areVisionFallbacksEnabled,
    deriveProductTitleFromUrl,
    finalizeProductReference,
    inferFallbackComparisonRoomType,
    inferProductReferenceFallbackAppearance,
    getVisionProviderCandidates
} = IAService.__testables;

function withEnv(overrides, callback) {
    const previousValues = new Map(
        Object.keys(overrides).map((key) => [key, process.env[key]])
    );

    Object.entries(overrides).forEach(([key, value]) => {
        if (value === undefined || value === null) {
            delete process.env[key];
            return;
        }

        process.env[key] = String(value);
    });

    try {
        return callback();
    } finally {
        previousValues.forEach((value, key) => {
            if (value === undefined) {
                delete process.env[key];
                return;
            }

            process.env[key] = value;
        });
    }
}

test("uses only the preferred vision provider when fallbacks are disabled", () => {
    withEnv({
        VISION_ANALYSIS_PROVIDER: "gemini",
        VISION_ANALYSIS_ALLOW_FALLBACKS: "false",
        GEMINI_API_KEY: "test-gemini-key",
        REPLICATE_API_TOKEN: "test-replicate-token",
        OPENAI_API_KEY: undefined,
        ANTHROPIC_API_KEY: undefined
    }, () => {
        assert.equal(areVisionFallbacksEnabled(), false);
        assert.deepEqual(getVisionProviderCandidates("gemini"), ["gemini"]);

        const configuration = IAService.getAIConfigurationSummary();

        assert.equal(configuration.preferredVisionProvider, "gemini");
        assert.equal(configuration.demoSafeModelProfile, "seedream");
        assert.equal(configuration.visionFallbacksEnabled, false);
        assert.deepEqual(configuration.visionProviderCandidates, ["gemini"]);
        assert.equal(configuration.providerRouting.roomUnderstanding.preferredProvider, "gemini");
        assert.deepEqual(configuration.providerRouting.roomUnderstanding.providerCandidates, ["gemini"]);
    });
});

test("keeps configured fallback providers available when fallbacks are enabled", () => {
    withEnv({
        VISION_ANALYSIS_PROVIDER: "gemini",
        VISION_ANALYSIS_ALLOW_FALLBACKS: "true",
        GEMINI_API_KEY: "test-gemini-key",
        REPLICATE_API_TOKEN: "test-replicate-token",
        OPENAI_API_KEY: undefined,
        ANTHROPIC_API_KEY: undefined
    }, () => {
        assert.equal(areVisionFallbacksEnabled(), true);
        assert.deepEqual(getVisionProviderCandidates("gemini"), ["gemini", "replicate"]);

        const configuration = IAService.getAIConfigurationSummary();

        assert.equal(configuration.preferredVisionProvider, "gemini");
        assert.equal(configuration.visionFallbacksEnabled, true);
        assert.deepEqual(configuration.visionProviderCandidates, ["gemini", "replicate"]);
        assert.equal(configuration.providerRouting.roomUnderstanding.preferredProvider, "gemini");
        assert.deepEqual(configuration.providerRouting.roomUnderstanding.providerCandidates, ["gemini", "replicate"]);
    });
});

test("supports task-specific provider routing for material boards and product matching", () => {
    withEnv({
        VISION_ANALYSIS_PROVIDER: "gemini",
        VISION_MATERIAL_BOARD_PROVIDER: "openai",
        VISION_PRODUCT_REFERENCE_PROVIDER: "anthropic",
        VISION_ANALYSIS_ALLOW_FALLBACKS: "true",
        GEMINI_API_KEY: "test-gemini-key",
        OPENAI_API_KEY: "test-openai-key",
        ANTHROPIC_API_KEY: "test-anthropic-key",
        REPLICATE_API_TOKEN: "test-replicate-token"
    }, () => {
        const configuration = IAService.getAIConfigurationSummary();

        assert.equal(configuration.preferredVisionProvider, "gemini");
        assert.equal(configuration.providerRouting.materialBoardAnalysis.preferredProvider, "openai");
        assert.deepEqual(configuration.providerRouting.materialBoardAnalysis.providerCandidates, ["openai", "replicate", "gemini", "anthropic"]);
        assert.equal(configuration.providerRouting.productMatchingSupport.preferredProvider, "anthropic");
        assert.equal(configuration.providerRouting.wholeRoomConceptGeneration.provider, "replicate");
        assert.equal(configuration.providerRouting.localizedImageEditing.provider, "replicate");
    });
});

test("deriveProductTitleFromUrl falls back to the previous slug when the last path segment is only a numeric product id", () => {
    assert.equal(
        deriveProductTitleFromUrl("https://www.homedepot.ca/produit/luxo-marbre-relax-vanite-murale-30-po-a-1-tiroir-avec-lavabo-relax-s30-vasque-wave-avec-trop-plein/1001818475"),
        "Luxo Marbre Relax Vanite Murale 30 Po A 1 Tiroir Avec Lavabo Relax S30 Vasque Wave Avec Trop Plein"
    );
});

test("inferProductReferenceFallbackAppearance recovers brown wood cues from title-only vanity metadata", () => {
    const fallbackAppearance = inferProductReferenceFallbackAppearance({
        targetElement: "Meuble lavabo"
    }, {
        preferredTargetElement: "Meuble lavabo"
    }, {
        productTitle: "Brown Wood-Look Bathroom Vanity"
    });

    assert.equal(fallbackAppearance.material, "bois imitation");
    assert.equal(fallbackAppearance.finish, "grain de bois");
    assert.equal(fallbackAppearance.dominantColor, "brun");
    assert.match(fallbackAppearance.appearanceSignature, /meuble lavabo/i);
    assert.match(fallbackAppearance.appearanceSignature, /brun/i);
});

test("finalizeProductReference fills missing vanity appearance fields from fallback metadata cues", () => {
    const finalizedProductReference = finalizeProductReference({
        targetElement: "Meuble lavabo",
        category: "Vanite",
        summary: "",
        material: "",
        finish: "",
        dominantColor: "",
        appearanceSignature: ""
    }, {
        roomKind: "bathroom",
        preferredTargetElement: "Meuble lavabo",
        productUrl: "https://example.com/brown-wood-look-bathroom-vanity"
    }, {
        productTitle: "Brown Wood-Look Bathroom Vanity",
        pageTitle: "Brown Wood-Look Bathroom Vanity",
        merchantName: "Example"
    });

    assert.equal(finalizedProductReference.material, "bois imitation");
    assert.equal(finalizedProductReference.finish, "grain de bois");
    assert.equal(finalizedProductReference.dominantColor, "brun");
    assert.match(finalizedProductReference.appearanceSignature, /effet bois/i);
    assert.match(finalizedProductReference.replacementInstruction, /brun/i);
});

test("inferFallbackComparisonRoomType preserves broader room kinds when no kitchen or bathroom program is visible", () => {
    assert.equal(inferFallbackComparisonRoomType({
        analysisText: "Type de piece: bureau\nMurs: peinture pale\nPlancher: plancher flottant\nÉclairage: plafonnier simple",
        elementMap: {
            Murs: "peinture pale",
            Plancher: "plancher flottant",
            "Éclairage": "plafonnier simple"
        },
        fallbackRoomKind: "office"
    }), "office");

    assert.equal(inferFallbackComparisonRoomType({
        analysisText: "Type de piece: buanderie\nLaveuse: visible\nSécheuse: visible\nPlancher: vinyle",
        elementMap: {
            Laveuse: "visible",
            "Sécheuse": "visible",
            Plancher: "vinyle"
        },
        fallbackRoomKind: "laundry"
    }), "laundry");

    assert.equal(inferFallbackComparisonRoomType({
        analysisText: "Type de piece: sous-sol\nMurs: beton peint\nEscalier: visible",
        elementMap: {
            Murs: "beton peint",
            Escalier: "visible"
        },
        fallbackRoomKind: "basement"
    }), "basement");
});