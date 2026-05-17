import { describe, expect, it } from "vitest";

import {
    buildStudioDossierConfidenceCards,
    buildStudioDossierReinforcementItems,
    buildStudioRoomDossier,
    normalizeStudioRoomDossier,
    normalizeStudioDossiersByRoom
} from "./studioDossier.js";

describe("studio dossier", () => {
    it("promotes one primary recommended product per material category", () => {
        const dossier = buildStudioRoomDossier({
            roomKind: "kitchen",
            materialBoard: [
                { categoryName: "Armoires", value: "Chene clair" },
                { categoryName: "Comptoirs", value: "Quartz blanc" }
            ],
            comparableProducts: [
                {
                    linkedMaterialCategory: "Armoires",
                    title: "Armoires shaker comparables",
                    estimateMaterialLineLabel: "Armoires",
                    observedPriceRange: { low: 2400, high: 3400 },
                    suggestedMaterialPriceRange: { low: 2300, high: 3600 },
                    sampleEntries: [
                        {
                            title: "Façade shaker sable",
                            supplierName: "Canac",
                            href: "https://example.com/armoire-1",
                            price: 2899,
                            note: "Façade complète"
                        }
                    ],
                    links: [
                        {
                            supplierId: "reno",
                            supplierName: "Reno Depot",
                            reasonLabel: "Recherche marchande",
                            href: "https://example.com/armoire-2"
                        }
                    ]
                },
                {
                    linkedMaterialCategory: "Comptoirs",
                    title: "Comptoir quartz comparables",
                    estimateMaterialLineLabel: "Comptoirs",
                    observedPriceRange: { low: 1800, high: 2400 },
                    suggestedMaterialPriceRange: { low: 1750, high: 2500 },
                    sampleEntries: [
                        {
                            title: "Quartz poli blanc",
                            supplierName: "Cuisines Plus",
                            href: "https://example.com/comptoir-1",
                            price: 2199,
                            note: "Repere surface"
                        }
                    ],
                    links: []
                }
            ],
            trackedMaterialProducts: [
                {
                    categoryName: "Armoires",
                    url: "https://example.com/armoire-suivie",
                    sourceUrl: "https://example.com/armoire-suivie",
                    status: "analyzed",
                    productTitle: "Armoire suivie"
                }
            ],
            estimate: {
                estimateConfidence: {
                    score: 74,
                    label: "Confiance solide"
                },
                materialEvidenceLines: [
                    { label: "Armoires", source: "Catalogue interne" }
                ],
                laborEvidenceLines: [
                    { label: "Installation", source: "Barème main-d'oeuvre" }
                ]
            },
            submissionMeasurementReadiness: {
                hasRequiredMeasurements: true,
                hasDetailedMeasurements: true
            },
            isMaterialBoardLocked: true,
            language: "fr"
        });

        expect(dossier.primaryProducts).toHaveLength(2);
        expect(dossier.primaryProducts[0]).toMatchObject({
            categoryName: "Armoires",
            title: "Armoire suivie",
            href: "https://example.com/armoire-suivie",
            estimateMaterialLineLabel: "Armoires"
        });
        expect(dossier.primaryProducts[0].visualMatchLabel).toBeTruthy();
        expect(dossier.summary.score).toBeGreaterThanOrEqual(70);
        expect(dossier.coverage.primaryProductCount).toBe(2);
    });

    it("prefers cabinet recommendations that match melamine color and upper-lower configuration from the analyzed board", () => {
        const dossier = buildStudioRoomDossier({
            roomKind: "kitchen",
            materialBoard: [
                {
                    categoryName: "Armoires",
                    value: "Armoires hautes et basses en mélamine grise mate",
                    details: "Façades plates visibles sur les modules hauts et bas"
                }
            ],
            comparableProducts: [
                {
                    linkedMaterialCategory: "Armoires",
                    title: "Armoires comparables",
                    estimateMaterialLineLabel: "Armoires",
                    observedPriceRange: { low: 2400, high: 3400 },
                    suggestedMaterialPriceRange: { low: 2300, high: 3600 },
                    sampleEntries: [
                        {
                            title: "Armoires hautes et basses en mélamine grise mate",
                            supplierName: "Marchand A",
                            href: "https://example.com/armoires-match",
                            price: 2999,
                            note: "Cuisine linéaire compacte"
                        },
                        {
                            title: "Façades shaker sable",
                            supplierName: "Marchand B",
                            href: "https://example.com/armoires-generic",
                            price: 2899,
                            note: "Façade beige standard"
                        }
                    ],
                    links: []
                }
            ],
            trackedMaterialProducts: [],
            estimate: {
                estimateConfidence: {
                    score: 72,
                    label: "Confiance solide"
                }
            },
            submissionMeasurementReadiness: {
                hasRequiredMeasurements: true,
                hasDetailedMeasurements: true
            },
            isMaterialBoardLocked: true,
            language: "fr"
        });

        expect(dossier.primaryProducts).toHaveLength(1);
        expect(dossier.primaryProducts[0]).toMatchObject({
            href: "https://example.com/armoires-match",
            visualMatchLabel: "Match visuel fort"
        });
        expect(dossier.primaryProducts[0].visualMatchScore).toBeGreaterThanOrEqual(84);
    });

    it("prefers the product whose look matches the analyzed material board", () => {
        const dossier = buildStudioRoomDossier({
            roomKind: "kitchen",
            materialBoard: [
                {
                    categoryName: "Comptoirs",
                    value: "Quartz blanc veiné",
                    material: "quartz",
                    color: "blanc",
                    finish: "brillant",
                    pattern: "veine",
                    appearanceSignature: "surface quartz blanc veiné avec veines douces"
                }
            ],
            comparableProducts: [
                {
                    linkedMaterialCategory: "Comptoirs",
                    title: "Comptoirs comparables",
                    estimateMaterialLineLabel: "Comptoirs",
                    observedPriceRange: { low: 1800, high: 2500 },
                    suggestedMaterialPriceRange: { low: 1750, high: 2600 },
                    sampleEntries: [
                        {
                            title: "Granite noir poli",
                            supplierName: "Marchand A",
                            href: "https://example.com/granite-noir",
                            price: 1899,
                            note: "Surface sombre brillante"
                        },
                        {
                            title: "Quartz blanc veiné poli",
                            supplierName: "Marchand B",
                            href: "https://example.com/quartz-blanc",
                            price: 2249,
                            note: "Veinage léger ton sur ton"
                        }
                    ],
                    links: []
                }
            ],
            trackedMaterialProducts: [],
            estimate: {
                estimateConfidence: {
                    score: 72,
                    label: "Confiance solide"
                }
            },
            submissionMeasurementReadiness: {
                hasRequiredMeasurements: true,
                hasDetailedMeasurements: true
            },
            isMaterialBoardLocked: true,
            language: "fr"
        });

        expect(dossier.primaryProducts).toHaveLength(1);
        expect(dossier.primaryProducts[0]).toMatchObject({
            href: "https://example.com/quartz-blanc",
            visualMatchLabel: "Match visuel fort"
        });
        expect(dossier.primaryProducts[0].visualMatchScore).toBeGreaterThanOrEqual(80);
    });

    it("uses structured sample-entry product references to match analyzed mirror cues", () => {
        const dossier = buildStudioRoomDossier({
            roomKind: "bathroom",
            materialBoard: [
                {
                    categoryName: "Miroir",
                    value: "Miroir ovale noir mat",
                    color: "noir",
                    finish: "mat",
                    shape: "ovale",
                    appearanceSignature: "miroir ovale noir mat"
                }
            ],
            comparableProducts: [
                {
                    linkedMaterialCategory: "Miroir",
                    title: "Miroirs comparables",
                    sampleEntries: [
                        {
                            title: "Modele A",
                            supplierName: "RONA",
                            href: "https://example.com/mirror-a",
                            note: "Fiche produit miroir",
                            productReference: {
                                category: "Miroir",
                                productTitle: "Modele A",
                                summary: "Miroir ovale noir mat",
                                dominantColor: "noir",
                                finish: "mat",
                                shape: "ovale",
                                style: "minimaliste",
                                searchKeywords: ["miroir", "ovale", "noir mat"]
                            }
                        },
                        {
                            title: "Modele B",
                            supplierName: "Home Depot Canada",
                            href: "https://example.com/mirror-b",
                            note: "Fiche produit miroir",
                            productReference: {
                                category: "Miroir",
                                productTitle: "Modele B",
                                summary: "Miroir rectangulaire laiton brillant",
                                dominantColor: "laiton",
                                finish: "brillant",
                                shape: "rectangulaire",
                                style: "glam",
                                searchKeywords: ["miroir", "rectangulaire", "laiton"]
                            }
                        }
                    ],
                    links: []
                }
            ],
            trackedMaterialProducts: [],
            estimate: {
                estimateConfidence: {
                    score: 72,
                    label: "Confiance solide"
                }
            },
            submissionMeasurementReadiness: {
                hasRequiredMeasurements: true,
                hasDetailedMeasurements: true
            },
            isMaterialBoardLocked: true,
            language: "fr"
        });

        expect(dossier.primaryProducts).toHaveLength(1);
        expect(dossier.primaryProducts[0]).toMatchObject({
            href: "https://example.com/mirror-a",
            visualMatchLabel: "Match visuel fort"
        });
        expect(dossier.primaryProducts[0].visualMatchScore).toBeGreaterThanOrEqual(80);
    });

    it("keeps alternate product recommendations diversified across merchants when several close matches exist", () => {
        const dossier = buildStudioRoomDossier({
            roomKind: "bathroom",
            materialBoard: [
                {
                    categoryName: "Robinetterie",
                    value: "Robinetterie noire mate contemporaine",
                    color: "noir",
                    finish: "mat",
                    style: "contemporain",
                    appearanceSignature: "robinetterie noire mate aux lignes simples"
                }
            ],
            comparableProducts: [
                {
                    linkedMaterialCategory: "Robinetterie",
                    title: "Robinets comparables",
                    estimateMaterialLineLabel: "Robinetterie",
                    observedPriceRange: { low: 120, high: 240 },
                    suggestedMaterialPriceRange: { low: 110, high: 260 },
                    sampleEntries: [
                        {
                            title: "Robinet A",
                            supplierName: "Home Depot Canada",
                            href: "https://example.com/faucet-a",
                            price: 149,
                            note: "Noir mat",
                            productReference: {
                                category: "Robinetterie",
                                summary: "Robinet noir mat monotrou",
                                dominantColor: "noir",
                                finish: "mat",
                                style: "contemporain",
                                mountingStyle: "monotrou",
                                searchKeywords: ["robinet", "noir mat"]
                            }
                        },
                        {
                            title: "Robinet B",
                            supplierName: "Home Depot Canada",
                            href: "https://example.com/faucet-b",
                            price: 159,
                            note: "Noir mat",
                            productReference: {
                                category: "Robinetterie",
                                summary: "Robinet noir mat lignes droites",
                                dominantColor: "noir",
                                finish: "mat",
                                style: "contemporain",
                                mountingStyle: "monotrou",
                                searchKeywords: ["robinet", "noir mat"]
                            }
                        },
                        {
                            title: "Robinet C",
                            supplierName: "RONA",
                            href: "https://example.com/faucet-c",
                            price: 169,
                            note: "Noir mat",
                            productReference: {
                                category: "Robinetterie",
                                summary: "Robinet contemporain noir mat",
                                dominantColor: "noir",
                                finish: "mat",
                                style: "contemporain",
                                mountingStyle: "monotrou",
                                searchKeywords: ["robinet", "noir mat"]
                            }
                        },
                        {
                            title: "Robinet D",
                            supplierName: "Canac",
                            href: "https://example.com/faucet-d",
                            price: 139,
                            note: "Noir mat",
                            productReference: {
                                category: "Robinetterie",
                                summary: "Robinet salle de bain noir mat",
                                dominantColor: "noir",
                                finish: "mat",
                                style: "moderne",
                                mountingStyle: "monotrou",
                                searchKeywords: ["robinet", "noir mat"]
                            }
                        },
                        {
                            title: "Robinet E",
                            supplierName: "Bain Dépôt",
                            href: "https://example.com/faucet-e",
                            price: 129,
                            note: "Noir mat",
                            productReference: {
                                category: "Robinetterie",
                                summary: "Robinet noir mat aux lignes arrondies",
                                dominantColor: "noir",
                                finish: "mat",
                                style: "contemporain",
                                mountingStyle: "monotrou",
                                searchKeywords: ["robinet", "noir mat"]
                            }
                        }
                    ],
                    links: []
                }
            ],
            trackedMaterialProducts: [],
            estimate: {
                estimateConfidence: {
                    score: 74,
                    label: "Confiance solide"
                }
            },
            submissionMeasurementReadiness: {
                hasRequiredMeasurements: true,
                hasDetailedMeasurements: true
            },
            isMaterialBoardLocked: true,
            language: "fr"
        });

        expect(dossier.primaryProducts).toHaveLength(1);
        expect(dossier.primaryProducts[0].alternateReferences.length).toBeGreaterThanOrEqual(3);
        expect(new Set(dossier.primaryProducts[0].alternateReferences.map((entry) => entry.supplierName)).size).toBeGreaterThanOrEqual(3);
    });

    it("falls back to a search-style suggestion when only supplier search lanes are available", () => {
        const dossier = buildStudioRoomDossier({
            roomKind: "kitchen",
            materialBoard: [
                {
                    categoryName: "Comptoirs",
                    value: "Stratifie beige"
                }
            ],
            comparableProducts: [
                {
                    linkedMaterialCategory: "Comptoirs",
                    title: "Comptoirs comparables",
                    estimateMaterialLineLabel: "Comptoirs",
                    observedPriceRange: { low: 900, high: 1600 },
                    suggestedMaterialPriceRange: { low: 850, high: 1700 },
                    sampleEntries: [
                        {
                            title: "Plans de travail cuisine",
                            supplierName: "IKEA Canada",
                            href: "https://www.ikea.com/ca/fr/cat/plans-de-travail-24264/",
                            note: "Collection cuisine"
                        }
                    ],
                    links: [
                        {
                            supplierId: "homeDepot",
                            supplierName: "Home Depot Canada",
                            reasonLabel: "Recherche marchande ciblee",
                            href: "https://www.homedepot.ca/search?q=laminate%20countertop"
                        }
                    ]
                }
            ],
            trackedMaterialProducts: [],
            estimate: {
                estimateConfidence: {
                    score: 68,
                    label: "Confiance prudente"
                }
            },
            submissionMeasurementReadiness: {
                hasRequiredMeasurements: true,
                hasDetailedMeasurements: true
            },
            isMaterialBoardLocked: true,
            language: "fr"
        });

        expect(dossier.primaryProducts).toHaveLength(1);
        expect(dossier.primaryProducts[0].categoryName).toBe("Comptoirs");
        expect(dossier.primaryProducts[0].href).toBeTruthy();
    });

    it("flags missing measurement and merchant proof gaps when confidence is weak", () => {
        const dossier = buildStudioRoomDossier({
            roomKind: "bathroom",
            materialBoard: [
                { categoryName: "Meuble lavabo", value: "Noyer mat", confidence: "low" }
            ],
            comparableProducts: [],
            trackedMaterialProducts: [],
            estimate: {
                estimateConfidence: {
                    score: 44,
                    label: "A renforcer"
                }
            },
            submissionMeasurementReadiness: {
                hasRequiredMeasurements: false,
                hasDetailedMeasurements: false
            },
            isMaterialBoardLocked: false,
            language: "fr"
        });

        expect(dossier.summary.score).toBeLessThan(55);
        expect(dossier.pendingItems.join(" ")).toContain("mesures");
        expect(dossier.pendingItems.join(" ")).toContain("Preuve marchande");
        expect(dossier.coverage.primaryProductCount).toBe(0);
    });

    it("surfaces weak source photo quality as a dossier pending item", () => {
        const dossier = buildStudioRoomDossier({
            roomKind: "kitchen",
            materialBoard: [],
            comparableProducts: [],
            trackedMaterialProducts: [],
            sourceMedia: {
                dataUrl: "data:image/png;base64,abc",
                estimatePhotoQualityAssessment: {
                    score: 29,
                    label: "À reprendre",
                    summary: "La photo source est trop sombre pour servir d'ancrage fiable au chiffrage et aux validations visuelles.",
                    nextActionLabel: "Reprendre une photo plus éclairée",
                    recommendedAction: "retake"
                }
            },
            estimate: {
                estimateConfidence: {
                    score: 58,
                    label: "Confiance prudente"
                }
            },
            submissionMeasurementReadiness: {
                hasRequiredMeasurements: true,
                hasDetailedMeasurements: true
            },
            isMaterialBoardLocked: true,
            language: "fr"
        });

        expect(dossier.coverage.sourceMediaQualityLabel).toBe("À reprendre");
        expect(dossier.pendingItems.join(" ")).toContain("Reprendre une photo plus éclairée");
        expect(dossier.pendingItems.join(" ")).toContain("trop sombre");
    });

    it("flags missing source-photo angles and routes the estimate toward reviewer validation", () => {
        const sourcePhoto = {
            dataUrl: "data:image/png;base64,abc",
            estimatePhotoQualityAssessment: {
                score: 88,
                label: "Preuve solide",
                summary: "La photo source paraît assez stable pour soutenir la lecture visuelle, les preuves dossier et l'estimation.",
                nextActionLabel: "Conserver comme preuve visuelle",
                recommendedAction: "accept"
            }
        };

        const dossier = buildStudioRoomDossier({
            roomKind: "kitchen",
            materialBoard: [],
            comparableProducts: [],
            trackedMaterialProducts: [],
            sourceMedia: sourcePhoto,
            sourceMediaEntries: [sourcePhoto],
            estimate: {
                estimateConfidence: {
                    score: 66,
                    label: "Confiance solide"
                }
            },
            submissionMeasurementReadiness: {
                hasRequiredMeasurements: true,
                hasDetailedMeasurements: true
            },
            isMaterialBoardLocked: true,
            language: "fr"
        });

        expect(dossier.coverage.sourceMediaCoverageLabel).toBe("Angle unique");
        expect(dossier.coverage.sourceMediaReviewerRoutingRequired).toBe(true);
        expect(dossier.pendingItems.join(" ")).toContain("Ajouter un angle opposé montrant comptoirs, armoires et électroménagers.");
        expect(dossier.pendingItems.join(" ")).toContain("validation reviewer");
    });

    it("surfaces approved Quebec guide and code notes inside the dossier", () => {
        const dossier = buildStudioRoomDossier({
            roomKind: "bathroom",
            materialBoard: [
                { categoryName: "Douche", value: "Ceramique blanche" }
            ],
            comparableProducts: [],
            trackedMaterialProducts: [],
            estimate: {
                estimateConfidence: {
                    score: 69,
                    label: "Confiance solide"
                },
                estimateDecisionContext: {
                    quebecKnowledge: {
                        playbookSteps: [
                            {
                                dossierHighlight: "Le guide Quebec place l'etancheite de la douche avant la fermeture des finis."
                            }
                        ],
                        codeRules: [
                            {
                                dossierPending: "Verifier aupres de la municipalite le permis requis et l'edition du code applicable au projet."
                            }
                        ]
                    }
                }
            },
            submissionMeasurementReadiness: {
                hasRequiredMeasurements: true,
                hasDetailedMeasurements: false
            },
            isMaterialBoardLocked: true,
            language: "fr"
        });

        expect(dossier.highlights.join(" ")).toContain("etancheite");
        expect(dossier.pendingItems.join(" ")).toContain("permis requis");
    });

    it("surfaces hidden-work and permit prompts from the estimate context", () => {
        const dossier = buildStudioRoomDossier({
            roomKind: "kitchen",
            materialBoard: [],
            comparableProducts: [],
            trackedMaterialProducts: [],
            estimate: {
                estimateConfidence: {
                    score: 68,
                    label: "Confiance solide"
                },
                estimateDecisionContext: {
                    hiddenWorkTriggers: [
                        {
                            dossierPending: "Confirmer l'etat des murs et des zones d'ancrage derriere les armoires avant la pose finale."
                        }
                    ],
                    permitAndLogisticsRules: [
                        {
                            dossierPending: "Valider le permis municipal et les interventions techniques sous licence avant de deplacer l'evier et les armoires."
                        }
                    ]
                }
            },
            submissionMeasurementReadiness: {
                hasRequiredMeasurements: true,
                hasDetailedMeasurements: true
            },
            isMaterialBoardLocked: true,
            language: "fr"
        });

        expect(dossier.pendingItems.join(" ")).toContain("ancrage derriere les armoires");
        expect(dossier.pendingItems.join(" ")).toContain("interventions techniques sous licence");
    });

    it("surfaces reviewed real-job anchors inside dossier highlights", () => {
        const dossier = buildStudioRoomDossier({
            roomKind: "kitchen",
            materialBoard: [],
            comparableProducts: [],
            trackedMaterialProducts: [],
            estimate: {
                estimateConfidence: {
                    score: 71,
                    label: "Confiance solide"
                },
                estimateDecisionContext: {
                    approvedRealJobComparables: [
                        {
                            sourceDocumentName: "Soumission approuvée conversion salle de bain vers cuisinette",
                            sourceLabel: "Devis entrepreneur fourni par client",
                            estimateRange: {
                                low: 12710,
                                high: 12710
                            }
                        }
                    ]
                }
            },
            submissionMeasurementReadiness: {
                hasRequiredMeasurements: true,
                hasDetailedMeasurements: true
            },
            isMaterialBoardLocked: true,
            language: "fr"
        });

        expect(dossier.highlights.join(" ")).toContain("dossier(s) réel(s) révisé(s)");
        expect(dossier.highlights.join(" ")).toContain("12710 CAD");
    });

    it("surfaces contractor actual variance anchors inside dossier highlights", () => {
        const dossier = buildStudioRoomDossier({
            roomKind: "bathroom",
            materialBoard: [],
            comparableProducts: [],
            trackedMaterialProducts: [],
            estimate: {
                estimateConfidence: {
                    score: 69,
                    label: "Confiance solide"
                },
                estimateDecisionContext: {
                    contractorActualSummary: {
                        projectCount: 3,
                        aboveEstimatedRangeCount: 1,
                        averageFinalVsContractedDelta: 420,
                        topVarianceReasons: [
                            { code: "drain-alignment", label: "alignement de drain" },
                            { code: "condo-coordination", label: "coordination condo" }
                        ]
                    }
                }
            },
            submissionMeasurementReadiness: {
                hasRequiredMeasurements: true,
                hasDetailedMeasurements: true
            },
            isMaterialBoardLocked: true,
            language: "fr"
        });

        expect(dossier.highlights.join(" ")).toContain("historique(s) chantier comparable(s)");
        expect(dossier.highlights.join(" ")).toContain("cas au-dessus de la fourchette");
        expect(dossier.highlights.join(" ")).toContain("alignement de drain");
    });

    it("prioritizes older-home hazard prompts from the estimate context", () => {
        const dossier = buildStudioRoomDossier({
            roomKind: "bathroom",
            materialBoard: [],
            comparableProducts: [],
            trackedMaterialProducts: [],
            estimate: {
                estimateConfidence: {
                    score: 61,
                    label: "Confiance prudente"
                },
                estimateDecisionContext: {
                    hiddenWorkTriggers: [
                        {
                            impactRange: { high: 900 },
                            dossierPending: "Confirmer l'etat du sous-plancher et des supports dans la zone humide avant de figer le budget."
                        },
                        {
                            category: "hazard",
                            impactRange: { high: 2400 },
                            dossierPending: "Maison d'avant 1960: verifier le risque de peinture au plomb autour des ouvertures et finis de salle de bain."
                        }
                    ],
                    permitAndLogisticsRules: [
                        {
                            category: "permit",
                            severity: "medium",
                            dossierPending: "Valider le permis municipal et la coordination plomberie avant de deplacer plusieurs appareils sanitaires."
                        },
                        {
                            category: "hazard",
                            severity: "high",
                            dossierPending: "Salle de bain ancienne ou age inconnu: prevoir une evaluation qualifiee plomb ou amiante avant la demolition de la zone humide."
                        }
                    ]
                }
            },
            submissionMeasurementReadiness: {
                hasRequiredMeasurements: true,
                hasDetailedMeasurements: true
            },
            isMaterialBoardLocked: true,
            language: "fr"
        });

        expect(dossier.pendingItems.join(" ")).toContain("evaluation qualifiee plomb ou amiante");
        expect(dossier.pendingItems.join(" ")).toContain("peinture au plomb");
    });

    it("surfaces municipal permit profile prompts from the estimate context", () => {
        const dossier = buildStudioRoomDossier({
            roomKind: "bathroom",
            materialBoard: [],
            comparableProducts: [],
            trackedMaterialProducts: [],
            estimate: {
                estimateConfidence: {
                    score: 66,
                    label: "Confiance prudente"
                },
                estimateDecisionContext: {
                    municipalPermitContext: {
                        profiles: [
                            {
                                dossierPending: "A Montreal, verifier avec l'arrondissement si la cuisine ou la salle de bain exige un permis avant d'arreter le scope final."
                            }
                        ]
                    }
                }
            },
            submissionMeasurementReadiness: {
                hasRequiredMeasurements: true,
                hasDetailedMeasurements: true
            },
            isMaterialBoardLocked: true,
            language: "fr"
        });

        expect(dossier.pendingItems.join(" ")).toContain("arrondissement");
        expect(dossier.pendingItems.join(" ")).toContain("Montreal");
    });

    it("keeps borough and protected-sector municipal prompts when both are active", () => {
        const dossier = buildStudioRoomDossier({
            roomKind: "bathroom",
            materialBoard: [],
            comparableProducts: [],
            trackedMaterialProducts: [],
            estimate: {
                estimateConfidence: {
                    score: 66,
                    label: "Confiance prudente"
                },
                estimateDecisionContext: {
                    municipalPermitContext: {
                        profiles: [
                            {
                                dossierPending: "Arrondissement confirme: Le Plateau-Mont-Royal. Valider le guichet local avant la soumission finale."
                            },
                            {
                                dossierPending: "Si l'immeuble est en secteur protege, verifier l'analyse supplementaire d'arrondissement avant la soumission finale."
                            }
                        ]
                    }
                }
            },
            submissionMeasurementReadiness: {
                hasRequiredMeasurements: true,
                hasDetailedMeasurements: true
            },
            isMaterialBoardLocked: true,
            language: "fr"
        });

        expect(dossier.pendingItems.join(" ")).toContain("Le Plateau-Mont-Royal");
        expect(dossier.pendingItems.join(" ")).toContain("secteur protege");
    });

    it("surfaces reserve guidance from the estimate context", () => {
        const dossier = buildStudioRoomDossier({
            roomKind: "kitchen",
            materialBoard: [],
            comparableProducts: [],
            trackedMaterialProducts: [],
            estimate: {
                estimateConfidence: {
                    score: 63,
                    label: "Confiance prudente"
                },
                estimateDecisionContext: {
                    reserveGuidance: {
                        highlightLine: "Reserve chantier recommandee 13% a 24% pour ce scenario.",
                        dossierPending: "Reserve chantier recommandee 13% a 24% pour ce scenario. Garder la reserve vers le haut tant que travaux caches, permis et logistique restent a confirmer."
                    }
                }
            },
            submissionMeasurementReadiness: {
                hasRequiredMeasurements: true,
                hasDetailedMeasurements: true
            },
            isMaterialBoardLocked: true,
            language: "fr"
        });

        expect(dossier.pendingItems.join(" ")).toContain("13% a 24%");
        expect(dossier.highlights.join(" ")).toContain("Reserve chantier recommandee 13% a 24%");
    });

    it("surfaces execution guidance from the room blueprint in dossier highlights and pending items", () => {
        const dossier = buildStudioRoomDossier({
            roomKind: "bathroom",
            materialBoard: [],
            comparableProducts: [],
            trackedMaterialProducts: [],
            estimate: {
                estimateConfidence: {
                    score: 66,
                    label: "Confiance prudente"
                },
                estimateDecisionContext: {
                    executionGuidance: {
                        summaryLine: "Modele d'estimation salle de bain avec sequence complete de chantier.",
                        highlightLine: "Sequence chantier: Plomberie et drains: Remplacement valves et drains, Ajustement arrivees d'eau, Verification pentes et acces.",
                        dossierPending: "Inspecter humidite, structure et ventilation avant d'ouvrir. Confirmer les restrictions de bruit, horaires et acces communs avant la demolition.",
                        phaseLines: [
                            "Plomberie et drains: Remplacement valves et drains, Ajustement arrivees d'eau, Verification pentes et acces"
                        ]
                    }
                }
            },
            submissionMeasurementReadiness: {
                hasRequiredMeasurements: true,
                hasDetailedMeasurements: true
            },
            isMaterialBoardLocked: true,
            language: "fr"
        });

        expect(dossier.pendingItems.join(" ")).toContain("Inspecter humidite, structure et ventilation avant d'ouvrir");
        expect(dossier.highlights.join(" ")).toContain("Sequence chantier: Plomberie et drains");
    });

    it("surfaces stale pricing freshness in dossier highlights and pending items", () => {
        const dossier = buildStudioRoomDossier({
            roomKind: "kitchen",
            materialBoard: [],
            comparableProducts: [],
            trackedMaterialProducts: [],
            estimate: {
                estimateConfidence: {
                    score: 61,
                    label: "Confiance prudente"
                },
                estimateDecisionContext: {
                    pricingFreshness: {
                        summaryLine: "certains repères prix sont expirés et doivent être revalidés avant de resserrer la fourchette",
                        highlightLine: "Fraîcheur prix: repères à revalider avant verrouillage.",
                        dossierPending: "Revalider les taux main-d'oeuvre et les paniers matériaux avant de verrouiller le prix final."
                    }
                }
            },
            submissionMeasurementReadiness: {
                hasRequiredMeasurements: true,
                hasDetailedMeasurements: true
            },
            isMaterialBoardLocked: true,
            language: "fr"
        });

        expect(dossier.pendingItems.join(" ")).toContain("Revalider les taux main-d'oeuvre et les paniers matériaux");
        expect(dossier.highlights.join(" ")).toContain("Fraîcheur prix: repères à revalider avant verrouillage.");
    });

    it("surfaces pricing reference counts inside dossier highlights and confidence cards", () => {
        const dossier = buildStudioRoomDossier({
            roomKind: "kitchen",
            materialBoard: [],
            comparableProducts: [],
            trackedMaterialProducts: [],
            estimate: {
                estimateConfidence: {
                    score: 65,
                    label: "Confiance prudente"
                },
                estimateDecisionContext: {
                    laborRateReference: {
                        bookLabel: "Grand Montreal 2025-2026 Default",
                        tradeRates: [
                            { id: "cabinet-install" },
                            { id: "electrical" }
                        ],
                        contextPremiums: [
                            { label: "Condo occupe" }
                        ]
                    },
                    materialPriceBaskets: [
                        { id: "kitchen-cabinetry-standard", familyId: "kitchen-cabinetry" },
                        { id: "kitchen-countertop-standard", familyId: "kitchen-countertop" }
                    ],
                    pricingFreshness: {
                        overallStatus: "expired",
                        summaryLine: "certains repères prix sont expirés et doivent être revalidés avant de resserrer la fourchette",
                        statusDetail: "1 repère(s) prix expiré(s) • 2 repère(s) prix à confirmer"
                    }
                }
            },
            submissionMeasurementReadiness: {
                hasRequiredMeasurements: true,
                hasDetailedMeasurements: true
            },
            isMaterialBoardLocked: true,
            language: "fr"
        });

        expect(dossier.highlights.join(" ")).toContain("Repères prix");
        expect(dossier.highlights.join(" ")).toContain("Grand Montreal 2025-2026 Default");
        expect(dossier.highlights.join(" ")).toContain("2 panier(s) matériaux datés");
        expect(buildStudioDossierConfidenceCards(dossier, "fr")).toEqual(expect.arrayContaining([
            {
                kind: "pricing-references",
                label: "Repères prix",
                value: "À revalider",
                detail: "Barème Grand Montreal 2025-2026 Default • 2 taux horaire(s) calibrés • 1 prime(s) de contexte • 2 panier(s) matériaux datés • 1 repère(s) prix expiré(s) • 2 repère(s) prix à confirmer"
            }
        ]));
    });

    it("surfaces the resolved pricing zone inside dossier pricing references", () => {
        const dossier = buildStudioRoomDossier({
            roomKind: "kitchen",
            materialBoard: [],
            comparableProducts: [],
            trackedMaterialProducts: [],
            estimate: {
                estimateConfidence: {
                    score: 66,
                    label: "Confiance prudente"
                },
                estimateDecisionContext: {
                    laborRateReference: {
                        bookLabel: "Grand Montreal 2025-2026 Default • ajusté Estrie",
                        pricingCoverageType: "exact-regional-derived-book",
                        tradeRates: [
                            { id: "cabinet-install" }
                        ],
                        resolvedCity: "Sherbrooke",
                        resolvedRegion: "Estrie",
                        locationResolutionSource: "postalCode"
                    },
                    materialPriceBaskets: [
                        {
                            id: "kitchen-cabinetry-standard",
                            familyId: "kitchen-cabinetry",
                            pricingCoverageType: "exact-regional-derived-basket",
                            resolvedCity: "Sherbrooke",
                            resolvedRegion: "Estrie",
                            locationResolutionSource: "postalCode"
                        }
                    ]
                }
            },
            submissionMeasurementReadiness: {
                hasRequiredMeasurements: true,
                hasDetailedMeasurements: true
            },
            isMaterialBoardLocked: true,
            language: "fr"
        });

        expect(dossier.highlights.join(" ")).toContain("Zone Sherbrooke • Estrie");
        expect(buildStudioDossierConfidenceCards(dossier, "fr")).toEqual(expect.arrayContaining([
            expect.objectContaining({
                kind: "pricing-references",
                detail: expect.stringContaining("Couverture prix: variante régionale exacte")
            }),
            expect.objectContaining({
                kind: "pricing-references",
                detail: expect.stringContaining("Zone Sherbrooke • Estrie")
            })
        ]));
    });

    it("surfaces Quebec market context inside dossier highlights and confidence cards", () => {
        const dossier = buildStudioRoomDossier({
            roomKind: "kitchen",
            materialBoard: [],
            comparableProducts: [],
            trackedMaterialProducts: [],
            estimate: {
                estimateConfidence: {
                    score: 69,
                    label: "Confiance solide"
                },
                estimateDecisionContext: {
                    quebecMarketContext: {
                        pricingLocation: {
                            resolvedCityLabel: "Quebec",
                            resolvedRegion: "Capitale-Nationale"
                        },
                        marketTempo: "stable",
                        dominantPressure: "moderate",
                        laborPressure: "moderate",
                        materialPressure: "moderate",
                        coordinationPressure: "moderate",
                        dominantCostDrivers: [
                            "coordination des services",
                            "fabrication sur mesure et gabarits"
                        ],
                        budgetSignals: [
                            "Distinguer budget brut client, sous-total travaux, taxes, permis et reserve avant de comparer les scenarios."
                        ],
                        taxPermitSignals: [
                            "Presenter TPS-TVQ, frais de permis, stationnement, occupation ou logistique hors sous-total travaux pour garder la comparaison lisible."
                        ],
                        methodologySignals: [
                            "Monter une fourchette par scenario avec hypotheses explicites, puis ajouter une reserve distincte selon risque cache, age du batiment et precision du releve."
                        ],
                        regionalProfile: {
                            summary: "Le marche reste lisible mais la coordination des services et la reservation des fenetres d'installation demeurent structurantes sur les pieces techniques."
                        },
                        roomProfile: {
                            summary: "Les cuisines se jouent surtout sur les services, l'ebanisterie, les gabarits et la coordination d'installation plutot que sur le seul prix facade par facade."
                        }
                    }
                }
            },
            submissionMeasurementReadiness: {
                hasRequiredMeasurements: true,
                hasDetailedMeasurements: true
            },
            isMaterialBoardLocked: true,
            language: "fr"
        });

        expect(dossier.highlights.join(" ")).toContain("Contexte marché");
        expect(dossier.highlights.join(" ")).toContain("Zone Quebec • Capitale-Nationale");
        expect(dossier.highlights.join(" ")).toContain("Cadre budget");
        expect(dossier.highlights.join(" ")).toContain("Methode de chiffrage");
        expect(buildStudioDossierConfidenceCards(dossier, "fr")).toEqual(expect.arrayContaining([
            expect.objectContaining({
                kind: "market-context",
                value: "Modérée",
                detail: expect.stringContaining("Zone Quebec • Capitale-Nationale")
            })
        ]));
    });

    it("surfaces kitchen execution guidance with service and closeout prompts", () => {
        const dossier = buildStudioRoomDossier({
            roomKind: "kitchen",
            materialBoard: [],
            comparableProducts: [],
            trackedMaterialProducts: [],
            estimate: {
                estimateConfidence: {
                    score: 68,
                    label: "Confiance prudente"
                },
                estimateDecisionContext: {
                    executionGuidance: {
                        summaryLine: "Modele d'estimation cuisine avec sequence complete de chantier.",
                        highlightLine: "Sequence chantier: Plomberie, electricite et ventilation: Rough-in evier, lave-vaisselle et frigo, Circuits dedies et prises comptoir, Hotte et conduit exterieur ou recirculation.",
                        dossierPending: "Confirmer les mesures, le triangle de travail et les murs porteurs avant de figer le plan d'amenagement. Tester plomberie, electricite, gaz et ventilation avant livraison client.",
                        phaseLines: [
                            "Plomberie, electricite et ventilation: Rough-in evier, lave-vaisselle et frigo, Circuits dedies et prises comptoir, Hotte et conduit exterieur ou recirculation"
                        ]
                    }
                }
            },
            submissionMeasurementReadiness: {
                hasRequiredMeasurements: true,
                hasDetailedMeasurements: true
            },
            isMaterialBoardLocked: true,
            language: "fr"
        });

        expect(dossier.pendingItems.join(" ")).toContain("Confirmer les mesures, le triangle de travail et les murs porteurs");
        expect(dossier.pendingItems.join(" ")).toContain("Tester plomberie, electricite, gaz et ventilation");
        expect(dossier.highlights.join(" ")).toContain("Sequence chantier: Plomberie, electricite et ventilation");
    });

    it("surfaces laundry execution guidance with service and condo prompts", () => {
        const dossier = buildStudioRoomDossier({
            roomKind: "laundry",
            materialBoard: [],
            comparableProducts: [],
            trackedMaterialProducts: [],
            estimate: {
                estimateConfidence: {
                    score: 64,
                    label: "Confiance prudente"
                },
                estimateDecisionContext: {
                    executionGuidance: {
                        summaryLine: "Modele de buanderie avec sequence de services, rangements et remise en service.",
                        highlightLine: "Sequence chantier: Services et preparation: Verification eau et drain, Ventilation secheuse, Circuits dedies, Protection locale.",
                        dossierPending: "Confirmer l'emplacement laveuse-secheuse, le degagement des portes et le format superpose ou cote a cote avant de figer le plan. Verifier les restrictions de bruit, vibrations, horaires et acces communs avant la depose des appareils.",
                        phaseLines: [
                            "Services et preparation: Verification eau et drain, Ventilation secheuse, Circuits dedies, Protection locale"
                        ]
                    }
                }
            },
            submissionMeasurementReadiness: {
                hasRequiredMeasurements: true,
                hasDetailedMeasurements: true
            },
            isMaterialBoardLocked: true,
            language: "fr"
        });

        expect(dossier.pendingItems.join(" ")).toContain("Confirmer l'emplacement laveuse-secheuse");
        expect(dossier.pendingItems.join(" ")).toContain("Verifier les restrictions de bruit, vibrations");
        expect(dossier.highlights.join(" ")).toContain("Sequence chantier: Services et preparation");
    });

    it("surfaces dry-room execution guidance with envelope and older-home prompts", () => {
        const dossier = buildStudioRoomDossier({
            roomKind: "office",
            materialBoard: [],
            comparableProducts: [],
            trackedMaterialProducts: [],
            estimate: {
                estimateConfidence: {
                    score: 63,
                    label: "Confiance prudente"
                },
                estimateDecisionContext: {
                    executionGuidance: {
                        summaryLine: "Modele de piece seche avec sequence de preparation locale, enveloppe et finition.",
                        highlightLine: "Sequence chantier: Enveloppe et electricite: Isolation mur exterieur, Ajout prises, Luminaires.",
                        dossierPending: "Confirmer les surfaces a reprendre, le niveau du plancher et l'etat des moulures, portes et cadrages avant de figer les finis. Controler le platre, les vieux circuits, la mise a la terre et les finis potentiellement a risque avant demolition ou poncage.",
                        phaseLines: [
                            "Enveloppe et electricite: Isolation mur exterieur, Ajout prises, Luminaires"
                        ]
                    }
                }
            },
            submissionMeasurementReadiness: {
                hasRequiredMeasurements: true,
                hasDetailedMeasurements: true
            },
            isMaterialBoardLocked: true,
            language: "fr"
        });

        expect(dossier.pendingItems.join(" ")).toContain("Confirmer les surfaces a reprendre, le niveau du plancher");
        expect(dossier.pendingItems.join(" ")).toContain("Controler le platre, les vieux circuits");
        expect(dossier.highlights.join(" ")).toContain("Sequence chantier: Enveloppe et electricite");
    });

    it("surfaces basement execution guidance with moisture and conversion prompts", () => {
        const dossier = buildStudioRoomDossier({
            roomKind: "basement",
            materialBoard: [],
            comparableProducts: [],
            trackedMaterialProducts: [],
            estimate: {
                estimateConfidence: {
                    score: 66,
                    label: "Confiance prudente"
                },
                estimateDecisionContext: {
                    executionGuidance: {
                        summaryLine: "Modele sous-sol avec sequence humidite, divisions et remise en service.",
                        highlightLine: "Sequence chantier: Humidite et enveloppe: Verification infiltration, Drainage, Fissures.",
                        dossierPending: "Confirmer humidite, infiltration, hauteur libre, radon et etat des ouvertures avant de figer divisions, plafonds et finis. Verifier hauteur libre, fenetres de secours, detecteurs, separation coupe-feu et chauffage avant de figer les divisions.",
                        phaseLines: [
                            "Humidite et enveloppe: Verification infiltration, Drainage, Fissures"
                        ]
                    }
                }
            },
            submissionMeasurementReadiness: {
                hasRequiredMeasurements: true,
                hasDetailedMeasurements: true
            },
            isMaterialBoardLocked: true,
            language: "fr"
        });

        expect(dossier.pendingItems.join(" ")).toContain("Confirmer humidite, infiltration, hauteur libre, radon");
        expect(dossier.pendingItems.join(" ")).toContain("Verifier hauteur libre, fenetres de secours, detecteurs");
        expect(dossier.highlights.join(" ")).toContain("Sequence chantier: Humidite et enveloppe");
    });

    it("surfaces execution profile lines in dossier highlights and occupancy pending items", () => {
        const dossier = buildStudioRoomDossier({
            roomKind: "kitchen",
            materialBoard: [],
            comparableProducts: [],
            trackedMaterialProducts: [],
            estimate: {
                estimateConfidence: {
                    score: 67,
                    label: "Confiance prudente"
                },
                estimateDecisionContext: {
                    executionGuidance: {
                        summaryLine: "Modele d'estimation cuisine avec sequence complete de chantier.",
                        highlightLine: "Impact chantier eleve: La cuisine devient rapidement hors service.",
                        dossierPending: "Prevoir une cuisine temporaire et valider les fenetres sans eau, cuisson ou hotte pendant rough-ins, gypse et pose comptoir.",
                        profileLines: [
                            "Impact chantier eleve: La cuisine devient rapidement hors service.",
                            "Pro requis: relocation eau, drain, circuits dedies et hotte",
                            "DIY possible: peinture finale hors zones techniques"
                        ],
                        phaseLines: [
                            "Plomberie, electricite et ventilation: Rough-in evier, lave-vaisselle et frigo"
                        ]
                    }
                }
            },
            submissionMeasurementReadiness: {
                hasRequiredMeasurements: true,
                hasDetailedMeasurements: true
            },
            isMaterialBoardLocked: true,
            language: "fr"
        });

        expect(dossier.pendingItems.join(" ")).toContain("Prevoir une cuisine temporaire");
        expect(dossier.highlights.join(" ")).toContain("Impact chantier eleve");
        expect(dossier.highlights.join(" ")).toContain("Pro requis: relocation eau, drain, circuits dedies et hotte");
    });

    it("surfaces illustrative quote anchors in dossier highlights", () => {
        const dossier = buildStudioRoomDossier({
            roomKind: "kitchen",
            materialBoard: [],
            comparableProducts: [],
            trackedMaterialProducts: [],
            estimate: {
                estimateConfidence: {
                    score: 64,
                    label: "Confiance prudente"
                },
                estimateDecisionContext: {
                    quoteExamples: [
                        {
                            summary: "Cuisine 12 x 14 avec armoires neuves en melamine et ilot simple."
                        },
                        {
                            summary: "Cuisine polyester et quartz avec ilot."
                        }
                    ]
                }
            },
            submissionMeasurementReadiness: {
                hasRequiredMeasurements: true,
                hasDetailedMeasurements: true
            },
            isMaterialBoardLocked: true,
            language: "fr"
        });

        expect(dossier.highlights.join(" ")).toContain("repères de soumission illustratifs");
    });

    it("builds a draft submission skeleton from illustrative quote examples", () => {
        const dossier = buildStudioRoomDossier({
            roomKind: "kitchen",
            materialBoard: [],
            comparableProducts: [],
            trackedMaterialProducts: [],
            estimate: {
                estimateConfidence: {
                    score: 64,
                    label: "Confiance prudente"
                },
                estimateDecisionContext: {
                    quoteExamples: [
                        {
                            summary: "Cuisine 12 x 14 avec armoires neuves en melamine et ilot simple.",
                            lineItems: [
                                { label: "Armoires melamine (ligne droite + ilot simple)", category: "cabinetry", amount: 9500 },
                                { label: "Comptoir stratifie", category: "countertops", amount: 2200 },
                                { label: "Electricite (encastres, hotte, circuits comptoir)", category: "electrical", amount: 2400 }
                            ]
                        },
                        {
                            summary: "Cuisine polyester et quartz avec ilot.",
                            lineItems: [
                                { label: "Armoires polyester (en L + ilot)", category: "cabinetry", amount: 13500 },
                                { label: "Comptoir quartz", category: "countertops", amount: 5800 },
                                { label: "Plomberie (evier, lave-vaisselle, frigo)", category: "plumbing", amount: 1700 }
                            ]
                        }
                    ]
                }
            },
            submissionMeasurementReadiness: {
                hasRequiredMeasurements: true,
                hasDetailedMeasurements: true
            },
            isMaterialBoardLocked: true,
            language: "fr"
        });

        expect(dossier.highlights.join(" ")).toContain("brouillon de soumission client");
        expect(dossier.draftSubmissionSkeleton).toEqual({
            title: "Squelette de soumission",
            items: [
                "Armoires melamine (ligne droite + ilot simple) • repère illustratif 9500–13500 CAD",
                "Comptoir stratifie • repère illustratif 2200–5800 CAD",
                "Electricite (encastres, hotte, circuits comptoir) • repère illustratif 2400 CAD",
                "Plomberie (evier, lave-vaisselle, frigo) • repère illustratif 1700 CAD"
            ],
            highlightLine: "4 postes illustratifs peuvent amorcer un brouillon de soumission client."
        });
    });

    it("keeps a stable dossier timestamp when inputs are unchanged", () => {
        const input = {
            roomKind: "kitchen",
            materialBoard: [
                { categoryName: "Armoires", value: "Chene clair" }
            ],
            comparableProducts: [],
            trackedMaterialProducts: [
                {
                    categoryName: "Armoires",
                    url: "https://example.com/armoire-suivie",
                    sourceUrl: "https://example.com/armoire-suivie",
                    status: "analyzed",
                    productTitle: "Armoire suivie",
                    lastAnalyzedAt: "2025-01-10T12:30:00.000Z"
                }
            ],
            estimate: {
                updatedAt: "2025-01-12T08:15:00.000Z",
                estimateConfidence: {
                    score: 74,
                    label: "Confiance solide"
                }
            },
            submissionMeasurementReadiness: {
                hasRequiredMeasurements: true,
                hasDetailedMeasurements: true
            },
            isMaterialBoardLocked: true,
            language: "fr"
        };

        const firstDossier = buildStudioRoomDossier(input);
        const secondDossier = buildStudioRoomDossier(input);

        expect(firstDossier.updatedAt).toBe("2025-01-12T08:15:00.000Z");
        expect(secondDossier.updatedAt).toBe(firstDossier.updatedAt);
    });

    it("keeps the same dossier shape after normalization", () => {
        const dossier = buildStudioRoomDossier({
            roomKind: "kitchen",
            materialBoard: [
                { categoryName: "Armoires", value: "Chene clair" }
            ],
            comparableProducts: [
                {
                    linkedMaterialCategory: "Armoires",
                    title: "Armoires shaker comparables",
                    estimateMaterialLineLabel: "Armoires",
                    observedPriceRange: { low: 2400, high: 3400 },
                    suggestedMaterialPriceRange: { low: 2300, high: 3600 },
                    sampleEntries: [
                        {
                            title: "Façade shaker sable",
                            supplierName: "Canac",
                            href: "https://example.com/armoire-1",
                            price: 2899,
                            note: "Façade complète"
                        }
                    ],
                    links: [
                        {
                            supplierId: "reno",
                            supplierName: "Reno Depot",
                            reasonLabel: "Recherche marchande",
                            href: "https://example.com/armoire-2"
                        }
                    ]
                }
            ],
            trackedMaterialProducts: [],
            estimate: {
                updatedAt: "2025-01-12T08:15:00.000Z",
                estimateConfidence: {
                    score: 74,
                    label: "Confiance solide"
                }
            },
            submissionMeasurementReadiness: {
                hasRequiredMeasurements: true,
                hasDetailedMeasurements: true
            },
            isMaterialBoardLocked: true,
            language: "fr"
        });

        expect(normalizeStudioRoomDossier(dossier)).toEqual(dossier);
    });

    it("keeps dossiers without estimate confidence in reinforcement territory", () => {
        const dossier = buildStudioRoomDossier({
            roomKind: "kitchen",
            materialBoard: [
                { categoryName: "Armoires", value: "Chene clair" }
            ],
            comparableProducts: [],
            trackedMaterialProducts: [],
            estimate: null,
            submissionMeasurementReadiness: {
                hasRequiredMeasurements: false,
                hasDetailedMeasurements: false
            },
            isMaterialBoardLocked: false,
            language: "fr"
        });

        expect(dossier).not.toBeNull();
        expect(dossier.summary.score).toBeLessThan(52);
        expect(dossier.summary.label).toBe("Prix à resserrer");
    });

    it("keeps price coherence separate from dossier proof penalties", () => {
        const dossier = buildStudioRoomDossier({
            roomKind: "kitchen",
            materialBoard: [
                { categoryName: "Armoires", value: "Chene clair", confidence: "low" }
            ],
            comparableProducts: [],
            trackedMaterialProducts: [],
            estimate: {
                estimateConfidence: {
                    score: 72,
                    label: "Confiance solide"
                },
                estimateDecisionContext: {
                    pricingFreshness: {
                        overallStatus: "expired",
                        dossierPending: "Revalider les repères prix avant verrouillage final."
                    },
                    municipalPermitContext: {
                        profiles: [
                            {
                                dossierPending: "Valider le permis municipal avant la soumission finale."
                            }
                        ]
                    }
                }
            },
            submissionMeasurementReadiness: {
                hasRequiredMeasurements: false,
                hasDetailedMeasurements: false
            },
            isMaterialBoardLocked: false,
            language: "fr"
        });

        expect(dossier.summary.score).toBeGreaterThan(dossier.summary.dossierScore);
        expect(buildStudioDossierConfidenceCards(dossier, "fr")).toEqual(expect.arrayContaining([
            expect.objectContaining({
                kind: "score",
                label: "Cohérence prix"
            }),
            expect.objectContaining({
                kind: "dossier-strength",
                label: "Solidité dossier"
            })
        ]));
    });

    it("flags missing estimate evidence when the finish scope is otherwise covered", () => {
        const dossier = buildStudioRoomDossier({
            roomKind: "kitchen",
            materialBoard: [
                { categoryName: "Armoires", value: "Chene clair" }
            ],
            comparableProducts: [
                {
                    linkedMaterialCategory: "Armoires",
                    title: "Armoires shaker comparables",
                    estimateMaterialLineLabel: "Armoires",
                    observedPriceRange: { low: 2400, high: 3400 },
                    suggestedMaterialPriceRange: { low: 2300, high: 3600 },
                    sampleEntries: [
                        {
                            title: "Facade shaker sable",
                            supplierName: "Canac",
                            href: "https://example.com/armoire-1",
                            price: 2899,
                            note: "Facade complete"
                        }
                    ],
                    links: []
                }
            ],
            trackedMaterialProducts: [
                {
                    categoryName: "Armoires",
                    url: "https://example.com/armoire-suivie",
                    sourceUrl: "https://example.com/armoire-suivie",
                    status: "analyzed",
                    productTitle: "Armoire suivie"
                }
            ],
            estimate: {
                estimateConfidence: {
                    score: 74,
                    label: "Confiance solide"
                }
            },
            submissionMeasurementReadiness: {
                hasRequiredMeasurements: true,
                hasDetailedMeasurements: true
            },
            isMaterialBoardLocked: true,
            language: "fr"
        });

        expect(dossier.pendingItems.join(" ")).toContain("preuves d'estimation");
        expect(dossier.summary.detail).toContain("preuves d'estimation");
    });

    it("credits source media and planner snapshot signals in dossier confidence", () => {
        const baseInput = {
            roomKind: "kitchen",
            materialBoard: [
                { categoryName: "Armoires", value: "Chene clair" }
            ],
            comparableProducts: [],
            trackedMaterialProducts: [],
            estimate: {
                estimateConfidence: {
                    score: 62,
                    label: "Confiance solide"
                }
            },
            submissionMeasurementReadiness: {
                hasRequiredMeasurements: true,
                hasDetailedMeasurements: false
            },
            isMaterialBoardLocked: true,
            language: "fr"
        };

        const dossierWithoutSignals = buildStudioRoomDossier(baseInput);
        const dossierWithSignals = buildStudioRoomDossier({
            ...baseInput,
            sourceMedia: {
                dataUrl: "data:image/png;base64,abc123",
                name: "photo-source",
                estimatePhotoQualityAssessment: {
                    recommendedAction: "accept"
                }
            },
            sourceMediaEntries: [
                {
                    dataUrl: "data:image/png;base64,abc123",
                    estimatePhotoQualityAssessment: { recommendedAction: "accept" }
                },
                {
                    dataUrl: "data:image/png;base64,abc456",
                    estimatePhotoQualityAssessment: { recommendedAction: "accept" }
                },
                {
                    dataUrl: "data:image/png;base64,abc789",
                    estimatePhotoQualityAssessment: { recommendedAction: "accept" }
                }
            ],
            plannerSnapshot: {
                walls: [{ id: 1 }, { id: 2 }, { id: 3 }, { id: 4 }],
                doors: [{ id: 10 }],
                windows: [{ id: 20 }]
            }
        });

        expect(dossierWithSignals.summary.score).toBeGreaterThan(dossierWithoutSignals.summary.score);
        expect(dossierWithSignals.coverage.hasSourceMedia).toBe(true);
        expect(dossierWithSignals.coverage.hasPlannerSnapshot).toBe(true);
        expect(dossierWithSignals.highlights.join(" ")).toContain("média source");
        expect(dossierWithSignals.highlights.join(" ")).toContain("snapshot planner");
    });

    it("builds shared reinforcement items for studio and pdf confidence views", () => {
        const dossier = buildStudioRoomDossier({
            roomKind: "kitchen",
            materialBoard: [
                { categoryName: "Armoires", value: "Chene clair" }
            ],
            comparableProducts: [],
            trackedMaterialProducts: [],
            estimate: {
                estimateConfidence: {
                    score: 62,
                    label: "Confiance solide"
                }
            },
            sourceMedia: {
                dataUrl: "data:image/png;base64,abc123",
                name: "photo-source"
            },
            plannerSnapshot: {
                walls: [{ id: 1 }, { id: 2 }, { id: 3 }, { id: 4 }],
                windows: [{ id: 20 }]
            },
            submissionMeasurementReadiness: {
                hasRequiredMeasurements: true,
                hasDetailedMeasurements: false
            },
            isMaterialBoardLocked: true,
            language: "fr"
        });

        expect(buildStudioDossierReinforcementItems(dossier, "fr")).toEqual([
            "Le média source de la pièce est joint pour l'ancrage visuel.",
            "Le snapshot planner capte l'enveloppe actuelle et les ouvertures.",
            "Planche matériaux verrouillée depuis le flux d'estimation actif."
        ]);
    });

    it("builds shared confidence cards with the measurement baseline", () => {
        const dossier = buildStudioRoomDossier({
            roomKind: "kitchen",
            materialBoard: [
                { categoryName: "Armoires", value: "Chene clair" }
            ],
            comparableProducts: [],
            trackedMaterialProducts: [],
            estimate: {
                estimateConfidence: {
                    score: 62,
                    label: "Confiance solide"
                }
            },
            submissionMeasurementReadiness: {
                hasRequiredMeasurements: true,
                hasDetailedMeasurements: true
            },
            isMaterialBoardLocked: true,
            language: "fr"
        });

        expect(buildStudioDossierConfidenceCards(dossier, "fr")).toEqual([
            {
                kind: "score",
                label: "Cohérence prix",
                value: `${dossier.summary.score}/100`,
                detail: dossier.summary.label
            },
            {
                kind: "dossier-strength",
                label: "Solidité dossier",
                value: `${dossier.summary.dossierScore}/100`,
                detail: dossier.summary.dossierLabel
            },
            {
                kind: "measurement-baseline",
                label: "Base de mesure",
                value: "Enveloppe détaillée",
                detail: "Les dimensions détaillées de la pièce sont intégrées au chiffrage."
            },
            {
                kind: "merchant-proof",
                label: "Preuve marchande",
                value: dossier.summary.merchantProofLabel,
                detail: "Catégories de planche déjà soutenues par une validation marchande."
            },
            {
                kind: "estimate-evidence",
                label: "Preuve estimé",
                value: dossier.summary.estimateEvidenceLabel,
                detail: dossier.summary.detail
            }
        ]);
    });

    it("surfaces plumbing layout in dossier highlights and confidence cards", () => {
        const dossier = buildStudioRoomDossier({
            roomKind: "kitchen",
            materialBoard: [],
            comparableProducts: [],
            trackedMaterialProducts: [],
            estimate: {
                estimateConfidence: {
                    score: 64,
                    label: "Confiance solide"
                },
                submissionAnalysis: {
                    plumbingRelocation: {
                        status: "maintained",
                        label: "Plomberie en place",
                        summary: "Les points d'eau visibles restent sur le meme mur.",
                        highlightLine: "Plomberie en place: Les points d'eau visibles restent sur le meme mur."
                    }
                }
            },
            submissionMeasurementReadiness: {
                hasRequiredMeasurements: true,
                hasDetailedMeasurements: true
            },
            language: "fr"
        });

        expect(dossier.highlights.join(" ")).toContain("Plomberie en place");
        expect(buildStudioDossierConfidenceCards(dossier, "fr")).toEqual(expect.arrayContaining([
            expect.objectContaining({
                kind: "plumbing-layout",
                label: "Implantation plomberie",
                value: "Plomberie en place",
                detail: "Les points d'eau visibles restent sur le meme mur."
            })
        ]));
    });

    it("normalizes stored dossier state by room", () => {
        const normalized = normalizeStudioDossiersByRoom({
            kitchen: {
                roomKind: "kitchen",
                summary: {
                    score: 82,
                    label: "Confiance forte"
                },
                primaryProducts: [
                    {
                        categoryName: "Armoires",
                        href: "https://example.com/a",
                        title: "Armoire A"
                    }
                ]
            }
        });

        expect(normalized.kitchen?.summary?.score).toBe(82);
        expect(normalized.kitchen?.primaryProducts).toHaveLength(1);
        expect(normalized.bathroom).toBeNull();
    });
});