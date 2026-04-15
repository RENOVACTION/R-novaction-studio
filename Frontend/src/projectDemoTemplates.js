import { buildPlannerStarterPresetSeed } from "./plannerDemoPresets.js";
import { buildRectangularRoomPlan } from "./plannerModel.js";

const TEMPLATE_CONFIGS = {
    "demo-project-kitchen": {
        roomKind: "kitchen",
        projectNameFr: "Projet démo - Cuisine familiale",
        projectNameEn: "Demo project - Family kitchen",
        labelFr: "Cuisine familiale démo",
        labelEn: "Demo family kitchen",
        summaryFr: "Cuisine meublée avec estimate et dossier prêts à relire.",
        summaryEn: "Staged kitchen with estimate and dossier context ready to review.",
        roomLabelFr: "Cuisine",
        roomLabelEn: "Kitchen",
        starterPreset: {
            id: "kitchen-demo",
            seedProfileId: "kitchen-demo",
            dimensions: "11x14x9"
        },
        stylePresetId: "warm-family",
        selections: {
            Styles: "Transitionnelle",
            Palettes: "Sable, lin et bois blond",
            Armoires: "Placage bois",
            Comptoirs: "Quartz blanc veiné",
            Dosserets: "Métro blanc",
            Évier: "Simple inox sous-plan",
            Robinetterie: "Nickel brossé",
            Éclairage: ["DEL sous-armoires", "Chaud", "Suspensions"],
            Poignées: "Nickel brossé",
            Plancher: "Chêne clair",
            Hotte: "Cheminée acier inox",
            "Cuisinière / Plaque": "Induction 30 po",
            Réfrigérateur: "Panneaux intégrés"
        },
        pricingTier: "milieu",
        roomDimensions: {
            useManual: true,
            quickEntry: "11 x 14 x 9",
            widthFeet: "11",
            lengthFeet: "14",
            heightFeet: "9"
        },
        cabinetMeasurements: {
            useManual: true,
            lowerLinearFeet: "14",
            upperLinearFeet: "10",
            islandEnabled: true,
            islandLinearFeet: "7",
            additionalSetsEntry: "banquette: 5"
        },
        countertopMeasurements: {
            useManual: true,
            widthFeet: "14",
            lengthFeet: "2.1",
            linearLengthInches: "252",
            depthInches: "25",
            perimeterDepthFeet: "2.1",
            islandEnabled: true,
            islandLengthFeet: "7",
            islandDepthFeet: "3",
            cutoutCount: "2",
            faucetHoleCount: "2",
            seamCount: "1",
            surfaceAreaSqFt: "49",
            materialType: "Quartz blanc veiné",
            materialPricePerSqFt: "92"
        },
        tileMeasurements: {
            useManual: true,
            backsplashAreaSqFt: "28",
            floorAreaSqFt: "154",
            complexCutCount: "8",
            thresholdCount: "2",
            wallTilePricePerSqFt: "18",
            floorTilePricePerSqFt: "9"
        },
        propertyContext: {
            region: "Grand Montreal",
            city: "Montreal",
            supplierRadiusKm: 40,
            propertyType: "condo",
            occupancyState: "occupied",
            constructionPeriod: "1960-1989"
        },
        commercialAdjustments: {
            enabled: true,
            overheadPercent: "8",
            profitPercent: "6",
            reservePercent: "4"
        },
        clientTerms: {
            warranty: "12 mois sur la main-d'oeuvre",
            timeline: "5 à 6 semaines selon quartz et coordination condo",
            depositPercent: "15",
            progressPercent: "45",
            substantialPercent: "30",
            finalPercent: "10",
            note: "Soumission démo basée sur le planner, les métriques manuelles et une portée cuisine complète à Montréal."
        },
        projectExclusions: {
            structure: true,
            mold: true,
            hiddenConditions: true,
            majorPlumbing: false,
            majorElectrical: false,
            lightingSupply: false,
            hardwareSupply: false,
            customText: "Approbation syndicat condo, travaux sur éléments communs et relocalisation majeure de drain exclus sans validation."
        },
        materialConfirmations: {
            countertopMaterial: "Quartz blanc veiné"
        },
        submissionAnalysis: {
            submissionKind: "full-room-renovation",
            targetElements: ["Armoires", "Comptoirs", "Dosseret", "Évier", "Éclairage"],
            validation: {
                summary: "Métriques planner, portée cuisine complète et contraintes condo Montréal déjà cadrées.",
                issues: [
                    { message: "Valider l'occupation des aires communes et la plage horaire chantier du condo." }
                ],
                costGuardrails: [
                    { message: "Maintenir une réserve plus haute tant que la ventilation de hotte et les circuits comptoir ne sont pas confirmés sur place." }
                ]
            }
        },
        submissionSummaryFr: "Démo cuisine complète avec cadre budgetaire, validations condo et dossier de lecture déjà prêts.",
        submissionSummaryEn: "Full kitchen demo with budget framing, condo validation cues, and dossier context already prepared."
    },
    "demo-project-bathroom": {
        roomKind: "bathroom",
        projectNameFr: "Projet démo - Salle de bain spa",
        projectNameEn: "Demo project - Spa bathroom",
        labelFr: "Salle de bain spa démo",
        labelEn: "Demo spa bathroom",
        summaryFr: "Salle de bain détaillée avec risques, permis et estimate prêts à présenter.",
        summaryEn: "Detailed bathroom with risks, permits, and estimate context ready to present.",
        roomLabelFr: "Salle de bain",
        roomLabelEn: "Bathroom",
        starterPreset: {
            id: "bath-demo",
            seedProfileId: "bath-demo",
            dimensions: "8x10x8"
        },
        stylePresetId: "spa-luxe",
        selections: {
            Styles: "Spa / Zen",
            Palettes: "Champagne et ivoire",
            "Type de base": "Meuble vanité avec comptoir",
            "Installation vanité": "Flottante",
            "Type de comptoir": "Quartz blanc",
            Robinetterie: "Or brossé",
            "Matériau lavabo": "Pierre taillée",
            "Type de lavabo": "Vasque bol",
            Douche: "Douche italienne vitrée",
            Bain: "Bain autoportant",
            "Tuiles murales - format": "Grand format ivoire",
            "Couleur tuiles murales": "Ivoire doux",
            "Tuiles de sol - format": "Porcelaine pierre calcaire",
            "Couleur tuiles de sol": "Sable chaud",
            Éclairage: ["Encastrés", "Miroir lumineux"],
            Toilettes: "Monobloc blanc"
        },
        pricingTier: "haut",
        roomDimensions: {
            useManual: true,
            quickEntry: "8 x 10 x 8",
            widthFeet: "8",
            lengthFeet: "10",
            heightFeet: "8"
        },
        cabinetMeasurements: {
            useManual: false,
            lowerLinearFeet: "5",
            upperLinearFeet: "0",
            islandEnabled: false,
            islandLinearFeet: "",
            additionalSetsEntry: ""
        },
        countertopMeasurements: {
            useManual: true,
            widthFeet: "5",
            lengthFeet: "1.8",
            linearLengthInches: "60",
            depthInches: "22",
            perimeterDepthFeet: "1.8",
            islandEnabled: false,
            islandLengthFeet: "",
            islandDepthFeet: "",
            cutoutCount: "2",
            faucetHoleCount: "2",
            seamCount: "0",
            surfaceAreaSqFt: "9",
            materialType: "Quartz blanc",
            materialPricePerSqFt: "118"
        },
        tileMeasurements: {
            useManual: true,
            wallAreaSqFt: "92",
            showerWallAreaSqFt: "68",
            floorAreaSqFt: "80",
            nicheCount: "2",
            complexCutCount: "12",
            thresholdCount: "2",
            antiFractureEnabled: true,
            floorLevelingEnabled: true,
            heatedFloorEnabled: true,
            heatedFloorAreaSqFt: "42",
            wallTilePricePerSqFt: "21",
            floorTilePricePerSqFt: "17"
        },
        propertyContext: {
            region: "Grand Montreal",
            city: "Montreal",
            supplierRadiusKm: 35,
            propertyType: "house",
            occupancyState: "occupied",
            constructionPeriod: "pre-1960"
        },
        commercialAdjustments: {
            enabled: true,
            overheadPercent: "9",
            profitPercent: "6",
            reservePercent: "6"
        },
        clientTerms: {
            warranty: "12 mois sur la main-d'oeuvre",
            timeline: "4 à 5 semaines selon ouverture, membrane et approvisionnement sur mesure",
            depositPercent: "15",
            progressPercent: "40",
            substantialPercent: "35",
            finalPercent: "10",
            note: "Soumission démo basée sur une salle de bain occupée à Montréal avec enjeux potentiels de bâtiment ancien."
        },
        projectExclusions: {
            structure: true,
            mold: true,
            hiddenConditions: true,
            majorPlumbing: false,
            majorElectrical: false,
            customGlass: false,
            plumbingFixtureSupply: false,
            lightingSupply: false,
            customText: "Remédiation amiante/plomb, correction majeure de structure et réfection complète de ventilation exclues jusqu'à ouverture ciblée."
        },
        materialConfirmations: {
            countertopMaterial: "Quartz blanc"
        },
        submissionAnalysis: {
            submissionKind: "full-room-renovation",
            targetElements: ["Douche", "Bain", "Meuble lavabo", "Tuiles murales", "Tuiles de sol"],
            validation: {
                summary: "Salle de bain cadrée avec métriques détaillées, risques de bâtiment ancien et signaux de permis Montréal déjà intégrés.",
                issues: [
                    { message: "Valider sur place les supports derrière la douche, la ventilation et les matériaux potentiellement anciens." }
                ],
                costGuardrails: [
                    { message: "Garder la réserve chantier dans la fourchette haute jusqu'à l'ouverture minimale et à la validation des risques lead/asbestos." }
                ]
            }
        },
        submissionSummaryFr: "Démo salle de bain complète avec risques bâtiment ancien, permis Montréal et réserve déjà explicités.",
        submissionSummaryEn: "Full bathroom demo with older-home risks, Montreal permit cues, and reserve guidance already surfaced."
    }
};

function emptyByRoom(valueFactory) {
    return {
        kitchen: valueFactory("kitchen"),
        bathroom: valueFactory("bathroom")
    };
}

function buildSeededPlan(templateConfig, language = "fr") {
    const result = buildRectangularRoomPlan(templateConfig.starterPreset.dimensions);

    if (!result?.ok || !result.plan) {
        return null;
    }

    const seededState = buildPlannerStarterPresetSeed({
        preset: templateConfig.starterPreset,
        basePlan: result.plan,
        roomKind: templateConfig.roomKind,
        language
    });

    return {
        ...(seededState?.plan || result.plan),
        additionalPlacementFixtures: seededState?.additionalPlacementFixtures || []
    };
}

export function getProjectDemoTemplates(language = "fr") {
    return Object.entries(TEMPLATE_CONFIGS).map(([id, config]) => ({
        id,
        roomKind: config.roomKind,
        projectName: language === "en" ? config.projectNameEn : config.projectNameFr,
        label: language === "en" ? config.labelEn : config.labelFr,
        summary: language === "en" ? config.summaryEn : config.summaryFr,
        roomLabel: language === "en" ? config.roomLabelEn : config.roomLabelFr,
        badgeLabel: language === "en" ? "Demo ready" : "Démo prête"
    }));
}

export function buildProjectDemoTemplateSnapshot({ templateId = "", language = "fr" } = {}) {
    const templateConfig = TEMPLATE_CONFIGS[templateId];

    if (!templateConfig) {
        return null;
    }

    const projectName = language === "en" ? templateConfig.projectNameEn : templateConfig.projectNameFr;
    const submissionSummary = language === "en" ? templateConfig.submissionSummaryEn : templateConfig.submissionSummaryFr;
    const plan = buildSeededPlan(templateConfig, language);

    if (!plan) {
        return null;
    }

    const roomKind = templateConfig.roomKind;

    return {
        projectName,
        targetRoomKind: roomKind,
        plan,
        selections: {
            kitchen: roomKind === "kitchen" ? templateConfig.selections : {},
            bathroom: roomKind === "bathroom" ? templateConfig.selections : {}
        },
        selectedPresetIds: {
            kitchen: roomKind === "kitchen" ? templateConfig.stylePresetId : "",
            bathroom: roomKind === "bathroom" ? templateConfig.stylePresetId : ""
        },
        pricingTierByRoom: {
            kitchen: roomKind === "kitchen" ? templateConfig.pricingTier : "milieu",
            bathroom: roomKind === "bathroom" ? templateConfig.pricingTier : "milieu"
        },
        roomDimensionsByRoom: emptyByRoom((currentRoomKind) => currentRoomKind === roomKind ? templateConfig.roomDimensions : {}),
        cabinetMeasurements: emptyByRoom((currentRoomKind) => currentRoomKind === roomKind ? templateConfig.cabinetMeasurements : {}),
        countertopMeasurements: emptyByRoom((currentRoomKind) => currentRoomKind === roomKind ? templateConfig.countertopMeasurements : {}),
        tileMeasurements: emptyByRoom((currentRoomKind) => currentRoomKind === roomKind ? templateConfig.tileMeasurements : {}),
        materialBoardLocksByRoom: emptyByRoom((currentRoomKind) => currentRoomKind === roomKind),
        trackedMaterialProductsByRoom: emptyByRoom(() => []),
        studioDossiersByRoom: emptyByRoom(() => null),
        contractorPricingDraftsByRoom: emptyByRoom(() => ({ overridesByKey: {}, isConfirmed: false, confirmedAt: null, estimateSignature: "" })),
        propertyContextByRoom: emptyByRoom((currentRoomKind) => currentRoomKind === roomKind ? templateConfig.propertyContext : {}),
        commercialAdjustmentsByRoom: emptyByRoom((currentRoomKind) => currentRoomKind === roomKind ? templateConfig.commercialAdjustments : {}),
        clientTermsByRoom: emptyByRoom((currentRoomKind) => currentRoomKind === roomKind ? templateConfig.clientTerms : {}),
        projectExclusions: emptyByRoom((currentRoomKind) => currentRoomKind === roomKind ? templateConfig.projectExclusions : {}),
        materialConfirmations: emptyByRoom((currentRoomKind) => currentRoomKind === roomKind ? templateConfig.materialConfirmations : {}),
        useReferencePhoto: false,
        referencePhoto: null,
        referencePhotoName: "",
        referencePhotoNote: roomKind === "bathroom"
            ? "Projet démo prêt pour lecture estimate et dossier salle de bain."
            : "Projet démo prêt pour lecture estimate et dossier cuisine.",
        submissionAfterPhoto: null,
        submissionAfterPhotoName: "",
        generationMode: "submission",
        generationHistory: [],
        generationResult: {
            mode: "submission",
            name: projectName,
            imageUrl: "",
            requestSummary: {
                submissionWorkflow: {
                    mode: "seeded-demo-project",
                    source: "seeded-template"
                },
                submissionSummary,
                submissionAnalysis: templateConfig.submissionAnalysis
            }
        },
        viewMode: "contractor"
    };
}