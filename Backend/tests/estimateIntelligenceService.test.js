const test = require("node:test");
const assert = require("node:assert/strict");

const {
    buildEstimateDecisionContext,
    buildPricingFreshnessAssessment,
    findApprovedRealJobComparables,
    findEstimateSubmissionPlaybooks,
    findLaborRateReference,
    findMatchingMicroScopes,
    findMaterialPriceBaskets,
    findMunicipalPermitProfiles,
    findQuebecMarketContextEntries,
    findPermitAndLogisticsRules,
    findPublishedBenchmarks,
    findEstimateQuoteExamples,
    findQuebecCodeRules,
    findQuebecRenovationPlaybookSteps,
    findTriggeredHiddenWork,
    getCatalogSummary,
    getEstimateIntelligenceCatalogs,
    resolveRegionalAdjustmentProfile
} = require("../services/estimateIntelligenceService");

test("matches a kitchen sink and faucet micro-scope", () => {
    const scopes = findMatchingMicroScopes({
        roomKind: "kitchen",
        changedElements: ["Évier", "Robinetterie"]
    });

    assert.equal(scopes[0].id, "kitchen-sink-faucet-replacement");
});

test("matches the kitchenette conversion package for compact full kitchenette scopes", () => {
    const scopes = findMatchingMicroScopes({
        roomKind: "kitchen",
        changedElements: ["Armoires", "Comptoirs", "Dosseret", "Évier", "Robinetterie", "Plancher"]
    });

    assert.equal(scopes[0].id, "kitchenette-conversion-package");
});

test("triggers wet-zone hidden work for shower wall tile scopes", () => {
    const triggers = findTriggeredHiddenWork({
        roomKind: "bathroom",
        changedElements: ["Douche", "Tuiles murales"]
    });

    assert.ok(triggers.some((entry) => entry.id === "shower-waterproof-unknown"));
});

test("surfaces active kitchen hidden work and permit review for sink-line layout resets", () => {
    const triggers = findTriggeredHiddenWork({
        roomKind: "kitchen",
        changedElements: ["Armoires", "Comptoirs", "Évier", "Robinetterie"]
    });
    const permitRules = findPermitAndLogisticsRules({
        roomKind: "kitchen",
        changedElements: ["Armoires", "Comptoirs", "Évier", "Robinetterie"],
        occupancyState: "occupied"
    });

    assert.ok(triggers.some((entry) => entry.id === "cabinet-wall-backing-reset"));
    assert.ok(triggers.some((entry) => entry.id === "kitchen-services-relocation"));
    assert.ok(triggers.some((entry) => entry.id === "countertop-leveling-support"));
    assert.ok(permitRules.some((entry) => entry.id === "kitchen-layout-technical-review"));
    assert.ok(permitRules.some((entry) => entry.id === "kitchen-occupied-water-shutdown"));
    assert.ok(permitRules.some((entry) => entry.id === "kitchen-indoor-air-finish-review"));
});

test("surfaces bathroom moisture, ventilation, and hazard checks for wet-zone demolition", () => {
    const triggers = findTriggeredHiddenWork({
        roomKind: "bathroom",
        changedElements: ["Douche", "Plancher", "Tuiles murales"]
    });
    const permitRules = findPermitAndLogisticsRules({
        roomKind: "bathroom",
        changedElements: ["Douche", "Plancher", "Tuiles murales"]
    });

    assert.ok(triggers.some((entry) => entry.id === "bathroom-subfloor-moisture-repair"));
    assert.ok(permitRules.some((entry) => entry.id === "wet-zone-opening-review"));
    assert.ok(permitRules.some((entry) => entry.id === "bathroom-ventilation-route-review"));
    assert.ok(permitRules.some((entry) => entry.id === "bathroom-demo-hazard-screen"));
});

test("surfaces older-home lead and asbestos checks when the construction period is pre-1960", () => {
    const triggers = findTriggeredHiddenWork({
        roomKind: "kitchen",
        changedElements: ["Armoires", "Plancher"],
        propertyContext: {
            constructionPeriod: "pre-1960"
        }
    });
    const permitRules = findPermitAndLogisticsRules({
        roomKind: "kitchen",
        changedElements: ["Armoires", "Plancher"],
        propertyContext: {
            constructionPeriod: "pre-1960"
        }
    });

    assert.ok(triggers.some((entry) => entry.id === "kitchen-legacy-flooring-hazard-assessment"));
    assert.ok(triggers.some((entry) => entry.id === "kitchen-pre1960-lead-containment"));
    assert.ok(permitRules.some((entry) => entry.id === "kitchen-qualified-hazard-review"));
});

test("surfaces basement older-home hazard checks for strip-out scopes", () => {
    const triggers = findTriggeredHiddenWork({
        roomKind: "basement",
        changedElements: ["Plancher", "Murs", "Fenetres"],
        propertyContext: {
            constructionPeriod: "pre-1960"
        }
    });
    const permitRules = findPermitAndLogisticsRules({
        roomKind: "basement",
        changedElements: ["Plancher", "Murs", "Fenetres"],
        propertyContext: {
            constructionPeriod: "pre-1960"
        }
    });

    assert.ok(triggers.some((entry) => entry.id === "basement-legacy-finish-hazard-assessment"));
    assert.ok(triggers.some((entry) => entry.id === "basement-pre1960-lead-containment"));
    assert.ok(triggers.some((entry) => entry.id === "basement-slab-moisture-subfloor-reset"));
    assert.ok(permitRules.some((entry) => entry.id === "basement-demo-hazard-screen"));
    assert.ok(permitRules.some((entry) => entry.id === "basement-qualified-hazard-review"));
    assert.ok(permitRules.some((entry) => entry.id === "basement-envelope-moisture-sequencing"));
    assert.ok(permitRules.some((entry) => entry.id === "basement-indoor-air-remediation-review"));
    assert.ok(permitRules.some((entry) => entry.id === "basement-window-egress-review"));
});

test("surfaces dry-room older-home hazard checks for wall and floor refreshes", () => {
    const triggers = findTriggeredHiddenWork({
        roomKind: "office",
        changedElements: ["Plancher", "Murs"],
        propertyContext: {
            constructionPeriod: "pre-1960"
        }
    });
    const permitRules = findPermitAndLogisticsRules({
        roomKind: "office",
        changedElements: ["Plancher", "Murs"],
        propertyContext: {
            constructionPeriod: "pre-1960"
        }
    });

    assert.ok(triggers.some((entry) => entry.id === "dry-room-legacy-flooring-hazard-assessment"));
    assert.ok(triggers.some((entry) => entry.id === "dry-room-pre1960-lead-containment"));
    assert.ok(triggers.some((entry) => entry.id === "dry-room-exterior-wall-insulation-reset"));
    assert.ok(permitRules.some((entry) => entry.id === "dry-room-demo-hazard-screen"));
    assert.ok(permitRules.some((entry) => entry.id === "dry-room-qualified-hazard-review"));
    assert.ok(permitRules.some((entry) => entry.id === "dry-room-exterior-wall-open-review"));
    assert.ok(permitRules.some((entry) => entry.id === "dry-room-indoor-air-finish-review"));
});

test("surfaces laundry room hazards and permit reviews for appliance-wall refreshes", () => {
    const triggers = findTriggeredHiddenWork({
        roomKind: "laundry",
        changedElements: ["Laveuse", "Sécheuse", "Plancher"],
        propertyContext: {
            constructionPeriod: "1960-1989"
        }
    });
    const permitRules = findPermitAndLogisticsRules({
        roomKind: "laundry",
        changedElements: ["Laveuse", "Sécheuse", "Plancher"],
        propertyContext: {
            constructionPeriod: "1960-1989"
        }
    });

    assert.ok(triggers.some((entry) => entry.id === "laundry-drain-vent-adaptation"));
    assert.ok(triggers.some((entry) => entry.id === "laundry-legacy-flooring-hazard-assessment"));
    assert.ok(triggers.some((entry) => entry.id === "laundry-overflow-floor-protection-reset"));
    assert.ok(permitRules.some((entry) => entry.id === "laundry-mechanical-review"));
    assert.ok(permitRules.some((entry) => entry.id === "laundry-demo-hazard-screen"));
    assert.ok(permitRules.some((entry) => entry.id === "laundry-qualified-hazard-review"));
    assert.ok(permitRules.some((entry) => entry.id === "laundry-dryer-exhaust-route-review"));
    assert.ok(permitRules.some((entry) => entry.id === "laundry-overflow-protection-review"));
    assert.ok(permitRules.some((entry) => entry.id === "laundry-indoor-air-humidity-review"));
});

test("finds approved Montreal municipal permit profiles for basement finish-out work", () => {
    const profiles = findMunicipalPermitProfiles({
        roomKind: "basement",
        changedElements: ["Plancher", "Murs", "Fenetres"],
        propertyContext: {
            city: "Montreal",
            region: "Grand Montreal",
            propertyType: "house"
        },
        pricingScenario: {
            key: "full-room-renovation"
        },
        transitionContext: {
            kind: "complete"
        }
    });

    assert.ok(profiles.some((entry) => entry.id === "montreal-interior-renovation-permit-review-2026"));
    assert.ok(profiles.some((entry) => entry.id === "montreal-renovation-permit-fee-formula-2025"));
    assert.ok(profiles.some((entry) => entry.id === "montreal-public-domain-occupancy-permit-2026"));
});

test("surfaces borough-specific Montreal permit routing when the arrondissement is known", () => {
    const profiles = findMunicipalPermitProfiles({
        roomKind: "kitchen",
        changedElements: ["Armoires", "Comptoirs", "Evier", "Robinetterie"],
        propertyContext: {
            city: "Montreal",
            region: "Grand Montreal",
            borough: "Rosemont-La Petite-Patrie",
            propertyType: "house"
        },
        pricingScenario: {
            key: "kitchen-renovation"
        },
        transitionContext: {
            kind: "complete"
        }
    });

    const boroughRoutingProfile = profiles.find((entry) => entry.id === "montreal-borough-permit-routing-2026");

    assert.ok(boroughRoutingProfile);
    assert.match(boroughRoutingProfile?.dossierPending || "", /Rosemont-La Petite-Patrie/i);
});

test("surfaces protected-sector municipal review when the property context is flagged", () => {
    const profiles = findMunicipalPermitProfiles({
        roomKind: "bathroom",
        changedElements: ["Douche", "Lavabo", "Plancher"],
        propertyContext: {
            city: "Montreal",
            region: "Grand Montreal",
            propertyType: "house",
            protectedSectorState: "heritage"
        },
        pricingScenario: {
            key: "bathroom-renovation"
        },
        transitionContext: {
            kind: "complete"
        }
    });

    assert.ok(profiles.some((entry) => entry.id === "montreal-protected-sector-extra-review-2025"));
});

test("finds approved Quebec playbook guidance for basement envelope-first work", () => {
    const playbookSteps = findQuebecRenovationPlaybookSteps({
        roomKind: "basement",
        changedElements: ["Plancher", "Murs"],
        transitionContext: {
            kind: "complete"
        },
        pricingScenario: {
            key: "full-room-renovation"
        }
    });

    assert.ok(playbookSteps.some((entry) => entry.id === "ecohabitation-basement-moisture-first-2024"));
    assert.ok(!playbookSteps.some((entry) => entry.id === "ecohabitation-basement-window-light-2024"));
});

test("does not surface older-home hazard screens for known 1990-plus projects", () => {
    const triggers = findTriggeredHiddenWork({
        roomKind: "bathroom",
        changedElements: ["Douche", "Tuiles murales"],
        propertyContext: {
            constructionPeriod: "1990-plus"
        }
    });
    const permitRules = findPermitAndLogisticsRules({
        roomKind: "bathroom",
        changedElements: ["Douche", "Tuiles murales"],
        propertyContext: {
            constructionPeriod: "1990-plus"
        }
    });

    assert.ok(!triggers.some((entry) => entry.id === "bathroom-legacy-wet-wall-hazard-assessment"));
    assert.ok(!triggers.some((entry) => entry.id === "bathroom-pre1960-lead-containment"));
    assert.ok(!permitRules.some((entry) => entry.id === "bathroom-qualified-hazard-review"));
    assert.ok(!permitRules.some((entry) => entry.id === "bathroom-demo-hazard-screen"));
});

test("does not surface basement or dry-room older-home hazard screens for 1990-plus projects", () => {
    const basementTriggers = findTriggeredHiddenWork({
        roomKind: "basement",
        changedElements: ["Plancher", "Murs", "Fenetres"],
        propertyContext: {
            constructionPeriod: "1990-plus"
        }
    });
    const basementPermitRules = findPermitAndLogisticsRules({
        roomKind: "basement",
        changedElements: ["Plancher", "Murs", "Fenetres"],
        propertyContext: {
            constructionPeriod: "1990-plus"
        }
    });
    const dryRoomTriggers = findTriggeredHiddenWork({
        roomKind: "office",
        changedElements: ["Plancher", "Murs"],
        propertyContext: {
            constructionPeriod: "1990-plus"
        }
    });
    const dryRoomPermitRules = findPermitAndLogisticsRules({
        roomKind: "office",
        changedElements: ["Plancher", "Murs"],
        propertyContext: {
            constructionPeriod: "1990-plus"
        }
    });

    assert.ok(!basementTriggers.some((entry) => entry.id === "basement-legacy-finish-hazard-assessment"));
    assert.ok(!basementTriggers.some((entry) => entry.id === "basement-pre1960-lead-containment"));
    assert.ok(!basementPermitRules.some((entry) => entry.id === "basement-demo-hazard-screen"));
    assert.ok(!basementPermitRules.some((entry) => entry.id === "basement-qualified-hazard-review"));
    assert.ok(!dryRoomTriggers.some((entry) => entry.id === "dry-room-legacy-flooring-hazard-assessment"));
    assert.ok(!dryRoomTriggers.some((entry) => entry.id === "dry-room-pre1960-lead-containment"));
    assert.ok(!dryRoomPermitRules.some((entry) => entry.id === "dry-room-demo-hazard-screen"));
    assert.ok(!dryRoomPermitRules.some((entry) => entry.id === "dry-room-qualified-hazard-review"));
});

test("resolves a condo occupied regional adjustment profile", () => {
    const profile = resolveRegionalAdjustmentProfile({
        region: "Grand Montreal",
        propertyType: "condo",
        occupancyState: "occupied"
    });

    assert.equal(profile.id, "grand-montreal-condo-occupied");
    assert.equal(profile.laborMultiplier, 1.08);
    assert.equal(profile.materialMultiplier, 1.02);
});

test("resolves Quebec City pricing from city and postal code before the default region", () => {
    const profile = resolveRegionalAdjustmentProfile({
        region: "Grand Montreal",
        city: "Quebec",
        postalCode: "G1M 3S4",
        propertyType: "condo",
        occupancyState: "occupied"
    });
    const grandMontrealLaborRateReference = findLaborRateReference({
        roomKind: "kitchen",
        propertyContext: {
            region: "Grand Montreal",
            propertyType: "condo",
            occupancyState: "occupied"
        }
    });
    const quebecLaborRateReference = findLaborRateReference({
        roomKind: "kitchen",
        propertyContext: {
            region: "Grand Montreal",
            city: "Quebec",
            postalCode: "G1M 3S4",
            propertyType: "condo",
            occupancyState: "occupied"
        }
    });
    const grandMontrealMaterialBaskets = findMaterialPriceBaskets({
        roomKind: "kitchen",
        changedElements: ["Comptoirs"],
        propertyContext: {
            region: "Grand Montreal"
        }
    });
    const quebecMaterialBaskets = findMaterialPriceBaskets({
        roomKind: "kitchen",
        changedElements: ["Comptoirs"],
        propertyContext: {
            region: "Grand Montreal",
            city: "Quebec",
            postalCode: "G1M 3S4",
            propertyType: "condo",
            occupancyState: "occupied"
        }
    });

    assert.equal(profile.id, "capitale-nationale-condo-occupied");
    assert.equal(quebecLaborRateReference?.resolvedRegion, "Capitale-Nationale");
    assert.equal(quebecLaborRateReference?.locationResolutionSource, "postalCode");
    assert.equal(quebecLaborRateReference?.isRegionAdjusted, true);
    assert.equal(quebecLaborRateReference?.pricingCoverageType, "exact-regional-derived-book");
    assert.equal(quebecLaborRateReference?.isDerivedRegionalBook, true);
    assert.equal(quebecLaborRateReference?.sourceBookId, "grand-montreal-2025-2026-default");
    assert.equal(quebecLaborRateReference?.sourceRegion, "Grand Montreal");
    assert.match(quebecLaborRateReference?.bookLabel || "", /Capitale-Nationale/i);
    assert.notEqual(
        quebecLaborRateReference?.tradeRates?.find((entry) => entry.id === "finish-carpentry-standard-2025")?.loadedHourlyCost,
        grandMontrealLaborRateReference?.tradeRates?.find((entry) => entry.id === "finish-carpentry-standard-2025")?.loadedHourlyCost
    );
    assert.equal(quebecMaterialBaskets[0]?.resolvedRegion, "Capitale-Nationale");
    assert.equal(quebecMaterialBaskets[0]?.isRegionAdjusted, true);
    assert.equal(quebecMaterialBaskets[0]?.pricingCoverageType, "exact-regional-derived-basket");
    assert.equal(quebecMaterialBaskets[0]?.isDerivedRegionalBasket, true);
    assert.equal(quebecMaterialBaskets[0]?.sourceRegion, "Grand Montreal");
    assert.notEqual(quebecMaterialBaskets[0]?.observedPriceRange?.high, grandMontrealMaterialBaskets[0]?.observedPriceRange?.high);
});

test("exports operational estimate intelligence catalogs for frontend calibration", () => {
    const catalogs = getEstimateIntelligenceCatalogs();

    assert.ok(Array.isArray(catalogs.microScopes));
    assert.ok(Array.isArray(catalogs.contractorActuals));
    assert.ok(Array.isArray(catalogs.supplierBenchmarks));
    assert.ok(Array.isArray(catalogs.baseLaborRateBooks));
    assert.ok(Array.isArray(catalogs.laborRateBooks));
    assert.ok(Array.isArray(catalogs.runtimeLaborRateBooks));
    assert.ok(Array.isArray(catalogs.baseMaterialPriceBaskets));
    assert.ok(Array.isArray(catalogs.materialPriceBaskets));
    assert.ok(Array.isArray(catalogs.stagedMaterialPriceBaskets));
    assert.ok(Array.isArray(catalogs.publishedBenchmarks));
    assert.ok(Array.isArray(catalogs.stagedPublishedBenchmarks));
    assert.ok(Array.isArray(catalogs.quebecRenovationPlaybooks));
    assert.ok(Array.isArray(catalogs.stagedQuebecRenovationPlaybooks));
    assert.ok(Array.isArray(catalogs.quebecCodeRules));
    assert.ok(Array.isArray(catalogs.stagedQuebecCodeRules));
    assert.ok(Array.isArray(catalogs.quebecMarketContextEntries));
    assert.ok(Array.isArray(catalogs.stagedQuebecMarketContextEntries));
    assert.ok(Array.isArray(catalogs.realJobRecords));
    assert.ok(Array.isArray(catalogs.stagedRealJobRecords));
    assert.ok(Array.isArray(catalogs.estimateRoomBlueprints));
    assert.ok(Array.isArray(catalogs.stagedEstimateRoomBlueprints));
    assert.ok(Array.isArray(catalogs.estimateQuoteExamples));
    assert.ok(Array.isArray(catalogs.stagedEstimateQuoteExamples));
    assert.ok(Array.isArray(catalogs.estimateSubmissionPaymentModels));
    assert.ok(Array.isArray(catalogs.estimateSubmissionContractModels));
    assert.ok(Array.isArray(catalogs.estimateSubmissionPlaybooks));
    assert.ok(Array.isArray(catalogs.stagedEstimateSubmissionPlaybooks));
    assert.ok(Array.isArray(catalogs.municipalPermitProfiles));
    assert.ok(Array.isArray(catalogs.stagedMunicipalPermitProfiles));
    assert.equal(catalogs.activeLaborRateBook?.id, "grand-montreal-2025-2026-default");
    assert.ok(catalogs.microScopes.some((entry) => entry.id === "kitchen-sink-only"));
    assert.ok(catalogs.baseLaborRateBooks.some((entry) => entry.id === "grand-montreal-2025-2026-default"));
    assert.ok(catalogs.laborRateBooks.some((entry) => entry.id === "grand-montreal-2025-2026-default"));
    assert.ok(catalogs.runtimeLaborRateBooks.some((entry) => entry.region === "Capitale-Nationale" && entry.isDerivedRegionalBook));
    assert.ok(catalogs.runtimeLaborRateBooks.length > catalogs.baseLaborRateBooks.length);
    assert.ok(catalogs.baseMaterialPriceBaskets.some((entry) => entry.id === "kitchen-countertop-standard-2025"));
    assert.ok(catalogs.materialPriceBaskets.some((entry) => entry.id === "kitchen-countertop-standard-2025"));
    assert.ok(catalogs.materialPriceBaskets.some((entry) => entry.region === "Estrie" && entry.isDerivedRegionalBasket));
    assert.ok(catalogs.materialPriceBaskets.length > catalogs.baseMaterialPriceBaskets.length);
    assert.ok(catalogs.publishedBenchmarks.some((entry) => entry.id === "angi-home-office-build-2026"));
    assert.ok(catalogs.publishedBenchmarks.some((entry) => entry.id === "nerdwallet-bathroom-remodel-canada-2024"));
    assert.ok(catalogs.stagedPublishedBenchmarks.some((entry) => entry.id === "homestars-bathroom-quote-complete-under-50-sqft-2026"));
    assert.ok(!catalogs.publishedBenchmarks.some((entry) => entry.id === "homestars-bathroom-quote-complete-under-50-sqft-2026"));
    assert.ok(catalogs.quebecRenovationPlaybooks.some((entry) => entry.id === "ecohabitation-kitchen-plan-first-2024"));
    assert.ok(catalogs.quebecRenovationPlaybooks.some((entry) => entry.id === "ecohabitation-basement-moisture-first-2024"));
    assert.ok(catalogs.stagedQuebecRenovationPlaybooks.some((entry) => entry.id === "ecohabitation-basement-window-light-2024"));
    assert.ok(catalogs.quebecCodeRules.some((entry) => entry.id === "rbq-municipal-code-edition-check-2026"));
    assert.ok(!catalogs.quebecCodeRules.some((entry) => entry.id === "rbq-major-addition-ventilation-review-2020"));
    assert.ok(catalogs.quebecMarketContextEntries.some((entry) => entry.id === "qc-market-macro-interior-2026"));
    assert.ok(catalogs.quebecMarketContextEntries.some((entry) => entry.id === "qc-market-room-bathroom-2026"));
    assert.ok(catalogs.stagedQuebecMarketContextEntries.some((entry) => entry.id === "qc-market-region-estrie-2026"));
    assert.ok(!catalogs.quebecMarketContextEntries.some((entry) => entry.id === "qc-market-region-estrie-2026"));
    assert.ok(catalogs.estimateRoomBlueprints.some((entry) => entry.id === "bathroom-renovation-blueprint"));
    assert.ok(catalogs.stagedEstimateRoomBlueprints.some((entry) => entry.id === "basement-finish-blueprint"));
    assert.ok(catalogs.estimateQuoteExamples.some((entry) => entry.id === "quote-example-bathroom-standard-plus-8x10"));
    assert.ok(catalogs.estimateQuoteExamples.some((entry) => entry.id === "quote-example-kitchen-luxury-14x16"));
    assert.ok(catalogs.estimateSubmissionPaymentModels.some((entry) => entry.id === "milestone-30-40-20-10"));
    assert.ok(catalogs.estimateSubmissionContractModels.some((entry) => entry.id === "fixed-price-defined-scope"));
    assert.ok(catalogs.estimateSubmissionPlaybooks.some((entry) => entry.id === "submission-playbook-bathroom-client-quote"));
    assert.ok(catalogs.stagedEstimateSubmissionPlaybooks.some((entry) => entry.id === "submission-playbook-conversion-time-materials"));
    assert.ok(catalogs.municipalPermitProfiles.some((entry) => entry.id === "montreal-interior-renovation-permit-review-2026"));
    assert.ok(catalogs.municipalPermitProfiles.some((entry) => entry.id === "montreal-borough-permit-routing-2026"));
    assert.ok(catalogs.municipalPermitProfiles.some((entry) => entry.id === "montreal-protected-sector-extra-review-2025"));
    assert.ok(catalogs.stagedMunicipalPermitProfiles.some((entry) => entry.id === "montreal-protected-sector-extra-review-2025"));
    assert.ok(catalogs.stagedRealJobRecords.some((entry) => entry.id === "actual-everythingcountry-whole-home-vancouver-island-2024"));
    assert.ok(catalogs.stagedRealJobRecords.some((entry) => entry.id === "actual-rothrock-family-bathroom-nh-2024"));
    assert.ok(!catalogs.realJobRecords.some((entry) => entry.id === "actual-everythingcountry-whole-home-vancouver-island-2024"));
    assert.ok(Array.isArray(catalogs.estimateRoomBlueprintPricingModel?.pricingBlocks));
});

test("summary distinguishes approved runtime benchmarks from staged records", () => {
    const summary = getCatalogSummary();

    assert.ok(summary.baseLaborRateBooks >= 1);
    assert.ok(summary.laborRateBooks >= summary.baseLaborRateBooks);
    assert.ok(summary.runtimeLaborRateBooks > summary.baseLaborRateBooks);
    assert.ok(summary.derivedLaborRateBooks >= 1);
    assert.ok(summary.activeLaborTradeRates >= 4);
    assert.ok(summary.baseMaterialPriceBaskets >= 6);
    assert.ok(summary.materialPriceBaskets > summary.baseMaterialPriceBaskets);
    assert.ok(summary.derivedMaterialPriceBaskets >= 6);
    assert.ok(summary.stagedMaterialPriceBaskets >= summary.baseMaterialPriceBaskets);
    assert.ok(summary.publishedBenchmarks >= 1);
    assert.ok(summary.stagedPublishedBenchmarks >= summary.publishedBenchmarks);
    assert.ok(summary.stagedPublishedBenchmarks > summary.publishedBenchmarks);
    assert.ok(summary.quebecRenovationPlaybooks >= 1);
    assert.ok(summary.stagedQuebecRenovationPlaybooks > summary.quebecRenovationPlaybooks);
    assert.ok(summary.quebecCodeRules >= 1);
    assert.ok(summary.stagedQuebecCodeRules > summary.quebecCodeRules);
    assert.ok(summary.quebecMarketContextEntries >= 4);
    assert.ok(summary.stagedQuebecMarketContextEntries > summary.quebecMarketContextEntries);
    assert.ok(summary.stagedRealJobRecords >= 5);
    assert.ok(summary.stagedRealJobRecords > summary.realJobRecords);
    assert.ok(summary.stagedRealJobRecords >= summary.realJobRecords);
    assert.ok(summary.estimateRoomBlueprints >= 5);
    assert.ok(summary.stagedEstimateRoomBlueprints >= summary.estimateRoomBlueprints);
    assert.ok(summary.estimateQuoteExamples >= 10);
    assert.ok(summary.stagedEstimateQuoteExamples >= summary.estimateQuoteExamples);
    assert.ok(summary.estimateSubmissionPlaybooks >= 4);
    assert.ok(summary.stagedEstimateSubmissionPlaybooks > summary.estimateSubmissionPlaybooks);
    assert.ok(summary.municipalPermitProfiles >= 1);
    assert.ok(summary.stagedMunicipalPermitProfiles >= summary.municipalPermitProfiles);
});

test("finds approved estimate submission playbooks for bathroom renovation work", () => {
    const playbooks = findEstimateSubmissionPlaybooks({
        roomKind: "bathroom",
        pricingScenario: {
            key: "bathroom-renovation"
        },
        transitionContext: {
            kind: "complete"
        }
    });

    assert.ok(playbooks.some((entry) => entry.id === "submission-playbook-bathroom-budgetary"));
    assert.ok(playbooks.some((entry) => entry.id === "submission-playbook-bathroom-client-quote"));
    assert.ok(!playbooks.some((entry) => entry.id === "submission-playbook-conversion-time-materials"));
});

test("finds approved Montreal municipal permit profiles for kitchen renovation work", () => {
    const profiles = findMunicipalPermitProfiles({
        roomKind: "kitchen",
        changedElements: ["Armoires", "Comptoirs", "Évier", "Robinetterie"],
        propertyContext: {
            city: "Montreal",
            region: "Grand Montreal",
            propertyType: "house"
        },
        pricingScenario: {
            key: "kitchen-renovation"
        },
        transitionContext: {
            kind: "complete"
        }
    });

    assert.ok(profiles.some((entry) => entry.id === "montreal-interior-renovation-permit-review-2026"));
    assert.ok(profiles.some((entry) => entry.id === "montreal-renovation-permit-fee-formula-2025"));
    assert.ok(profiles.some((entry) => entry.id === "montreal-public-domain-occupancy-permit-2026"));
    assert.ok(!profiles.some((entry) => entry.id === "montreal-protected-sector-extra-review-2025"));
});

test("finds approved Quebec playbook and code guidance for bathroom work", () => {
    const playbookSteps = findQuebecRenovationPlaybookSteps({
        roomKind: "bathroom",
        changedElements: ["Douche", "Tuiles murales"]
    });
    const codeRules = findQuebecCodeRules({
        roomKind: "bathroom",
        changedElements: ["Douche", "Tuiles murales"],
        propertyType: "condo"
    });

    assert.ok(playbookSteps.some((entry) => entry.id === "ecohabitation-bathroom-shower-waterproofing-2024"));
    assert.ok(codeRules.some((entry) => entry.id === "rbq-municipal-code-edition-check-2026"));
    assert.ok(codeRules.some((entry) => entry.id === "rbq-condo-scope-threshold-review-2026"));
    assert.ok(!codeRules.some((entry) => entry.id === "rbq-major-addition-ventilation-review-2020"));
});

test("finds approved Quebec market context entries for Montreal bathroom work", () => {
    const entries = findQuebecMarketContextEntries({
        roomKind: "bathroom",
        propertyContext: {
            city: "Montreal",
            region: "Grand Montreal",
            propertyType: "condo",
            occupancyState: "occupied"
        },
        pricingScenario: {
            key: "bathroom-renovation"
        },
        transitionContext: {
            kind: "complete"
        }
    });

    assert.ok(entries.some((entry) => entry.id === "qc-market-macro-interior-2026"));
    assert.ok(entries.some((entry) => entry.id === "qc-market-region-grand-montreal-2026"));
    assert.ok(entries.some((entry) => entry.id === "qc-market-room-bathroom-2026"));
    assert.ok(!entries.some((entry) => entry.id === "qc-market-region-estrie-2026"));
});

test("prioritizes specialized older-home Quebec market context for bathroom work", () => {
    const context = buildEstimateDecisionContext({
        roomKind: "bathroom",
        changedElements: ["Douche", "Vanite", "Plancher"],
        propertyContext: {
            city: "Montreal",
            region: "Grand Montreal",
            propertyType: "house",
            constructionPeriod: "pre-1960",
            occupancyState: "occupied"
        },
        transition: {
            kind: "complete",
            beforeRoomType: "bathroom",
            afterRoomType: "bathroom"
        }
    });

    assert.equal(context.quebecMarketContext?.roomProfile?.id, "qc-market-room-bathroom-pre1960-2026");
    assert.ok(context.quebecMarketContext?.matchedEntries.some((entry) => entry.id === "qc-market-room-bathroom-2026"));
    assert.ok(context.quebecMarketContext?.budgetSignals.some((entry) => /reserve/i.test(entry)));
    assert.ok(context.quebecMarketContext?.methodologySignals.some((entry) => /scenario maison ancienne/i.test(entry)));
    assert.ok(context.summaryLines.some((entry) => entry.includes("cadre budget:")));
    assert.ok(context.summaryLines.some((entry) => entry.includes("methode d'estimation:")));
});

test("prioritizes conversion-specific Quebec market context for kitchenette conversions", () => {
    const context = buildEstimateDecisionContext({
        roomKind: "kitchen",
        changedElements: ["Armoires", "Comptoirs", "Dosseret", "Évier", "Robinetterie"],
        propertyContext: {
            city: "Montreal",
            region: "Grand Montreal",
            propertyType: "condo",
            occupancyState: "occupied"
        },
        transition: {
            kind: "conversion",
            beforeRoomType: "bathroom",
            afterRoomType: "kitchen"
        }
    });

    assert.equal(context.pricingScenario?.key, "bathroom-to-kitchenette-conversion");
    assert.equal(context.quebecMarketContext?.roomProfile?.id, "qc-market-room-kitchen-conversion-2026");
    assert.ok(context.quebecMarketContext?.taxPermitSignals.some((entry) => /ventilation|permis/i.test(entry)));
    assert.ok(context.quebecMarketContext?.costCompositionSignals.some((entry) => /services/i.test(entry)));
});

test("finds staged published benchmarks for kitchen planning", () => {
    const benchmarks = findPublishedBenchmarks({
        roomKind: "kitchen",
        changedElements: ["Armoires", "Comptoirs", "Dosseret"]
    });

    assert.ok(benchmarks.some((entry) => entry.id === "angi-galley-kitchen-remodel-2026"));
    assert.ok(benchmarks.some((entry) => entry.id === "angi-galley-kitchen-cabinets-2026"));
});

test("finds approved published benchmarks and blueprints for laundry planning", () => {
    const benchmarks = findPublishedBenchmarks({
        roomKind: "laundry",
        changedElements: ["Laveuse", "Sécheuse", "Plancher"]
    });
    const context = buildEstimateDecisionContext({
        roomKind: "laundry",
        changedElements: ["Laveuse", "Sécheuse", "Plancher"],
        propertyContext: {
            propertyType: "condo"
        }
    });

    assert.ok(benchmarks.some((entry) => entry.id === "angi-laundry-room-remodel-2026"));
    assert.ok(context.matchedMicroScopes.some((entry) => entry.id === "laundry-utility-zone-refresh"));
    assert.equal(context.estimateRoomBlueprint?.id, "laundry-refresh-blueprint");
    assert.ok(context.executionGuidance);
    assert.ok(context.executionGuidance.phaseLines.some((entry) => entry.includes("Services et preparation")));
    assert.ok(context.executionGuidance.scenarioLines.some((entry) => entry.includes("Scenario condo")));
});

test("finds approved published benchmarks and blueprints for dry-room planning", () => {
    const benchmarks = findPublishedBenchmarks({
        roomKind: "office",
        changedElements: ["Murs", "Plancher", "Éclairage"]
    });
    const context = buildEstimateDecisionContext({
        roomKind: "office",
        changedElements: ["Murs", "Plancher", "Éclairage"],
        propertyContext: {
            constructionPeriod: "pre-1960"
        }
    });

    assert.ok(benchmarks.some((entry) => entry.id === "angi-home-office-build-2026"));
    assert.equal(context.estimateRoomBlueprint?.id, "dry-room-refresh-blueprint");
    assert.ok(context.executionGuidance);
    assert.ok(context.executionGuidance.phaseLines.some((entry) => entry.includes("Enveloppe et electricite")));
    assert.ok(context.executionGuidance.scenarioLines.some((entry) => entry.includes("Scenario maison ancienne")));
});

test("finds approved basement blueprints and conversion guidance", () => {
    const context = buildEstimateDecisionContext({
        roomKind: "basement",
        changedElements: ["Murs", "Isolation", "Plancher", "Fenêtres"],
        propertyContext: {
            constructionPeriod: "pre-1960"
        },
        transition: {
            kind: "conversion",
            beforeRoomType: "storage",
            afterRoomType: "basement"
        }
    });

    assert.equal(context.estimateRoomBlueprint?.id, "basement-finish-blueprint");
    assert.ok(context.executionGuidance);
    assert.ok(context.executionGuidance.phaseLines.some((entry) => entry.includes("Humidite et enveloppe")));
    assert.ok(context.executionGuidance.scenarioLines.some((entry) => entry.includes("Scenario conversion habitable")));
});

test("builds execution profile guidance for active room blueprints", () => {
    const context = buildEstimateDecisionContext({
        roomKind: "bathroom",
        changedElements: ["Douche", "Toilettes", "Plancher"],
        propertyContext: {
            propertyType: "house",
            occupancyState: "occupied"
        },
        transition: {
            kind: "complete",
            beforeRoomType: "bathroom",
            afterRoomType: "bathroom"
        }
    });

    assert.ok(context.executionGuidance);
    assert.ok(context.executionGuidance.profileLines.some((entry) => entry.includes("Impact chantier eleve")));
    assert.ok(context.executionGuidance.profileLines.some((entry) => entry.includes("Pro requis")));
    assert.ok(context.executionGuidance.profileLines.some((entry) => entry.includes("DIY possible")));
    assert.match(context.executionGuidance.dossierPending || "", /salle de bain de rechange/i);
});

test("finds labor rate references and material price baskets for kitchen work", () => {
    const laborRateReference = findLaborRateReference({
        roomKind: "kitchen",
        propertyContext: {
            propertyType: "condo",
            occupancyState: "occupied",
            constructionPeriod: "pre-1960"
        }
    });
    const materialPriceBaskets = findMaterialPriceBaskets({
        roomKind: "kitchen",
        changedElements: ["Armoires", "Comptoirs", "Dosseret"]
    });
    const kitchenLightingAndPaintBaskets = findMaterialPriceBaskets({
        roomKind: "kitchen",
        changedElements: ["Éclairage", "Murs", "Plafond"]
    });
    const kitchenVentilationBaskets = findMaterialPriceBaskets({
        roomKind: "kitchen",
        changedElements: ["Hotte", "Ventilation"]
    });

    assert.equal(laborRateReference?.bookId, "grand-montreal-2025-2026-default");
    assert.ok((laborRateReference?.tradeRates || []).some((entry) => entry.id === "finish-carpentry-standard-2025"));
    assert.ok((laborRateReference?.tradeRates || []).some((entry) => entry.id === "finish-carpentry-premium-2025"));
    assert.ok((laborRateReference?.contextPremiums || []).some((entry) => entry.id === "occupied-home-protection-2025"));
    assert.ok((laborRateReference?.contextPremiums || []).some((entry) => entry.id === "condo-logistics-2025"));
    assert.ok((laborRateReference?.contextPremiums || []).some((entry) => entry.id === "older-home-investigation-2025"));
    assert.ok((laborRateReference?.tradeRates || []).some((entry) => entry.id === "hvac-ventilation-standard-2025"));
    assert.ok((laborRateReference?.tradeRates || []).some((entry) => entry.id === "electrical-lighting-controls-specialized-2025"));
    assert.ok(materialPriceBaskets.some((entry) => entry.id === "kitchen-countertop-economy-2026"));
    assert.ok(materialPriceBaskets.some((entry) => entry.id === "kitchen-countertop-standard-2025"));
    assert.ok(materialPriceBaskets.some((entry) => entry.id === "kitchen-backsplash-standard-2025"));
    assert.ok(materialPriceBaskets.some((entry) => entry.id === "kitchen-cabinetry-premium-2025"));
    assert.ok(kitchenLightingAndPaintBaskets.some((entry) => entry.id === "kitchen-lighting-standard-2025"));
    assert.ok(kitchenLightingAndPaintBaskets.some((entry) => entry.id === "kitchen-paint-standard-2025"));
    assert.ok(kitchenVentilationBaskets.some((entry) => entry.id === "kitchen-ventilation-hood-standard-2026"));
});

test("finds expanded labor and material pricing coverage for basement and dry-room work", () => {
    const basementLaborRateReference = findLaborRateReference({
        roomKind: "basement",
        propertyContext: {
            propertyType: "house",
            occupancyState: "occupied",
            constructionPeriod: "pre-1960"
        }
    });
    const basementMaterialPriceBaskets = findMaterialPriceBaskets({
        roomKind: "basement",
        changedElements: ["Murs", "Isolation", "Plancher"]
    });
    const officeLaborRateReference = findLaborRateReference({
        roomKind: "office",
        propertyContext: {
            propertyType: "condo",
            occupancyState: "occupied"
        }
    });
    const officeMaterialPriceBaskets = findMaterialPriceBaskets({
        roomKind: "office",
        changedElements: ["Murs", "Plancher", "Portes"]
    });

    assert.equal(basementLaborRateReference?.bookId, "grand-montreal-2025-2026-default");
    assert.ok((basementLaborRateReference?.tradeRates || []).some((entry) => entry.id === "rough-carpentry-standard-2025"));
    assert.ok((basementLaborRateReference?.tradeRates || []).some((entry) => entry.id === "rough-carpentry-premium-2025"));
    assert.ok((basementLaborRateReference?.tradeRates || []).some((entry) => entry.id === "insulation-standard-2025"));
    assert.ok((basementLaborRateReference?.contextPremiums || []).some((entry) => entry.id === "basement-slab-cutting-2025"));
    assert.ok(basementMaterialPriceBaskets.some((entry) => entry.id === "basement-insulation-drywall-standard-2025"));
    assert.ok(basementMaterialPriceBaskets.some((entry) => entry.id === "basement-wall-assembly-premium-2026"));
    assert.ok(basementMaterialPriceBaskets.some((entry) => entry.id === "basement-flooring-standard-2025"));
    assert.ok((officeLaborRateReference?.tradeRates || []).some((entry) => entry.id === "painting-standard-2025"));
    assert.ok((officeLaborRateReference?.tradeRates || []).some((entry) => entry.id === "flooring-install-standard-2025"));
    assert.ok(officeMaterialPriceBaskets.some((entry) => entry.id === "dry-room-paint-standard-2025"));
    assert.ok(officeMaterialPriceBaskets.some((entry) => entry.id === "dry-room-flooring-standard-2025"));
    assert.ok(officeMaterialPriceBaskets.some((entry) => entry.id === "dry-room-storage-standard-2026"));
});

test("assesses pricing freshness against a fixed reference date", () => {
    const freshness = buildPricingFreshnessAssessment({
        laborRateReference: {
            bookId: "grand-montreal-test-book",
            bookLabel: "Grand Montreal test",
            effectiveDate: "2025-04-01",
            validThrough: "2026-03-31",
            tradeRates: [
                {
                    id: "finish-carpentry-test",
                    label: "Finition",
                    effectiveDate: "2025-04-01",
                    validThrough: "2026-03-31"
                }
            ]
        },
        materialPriceBaskets: [
            {
                id: "kitchen-cabinetry-test",
                label: "Armoires cuisine",
                effectiveDate: "2025-01-01",
                validThrough: "2025-12-31"
            }
        ],
        referenceDate: "2026-04-02"
    });

    assert.equal(freshness.overallStatus, "aging");
    assert.equal(freshness.labor.status, "aging");
    assert.equal(freshness.materials.status, "aging");
    assert.equal(freshness.confidencePenalty, 0.03);
    assert.equal(freshness.agingReferenceCount, 3);
    assert.equal(freshness.expiredReferenceCount, 0);
    assert.match(freshness.summaryLine, /3 repère\(s\) prix/i);
    assert.match(freshness.statusDetail, /3 repère\(s\) prix à confirmer/i);
    assert.match(freshness.dossierPending, /Confirmer la fraîcheur de 3 repère\(s\) prix/i);
});

test("finds approved estimate quote examples for bathroom work", () => {
    const examples = findEstimateQuoteExamples({
        roomKind: "bathroom",
        changedElements: ["Douche", "Vanite", "Plancher"]
    });

    assert.ok(examples.some((entry) => entry.id === "quote-example-bathroom-standard-plus-8x10"));
    assert.ok(examples.some((entry) => entry.id === "quote-example-bathroom-design-9x9"));
    assert.ok(!examples.some((entry) => entry.id === "quote-example-kitchen-luxury-14x16"));
});

test("finds approved real-job comparables for a bathroom-to-kitchenette conversion", () => {
    const comparables = findApprovedRealJobComparables({
        roomKind: "kitchen",
        changedElements: ["Armoires", "Comptoirs", "Dosseret", "Évier", "Robinetterie", "Plancher"],
        pricingScenario: {
            key: "bathroom-to-kitchenette-conversion"
        },
        transitionContext: {
            kind: "conversion",
            beforeRoomType: "bathroom",
            afterRoomType: "kitchen"
        }
    });

    assert.equal(comparables[0]?.id, "quote-anonymized-bathroom-to-kitchenette-qc-2026-03");
});

test("does not reuse a reviewed conversion quote for a standard bathroom refresh", () => {
    const comparables = findApprovedRealJobComparables({
        roomKind: "bathroom",
        changedElements: ["Douche", "Vanite", "Plancher"],
        pricingScenario: {
            key: "bathroom-renovation"
        },
        transitionContext: {
            kind: "complete",
            beforeRoomType: "bathroom",
            afterRoomType: "bathroom"
        }
    });

    assert.ok(comparables.some((entry) => entry.id === "actual-internal-bathroom-vanity-assembly-grand-montreal-2025"));
    assert.ok(!comparables.some((entry) => entry.id === "quote-anonymized-bathroom-to-kitchenette-qc-2026-03"));
});

test("finds approved real-job comparables for partial kitchen refresh work", () => {
    const comparables = findApprovedRealJobComparables({
        roomKind: "kitchen",
        changedElements: ["Dosseret", "Evier", "Robinetterie"],
        pricingScenario: {
            key: "kitchen-renovation"
        },
        transitionContext: {
            kind: "partial",
            beforeRoomType: "kitchen",
            afterRoomType: "kitchen"
        }
    });

    assert.ok(comparables.some((entry) => entry.id === "actual-internal-kitchen-backsplash-grand-montreal-2025"));
    assert.ok(comparables.some((entry) => entry.id === "actual-internal-kitchen-sink-package-grand-montreal-2025"));
});

test("builds a full estimate decision context with benchmarks and rules", () => {
    const context = buildEstimateDecisionContext({
        roomKind: "bathroom",
        changedElements: ["Meuble lavabo", "Lavabo", "Comptoir lavabo"],
        transition: {
            kind: "complete",
            beforeRoomType: "bathroom",
            afterRoomType: "bathroom"
        },
        propertyContext: {
            city: "Montreal",
            region: "Grand Montreal",
            propertyType: "condo",
            occupancyState: "occupied"
        }
    });

    assert.ok(context.matchedMicroScopes.some((entry) => entry.id === "bathroom-vanity-countertop-sink"));
    assert.ok(context.contractorActualSummary);
    assert.equal(context.contractorActualSummary.withinEstimatedRangeCount, 2);
    assert.equal(context.contractorActualSummary.aboveEstimatedRangeCount, 0);
    assert.ok(context.contractorActualSummary.averageFinalVsContractedDelta > 0);
    assert.equal(context.contractorActualSummary.topVarianceReasons[0]?.code, "drain-alignment");
    assert.match(context.contractorActualSummary.summaryLine || "", /ecarts reel-vs-estime/i);
    assert.ok(context.laborRateReference);
    assert.ok(context.materialPriceBaskets.some((entry) => entry.id === "bathroom-vanity-economy-2025" || entry.id === "bathroom-vanity-standard-2025"));
    assert.ok(context.quoteExamples.some((entry) => entry.id === "quote-example-bathroom-standard-plus-8x10"));
    assert.ok(context.regionalAdjustmentProfile);
    assert.ok(context.publishedBenchmarks.some((entry) => entry.id === "thisoldhouse-bathroom-remodel-2026"));
    assert.ok(context.publishedBenchmarks.some((entry) => entry.id === "rochon-bathroom-remodel-quebec-2025"));
    assert.ok(!context.publishedBenchmarks.some((entry) => entry.id === "homestars-bathroom-quote-complete-under-50-sqft-2026"));
    assert.equal(context.quebecMarketContext?.regionalProfile?.id, "qc-market-region-grand-montreal-2026");
    assert.equal(context.quebecMarketContext?.roomProfile?.id, "qc-market-room-bathroom-2026");
    assert.ok(context.quebecMarketContext?.budgetSignals.length >= 1);
    assert.ok(context.quebecMarketContext?.costCompositionSignals.length >= 1);
    assert.ok(context.quebecMarketContext?.methodologySignals.length >= 1);
    assert.ok(context.quebecKnowledge?.playbookSteps.some((entry) => entry.id === "ecohabitation-bathroom-plan-first-2024"));
    assert.ok(context.quebecKnowledge?.codeRules.some((entry) => entry.id === "rbq-municipal-code-edition-check-2026"));
    assert.ok(context.municipalPermitContext?.profiles.some((entry) => entry.id === "montreal-renovation-permit-fee-formula-2025"));
    assert.ok(context.submissionGuidance);
    assert.equal(context.submissionGuidance.submissionKind, "client-quote");
    assert.match(context.submissionGuidance.paymentTermsSummary, /signature/i);
    assert.ok(context.municipalPermitContext?.summaryLines.some((entry) => entry.includes("profil municipal")));
    assert.ok(context.summaryLines.some((entry) => entry.includes("guide Quebec:")));
    assert.ok(context.summaryLines.some((entry) => entry.includes("profil municipal")));
    assert.ok(context.summaryLines.some((entry) => entry.includes("contexte marche Quebec")));
    assert.ok(context.summaryLines.some((entry) => entry.includes("cadre budget:")));
    assert.ok(context.summaryLines.some((entry) => entry.includes("methode d'estimation:")));
    assert.ok(context.summaryLines.some((entry) => entry.includes("barème main-d'oeuvre")));
    assert.ok(context.summaryLines.some((entry) => entry.includes("panier(s) matériaux calibrés")));
    assert.ok(context.summaryLines.some((entry) => entry.includes("cadre de soumission")));
    assert.ok(context.pricingFreshness);
    assert.ok(context.pricingFreshness.labor.entryCount >= 1);
    assert.ok(context.pricingFreshness.materials.entryCount >= 1);
    assert.ok(context.summaryLines.includes(context.pricingFreshness.summaryLine));
    assert.ok(context.summaryLines.includes(context.contractorActualSummary.summaryLine));
    assert.ok(context.executionGuidance);
    assert.ok(context.executionGuidance.phaseLines.some((entry) => entry.includes("Plomberie et drains")));
    assert.ok(context.executionGuidance.scenarioLines.some((entry) => entry.includes("Scenario condo")));
    assert.ok(context.summaryLines.some((entry) => entry.includes("phase(s) cle(s) structurees")));
    assert.equal(context.transitionContext?.kind, "complete");
    assert.equal(context.pricingScenario?.key, "bathroom-renovation");
    assert.ok(context.pricingScenario?.includedScopeLabels?.includes("plomberie sanitaire"));
    assert.ok(context.decisionConfidence?.score >= 0.62);
    assert.ok(context.summaryLines.length >= 3);
});

test("builds a Quebec City decision context from postal code without keeping Grand Montreal pricing labels", () => {
    const context = buildEstimateDecisionContext({
        roomKind: "kitchen",
        changedElements: ["Armoires", "Comptoirs", "Dosseret"],
        propertyContext: {
            region: "Grand Montreal",
            city: "Quebec",
            postalCode: "G1M 3S4",
            propertyType: "condo",
            occupancyState: "occupied"
        }
    });

    assert.equal(context.regionalAdjustmentProfile?.id, "capitale-nationale-condo-occupied");
    assert.equal(context.laborRateReference?.resolvedRegion, "Capitale-Nationale");
    assert.equal(context.quebecMarketContext?.regionalProfile?.id, "qc-market-region-capitale-nationale-2026");
    assert.ok(context.summaryLines.some((entry) => entry.includes("Capitale-Nationale")));
    assert.ok(context.materialPriceBaskets.some((entry) => entry.resolvedRegion === "Capitale-Nationale"));
});

test("builds a Montreal decision context with borough and protected-sector permit prompts", () => {
    const context = buildEstimateDecisionContext({
        roomKind: "bathroom",
        changedElements: ["Douche", "Lavabo", "Plancher"],
        propertyContext: {
            city: "Montreal",
            region: "Grand Montreal",
            borough: "Le Plateau-Mont-Royal",
            propertyType: "house",
            occupancyState: "occupied",
            protectedSectorState: "heritage"
        },
        transition: {
            kind: "complete",
            beforeRoomType: "bathroom",
            afterRoomType: "bathroom"
        }
    });

    assert.equal(context.municipalPermitContext?.selectedBorough, "Le Plateau-Mont-Royal");
    assert.equal(context.municipalPermitContext?.protectedSectorState, "heritage");
    assert.ok(context.municipalPermitContext?.profiles.some((entry) => entry.id === "montreal-borough-permit-routing-2026"));
    assert.ok(context.municipalPermitContext?.profiles.some((entry) => entry.id === "montreal-protected-sector-extra-review-2025"));
    assert.ok(context.municipalPermitContext?.summaryLines.some((entry) => entry.includes("Le Plateau-Mont-Royal")));
    assert.ok(context.municipalPermitContext?.summaryLines.some((entry) => entry.includes("patrimonial")));
});

test("builds a kitchen context that carries layout-reset and occupied-work warnings", () => {
    const context = buildEstimateDecisionContext({
        roomKind: "kitchen",
        changedElements: ["Armoires", "Comptoirs", "Évier", "Robinetterie"],
        propertyContext: {
            region: "Grand Montreal",
            propertyType: "house",
            occupancyState: "occupied",
            constructionPeriod: "pre-1960"
        },
        transition: {
            kind: "complete",
            beforeRoomType: "kitchen",
            afterRoomType: "kitchen"
        }
    });

    assert.ok(context.hiddenWorkTriggers.some((entry) => entry.id === "kitchen-services-relocation"));
    assert.ok(context.permitAndLogisticsRules.some((entry) => entry.id === "kitchen-layout-technical-review"));
    assert.ok(context.primaryPriceDrivers.some((entry) => entry.id === "kitchen-services-relocation"));
    assert.ok(context.laborRateReference?.contextPremiums.some((entry) => entry.id === "occupied-home-protection-2025"));
    assert.ok(context.materialPriceBaskets.some((entry) => entry.id === "kitchen-cabinetry-standard-2025"));
    assert.ok(context.executionGuidance);
    assert.ok(context.executionGuidance.phaseLines.some((entry) => entry.includes("Plomberie, electricite et ventilation")));
    assert.ok(context.executionGuidance.scenarioLines.some((entry) => entry.includes("Scenario maison ancienne")));
    assert.ok(context.summaryLines.some((entry) => entry.includes("risque(s) cach")));
    assert.ok(context.summaryLines.some((entry) => entry.includes("phase(s) cle(s) structurees")));
});

test("suppresses plumbing relocation triggers when analysis confirms the sink line stays in place", () => {
    const context = buildEstimateDecisionContext({
        roomKind: "kitchen",
        changedElements: ["Armoires", "Comptoirs", "Évier", "Robinetterie"],
        propertyContext: {
            region: "Grand Montreal",
            propertyType: "house",
            occupancyState: "occupied"
        },
        transition: {
            kind: "complete",
            beforeRoomType: "kitchen",
            afterRoomType: "kitchen"
        },
        analysisSignals: {
            plumbingRelocation: {
                status: "maintained",
                highlightLine: "Plomberie en place: les points d'eau visibles restent sur le meme mur."
            }
        }
    });

    assert.ok(!context.hiddenWorkTriggers.some((entry) => entry.id === "kitchen-services-relocation"));
    assert.ok(!context.permitAndLogisticsRules.some((entry) => entry.id === "kitchen-layout-technical-review"));
    assert.ok(context.summaryLines.some((entry) => entry.includes("Plomberie en place")));
});

test("surfaces like-for-like plumbing permit guidance when bathroom plumbing stays in place", () => {
    const permitRules = findPermitAndLogisticsRules({
        roomKind: "bathroom",
        changedElements: ["Toilettes"],
        analysisSignals: {
            plumbingRelocation: {
                status: "maintained"
            }
        }
    });

    assert.ok(permitRules.some((entry) => entry.id === "plumbing-fixture-like-for-like"));
});

test("builds reserve guidance from active hidden-work and municipal permit cues", () => {
    const context = buildEstimateDecisionContext({
        roomKind: "kitchen",
        changedElements: ["Armoires", "Comptoirs", "Évier", "Robinetterie", "Plancher"],
        transition: {
            kind: "complete",
            beforeRoomType: "kitchen",
            afterRoomType: "kitchen"
        },
        propertyContext: {
            city: "Montreal",
            region: "Grand Montreal",
            propertyType: "house",
            occupancyState: "occupied",
            constructionPeriod: "pre-1960"
        }
    });

    assert.equal(context.reserveGuidance?.baseRange?.low, 0.1);
    assert.equal(context.reserveGuidance?.baseRange?.high, 0.18);
    assert.ok((context.reserveGuidance?.recommendedRange?.high || 0) > (context.reserveGuidance?.baseRange?.high || 0));
    assert.ok((context.reserveGuidance?.summaryLine || "").includes("Reserve chantier"));
    assert.ok((context.reserveGuidance?.allowanceNotes || []).some((entry) => entry.includes("cout declare") || entry.includes("frais de permis")));
    assert.ok(context.summaryLines.some((entry) => entry.includes("Reserve chantier")));
    assert.equal(context.submissionGuidance?.submissionKind, "budgetary-estimate");
});

test("builds a kitchenette conversion context from a real contractor submission", () => {
    const context = buildEstimateDecisionContext({
        roomKind: "kitchen",
        changedElements: ["Armoires", "Comptoirs", "Dosseret", "Évier", "Robinetterie", "Plancher"],
        transition: {
            kind: "conversion",
            beforeRoomType: "bathroom",
            afterRoomType: "kitchen"
        },
        propertyContext: {
            region: "Grand Montreal",
            propertyType: "house",
            occupancyState: "occupied"
        }
    });

    assert.ok(context.matchedMicroScopes.some((entry) => entry.id === "kitchenette-conversion-package"));
    assert.ok(context.contractorActualSummary);
    assert.ok(context.approvedRealJobComparables.some((entry) => entry.id === "quote-anonymized-bathroom-to-kitchenette-qc-2026-03"));
    assert.equal(context.approvedRealJobSummary?.recordCount, 1);
    assert.equal(context.contractorActualSummary.average, 12210);
    assert.equal(context.transitionContext?.kind, "conversion");
    assert.equal(context.pricingScenario?.key, "bathroom-to-kitchenette-conversion");
    assert.equal(context.submissionGuidance?.submissionKind, "budgetary-estimate");
    assert.ok(context.primaryPriceDrivers.some((entry) => entry.id === "program-conversion"));
    assert.ok(context.priceExplanation?.includedScopeLabels?.includes("adaptation plomberie, electricite et ventilation"));
    assert.match(context.decisionConfidence?.label || "", /Confiance/);
    assert.ok(context.summaryLines.some((entry) => entry.includes("dossier(s) réel(s) revu(s) comparable(s)")));
});

test("includes room metrics summary lines when planning context is provided", () => {
    const context = buildEstimateDecisionContext({
        roomKind: "kitchen",
        changedElements: ["Armoires", "Comptoirs"],
        measurementContext: {
            roomMetrics: {
                areaSqFt: 118,
                wallLinearFeet: 43.5,
                openingCount: 2,
                metricSourceSummary: "Dimensions manuelles prioritaires: 11 x 10.7 x 8 pi",
                usedManualRoomDimensions: true
            }
        }
    });

    assert.ok(context.summaryLines.includes("surface utile 118 pi²"));
    assert.ok(context.summaryLines.includes("perimetre utile 43.5 pi lin."));
    assert.ok(context.summaryLines.includes("2 ouverture(s) relevee(s)"));
    assert.ok(context.summaryLines.includes("dimensions manuelles presentes"));
});