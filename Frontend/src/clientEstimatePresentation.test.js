import { describe, expect, it } from "vitest";

import { buildClientEstimatePresentation } from "./clientEstimatePresentation.js";

describe("buildClientEstimatePresentation", () => {
    it("builds a full shared presentation without line pricing", () => {
        const presentation = buildClientEstimatePresentation({
            scopeSections: [
                {
                    title: "Préparation",
                    items: ["Protection des lieux", "Dépose contrôlée"]
                }
            ],
            materialItems: [
                { label: "Armoires", note: "Mélamine cachemire" }
            ],
            hiddenWorkNotes: ["Validation du support requise"]
        });

        expect(presentation.sections).toEqual([
            {
                kind: "work",
                title: "Préparation",
                items: ["Protection des lieux", "Dépose contrôlée"]
            },
            {
                kind: "material",
                title: "Matériaux et finitions",
                items: ["Armoires - Mélamine cachemire"]
            },
            {
                kind: "watch",
                title: "Points à confirmer et exclusions",
                items: ["Validation du support requise"]
            }
        ]);
    });

    it("builds a targeted modification presentation from task steps", () => {
        const presentation = buildClientEstimatePresentation({
            taskBreakdown: [
                {
                    label: "Pose des armoires",
                    tradeLabel: "Ébénisterie",
                    stageLabel: "Reconstruction",
                    hiddenWork: true,
                    note: "Ajustements au mur existant"
                }
            ],
            materialItems: [
                { label: "Armoires", note: "Façades shaker" }
            ]
        }, {
            mode: "modification"
        });

        expect(presentation.sections[0]).toEqual({
            kind: "work",
            title: "Travaux prévus",
            items: ["Pose des armoires - Ébénisterie • Reconstruction • validation chantier • Ajustements au mur existant"]
        });
        expect(presentation.sections[1]).toEqual({
            kind: "execution-narrative",
            title: "Descriptif des travaux par étapes",
            items: [
                "Portée lue entre image 1 et image 2: rénovation ciblée.",
                "1. RECONSTRUCTION",
                "1.1 Fermeture des murs et ouvertures",
                "• Pose des armoires. Ajustements au mur existant."
            ]
        });
        expect(presentation.sections[2]).toEqual({
            kind: "material",
            title: "Matériaux et finitions",
            items: ["Armoires - Façades shaker"]
        });
    });

    it("surfaces execution guidance from the room blueprint in a dedicated chantier sequence section", () => {
        const presentation = buildClientEstimatePresentation({
            estimateDecisionContext: {
                executionGuidance: {
                    planningChecklist: [
                        "Inspecter humidite, structure et ventilation avant d'ouvrir.",
                        "Commander les materiaux longs delais avant demolition."
                    ],
                    phaseLines: [
                        "Plomberie et drains: Remplacement valves et drains, Ajustement arrivees d'eau, Verification pentes et acces",
                        "Membrane et impermeabilisation: Membrane liquide ou feuille, Niche et banc etanches, Drain lineaire ou standard"
                    ],
                    scenarioLines: [
                        "Scenario condo: Verifier les restrictions de bruit, horaires et acces communs avant la demolition."
                    ],
                    closeoutChecklist: [
                        "Tester plomberie, electricite et ventilation avant la livraison."
                    ]
                }
            }
        });

        expect(presentation.sections).toEqual([
            {
                kind: "execution",
                title: "Séquence chantier",
                items: [
                    "Avant ouverture: Inspecter humidite, structure et ventilation avant d'ouvrir.",
                    "Avant ouverture: Commander les materiaux longs delais avant demolition.",
                    "Plomberie et drains: Remplacement valves et drains, Ajustement arrivees d'eau, Verification pentes et acces",
                    "Membrane et impermeabilisation: Membrane liquide ou feuille, Niche et banc etanches, Drain lineaire ou standard",
                    "Scénario à surveiller: Scenario condo: Verifier les restrictions de bruit, horaires et acces communs avant la demolition.",
                    "Livraison: Tester plomberie, electricite et ventilation avant la livraison."
                ]
            }
        ]);
    });

    it("orders a conversion-style chantier narrative by demolition, systems, reconstruction, installation, and handoff", () => {
        const presentation = buildClientEstimatePresentation({
            taskBreakdown: [
                {
                    element: "Douche",
                    label: "Retrait complet de la douche",
                    tradeLabel: "Préparation",
                    stageLabel: "Préparation",
                    note: "Retrait complet de la base, des murs et de la robinetterie de douche.",
                    hiddenWork: false
                },
                {
                    element: "Toilettes",
                    label: "Retrait de la toilette",
                    tradeLabel: "Préparation",
                    stageLabel: "Préparation",
                    note: "Dépose de la toilette existante et préparation du poste pour la reconversion.",
                    hiddenWork: false
                },
                {
                    element: "Évier",
                    label: "Nouvelle configuration des arrivées d'eau et du drain",
                    tradeLabel: "Plomberie",
                    stageLabel: "Raccordements",
                    note: "Déplacement des arrivées d'eau, conversion du drain et installation d'un nouveau P-trap accessible.",
                    hiddenWork: true
                },
                {
                    element: "Réfrigérateur",
                    label: "Installation d'un circuit dédié pour le réfrigérateur",
                    tradeLabel: "Électricité",
                    stageLabel: "Raccordements",
                    note: "Circuit 120V dédié relié au panneau avec vérification de la capacité et mise en conformité.",
                    hiddenWork: true
                },
                {
                    element: "Ventilation",
                    label: "Vérification du ventilateur et du conduit existants",
                    tradeLabel: "Ventilation",
                    stageLabel: "Coordination",
                    note: "Réutilisation du ventilateur existant avec validation du débit et ajustements mineurs au besoin.",
                    hiddenWork: false
                },
                {
                    element: "Plafond",
                    label: "Reconstruction du plafond et fermeture des ouvertures",
                    tradeLabel: "Construction",
                    stageLabel: "Reconstruction",
                    note: "Pose de nouveau gypse, tirage de joints complet et préparation avant apprêt.",
                    hiddenWork: false
                },
                {
                    element: "Armoires",
                    label: "Installation des caissons et armoires de cuisinette",
                    tradeLabel: "Ébénisterie",
                    stageLabel: "Installation",
                    note: "Installation des caissons bas 24 pouces et des armoires hautes 12 pouces avec alignement et nivellement.",
                    hiddenWork: false
                },
                {
                    element: "Comptoirs",
                    label: "Pose du comptoir et découpe pour l'évier",
                    tradeLabel: "Surfaces",
                    stageLabel: "Installation",
                    note: "Installation du comptoir sur 5 pieds linéaires, découpe pour l'évier et scellement final.",
                    hiddenWork: false
                }
            ],
            submissionAnalysis: {
                analysisMode: "before-after",
                submissionKind: "room-conversion",
                roomKind: "bathroom",
                beforeRoomType: "bathroom",
                afterRoomType: "kitchenette",
                targetElements: ["Douche", "Toilettes", "Évier", "Réfrigérateur", "Armoires", "Comptoirs"]
            },
            estimateDecisionContext: {
                transitionContext: {
                    kind: "conversion",
                    beforeRoomType: "bathroom",
                    afterRoomType: "kitchenette"
                },
                executionGuidance: {
                    closeoutChecklist: [
                        "Nettoyage complet du chantier, vérification finale de l'eau, de l'électricité et de la ventilation."
                    ]
                }
            }
        }, {
            mode: "modification"
        });

        const narrativeSection = presentation.sections.find((section) => section.kind === "execution-narrative");
        const demolitionIndex = narrativeSection.items.findIndex((item) => item.includes("DÉMOLITION ET PRÉPARATION"));
        const plumbingIndex = narrativeSection.items.findIndex((item) => item.includes("PLOMBERIE"));
        const electricalIndex = narrativeSection.items.findIndex((item) => item.includes("ÉLECTRICITÉ"));
        const ventilationIndex = narrativeSection.items.findIndex((item) => item.includes("VENTILATION"));
        const reconstructionIndex = narrativeSection.items.findIndex((item) => item.includes("RECONSTRUCTION"));
        const installationIndex = narrativeSection.items.findIndex((item) => item.includes("INSTALLATION DE LA CUISINETTE"));
        const deliveryIndex = narrativeSection.items.findIndex((item) => item.includes("ESSAIS ET LIVRAISON"));

        expect(demolitionIndex).toBeGreaterThan(0);
        expect(plumbingIndex).toBeGreaterThan(demolitionIndex);
        expect(electricalIndex).toBeGreaterThan(plumbingIndex);
        expect(ventilationIndex).toBeGreaterThan(electricalIndex);
        expect(reconstructionIndex).toBeGreaterThan(ventilationIndex);
        expect(installationIndex).toBeGreaterThan(reconstructionIndex);
        expect(deliveryIndex).toBeGreaterThan(installationIndex);
        expect(narrativeSection.items).toContain("1.1 Démolition sélective");
        expect(narrativeSection.items).toContain("• Douche: Retrait complet de la douche. Retrait complet de la base, des murs et de la robinetterie de douche.");
        expect(narrativeSection.items).toContain("2.1 Nouvelle configuration et raccordements");
        expect(narrativeSection.items).toContain("• Évier: Nouvelle configuration des arrivées d'eau et du drain. Déplacement des arrivées d'eau, conversion du drain et installation d'un nouveau P-trap accessible.");
        expect(narrativeSection.items).toContain("3.1 Circuits dédiés et alimentation");
        expect(narrativeSection.items).toContain("• Réfrigérateur: Installation d'un circuit dédié pour le réfrigérateur. Circuit 120V dédié relié au panneau avec vérification de la capacité et mise en conformité.");
        expect(narrativeSection.items).toContain("4.1 Ventilation et vérifications");
        expect(narrativeSection.items).toContain("5.1 Reconstruction du plafond");
        expect(narrativeSection.items).toContain("6.1 Armoires, caissons et meubles");
        expect(narrativeSection.items).toContain("• Armoires: Installation des caissons et armoires de cuisinette. Installation des caissons bas 24 pouces et des armoires hautes 12 pouces avec alignement et nivellement.");
        expect(narrativeSection.items).toContain("7.1 Essais, corrections et remise");
        expect(narrativeSection.items).toContain("• Nettoyage complet du chantier, vérification finale de l'eau, de l'électricité et de la ventilation.");
    });

    it("keeps cabinet finish work after plumbing, wall rebuild, and floor installation", () => {
        const presentation = buildClientEstimatePresentation({
            taskBreakdown: [
                {
                    element: "Armoires",
                    label: "Retouches de finition autour des armoires",
                    tradeLabel: "Finition",
                    stageLabel: "Finition",
                    note: "Joints, fillers et retouches finales une fois le plancher et les raccordements terminés.",
                    hiddenWork: false
                },
                {
                    element: "Plancher",
                    label: "Pose ciblée du plancher",
                    tradeLabel: "Plancher",
                    stageLabel: "Installation",
                    note: "Pose, coupes et transitions de plancher sur la zone convertie.",
                    hiddenWork: false
                },
                {
                    element: "Mur",
                    label: "Fermeture des murs et préparation au gypse",
                    tradeLabel: "Construction",
                    stageLabel: "Reconstruction",
                    note: "Fermeture des ouvertures, pose de gypse et préparation avant apprêt.",
                    hiddenWork: false
                },
                {
                    element: "Évier",
                    label: "Nouvelle configuration des arrivées d'eau et du drain",
                    tradeLabel: "Plomberie",
                    stageLabel: "Raccordements",
                    note: "Déplacement des arrivées d'eau, conversion du drain et installation d'un nouveau P-trap accessible.",
                    hiddenWork: true
                }
            ],
            submissionAnalysis: {
                analysisMode: "before-after",
                submissionKind: "room-conversion",
                roomKind: "bathroom",
                beforeRoomType: "bathroom",
                afterRoomType: "kitchenette",
                targetElements: ["Armoires", "Plancher", "Mur", "Évier"]
            },
            estimateDecisionContext: {
                transitionContext: {
                    kind: "conversion",
                    beforeRoomType: "bathroom",
                    afterRoomType: "kitchenette"
                }
            }
        }, {
            mode: "modification"
        });

        const narrativeSection = presentation.sections.find((section) => section.kind === "execution-narrative");
        const plumbingIndex = narrativeSection.items.findIndex((item) => item.includes("PLOMBERIE"));
        const reconstructionIndex = narrativeSection.items.findIndex((item) => item.includes("RECONSTRUCTION"));
        const installationIndex = narrativeSection.items.findIndex((item) => item.includes("INSTALLATION DE LA CUISINETTE"));
        const finishIndex = narrativeSection.items.findIndex((item) => item.includes("FINITIONS"));

        expect(plumbingIndex).toBeGreaterThan(0);
        expect(reconstructionIndex).toBeGreaterThan(plumbingIndex);
        expect(installationIndex).toBeGreaterThan(reconstructionIndex);
        expect(finishIndex).toBeGreaterThan(installationIndex);
        expect(narrativeSection.items).toContain("1.1 Nouvelle configuration et raccordements");
        expect(narrativeSection.items).toContain("• Évier: Nouvelle configuration des arrivées d'eau et du drain. Déplacement des arrivées d'eau, conversion du drain et installation d'un nouveau P-trap accessible.");
        expect(narrativeSection.items).toContain("2.1 Fermeture des murs et ouvertures");
        expect(narrativeSection.items).toContain("• Mur: Fermeture des murs et préparation au gypse. Fermeture des ouvertures, pose de gypse et préparation avant apprêt.");
        expect(narrativeSection.items).toContain("3.1 Surfaces, carrelage et habillages");
        expect(narrativeSection.items).toContain("• Plancher: Pose ciblée du plancher. Pose, coupes et transitions de plancher sur la zone convertie.");
        expect(narrativeSection.items).toContain("4.1 Joints, scellement et raccords");
        expect(narrativeSection.items).toContain("• Armoires: Retouches de finition autour des armoires. Joints, fillers et retouches finales une fois le plancher et les raccordements terminés.");
    });

    it("surfaces kitchen execution guidance with service and legacy-home watchouts", () => {
        const presentation = buildClientEstimatePresentation({
            estimateDecisionContext: {
                executionGuidance: {
                    planningChecklist: [
                        "Confirmer les mesures, le triangle de travail et les murs porteurs avant de figer le plan d'amenagement.",
                        "Valider le plan plomberie, electricite, hotte et gaz ou induction avant de commander armoires et comptoirs."
                    ],
                    phaseLines: [
                        "Plomberie, electricite et ventilation: Rough-in evier, lave-vaisselle et frigo, Circuits dedies et prises comptoir, Hotte et conduit exterieur ou recirculation",
                        "Armoires, comptoirs et dosseret: Nivellement et pose armoires, Gabarit et installation comptoir, Pose evier et robinetterie"
                    ],
                    scenarioLines: [
                        "Scenario maison ancienne: Controler les vieux circuits, la capacite du panneau et les murs en platre avant de figer les appareils.",
                        "Scenario cuisson gaz ou hotte forte capacite: Verifier la ligne gaz, la valve accessible, le 120V d'allumage et la sortie de hotte avant fermeture."
                    ],
                    closeoutChecklist: [
                        "Tester plomberie, electricite, gaz et ventilation avant livraison client."
                    ]
                }
            }
        });

        expect(presentation.sections).toEqual([
            {
                kind: "execution",
                title: "Séquence chantier",
                items: [
                    "Avant ouverture: Confirmer les mesures, le triangle de travail et les murs porteurs avant de figer le plan d'amenagement.",
                    "Avant ouverture: Valider le plan plomberie, electricite, hotte et gaz ou induction avant de commander armoires et comptoirs.",
                    "Plomberie, electricite et ventilation: Rough-in evier, lave-vaisselle et frigo, Circuits dedies et prises comptoir, Hotte et conduit exterieur ou recirculation",
                    "Armoires, comptoirs et dosseret: Nivellement et pose armoires, Gabarit et installation comptoir, Pose evier et robinetterie",
                    "Scénario à surveiller: Scenario maison ancienne: Controler les vieux circuits, la capacite du panneau et les murs en platre avant de figer les appareils.",
                    "Scénario à surveiller: Scenario cuisson gaz ou hotte forte capacite: Verifier la ligne gaz, la valve accessible, le 120V d'allumage et la sortie de hotte avant fermeture.",
                    "Livraison: Tester plomberie, electricite, gaz et ventilation avant livraison client."
                ]
            }
        ]);
    });

    it("surfaces laundry execution guidance with service and condo watchouts", () => {
        const presentation = buildClientEstimatePresentation({
            estimateDecisionContext: {
                executionGuidance: {
                    planningChecklist: [
                        "Confirmer l'emplacement laveuse-secheuse, le degagement des portes et le format superpose ou cote a cote avant de figer le plan.",
                        "Valider drain, valves, bac de retention, conduit de secheuse et circuits dedies avant demolition locale."
                    ],
                    phaseLines: [
                        "Services et preparation: Verification eau et drain, Ventilation secheuse, Circuits dedies, Protection locale",
                        "Rangements et surfaces: Armoires, Comptoir, Evier utilitaire, Dosseret"
                    ],
                    scenarioLines: [
                        "Scenario condo: Verifier les restrictions de bruit, vibrations, horaires et acces communs avant la depose des appareils."
                    ],
                    closeoutChecklist: [
                        "Tester alimentation eau, evacuation, siphon et absence de fuite sur un cycle court avant livraison."
                    ]
                }
            }
        });

        expect(presentation.sections).toEqual([
            {
                kind: "execution",
                title: "Séquence chantier",
                items: [
                    "Avant ouverture: Confirmer l'emplacement laveuse-secheuse, le degagement des portes et le format superpose ou cote a cote avant de figer le plan.",
                    "Avant ouverture: Valider drain, valves, bac de retention, conduit de secheuse et circuits dedies avant demolition locale.",
                    "Services et preparation: Verification eau et drain, Ventilation secheuse, Circuits dedies, Protection locale",
                    "Rangements et surfaces: Armoires, Comptoir, Evier utilitaire, Dosseret",
                    "Scénario à surveiller: Scenario condo: Verifier les restrictions de bruit, vibrations, horaires et acces communs avant la depose des appareils.",
                    "Livraison: Tester alimentation eau, evacuation, siphon et absence de fuite sur un cycle court avant livraison."
                ]
            }
        ]);
    });

    it("surfaces dry-room execution guidance with envelope and older-home watchouts", () => {
        const presentation = buildClientEstimatePresentation({
            estimateDecisionContext: {
                executionGuidance: {
                    planningChecklist: [
                        "Confirmer les surfaces a reprendre, le niveau du plancher et l'etat des moulures, portes et cadrages avant de figer les finis.",
                        "Valider prises, luminaires, commandes et besoins de mobilier integre avant ouverture locale ou fermeture des murs."
                    ],
                    phaseLines: [
                        "Preparation locale: Retrait plancher, Ouverture locale, Correction gypse",
                        "Enveloppe et electricite: Isolation mur exterieur, Ajout prises, Luminaires"
                    ],
                    scenarioLines: [
                        "Scenario maison ancienne: Dans une piece seche ancienne, platre, vieux circuits, sous-plancher irregulier et anciens finis peuvent rapidement sortir du simple refresh."
                    ],
                    closeoutChecklist: [
                        "Verifier joints, peinture, retouches, aplomb des plinthes et fonctionnement des portes avant livraison."
                    ]
                }
            }
        });

        expect(presentation.sections).toEqual([
            {
                kind: "execution",
                title: "Séquence chantier",
                items: [
                    "Avant ouverture: Confirmer les surfaces a reprendre, le niveau du plancher et l'etat des moulures, portes et cadrages avant de figer les finis.",
                    "Avant ouverture: Valider prises, luminaires, commandes et besoins de mobilier integre avant ouverture locale ou fermeture des murs.",
                    "Preparation locale: Retrait plancher, Ouverture locale, Correction gypse",
                    "Enveloppe et electricite: Isolation mur exterieur, Ajout prises, Luminaires",
                    "Scénario à surveiller: Scenario maison ancienne: Dans une piece seche ancienne, platre, vieux circuits, sous-plancher irregulier et anciens finis peuvent rapidement sortir du simple refresh.",
                    "Livraison: Verifier joints, peinture, retouches, aplomb des plinthes et fonctionnement des portes avant livraison."
                ]
            }
        ]);
    });

    it("surfaces basement execution guidance with moisture and conversion watchouts", () => {
        const presentation = buildClientEstimatePresentation({
            estimateDecisionContext: {
                executionGuidance: {
                    planningChecklist: [
                        "Confirmer humidite, infiltration, hauteur libre, radon et etat des ouvertures avant de figer divisions, plafonds et finis.",
                        "Valider strategie d'isolation, sous-plancher, chauffage, ventilation et eclairage avant fermeture des murs et plafonds."
                    ],
                    phaseLines: [
                        "Humidite et enveloppe: Verification infiltration, Drainage, Fissures",
                        "Isolation et divisions: Isolation murs, Cloisons, Plafond"
                    ],
                    scenarioLines: [
                        "Scenario conversion habitable: Quand le sous-sol passe d'espace brut ou rangement a piece habitable, l'egress, la ventilation, le chauffage et la securite incendie deviennent structurants."
                    ],
                    closeoutChecklist: [
                        "Verifier humidite, confort, chauffage, ventilation et absence d'odeurs avant livraison de la zone amenagee."
                    ]
                }
            }
        });

        expect(presentation.sections).toEqual([
            {
                kind: "execution",
                title: "Séquence chantier",
                items: [
                    "Avant ouverture: Confirmer humidite, infiltration, hauteur libre, radon et etat des ouvertures avant de figer divisions, plafonds et finis.",
                    "Avant ouverture: Valider strategie d'isolation, sous-plancher, chauffage, ventilation et eclairage avant fermeture des murs et plafonds.",
                    "Humidite et enveloppe: Verification infiltration, Drainage, Fissures",
                    "Isolation et divisions: Isolation murs, Cloisons, Plafond",
                    "Scénario à surveiller: Scenario conversion habitable: Quand le sous-sol passe d'espace brut ou rangement a piece habitable, l'egress, la ventilation, le chauffage et la securite incendie deviennent structurants.",
                    "Livraison: Verifier humidite, confort, chauffage, ventilation et absence d'odeurs avant livraison de la zone amenagee."
                ]
            }
        ]);
    });

    it("surfaces execution profile lines for disruption, occupancy, and DIY guidance", () => {
        const presentation = buildClientEstimatePresentation({
            estimateDecisionContext: {
                executionGuidance: {
                    planningChecklist: [
                        "Confirmer les mesures avant ouverture."
                    ],
                    profileLines: [
                        "Impact chantier eleve: La cuisine devient rapidement hors service.",
                        "Occupation: Prevoir une cuisine temporaire pendant rough-ins et pose comptoir.",
                        "DIY possible: peinture finale hors zones techniques"
                    ],
                    phaseLines: [
                        "Plomberie, electricite et ventilation: Rough-in evier, lave-vaisselle et frigo"
                    ],
                    closeoutChecklist: [
                        "Tester plomberie, electricite, gaz et ventilation avant livraison client."
                    ]
                }
            }
        });

        expect(presentation.sections).toEqual([
            {
                kind: "execution",
                title: "Séquence chantier",
                items: [
                    "Avant ouverture: Confirmer les mesures avant ouverture.",
                    "Impact chantier eleve: La cuisine devient rapidement hors service.",
                    "Occupation: Prevoir une cuisine temporaire pendant rough-ins et pose comptoir.",
                    "DIY possible: peinture finale hors zones techniques",
                    "Plomberie, electricite et ventilation: Rough-in evier, lave-vaisselle et frigo",
                    "Livraison: Tester plomberie, electricite, gaz et ventilation avant livraison client."
                ]
            }
        ]);
    });

    it("separates confidence, evidence, assumptions, and watch items into dedicated sections", () => {
        const presentation = buildClientEstimatePresentation({
            materialItems: [
                { label: "Armoires", note: "Façades chêne blond" }
            ],
            technicalEvidenceLines: [
                { label: "Armoires", inputSource: "selection-material" },
                { label: "Robinetterie", inputSource: "selection-fixture" },
                { label: "Plancher", inputSource: "surface-derived" },
                { label: "Plomberie", inputSource: "service-scope" }
            ],
            estimateAssumptions: [
                "Les raccordements principaux demeurent dans leur zone actuelle."
            ],
            estimateConfidence: {
                label: "Confiance modérée",
                note: "Portée cohérente, avec quelques validations de chantier à prévoir."
            },
            estimateDecisionContext: {
                decisionConfidence: {
                    label: "Scénario lisible",
                    summary: "Le scénario budget est cohérent avec les éléments visibles."
                }
            },
            hiddenWorkNotes: ["Ouverture locale possible derrière les murs humides."],
            exclusionItems: ["Moisissure et reprise structurelle exclues."],
            submissionAnalysis: {
                validation: {
                    summary: "Lecture visuelle cohérente, avec quelques points à confirmer avant verrouillage final.",
                    issues: [
                        { message: "Position exacte des ouvertures à confirmer sur place." }
                    ],
                    costGuardrails: [
                        { message: "Mesures de plancher à revalider avant chiffrage final." }
                    ]
                }
            },
            metricSourceSummary: "Surface lue depuis le plan et les dimensions manuelles."
        });

        expect(presentation.sections.map((section) => section.kind)).toEqual([
            "material",
            "confidence",
            "evidence",
            "assumptions",
            "watch"
        ]);
        expect(presentation.sections[1]).toEqual({
            kind: "confidence",
            title: "Confiance et validations",
            items: [
                "Confiance de chiffrage: Confiance modérée - Portée cohérente, avec quelques validations de chantier à prévoir.",
                "Confiance du scénario: Scénario lisible - Le scénario budget est cohérent avec les éléments visibles.",
                "Validation visuelle: Lecture visuelle cohérente, avec quelques points à confirmer avant verrouillage final."
            ]
        });
        expect(presentation.sections[2]).toEqual({
            kind: "evidence",
            title: "Entrées connues et déduites",
            items: [
                "Ancrage métrique: Surface lue depuis le plan et les dimensions manuelles.",
                "Entrées connues: Armoires, Robinetterie",
                "Entrées déduites: Plancher, Plomberie"
            ]
        });
        expect(presentation.sections[3]).toEqual({
            kind: "assumptions",
            title: "Hypothèses de l'estimation",
            items: ["Les raccordements principaux demeurent dans leur zone actuelle."]
        });
        expect(presentation.sections[4]).toEqual({
            kind: "watch",
            title: "Points à confirmer et exclusions",
            items: [
                "Ouverture locale possible derrière les murs humides.",
                "Position exacte des ouvertures à confirmer sur place.",
                "Mesures de plancher à revalider avant chiffrage final.",
                "Moisissure et reprise structurelle exclues."
            ]
        });
    });

    it("surfaces dossier reinforcement anchors in the confidence section when available", () => {
        const presentation = buildClientEstimatePresentation({
            estimateConfidence: {
                label: "Confiance solide",
                note: "Portée stable."
            }
        }, {
            studioDossier: {
                summary: {
                    measurementLabel: "Enveloppe détaillée"
                },
                coverage: {
                    hasSourceMedia: true,
                    hasPlannerSnapshot: true
                },
                highlights: [
                    "Planche matériaux verrouillée depuis le flux d'estimation actif."
                ]
            }
        });
        expect(presentation.sections).toEqual([
            {
                kind: "confidence",
                title: "Confiance et validations",
                items: [
                    "Confiance de chiffrage: Confiance solide - Portée stable.",
                    "Base de mesure: Enveloppe détaillée",
                    "Ancrages dossier: Le média source de la pièce est joint pour l'ancrage visuel., Le snapshot planner capte l'enveloppe actuelle et les ouvertures., Planche matériaux verrouillée depuis le flux d'estimation actif."
                ]
            }
        ]);
    });

    it("surfaces pricing freshness in the confidence section when available", () => {
        const presentation = buildClientEstimatePresentation({
            estimateConfidence: {
                label: "Confiance prudente",
                note: "Certaines validations restent ouvertes."
            },
            estimateDecisionContext: {
                decisionConfidence: {
                    label: "Scénario lisible",
                    summary: "Le scénario budget reste cohérent avec les éléments visibles."
                },
                pricingFreshness: {
                    summaryLine: "certains repères prix sont expirés et doivent être revalidés avant de resserrer la fourchette"
                }
            }
        });

        expect(presentation.sections).toEqual([
            {
                kind: "confidence",
                title: "Confiance et validations",
                items: [
                    "Confiance de chiffrage: Confiance prudente - Certaines validations restent ouvertes.",
                    "Confiance du scénario: Scénario lisible - Le scénario budget reste cohérent avec les éléments visibles.",
                    "Fraîcheur des prix: certains repères prix sont expirés et doivent être revalidés avant de resserrer la fourchette"
                ]
            }
        ]);
    });

    it("surfaces plumbing layout status in the confidence section when available", () => {
        const presentation = buildClientEstimatePresentation({
            estimateConfidence: {
                label: "Confiance prudente",
                note: "La portée reste lisible."
            },
            submissionAnalysis: {
                plumbingRelocation: {
                    status: "maintained",
                    label: "Plomberie en place",
                    summary: "Les points d'eau visibles restent sur le meme mur."
                }
            }
        });

        expect(presentation.sections).toEqual([
            {
                kind: "confidence",
                title: "Confiance et validations",
                items: [
                    "Confiance de chiffrage: Confiance prudente - La portée reste lisible.",
                    "Implantation plomberie: Plomberie en place - Les points d'eau visibles restent sur le meme mur."
                ]
            }
        ]);
    });

    it("surfaces pricing references in a dedicated section and trust snapshot", () => {
        const presentation = buildClientEstimatePresentation({
            technicalEvidenceLines: [
                { label: "Armoires", inputSource: "selection-material" }
            ],
            metricSourceSummary: "Surface lue depuis le plan.",
            paymentTermsSummary: "30% a la signature.",
            quoteValiditySummary: "Validite indicative 14 jours.",
            estimateDecisionContext: {
                laborRateReference: {
                    bookLabel: "Grand Montreal 2025-2026 Default",
                    validThrough: "2026-03-31",
                    tradeRates: [
                        { id: "cabinet-install" },
                        { id: "electrical" }
                    ],
                    contextPremiums: [
                        { label: "Condo occupe" }
                    ]
                },
                materialPriceBaskets: [
                    {
                        familyId: "kitchen-cabinetry",
                        appliesToElements: ["Armoires", "Poignees"],
                        validThrough: "2025-12-31"
                    },
                    {
                        familyId: "kitchen-countertop",
                        appliesToElements: ["Comptoirs"],
                        validThrough: "2025-12-31"
                    }
                ],
                pricingFreshness: {
                    overallStatus: "expired",
                    summaryLine: "certains repères prix sont expirés et doivent être revalidés avant de resserrer la fourchette",
                    statusDetail: "1 repère(s) prix expiré(s) • 2 repère(s) prix à confirmer",
                    dossierPending: "Revalider les taux main-d'oeuvre et les paniers matériaux avant de verrouiller le prix final."
                }
            }
        });

        expect(presentation.sections.map((section) => section.kind)).toEqual([
            "confidence",
            "pricing-references",
            "evidence",
            "terms"
        ]);
        expect(presentation.sections[1]).toEqual({
            kind: "pricing-references",
            title: "Repères prix",
            items: [
                "Repères main-d'oeuvre: Grand Montreal 2025-2026 Default • 2 taux horaire(s) calibrés • 1 prime(s) de contexte • valide jusqu'au 2026-03-31",
                "Repères matériaux: 2 panier(s) datés • 2 famille(s) • Armoires, Poignees, Comptoirs • fenêtre jusqu'au 2025-12-31",
                "Fraîcheur des prix: certains repères prix sont expirés et doivent être revalidés avant de resserrer la fourchette"
            ]
        });
        expect(presentation.trustSummary.cards).toEqual(expect.arrayContaining([
            {
                kind: "pricing-references",
                label: "Repères prix",
                value: "À revalider",
                detail: "Barème Grand Montreal 2025-2026 Default • 2 taux horaire(s) calibrés • 1 prime(s) de contexte • 2 panier(s) matériaux datés • 1 repère(s) prix expiré(s) • 2 repère(s) prix à confirmer"
            }
        ]));
        expect(presentation.trustSummary.nextActions).toEqual([
            "Revalider les taux main-d'oeuvre et les paniers matériaux avant de verrouiller le prix final."
        ]);
        expect(presentation.trustSummary.openCheckCount).toBe(1);
    });

    it("surfaces the resolved pricing zone when regional pricing metadata is available", () => {
        const presentation = buildClientEstimatePresentation({
            estimateDecisionContext: {
                laborRateReference: {
                    bookLabel: "Grand Montreal 2025-2026 Default • ajusté Capitale-Nationale",
                    pricingCoverageType: "exact-regional-derived-book",
                    tradeRates: [
                        { id: "cabinet-install" }
                    ],
                    resolvedCity: "Levis",
                    resolvedRegion: "Capitale-Nationale",
                    locationResolutionSource: "postalCode"
                },
                materialPriceBaskets: [
                    {
                        id: "kitchen-cabinetry-standard",
                        familyId: "kitchen-cabinetry",
                        pricingCoverageType: "exact-regional-derived-basket",
                        appliesToElements: ["Armoires"],
                        resolvedCity: "Levis",
                        resolvedRegion: "Capitale-Nationale",
                        locationResolutionSource: "postalCode"
                    }
                ]
            }
        });

        expect(presentation.sections).toEqual(expect.arrayContaining([
            expect.objectContaining({
                kind: "pricing-references",
                items: expect.arrayContaining([
                    "Zone chantier: Levis • Capitale-Nationale • résolue par code postal",
                    "Couverture prix: variante régionale exacte"
                ])
            })
        ]));
        expect(presentation.trustSummary.cards).toEqual(expect.arrayContaining([
            expect.objectContaining({
                kind: "pricing-references",
                detail: expect.stringContaining("Zone Levis • Capitale-Nationale")
            }),
            expect.objectContaining({
                kind: "pricing-references",
                detail: expect.stringContaining("Couverture prix: variante régionale exacte")
            })
        ]));
    });

    it("surfaces Quebec market context as a dedicated presentation section and trust card", () => {
        const presentation = buildClientEstimatePresentation({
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
                    costCompositionSignals: [
                        "Assembler le chiffrage par blocs: demolition-protection, structure-supports, services, enveloppe-finition, coordination-closeout."
                    ],
                    unitPriceSignals: [
                        "Utiliser les ratios ou prix unitaires comme garde-fou, pas comme moteur unique de soumission sur petits interieurs techniques."
                    ],
                    taxPermitSignals: [
                        "Presenter TPS-TVQ, frais de permis, stationnement, occupation ou logistique hors sous-total travaux pour garder la comparaison lisible."
                    ],
                    methodologySignals: [
                        "Monter une fourchette par scenario avec hypotheses explicites, puis ajouter une reserve distincte selon risque cache, age du batiment et precision du releve."
                    ],
                    riskSignals: [
                        "les changements tardifs de selection creent plus de derive que la base regionale elle-meme"
                    ],
                    opportunitySignals: [
                        "les validations de chantier amont et la conservation des implantations existantes tiennent mieux la fourchette"
                    ],
                    programSignals: [
                        "Isoler les aides eventuelles pour electrification, enveloppe ou efficacite de la comparaison budgetaire brute."
                    ],
                    roiSignal: "La valeur est mieux preservee quand les interventions techniques restent lisibles et documentees.",
                    regionalProfile: {
                        summary: "Le marche reste lisible mais la coordination des services et la reservation des fenetres d'installation demeurent structurantes sur les pieces techniques."
                    },
                    roomProfile: {
                        summary: "Les cuisines se jouent surtout sur les services, l'ebanisterie, les gabarits et la coordination d'installation plutot que sur le seul prix facade par facade."
                    }
                }
            }
        });

        expect(presentation.sections).toEqual(expect.arrayContaining([
            expect.objectContaining({
                kind: "market-context",
                items: expect.arrayContaining([
                    "Cadre marché: Quebec • Capitale-Nationale • cadence stable",
                    "Pressions: main-d'oeuvre modérée • coordination modérée • matériaux modérée",
                    "Cadre budget: Distinguer budget brut client, sous-total travaux, taxes, permis et reserve avant de comparer les scenarios.",
                    "Methode de chiffrage: Monter une fourchette par scenario avec hypotheses explicites, puis ajouter une reserve distincte selon risque cache, age du batiment et precision du releve."
                ])
            })
        ]));
        expect(presentation.trustSummary.cards).toEqual(expect.arrayContaining([
            expect.objectContaining({
                kind: "market-context",
                value: "Modérée",
                detail: expect.stringContaining("Zone Quebec • Capitale-Nationale")
            })
        ]));
    });

    it("adds commercial terms and change-order triggers when submission guidance is available", () => {
        const presentation = buildClientEstimatePresentation({
            estimateAssumptions: [
                "Les raccordements principaux demeurent dans leur zone actuelle."
            ],
            paymentTermsSummary: "30% a la signature, 40% au demarrage et aux achats, 20% a l'avancement substantiel, 10% a la livraison.",
            contractModelSummary: "Convient aux pieces dont le scope, les selections et les raccords majeurs sont suffisamment cadres pour une soumission client detaillee.",
            quoteValiditySummary: "Validite indicative 14 jours avant revalidation des couts et disponibilites.",
            changeOrderMethodSummary: "Toute variation de portee doit etre chiffree et signee avant execution.",
            changeOrderTriggers: [
                "changement de selection apres approbation",
                "decouverte de support humide apres demolition"
            ]
        });

        expect(presentation.sections.map((section) => section.kind)).toEqual([
            "assumptions",
            "terms",
            "watch"
        ]);
        expect(presentation.sections[1]).toEqual({
            kind: "terms",
            title: "Cadre commercial",
            items: [
                "Cadre contractuel: Convient aux pieces dont le scope, les selections et les raccords majeurs sont suffisamment cadres pour une soumission client detaillee.",
                "Modalités de paiement: 30% a la signature, 40% au demarrage et aux achats, 20% a l'avancement substantiel, 10% a la livraison.",
                "Validité du devis: Validite indicative 14 jours avant revalidation des couts et disponibilites.",
                "Cadre d'avenant: Toute variation de portee doit etre chiffree et signee avant execution."
            ]
        });
        expect(presentation.sections[2]).toEqual({
            kind: "watch",
            title: "Points à confirmer et exclusions",
            items: [
                "Avenant si changement de selection apres approbation",
                "Avenant si decouverte de support humide apres demolition"
            ]
        });
    });

    it("builds an estimate trust summary with counts and next actions", () => {
        const presentation = buildClientEstimatePresentation({
            technicalEvidenceLines: [
                { label: "Armoires", inputSource: "selection-material" },
                { label: "Robinetterie", inputSource: "selection-fixture" },
                { label: "Dosseret", inputSource: "surface-derived" }
            ],
            estimateConfidence: {
                label: "Confiance prudente",
                summary: "Le chiffrage est lisible, mais quelques validations restent ouvertes."
            },
            submissionAnalysis: {
                validation: {
                    issues: [
                        { message: "Confirmer la position exacte des sorties mécaniques." }
                    ],
                    costGuardrails: [
                        { message: "Revalider les mesures du mur principal avant verrouillage." }
                    ]
                }
            },
            hiddenWorkNotes: [
                "Ouverture minimale recommandée derrière le mur humide."
            ],
            estimateDecisionContext: {
                reserveGuidance: {
                    dossierPending: "Garder la réserve vers le haut tant que les validations techniques restent ouvertes."
                }
            },
            paymentTermsSummary: "30% à la signature, solde en jalons.",
            quoteValiditySummary: "Validité indicative 14 jours.",
            metricSourceSummary: "Surface lue depuis le plan et les dimensions manuelles."
        });

        expect(presentation.trustSummary).toEqual({
            cards: [
                {
                    kind: "confidence",
                    label: "Confiance estimate",
                    value: "Confiance prudente",
                    detail: "Le chiffrage est lisible, mais quelques validations restent ouvertes."
                },
                {
                    kind: "known-inputs",
                    label: "Entrées connues",
                    value: "2",
                    detail: "Armoires, Robinetterie"
                },
                {
                    kind: "inferred-inputs",
                    label: "Entrées déduites",
                    value: "1",
                    detail: "Dosseret"
                },
                {
                    kind: "open-checks",
                    label: "Points ouverts",
                    value: "4",
                    detail: "Garder la réserve vers le haut tant que les validations techniques restent ouvertes."
                }
            ],
            nextActions: [
                "Confirmer la position exacte des sorties mécaniques.",
                "Revalider les mesures du mur principal avant verrouillage.",
                "Garder la réserve vers le haut tant que les validations techniques restent ouvertes."
            ],
            metricAnchor: "Surface lue depuis le plan et les dimensions manuelles.",
            knownInputCount: 2,
            inferredInputCount: 1,
            openCheckCount: 4,
            watchItemCount: 3
        });
    });

    it("surfaces illustrative quote anchors as comparable references", () => {
        const presentation = buildClientEstimatePresentation({
            estimateDecisionContext: {
                quoteExamples: [
                    {
                        summary: "Cuisine 12 x 14 avec armoires neuves en melamine et ilot simple.",
                        dimensions: {
                            floorAreaSqFt: 168
                        },
                        lineItems: [
                            { label: "Demolition complete cuisine existante", category: "demolition", amount: 1500 },
                            { label: "Armoires melamine (ligne droite + ilot simple)", category: "cabinetry", amount: 9500 },
                            { label: "Comptoir stratifie", category: "countertops", amount: 2200 },
                            { label: "Electricite (encastres, hotte, circuits comptoir)", category: "electrical", amount: 2400 },
                            { label: "Plomberie (evier, lave-vaisselle, frigo avec eau)", category: "plumbing", amount: 1400 },
                            { label: "Dosseret ceramique", category: "backsplash", amount: 1600 }
                        ]
                    },
                    {
                        summary: "Cuisine polyester et quartz avec ilot.",
                        dimensions: {
                            floorAreaSqFt: 192
                        },
                        lineItems: [
                            { label: "Demolition", category: "demolition", amount: 1600 },
                            { label: "Armoires polyester (en L + ilot)", category: "cabinetry", amount: 13500 },
                            { label: "Comptoir quartz", category: "countertops", amount: 5800 },
                            { label: "Electricite (encastres, suspension ilot, circuits)", category: "electrical", amount: 2800 },
                            { label: "Plomberie (evier, lave-vaisselle, frigo)", category: "plumbing", amount: 1700 },
                            { label: "Dosseret ceramique", category: "backsplash", amount: 1900 }
                        ]
                    }
                ]
            }
        });

        expect(presentation.sections).toEqual([
            {
                kind: "comparables",
                title: "Repères de soumission",
                items: [
                    "Cuisine 12 x 14 avec armoires neuves en melamine et ilot simple. • 168 pi² • total illustratif 18600 CAD",
                    "Cuisine polyester et quartz avec ilot. • 192 pi² • total illustratif 27300 CAD",
                    "Repères illustratifs seulement; à garder distincts des dossiers réels révisés."
                ]
            },
            {
                kind: "quote-skeleton",
                title: "Squelette de soumission",
                items: [
                    "Armoires melamine (ligne droite + ilot simple) • repère illustratif 9500–13500 CAD",
                    "Comptoir stratifie • repère illustratif 2200–5800 CAD",
                    "Electricite (encastres, suspension ilot, circuits) • repère illustratif 2400–2800 CAD",
                    "Dosseret ceramique • repère illustratif 1600–1900 CAD",
                    "Plomberie (evier, lave-vaisselle, frigo avec eau) • repère illustratif 1400–1700 CAD",
                    "À utiliser comme squelette de soumission brouillon seulement; garder le prix final sur l'estimation révisée et la lane de jobs réels."
                ]
            }
        ]);
        expect(presentation.trustSummary.cards).toEqual(expect.arrayContaining([
            {
                kind: "comparable-quotes",
                label: "Repères comparables",
                value: "2",
                detail: "Cuisine 12 x 14 avec armoires neuves en melamine et ilot simple. • 168 pi² • total illustratif 18600 CAD"
            }
        ]));
    });

    it("adds a phased work description anchored to the before-after delta for each scoped element", () => {
        const presentation = buildClientEstimatePresentation({
            taskBreakdown: [
                {
                    element: "Armoires",
                    label: "Protection locale et dépose des modules visés",
                    tradeLabel: "Préparation",
                    stageLabel: "Préparation",
                    note: "Protection locale, retrait contrôlé des modules visés et manutention ciblée.",
                    hiddenWork: false
                },
                {
                    element: "Armoires",
                    label: "Pose, mise à niveau et ajustements des armoires",
                    tradeLabel: "Ébénisterie",
                    stageLabel: "Installation",
                    note: "Pose, aplomb, quincaillerie et ajustements fins des armoires visées.",
                    hiddenWork: false
                },
                {
                    element: "Armoires",
                    label: "Retouches d'enveloppe et finitions autour des armoires",
                    tradeLabel: "Finition",
                    stageLabel: "Finition",
                    note: "Reprises locales de gypse, joints, fillers et retouches de finition autour des modules changés.",
                    hiddenWork: true
                },
                {
                    element: "Comptoirs",
                    label: "Dépose locale et préparation du support de comptoir",
                    tradeLabel: "Préparation",
                    stageLabel: "Préparation",
                    note: "Protection locale et retrait du comptoir visé avec maintien des zones adjacentes.",
                    hiddenWork: false
                },
                {
                    element: "Comptoirs",
                    label: "Mesure, coupe et pose du comptoir",
                    tradeLabel: "Surfaces",
                    stageLabel: "Installation",
                    note: "Gabarit, découpes, pose, joints et scellement du nouveau comptoir.",
                    hiddenWork: false
                }
            ],
            visualComparison: {
                comparisons: [
                    {
                        element: "Armoires",
                        changed: true,
                        before: "absent",
                        after: "armoires mélamine cachemire",
                        confidence: "high"
                    },
                    {
                        element: "Comptoirs",
                        changed: true,
                        before: "comptoir stratifié beige usé",
                        after: "quartz blanc veiné léger",
                        confidence: "high"
                    }
                ]
            },
            submissionAnalysis: {
                analysisMode: "before-after",
                submissionKind: "partial-renovation",
                roomKind: "kitchen",
                targetElements: ["Armoires", "Comptoirs"],
                changeRecords: [
                    {
                        element: "Armoires",
                        changeType: "added",
                        before: "absent",
                        after: "armoires mélamine cachemire",
                        afterPlacement: {
                            wallRelation: "facing-entry",
                            alignment: "left"
                        },
                        quantitySignal: {
                            low: 6,
                            high: 12,
                            unitLabel: "lf"
                        }
                    },
                    {
                        element: "Comptoirs",
                        changeType: "replaced",
                        before: "comptoir stratifié beige usé",
                        after: "quartz blanc veiné léger",
                        beforePlacement: {
                            wallRelation: "facing-entry",
                            alignment: "left"
                        },
                        afterPlacement: {
                            wallRelation: "back-wall",
                            alignment: "center",
                            zone: "zone îlot"
                        },
                        quantitySignal: {
                            low: 12,
                            high: 18,
                            unitLabel: "sqft"
                        }
                    }
                ]
            },
            estimateDecisionContext: {
                executionGuidance: {
                    phaseLines: [
                        "Phase générique: Vérifier les raccordements avant fermeture."
                    ]
                }
            }
        }, {
            mode: "modification"
        });

        expect(presentation.sections.map((section) => section.kind)).toEqual([
            "work",
            "execution-narrative",
            "execution"
        ]);

        const narrativeSection = presentation.sections[1];
        const armoiresLine = narrativeSection.items.find((item) => item.includes("Armoires (ajout): ajout visible."));
        const comptoirsLine = narrativeSection.items.find((item) => item.includes("Comptoirs (remplacement): remplacement visible."));
        const demolitionIndex = narrativeSection.items.findIndex((item) => item.includes("DÉMOLITION ET PRÉPARATION"));
        const installationIndex = narrativeSection.items.findIndex((item) => item.includes("INSTALLATION DES ÉLÉMENTS"));
        const finishIndex = narrativeSection.items.findIndex((item) => item.includes("FINITIONS"));

        expect(narrativeSection.title).toBe("Descriptif des travaux par étapes");
        expect(narrativeSection.items[0]).toContain("Portée lue entre image 1 et image 2: rénovation partielle ciblée.");
        expect(narrativeSection.items[0]).toContain("Pièce analysée: cuisine.");
        expect(narrativeSection.items[0]).toContain("Éléments visés: Armoires, Comptoirs.");
        expect(demolitionIndex).toBeGreaterThan(0);
        expect(installationIndex).toBeGreaterThan(demolitionIndex);
        expect(finishIndex).toBeGreaterThan(installationIndex);
        expect(narrativeSection.items).toContain("1.1 Démolition sélective");
        expect(narrativeSection.items).toContain("• Armoires: Protection locale et dépose des modules visés. Protection locale, retrait contrôlé des modules visés et manutention ciblée.");
        expect(narrativeSection.items).toContain("• Comptoirs: Dépose locale et préparation du support de comptoir. Protection locale et retrait du comptoir visé avec maintien des zones adjacentes.");
        expect(narrativeSection.items).toContain("2.1 Armoires, caissons et meubles");
        expect(narrativeSection.items).toContain("• Armoires: Pose, mise à niveau et ajustements des armoires. Pose, aplomb, quincaillerie et ajustements fins des armoires visées.");
        expect(narrativeSection.items).toContain("2.2 Comptoirs et découpes");
        expect(narrativeSection.items).toContain("• Comptoirs: Mesure, coupe et pose du comptoir. Gabarit, découpes, pose, joints et scellement du nouveau comptoir.");
        expect(narrativeSection.items).toContain("3.1 Joints, scellement et raccords");
        expect(armoiresLine).toContain("Image 1: élément absent.");
        expect(armoiresLine).toContain("Image 2: armoires mélamine cachemire.");
        expect(armoiresLine).toContain("Localisation: Image 2: mur face à l'entrée, alignement gauche.");
        expect(armoiresLine).toContain("Repère de portée: 6 à 12 pi lin.");
        expect(comptoirsLine).toContain("Image 1: comptoir stratifié beige usé.");
        expect(comptoirsLine).toContain("Image 2: quartz blanc veiné léger.");
        expect(comptoirsLine).toContain("Localisation: Image 1: mur face à l'entrée, alignement gauche -> Image 2: mur du fond, alignement centre, zone îlot.");
        expect(comptoirsLine).toContain("Repère de portée: 12 à 18 pi².");
    });

    it("surfaces technical anchors and chantier validations inside the phased work description", () => {
        const presentation = buildClientEstimatePresentation({
            taskBreakdown: [
                {
                    element: "Douche",
                    label: "Protection locale et préparation de la zone humide visée",
                    tradeLabel: "Préparation",
                    stageLabel: "Préparation",
                    note: "Protection locale et préparation de la zone humide visée.",
                    hiddenWork: false
                },
                {
                    element: "Douche",
                    label: "Réfection ciblée de l'étanchéité de douche",
                    tradeLabel: "Étanchéité",
                    stageLabel: "Installation",
                    note: "Réfection ciblée de l'étanchéité de douche avant refermeture.",
                    hiddenWork: true
                }
            ],
            visualComparison: {
                comparisons: [
                    {
                        element: "Douche",
                        changed: true,
                        before: "douche en coin acrylique",
                        after: "douche carrelée avec verre",
                        confidence: "medium"
                    }
                ]
            },
            submissionAnalysis: {
                analysisMode: "before-after",
                submissionKind: "full-room-renovation",
                roomKind: "bathroom",
                targetElements: ["Douche"],
                changeRecords: [
                    {
                        element: "Douche",
                        changeType: "replaced",
                        before: "douche en coin acrylique",
                        after: "douche carrelée avec verre",
                        quantitySignal: {
                            low: 30,
                            high: 60,
                            unitLabel: "sqft"
                        }
                    }
                ],
                plannerContext: {
                    summaryLines: [
                        "Plan recu: 4 mur(s), 1 porte(s), 0 fenetre(s)."
                    ]
                },
                plumbingRelocation: {
                    highlightLine: "Plomberie déplacée: le poste douche change de mur.",
                    pendingLine: "Valider le nouveau tracé plomberie avant engagement final."
                }
            },
            hiddenWorkNotes: [
                "Ouverture locale possible derrière la zone humide."
            ],
            measurementSummary: [
                "Surface douche confirmée au relevé."
            ]
        }, {
            mode: "modification"
        });

        const narrativeSection = presentation.sections.find((section) => section.kind === "execution-narrative");

        expect(narrativeSection.items[0]).toContain("Portée lue entre image 1 et image 2: rénovation complète visible.");
        expect(narrativeSection.items[0]).toContain("Pièce analysée: salle de bain.");
        expect(narrativeSection.items).toContain("Ancrages techniques: Plomberie déplacée: le poste douche change de mur. • Plan recu: 4 mur(s), 1 porte(s), 0 fenetre(s).");
        expect(narrativeSection.items).toContain("Points à valider sur chantier: Ouverture locale possible derrière la zone humide. • Valider le nouveau tracé plomberie avant engagement final. • Surface douche confirmée au relevé.");
    });

    it("keeps phased work steps visible even when the submission analysis has no change records", () => {
        const presentation = buildClientEstimatePresentation({
            targetElements: ["Dosseret"],
            taskBreakdown: [
                {
                    element: "Dosseret",
                    label: "Dépose locale du dosseret existant",
                    tradeLabel: "Démolition",
                    stageLabel: "Démolition et préparation",
                    note: "Couper les joints, déposer les carreaux visés et protéger le comptoir existant.",
                    hiddenWork: false
                },
                {
                    element: "Dosseret",
                    label: "Pose du nouveau dosseret",
                    tradeLabel: "Installation",
                    stageLabel: "Ajouts et reconstruction",
                    note: "Préparer le support, poser les carreaux, faire les joints et sceller les points sensibles.",
                    hiddenWork: false
                }
            ],
            submissionAnalysis: {
                analysisMode: "before-after",
                submissionKind: "surface-refresh",
                roomKind: "kitchen",
                targetElements: ["Dosseret"],
                changeRecords: []
            }
        }, {
            mode: "modification"
        });

        const narrativeSection = presentation.sections.find((section) => section.kind === "execution-narrative");

        expect(narrativeSection).toBeTruthy();
        expect(narrativeSection.items[0]).toContain("Portée lue entre image 1 et image 2: rafraîchissement ciblé des surfaces.");
        expect(narrativeSection.items[0]).toContain("Pièce analysée: cuisine.");
        expect(narrativeSection.items[0]).toContain("Éléments visés: Dosseret.");
        expect(narrativeSection.items).toContain("1. DÉMOLITION ET PRÉPARATION");
        expect(narrativeSection.items).toContain("1.1 Démolition sélective");
        expect(narrativeSection.items).toContain("• Dosseret: Dépose locale du dosseret existant. Couper les joints, déposer les carreaux visés et protéger le comptoir existant.");
        expect(narrativeSection.items).toContain("2. INSTALLATION DES ÉLÉMENTS");
        expect(narrativeSection.items).toContain("2.1 Surfaces, carrelage et habillages");
        expect(narrativeSection.items).toContain("• Dosseret: Pose du nouveau dosseret. Préparer le support, poser les carreaux, faire les joints et sceller les points sensibles.");
    });

    it("surfaces reviewed real-job anchors separately from illustrative quote examples", () => {
        const presentation = buildClientEstimatePresentation({
            estimateDecisionContext: {
                approvedRealJobComparables: [
                    {
                        sourceDocumentName: "Soumission approuvée conversion salle de bain vers cuisinette",
                        sourceLabel: "Devis entrepreneur fourni par client",
                        recordType: "contractor-quote",
                        measurementBasis: {
                            floorAreaSqFt: 44
                        },
                        estimateRange: {
                            low: 12710,
                            high: 12710
                        }
                    }
                ]
            }
        });

        expect(presentation.sections).toEqual([
            {
                kind: "reviewed-real-jobs",
                title: "Dossiers réels révisés",
                items: [
                    "Soumission approuvée conversion salle de bain vers cuisinette • 44 pi² • devis révisé 12710 CAD • source Devis entrepreneur fourni par client",
                    "Ces ancrages proviennent de dossiers réels approuvés et restent distincts des exemples de soumission illustratifs."
                ]
            }
        ]);
        expect(presentation.trustSummary.cards).toEqual(expect.arrayContaining([
            {
                kind: "reviewed-real-jobs",
                label: "Dossiers réels révisés",
                value: "1",
                detail: "Soumission approuvée conversion salle de bain vers cuisinette • 44 pi² • devis révisé 12710 CAD • source Devis entrepreneur fourni par client"
            }
        ]));
    });

    it("surfaces contractor actual variance separately from reviewed real jobs and illustrative quotes", () => {
        const presentation = buildClientEstimatePresentation({
            estimateDecisionContext: {
                contractorActualSummary: {
                    projectCount: 2,
                    aboveEstimatedRangeCount: 1,
                    withinEstimatedRangeCount: 1,
                    averageFinalVsContractedDelta: 480,
                    topVarianceReasons: [
                        { code: "drain-alignment", label: "alignement de drain" },
                        { code: "condo-coordination", label: "coordination condo" }
                    ],
                    varianceCases: [
                        {
                            scopeKey: "bathroom-vanity-countertop-sink",
                            finalInvoiceAmount: 5450,
                            contractedAmount: 4820,
                            deltaVsContracted: 630,
                            varianceReasons: [
                                { code: "drain-alignment", label: "alignement de drain" },
                                { code: "condo-coordination", label: "coordination condo" }
                            ]
                        }
                    ]
                }
            }
        });

        expect(presentation.sections).toEqual([
            {
                kind: "actual-variance",
                title: "Ecarts estime vs reel",
                items: [
                    "2 historique(s) chantier comparable(s) • 1 au-dessus de la fourchette haute • moyenne +480 CAD vs montant contracte • causes alignement de drain, coordination condo",
                    "bathroom-vanity-countertop-sink • montant reel 5450 CAD • contracte 4820 CAD • ecart +630 CAD • causes alignement de drain, coordination condo",
                    "Les historiques reels documentent les ecarts entre estimation et montant final, separement des devis revises et des reperes illustratifs."
                ]
            }
        ]);
        expect(presentation.trustSummary.cards).toEqual(expect.arrayContaining([
            {
                kind: "actual-variance",
                label: "Ecarts estime vs reel",
                value: "2",
                detail: "2 historique(s) chantier comparable(s) • 1 au-dessus de la fourchette haute • moyenne +480 CAD vs montant contracte • causes alignement de drain, coordination condo"
            }
        ]));
    });

    it("adds trust actions when the estimate stays mostly inferred and the commercial frame is still missing", () => {
        const presentation = buildClientEstimatePresentation({
            technicalEvidenceLines: [
                { label: "Plancher", inputSource: "surface-derived" }
            ]
        });

        expect(presentation.trustSummary.nextActions).toEqual([
            "Ajouter la base de mesure avant de verrouiller le budget partagé.",
            "Confirmer au moins un choix matériau ou appareil au lieu de laisser l'estimation entièrement déduite.",
            "Définir les modalités de paiement avant de transformer ce budget en soumission client.",
            "Fixer la durée de validité du devis avant partage du cadre prix."
        ]);
    });

    it("adds source photo quality to the trust summary when the visual evidence should be retaken", () => {
        const presentation = buildClientEstimatePresentation({
            technicalEvidenceLines: [
                { label: "Armoires", inputSource: "selection-material" }
            ],
            estimateConfidence: {
                label: "Confiance prudente",
                summary: "Le chiffrage reste lisible, mais l'ancrage visuel doit etre renforce."
            },
            metricSourceSummary: "Surface lue depuis le plan.",
            paymentTermsSummary: "30% a la signature.",
            quoteValiditySummary: "Validite indicative 14 jours."
        }, {
            studioDossier: {
                coverage: {
                    sourceMediaQualityLabel: "À reprendre",
                    sourceMediaQualitySummary: "La photo source est trop sombre pour servir d'ancrage fiable au chiffrage et aux validations visuelles.",
                    sourceMediaQualityNextActionLabel: "Reprendre une photo plus éclairée",
                    sourceMediaQualityRecommendedAction: "retake"
                }
            }
        });

        expect(presentation.trustSummary).toEqual({
            cards: [
                {
                    kind: "confidence",
                    label: "Confiance estimate",
                    value: "Confiance prudente",
                    detail: "Le chiffrage reste lisible, mais l'ancrage visuel doit etre renforce."
                },
                {
                    kind: "known-inputs",
                    label: "Entrées connues",
                    value: "1",
                    detail: "Armoires"
                },
                {
                    kind: "inferred-inputs",
                    label: "Entrées déduites",
                    value: "0",
                    detail: "Peu d'éléments restent déduits dans l'estimation courante."
                },
                {
                    kind: "photo-evidence",
                    label: "Preuve photo",
                    value: "À reprendre",
                    detail: "La photo source est trop sombre pour servir d'ancrage fiable au chiffrage et aux validations visuelles."
                },
                {
                    kind: "open-checks",
                    label: "Points ouverts",
                    value: "1",
                    detail: "Reprendre une photo plus éclairée: La photo source est trop sombre pour servir d'ancrage fiable au chiffrage et aux validations visuelles."
                }
            ],
            nextActions: [
                "Reprendre une photo plus éclairée: La photo source est trop sombre pour servir d'ancrage fiable au chiffrage et aux validations visuelles."
            ],
            metricAnchor: "Surface lue depuis le plan.",
            knownInputCount: 1,
            inferredInputCount: 0,
            openCheckCount: 1,
            watchItemCount: 0
        });
    });

    it("adds source photo coverage and reviewer routing to the trust summary when angles are missing", () => {
        const presentation = buildClientEstimatePresentation({
            technicalEvidenceLines: [
                { label: "Comptoirs", inputSource: "selection-material" }
            ],
            estimateConfidence: {
                label: "Confiance solide",
                summary: "Le chiffrage reste exploitable, mais la preuve visuelle ne couvre pas encore tous les angles utiles."
            },
            metricSourceSummary: "Surface lue depuis le plan.",
            paymentTermsSummary: "30% a la signature.",
            quoteValiditySummary: "Validite indicative 14 jours."
        }, {
            studioDossier: {
                coverage: {
                    sourceMediaCoverageLabel: "Angle unique",
                    sourceMediaCoverageSummary: "Une seule vue ancre une partie visible de la pièce, mais les autres murs, raccords et risques cachés restent déduits.",
                    sourceMediaCoverageNextActionLabel: "Ajouter un angle opposé montrant comptoirs, armoires et électroménagers.",
                    sourceMediaCoverageRecommendedAction: "add-angle",
                    sourceMediaReviewerRoutingSummary: "Route cette estimation en validation reviewer tant que la preuve photo source n'est pas complète."
                }
            }
        });

        expect(presentation.trustSummary.cards).toEqual(expect.arrayContaining([
            {
                kind: "photo-coverage",
                label: "Couverture angles",
                value: "Angle unique",
                detail: "Une seule vue ancre une partie visible de la pièce, mais les autres murs, raccords et risques cachés restent déduits."
            }
        ]));
        expect(presentation.trustSummary.nextActions).toEqual([
            "Ajouter un angle opposé montrant comptoirs, armoires et électroménagers.: Une seule vue ancre une partie visible de la pièce, mais les autres murs, raccords et risques cachés restent déduits.",
            "Route cette estimation en validation reviewer tant que la preuve photo source n'est pas complète."
        ]);
        expect(presentation.trustSummary.openCheckCount).toBe(2);
    });
});