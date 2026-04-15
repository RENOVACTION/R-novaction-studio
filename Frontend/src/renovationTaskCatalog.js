function clampNumber(value, min, max) {
    return Math.min(Math.max(Number.isFinite(value) ? value : min, min), max);
}

function createCostRange(low = 0, high = 0) {
    const normalizedLow = Math.max(0, Number(low) || 0);
    const normalizedHigh = Math.max(normalizedLow, Number(high) || normalizedLow);

    return {
        low: Math.round(normalizedLow),
        high: Math.round(normalizedHigh)
    };
}

function scaleCostRange(range, factor = 1) {
    if (!range) {
        return createCostRange(0, 0);
    }

    return createCostRange((range.low || 0) * factor, (range.high || 0) * factor);
}

function sumCostRanges(items = []) {
    return (Array.isArray(items) ? items : []).reduce((totals, item) => createCostRange(
        totals.low + (item?.low || 0),
        totals.high + (item?.high || 0)
    ), createCostRange(0, 0));
}

function buildCostLineItem(label, source, range, note = "", extras = {}) {
    const normalizedRange = createCostRange(range?.low || 0, range?.high || 0);

    return {
        label,
        source,
        note,
        low: normalizedRange.low,
        high: normalizedRange.high,
        ...extras
    };
}

function uniqueStrings(values = []) {
    return Array.from(new Set((Array.isArray(values) ? values : []).map((value) => String(value || "").trim()).filter(Boolean)));
}

function getActionKind(actionProfile = null) {
    const profileLabel = String(actionProfile?.label || "").toLowerCase();

    if (profileLabel.includes("finition")) {
        return "finish";
    }

    if (profileLabel.includes("retrait")) {
        return "removal";
    }

    if (profileLabel.includes("ajout")) {
        return "addition";
    }

    return "replace";
}

function resolveTaskFactor(task, actionKind) {
    if (task?.factorByAction && Number.isFinite(task.factorByAction[actionKind])) {
        return task.factorByAction[actionKind];
    }

    return Number.isFinite(task?.factor) ? task.factor : 0;
}

function matchesElements(requiredElements = [], scopedElements = []) {
    const scopedSet = new Set(scopedElements);
    return requiredElements.every((elementName) => scopedSet.has(elementName));
}

function buildElementDescriptor(elementName, resolvedMaterialSelections = {}) {
    const resolvedSelection = String(resolvedMaterialSelections?.[elementName] || "").trim();
    return resolvedSelection ? `${elementName.toLowerCase()} (${resolvedSelection})` : elementName.toLowerCase();
}

const ELEMENT_TASK_CATALOG = {
    kitchen: {
        Armoires: {
            assumptions: [
                "Aucun redressement majeur de murs ni correction structurelle des caissons n'est inclus.",
                "Les points électriques et de plomberie principaux demeurent dans leur zone actuelle."
            ],
            laborTasks: [
                {
                    id: "k-cabinets-prep",
                    label: "Protection locale et dépose des modules visés",
                    tradeLabel: "Préparation",
                    stageLabel: "Préparation",
                    lineItemLabel: "Démolition et protection",
                    factorByAction: { replace: 0.26, addition: 0.12, removal: 0.32, finish: 0.08 },
                    note: "Protection locale, retrait contrôlé des modules visés et manutention ciblée."
                },
                {
                    id: "k-cabinets-install",
                    label: "Pose, mise à niveau et ajustements des armoires",
                    tradeLabel: "Ébénisterie",
                    stageLabel: "Installation",
                    lineItemLabel: "Installation armoires",
                    factorByAction: { replace: 1, addition: 1.05, removal: 0.18, finish: 0.2 },
                    note: "Pose, aplomb, quincaillerie et ajustements fins des armoires visées."
                },
                {
                    id: "k-cabinets-finish",
                    label: "Retouches d'enveloppe et finitions autour des armoires",
                    tradeLabel: "Finition",
                    stageLabel: "Finition",
                    lineItemLabel: "Finition chantier",
                    factorByAction: { replace: 0.35, addition: 0.28, removal: 0.16, finish: 0.45 },
                    note: "Reprises locales de gypse, joints, fillers et retouches de finition autour des modules changés."
                }
            ]
        },
        Comptoirs: {
            assumptions: [
                "La forme du comptoir reste standard sans retombée waterfall, angle complexe ni grande relocalisation.",
                "Le gabarit existant est réutilisable ou ajustable sans reprise lourde de structure."
            ],
            laborTasks: [
                {
                    id: "k-countertops-prep",
                    label: "Dépose locale et préparation du support de comptoir",
                    tradeLabel: "Préparation",
                    stageLabel: "Préparation",
                    lineItemLabel: "Démolition et protection",
                    factorByAction: { replace: 0.12, addition: 0.07, removal: 0.18, finish: 0.05 },
                    note: "Protection locale et retrait du comptoir visé avec maintien des zones adjacentes."
                },
                {
                    id: "k-countertops-install",
                    label: "Mesure, coupe et pose du comptoir",
                    tradeLabel: "Surfaces",
                    stageLabel: "Installation",
                    lineItemLabel: "Installation comptoirs",
                    quantityMode: "kitchen-countertop-area",
                    factorByAction: { replace: 1, addition: 1.02, removal: 0.22, finish: 0.24 },
                    note: "Gabarit, découpes, pose, joints et scellement du nouveau comptoir."
                },
                {
                    id: "k-countertops-finish",
                    label: "Joint de finition et reprises périphériques",
                    tradeLabel: "Finition",
                    stageLabel: "Finition",
                    lineItemLabel: "Finition chantier",
                    factorByAction: { replace: 0.1, addition: 0.08, removal: 0.08, finish: 0.18 },
                    note: "Scellant, reprise locale des arêtes visibles et fermeture des interfaces conservées."
                }
            ]
        },
        Dosseret: {
            assumptions: [
                "Les surfaces derrière le dosseret sont saines et ne nécessitent pas de reprise étendue.",
                "Le raccord aux prises et accessoires visibles reste standard."
            ],
            laborTasks: [
                {
                    id: "k-backsplash-prep",
                    label: "Préparation des murs derrière le dosseret",
                    tradeLabel: "Préparation",
                    stageLabel: "Préparation",
                    lineItemLabel: "Finition chantier",
                    factorByAction: { replace: 0.16, addition: 0.12, removal: 0.12, finish: 0.14 },
                    note: "Mise au propre, préparation locale et retouches du support mural derrière le dosseret."
                },
                {
                    id: "k-backsplash-install",
                    label: "Pose ciblée du dosseret",
                    tradeLabel: "Carrelage",
                    stageLabel: "Installation",
                    lineItemLabel: "Installation dosseret",
                    quantityMode: "kitchen-backsplash-area",
                    factorByAction: { replace: 1, addition: 1, removal: 0.22, finish: 0.25 },
                    note: "Pose, coupes, joints et finition du dosseret dans la zone modifiée."
                }
            ]
        },
        Plancher: {
            assumptions: [
                "Le sous-plancher existant reste fonctionnel hors petites reprises locales.",
                "Aucun déplacement majeur d'appareils ou de cloisons n'est inclus."
            ],
            laborTasks: [
                {
                    id: "k-floor-prep",
                    label: "Protection et préparation locale du plancher",
                    tradeLabel: "Préparation",
                    stageLabel: "Préparation",
                    lineItemLabel: "Démolition et protection",
                    factorByAction: { replace: 0.18, addition: 0.1, removal: 0.24, finish: 0.08 },
                    note: "Protection, dépose ciblée et préparation du support de plancher dans la zone visée."
                },
                {
                    id: "k-floor-install",
                    label: "Pose ciblée du plancher",
                    tradeLabel: "Plancher",
                    stageLabel: "Installation",
                    lineItemLabel: "Installation plancher",
                    quantityMode: "kitchen-floor-area",
                    factorByAction: { replace: 1, addition: 1, removal: 0.2, finish: 0.24 },
                    note: "Pose, coupes, transitions et finitions de plancher sur la zone modifiée."
                },
                {
                    id: "k-floor-finish",
                    label: "Transitions et retouches en rive",
                    tradeLabel: "Finition",
                    stageLabel: "Finition",
                    lineItemLabel: "Finition chantier",
                    factorByAction: { replace: 0.2, addition: 0.14, removal: 0.12, finish: 0.2 },
                    note: "Retouches locales en périphérie, nez visibles et ajustements des seuils."
                }
            ]
        },
        Évier: {
            assumptions: [
                "Le meuble sous évier et les alimentations existantes sont réutilisables sans correction majeure.",
                "Toute nouvelle découpe spéciale hors configuration standard fera l'objet d'un ajustement."
            ],
            laborTasks: [
                {
                    id: "k-sink-prep",
                    label: "Protection locale au poste d'évier",
                    tradeLabel: "Préparation",
                    stageLabel: "Préparation",
                    lineItemLabel: "Démolition et protection",
                    factorByAction: { replace: 0.08, addition: 0.06, removal: 0.12, finish: 0.04 },
                    note: "Protection locale de l'aire de travail autour de l'évier et dépose contrôlée si requise."
                },
                {
                    id: "k-sink-countertop-adjust",
                    label: "Ajustement du support et de la découpe de comptoir",
                    tradeLabel: "Surfaces",
                    stageLabel: "Installation",
                    lineItemLabel: "Installation comptoirs",
                    factorByAction: { replace: 0.2, addition: 0.28, removal: 0.12, finish: 0.08 },
                    note: "Ajustement de découpe, support, scellement et interface comptoir/évier."
                },
                {
                    id: "k-sink-plumbing",
                    label: "Déconnexion, raccordement et test du poste d'évier",
                    tradeLabel: "Plomberie",
                    stageLabel: "Raccordements",
                    lineItemLabel: "Plomberie",
                    useTargetedSinkRange: true,
                    factorByAction: { replace: 1, addition: 1, removal: 0.7, finish: 0.45 },
                    note: "Déconnexion, raccordement, étanchéité et test fonctionnel du poste d'évier."
                }
            ]
        },
        Robinetterie: {
            assumptions: [
                "Les valves d'arrêt et raccords existants sont accessibles et en bon état.",
                "Aucune relocalisation des arrivées d'eau n'est incluse."
            ],
            laborTasks: [
                {
                    id: "k-faucet-plumbing",
                    label: "Remplacement ciblé de la robinetterie",
                    tradeLabel: "Plomberie",
                    stageLabel: "Raccordements",
                    lineItemLabel: "Plomberie",
                    factorByAction: { replace: 0.24, addition: 0.28, removal: 0.18, finish: 0.12 },
                    note: "Dépose, raccordement, mise en service et vérification d'étanchéité de la robinetterie."
                },
                {
                    id: "k-faucet-finish",
                    label: "Scellement et reprises au point d'ancrage",
                    tradeLabel: "Finition",
                    stageLabel: "Finition",
                    lineItemLabel: "Finition chantier",
                    factorByAction: { replace: 0.06, addition: 0.08, removal: 0.04, finish: 0.08 },
                    note: "Nettoyage, scellement et retouche locale au point d'installation conservé."
                }
            ]
        },
        Hotte: {
            assumptions: [
                "Le conduit et la sortie existante sont conservés ou compatibles.",
                "Aucune modification majeure de charpente ou d'armoire supérieure n'est incluse."
            ],
            laborTasks: [
                {
                    id: "k-hood-electrical",
                    label: "Raccordement électrique de la hotte",
                    tradeLabel: "Électricité",
                    stageLabel: "Raccordements",
                    lineItemLabel: "Électricité",
                    factorByAction: { replace: 0.28, addition: 0.36, removal: 0.12, finish: 0.1 },
                    note: "Raccordement, fixation et validation électrique de la hotte visée."
                }
            ]
        },
        "Cuisinière / Plaque": {
            assumptions: [
                "Les circuits d'alimentation principaux restent conformes à l'appareil choisi."
            ],
            laborTasks: [
                {
                    id: "k-range-electrical",
                    label: "Validation et ajustement du raccordement cuisson",
                    tradeLabel: "Électricité",
                    stageLabel: "Raccordements",
                    lineItemLabel: "Électricité",
                    factorByAction: { replace: 0.35, addition: 0.42, removal: 0.15, finish: 0.1 },
                    note: "Validation du circuit et ajustement du raccordement pour l'équipement de cuisson."
                }
            ]
        },
        Réfrigérateur: {
            assumptions: [
                "Le raccord d'eau du réfrigérateur demeure à proximité et accessible."
            ],
            laborTasks: [
                {
                    id: "k-fridge-plumbing",
                    label: "Ajustement du raccord d'eau du réfrigérateur",
                    tradeLabel: "Plomberie",
                    stageLabel: "Raccordements",
                    lineItemLabel: "Plomberie",
                    factorByAction: { replace: 0.15, addition: 0.2, removal: 0.1, finish: 0.06 },
                    note: "Adaptation ciblée du raccord d'eau du réfrigérateur si requis."
                }
            ]
        },
        Éclairage: {
            assumptions: [
                "Les circuits existants sont réutilisables sans recâblage massif ni ajout de panneau."
            ],
            laborTasks: [
                {
                    id: "k-lighting-electrical",
                    label: "Remplacement ou ajout ciblé des luminaires",
                    tradeLabel: "Électricité",
                    stageLabel: "Raccordements",
                    lineItemLabel: "Électricité",
                    factorByAction: { replace: 0.55, addition: 0.64, removal: 0.24, finish: 0.18 },
                    note: "Dépose, raccordement, alignement et mise en service des luminaires visés."
                }
            ]
        },
        Poignées: {
            assumptions: [
                "Les percements existants restent compatibles avec la nouvelle quincaillerie."
            ],
            laborTasks: [
                {
                    id: "k-handles-install",
                    label: "Pose ciblée de la quincaillerie décorative",
                    tradeLabel: "Ébénisterie",
                    stageLabel: "Installation",
                    lineItemLabel: "Installation armoires",
                    factorByAction: { replace: 0.18, addition: 0.22, removal: 0.08, finish: 0.14 },
                    note: "Pose, alignement et ajustement des poignées et accessoires visibles."
                }
            ]
        },
        "Couleur générale": {
            assumptions: [
                "Le calcul vise des retouches ciblées et non une reconstruction complète de l'enveloppe."
            ],
            laborTasks: [
                {
                    id: "k-color-finish",
                    label: "Préparation locale et reprise de finition",
                    tradeLabel: "Finition",
                    stageLabel: "Finition",
                    lineItemLabel: "Finition chantier",
                    factorByAction: { replace: 0.45, addition: 0.45, removal: 0.16, finish: 0.52 },
                    note: "Préparation locale, application de finition et retouches sur l'enveloppe conservée."
                }
            ]
        }
    },
    bathroom: {
        "Meuble lavabo": {
            assumptions: [
                "Le mur porteur et les points de fixation de la vanité sont adéquats sans renfort majeur.",
                "Les arrivées et sorties du lavabo restent dans l'axe existant ou avec adaptation limitée."
            ],
            laborTasks: [
                {
                    id: "b-vanity-prep",
                    label: "Dépose locale et préparation de la zone vanité",
                    tradeLabel: "Préparation",
                    stageLabel: "Préparation",
                    lineItemLabel: "Démolition et protection",
                    factorByAction: { replace: 0.16, addition: 0.1, removal: 0.24, finish: 0.06 },
                    note: "Protection, dépose ciblée et préparation locale de la zone vanité."
                },
                {
                    id: "b-vanity-install",
                    label: "Pose, niveau et ajustement de la vanité",
                    tradeLabel: "Installation",
                    stageLabel: "Installation",
                    lineItemLabel: "Installation meuble lavabo",
                    quantityMode: "bathroom-vanity-config",
                    factorByAction: { replace: 1, addition: 1.05, removal: 0.18, finish: 0.24 },
                    note: "Pose, fixation, aplomb et ajustements du meuble lavabo visé."
                },
                {
                    id: "b-vanity-plumbing",
                    label: "Adaptation des raccordements de la vanité",
                    tradeLabel: "Plomberie",
                    stageLabel: "Raccordements",
                    lineItemLabel: "Plomberie",
                    quantityMode: "bathroom-vanity-config",
                    factorByAction: { replace: 0.45, addition: 0.5, removal: 0.22, finish: 0.12 },
                    note: "Ajustement des drains, arrivées et raccordements liés au meuble lavabo."
                },
                {
                    id: "b-vanity-finish",
                    label: "Scellement visible et retouches autour de la vanité",
                    tradeLabel: "Finition",
                    stageLabel: "Finition",
                    lineItemLabel: "Verre et finition",
                    factorByAction: { replace: 0.12, addition: 0.14, removal: 0.08, finish: 0.18 },
                    note: "Scellement, accessoires visibles et retouches locales autour de la vanité."
                }
            ]
        },
        Lavabo: {
            assumptions: [
                "Le type de lavabo retenu demeure compatible avec le meuble ou le comptoir choisi."
            ],
            laborTasks: [
                {
                    id: "b-sink-install",
                    label: "Pose et ajustement du lavabo",
                    tradeLabel: "Installation",
                    stageLabel: "Installation",
                    lineItemLabel: "Installation meuble lavabo",
                    factorByAction: { replace: 0.22, addition: 0.28, removal: 0.1, finish: 0.08 },
                    note: "Centrage, scellement et ajustement du lavabo dans l'assemblage visé."
                },
                {
                    id: "b-sink-plumbing",
                    label: "Raccordement du lavabo",
                    tradeLabel: "Plomberie",
                    stageLabel: "Raccordements",
                    lineItemLabel: "Plomberie",
                    factorByAction: { replace: 0.35, addition: 0.42, removal: 0.18, finish: 0.1 },
                    note: "Raccordement, étanchéité et essai des composantes du lavabo."
                }
            ]
        },
        "Comptoir lavabo": {
            assumptions: [
                "Le support du comptoir est adéquat et ne nécessite pas de renfort majeur."
            ],
            laborTasks: [
                {
                    id: "b-vanity-countertop-install",
                    label: "Pose ciblée du comptoir lavabo",
                    tradeLabel: "Installation",
                    stageLabel: "Installation",
                    lineItemLabel: "Installation meuble lavabo",
                    factorByAction: { replace: 0.4, addition: 0.48, removal: 0.12, finish: 0.12 },
                    note: "Pose, ajustement et scellement du comptoir lavabo dans la zone visée."
                },
                {
                    id: "b-vanity-countertop-finish",
                    label: "Finitions périphériques du comptoir lavabo",
                    tradeLabel: "Finition",
                    stageLabel: "Finition",
                    lineItemLabel: "Verre et finition",
                    factorByAction: { replace: 0.08, addition: 0.1, removal: 0.06, finish: 0.12 },
                    note: "Finitions visibles, joints et retouches locales autour du comptoir lavabo."
                }
            ]
        },
        Plancher: {
            assumptions: [
                "Le calcul suppose une reprise locale du support sans réfection complète du sous-plancher.",
                "Les seuils et transitions sont standard sauf mention contraire."
            ],
            laborTasks: [
                {
                    id: "b-floor-waterproof",
                    label: "Préparation et étanchéité locale du sol",
                    tradeLabel: "Étanchéité",
                    stageLabel: "Préparation",
                    lineItemLabel: "Étanchéité",
                    factorByAction: { replace: 0.12, addition: 0.14, removal: 0.08, finish: 0.08 },
                    note: "Préparation locale du support et reprise d'étanchéité au plancher au besoin."
                },
                {
                    id: "b-floor-tiling",
                    label: "Pose ciblée de la céramique de sol",
                    tradeLabel: "Carrelage",
                    stageLabel: "Installation",
                    lineItemLabel: "Pose céramique",
                    quantityMode: "bathroom-floor-tile-share",
                    factorByAction: { replace: 0.35, addition: 0.42, removal: 0.18, finish: 0.16 },
                    note: "Pose, coupes, joints et finitions de la céramique de sol."
                },
                {
                    id: "b-floor-membrane",
                    label: "Accessoires techniques de support au plancher",
                    tradeLabel: "Préparation",
                    stageLabel: "Préparation",
                    lineItemLabel: "Membrane anti-fracture",
                    factorByAction: { replace: 1, addition: 1, removal: 0.3, finish: 0 },
                    condition: ({ sourceItem }) => (sourceItem?.high || 0) > 0,
                    note: "Membrane technique maintenue lorsqu'elle fait partie du scénario de pose."
                },
                {
                    id: "b-floor-leveling",
                    label: "Nivellement local du support de sol",
                    tradeLabel: "Préparation",
                    stageLabel: "Préparation",
                    lineItemLabel: "Nivellement sous-plancher",
                    factorByAction: { replace: 1, addition: 1, removal: 0.35, finish: 0 },
                    condition: ({ sourceItem }) => (sourceItem?.high || 0) > 0,
                    note: "Nivellement local conservé si requis par le scénario de pose mesuré."
                },
                {
                    id: "b-floor-heated",
                    label: "Membrane chauffante existante dans le scénario",
                    tradeLabel: "Électricité",
                    stageLabel: "Préparation",
                    lineItemLabel: "Membrane plancher chauffant",
                    factorByAction: { replace: 1, addition: 1, removal: 0.2, finish: 0 },
                    condition: ({ sourceItem }) => (sourceItem?.high || 0) > 0,
                    note: "Membrane chauffante maintenue si incluse dans la portée de pose active."
                }
            ]
        },
        "Tuiles murales": {
            assumptions: [
                "Les supports muraux restent sains hors petites corrections locales.",
                "Les découpes autour des sorties existantes demeurent standard."
            ],
            laborTasks: [
                {
                    id: "b-wall-waterproof",
                    label: "Étanchéité locale des murs visés",
                    tradeLabel: "Étanchéité",
                    stageLabel: "Préparation",
                    lineItemLabel: "Étanchéité",
                    factorByAction: { replace: 0.25, addition: 0.3, removal: 0.12, finish: 0.1 },
                    note: "Préparation et reprise d'étanchéité ciblée derrière les nouvelles tuiles murales."
                },
                {
                    id: "b-wall-tiling",
                    label: "Pose ciblée de la céramique murale",
                    tradeLabel: "Carrelage",
                    stageLabel: "Installation",
                    lineItemLabel: "Pose céramique",
                    quantityMode: "bathroom-wall-tile-share",
                    factorByAction: { replace: 0.48, addition: 0.56, removal: 0.22, finish: 0.18 },
                    note: "Pose, coupes, joints et alignement de la céramique murale."
                },
                {
                    id: "b-wall-niche",
                    label: "Traitement des niches et détails de mur",
                    tradeLabel: "Carrelage",
                    stageLabel: "Finition",
                    lineItemLabel: "Niche céramique",
                    factorByAction: { replace: 0.65, addition: 1, removal: 0.25, finish: 0 },
                    condition: ({ sourceItem }) => (sourceItem?.high || 0) > 0,
                    note: "Niches incluses si la portée mesurée du projet en comporte déjà."
                },
                {
                    id: "b-wall-cuts",
                    label: "Coupes, seuils et raccords muraux",
                    tradeLabel: "Carrelage",
                    stageLabel: "Finition",
                    lineItemLabel: "Coupes et transitions",
                    factorByAction: { replace: 0.35, addition: 0.4, removal: 0.18, finish: 0.16 },
                    note: "Coupes spéciales, seuils et transitions liées aux tuiles murales visées."
                }
            ]
        },
        Douche: {
            assumptions: [
                "Aucune moisissure, pourriture ni reprise majeure de structure dans la zone humide n'est incluse.",
                "La bonde et la pente générale restent compatibles avec l'intervention visée."
            ],
            laborTasks: [
                {
                    id: "b-shower-prep",
                    label: "Dépose locale et protection de la zone douche",
                    tradeLabel: "Préparation",
                    stageLabel: "Préparation",
                    lineItemLabel: "Démolition et protection",
                    factorByAction: { replace: 0.18, addition: 0.12, removal: 0.28, finish: 0.06 },
                    note: "Protection locale et préparation de la zone humide visée."
                },
                {
                    id: "b-shower-waterproof",
                    label: "Réfection ciblée de l'étanchéité de douche",
                    tradeLabel: "Étanchéité",
                    stageLabel: "Préparation",
                    lineItemLabel: "Étanchéité",
                    quantityMode: "bathroom-shower-waterproof-share",
                    factorByAction: { replace: 0.75, addition: 0.82, removal: 0.22, finish: 0.24 },
                    note: "Étanchéité des surfaces de douche touchées par la modification."
                },
                {
                    id: "b-shower-tiling",
                    label: "Pose ciblée des surfaces de douche",
                    tradeLabel: "Carrelage",
                    stageLabel: "Installation",
                    lineItemLabel: "Pose céramique",
                    quantityMode: "bathroom-shower-tile-share",
                    factorByAction: { replace: 0.7, addition: 0.78, removal: 0.22, finish: 0.18 },
                    note: "Pose, coupes, joints et finitions des surfaces carrelées de douche."
                },
                {
                    id: "b-shower-plumbing",
                    label: "Ajustement des raccordements de douche",
                    tradeLabel: "Plomberie",
                    stageLabel: "Raccordements",
                    lineItemLabel: "Plomberie",
                    factorByAction: { replace: 0.45, addition: 0.52, removal: 0.22, finish: 0.12 },
                    note: "Ajustements ciblés de la robinetterie, drain et composantes de douche."
                },
                {
                    id: "b-shower-finish",
                    label: "Verre, accessoires et finitions de douche",
                    tradeLabel: "Finition",
                    stageLabel: "Finition",
                    lineItemLabel: "Verre et finition",
                    factorByAction: { replace: 0.55, addition: 0.62, removal: 0.18, finish: 0.18 },
                    note: "Scellement, verre, accessoires et finition visible autour de la douche."
                }
            ]
        },
        Bain: {
            assumptions: [
                "Le tablier et les raccords principaux du bain sont accessibles sans reprise majeure cachée."
            ],
            laborTasks: [
                {
                    id: "b-bath-prep",
                    label: "Protection locale et dépose autour du bain",
                    tradeLabel: "Préparation",
                    stageLabel: "Préparation",
                    lineItemLabel: "Démolition et protection",
                    factorByAction: { replace: 0.14, addition: 0.1, removal: 0.2, finish: 0.05 },
                    note: "Protection et préparation locale de la zone bain."
                },
                {
                    id: "b-bath-plumbing",
                    label: "Ajustement des raccordements de bain",
                    tradeLabel: "Plomberie",
                    stageLabel: "Raccordements",
                    lineItemLabel: "Plomberie",
                    factorByAction: { replace: 0.35, addition: 0.42, removal: 0.18, finish: 0.1 },
                    note: "Raccordements, accessoires et validation fonctionnelle du bain."
                },
                {
                    id: "b-bath-finish",
                    label: "Finitions périphériques du bain",
                    tradeLabel: "Finition",
                    stageLabel: "Finition",
                    lineItemLabel: "Verre et finition",
                    factorByAction: { replace: 0.18, addition: 0.22, removal: 0.1, finish: 0.14 },
                    note: "Finitions locales et reprises visibles autour du bain."
                }
            ]
        },
        Robinetterie: {
            assumptions: [
                "Les valves, excentriques et raccords existants demeurent compatibles avec la nouvelle robinetterie.",
                "Le remplacement vise les points actuels sans relocalisation complète des conduites."
            ],
            laborTasks: [
                {
                    id: "b-faucet-plumbing",
                    label: "Remplacement ciblé de la robinetterie sanitaire",
                    tradeLabel: "Plomberie",
                    stageLabel: "Raccordements",
                    lineItemLabel: "Plomberie",
                    factorByAction: { replace: 0.22, addition: 0.28, removal: 0.16, finish: 0.1 },
                    note: "Dépose, raccordement, mise en service et test d'étanchéité de la robinetterie."
                },
                {
                    id: "b-faucet-finish",
                    label: "Scellement et accessoires visibles",
                    tradeLabel: "Finition",
                    stageLabel: "Finition",
                    lineItemLabel: "Verre et finition",
                    factorByAction: { replace: 0.05, addition: 0.08, removal: 0.04, finish: 0.08 },
                    note: "Scellement, garnitures et ajustements visibles autour de la robinetterie."
                }
            ]
        },
        Éclairage: {
            assumptions: [
                "Les circuits existants et la ventilation demeurent compatibles avec la modification visée."
            ],
            laborTasks: [
                {
                    id: "b-lighting-electrical",
                    label: "Remplacement ou ajout ciblé des luminaires",
                    tradeLabel: "Électricité",
                    stageLabel: "Raccordements",
                    lineItemLabel: "Électricité",
                    factorByAction: { replace: 0.55, addition: 0.62, removal: 0.24, finish: 0.18 },
                    note: "Raccordement, fixation et validation des luminaires ou sorties visés."
                }
            ]
        },
        Toilettes: {
            assumptions: [
                "La bride et l'évacuation existantes sont réutilisables sans reprise lourde."
            ],
            laborTasks: [
                {
                    id: "b-toilet-prep",
                    label: "Dépose locale de la toilette et préparation",
                    tradeLabel: "Préparation",
                    stageLabel: "Préparation",
                    lineItemLabel: "Démolition et protection",
                    factorByAction: { replace: 0.12, addition: 0.08, removal: 0.18, finish: 0.04 },
                    note: "Dépose locale, protection et préparation du point de raccordement de la toilette."
                },
                {
                    id: "b-toilet-plumbing",
                    label: "Pose et raccordement de la toilette",
                    tradeLabel: "Plomberie",
                    stageLabel: "Raccordements",
                    lineItemLabel: "Plomberie",
                    factorByAction: { replace: 0.3, addition: 0.36, removal: 0.18, finish: 0.08 },
                    note: "Pose, scellement et mise en service de la toilette visée."
                }
            ]
        },
        "Couleur générale": {
            assumptions: [
                "Les retouches visent l'enveloppe visible, sans reprise complète d'une salle de bain entière."
            ],
            laborTasks: [
                {
                    id: "b-color-finish",
                    label: "Préparation locale et retouches de finition",
                    tradeLabel: "Finition",
                    stageLabel: "Finition",
                    lineItemLabel: "Verre et finition",
                    factorByAction: { replace: 0.45, addition: 0.45, removal: 0.12, finish: 0.52 },
                    note: "Préparation locale, application de finition et retouches sur l'enveloppe conservée."
                }
            ]
        }
    }
};

const COMBINATION_RULES = {
    kitchen: [
        {
            id: "k-countertop-sink-coordination",
            requiredElements: ["Comptoirs", "Évier"],
            label: "Coordination gabarit, percements et scellement",
            tradeLabel: "Surfaces",
            stageLabel: "Coordination",
            lineItemLabel: "Installation comptoirs",
            quantityMode: "kitchen-countertop-cutout-share",
            factorByAction: { replace: 0.16, addition: 0.2, removal: 0.08, finish: 0.08 },
            hiddenWork: true,
            note: "Coordination du gabarit, des percements et du scellement entre comptoir et évier."
        },
        {
            id: "k-countertop-faucet-coordination",
            requiredElements: ["Comptoirs", "Robinetterie"],
            label: "Percements et scellement autour de la robinetterie",
            tradeLabel: "Surfaces",
            stageLabel: "Coordination",
            lineItemLabel: "Installation comptoirs",
            quantityMode: "kitchen-countertop-cutout-share",
            factorByAction: { replace: 0.12, addition: 0.16, removal: 0.06, finish: 0.06 },
            hiddenWork: true,
            note: "Ajustements de percement, gabarit et scellement au droit de la robinetterie."
        },
        {
            id: "k-cabinets-countertop-level",
            requiredElements: ["Armoires", "Comptoirs"],
            label: "Mise à niveau des armoires avant gabarit",
            tradeLabel: "Ébénisterie",
            stageLabel: "Coordination",
            lineItemLabel: "Installation armoires",
            factorByAction: { replace: 0.12, addition: 0.14, removal: 0.06, finish: 0.04 },
            hiddenWork: true,
            note: "Ajustements d'aplomb et de support nécessaires avant le gabarit du nouveau comptoir."
        },
        {
            id: "k-backsplash-existing-countertop",
            requiredElements: ["Dosseret"],
            excludedElements: ["Comptoirs"],
            label: "Protection et fermeture sur comptoir conservé",
            tradeLabel: "Finition",
            stageLabel: "Coordination",
            lineItemLabel: "Finition chantier",
            factorByAction: { replace: 0.08, addition: 0.1, removal: 0.04, finish: 0.08 },
            hiddenWork: true,
            note: "Protection du comptoir conservé et fermeture des joints en rive du nouveau dosseret."
        },
        {
            id: "k-floor-cabinets-transitions",
            requiredElements: ["Plancher", "Armoires"],
            label: "Transitions plancher, plinthes et coups de pied",
            tradeLabel: "Finition",
            stageLabel: "Coordination",
            lineItemLabel: "Finition chantier",
            factorByAction: { replace: 0.12, addition: 0.14, removal: 0.06, finish: 0.08 },
            hiddenWork: true,
            note: "Ajustements des transitions visibles au pourtour des armoires et coups de pied."
        }
    ],
    bathroom: [
        {
            id: "b-shower-wall-waterproof-overlap",
            requiredElements: ["Douche", "Tuiles murales"],
            label: "Chevauchement membrane et temps de séchage en zone humide",
            tradeLabel: "Étanchéité",
            stageLabel: "Coordination",
            lineItemLabel: "Étanchéité",
            factorByAction: { replace: 0.18, addition: 0.22, removal: 0.1, finish: 0.1 },
            hiddenWork: true,
            note: "Coordination des recouvrements de membrane et du séchage en zone humide."
        },
        {
            id: "b-vanity-sink-seal",
            requiredElements: ["Meuble lavabo", "Lavabo"],
            label: "Découpe, centrage et scellement du lavabo",
            tradeLabel: "Installation",
            stageLabel: "Coordination",
            lineItemLabel: "Installation meuble lavabo",
            quantityMode: "bathroom-vanity-config",
            factorByAction: { replace: 0.14, addition: 0.18, removal: 0.08, finish: 0.08 },
            hiddenWork: true,
            note: "Coordination de découpe, centrage et scellement entre le meuble et le lavabo."
        },
        {
            id: "b-vanity-countertop-seal",
            requiredElements: ["Meuble lavabo", "Comptoir lavabo"],
            label: "Alignement et scellement entre vanité et comptoir",
            tradeLabel: "Installation",
            stageLabel: "Coordination",
            lineItemLabel: "Installation meuble lavabo",
            quantityMode: "bathroom-vanity-config",
            factorByAction: { replace: 0.12, addition: 0.16, removal: 0.06, finish: 0.08 },
            hiddenWork: true,
            note: "Ajustement des appuis, alignement et scellement du comptoir sur la vanité."
        },
        {
            id: "b-floor-wall-transitions",
            requiredElements: ["Plancher", "Tuiles murales"],
            label: "Seuils, coupes et raccords sol/mur",
            tradeLabel: "Carrelage",
            stageLabel: "Coordination",
            lineItemLabel: "Coupes et transitions",
            quantityMode: "bathroom-floor-wall-transition-share",
            factorByAction: { replace: 0.28, addition: 0.34, removal: 0.12, finish: 0.12 },
            hiddenWork: true,
            note: "Seuils, alignement des joints et raccords sol/mur au droit des surfaces conservées."
        },
        {
            id: "b-shower-fixture-valves",
            requiredElements: ["Douche", "Robinetterie"],
            label: "Ajustement valves, garnitures et profondeur de pose",
            tradeLabel: "Plomberie",
            stageLabel: "Coordination",
            lineItemLabel: "Plomberie",
            factorByAction: { replace: 0.12, addition: 0.16, removal: 0.06, finish: 0.08 },
            hiddenWork: true,
            note: "Ajustement des valves, garnitures et profondeur de pose dans la douche."
        }
    ]
};

function buildMaterialTasks({ roomKind, scopedElements, materialItems = [], resolvedMaterialSelections = {} }) {
    const availableItems = new Map((Array.isArray(materialItems) ? materialItems : []).map((item) => [item.label, item]));

    return scopedElements.flatMap((elementName) => {
        const materialLabels = resolveMaterialLabelsForElement(roomKind, elementName);

        if (materialLabels.length > 0) {
            return materialLabels
                .map((label) => availableItems.get(label))
                .filter(Boolean)
                .map((item, index) => ({
                    id: `${roomKind}-${elementName}-${item.label}-${index}`,
                    kind: "material",
                    element: elementName,
                    label: item.label,
                    tradeLabel: "Matériaux",
                    stageLabel: "Approvisionnement",
                    dependencies: [],
                    hiddenWork: false,
                    pricingLabel: item.label,
                    note: item.note || (resolvedMaterialSelections?.[elementName] ? `${elementName}: ${resolvedMaterialSelections[elementName]}` : ""),
                    low: item.low || 0,
                    high: item.high || 0
                }));
        }

        return [];
    });
}

function resolveMaterialLabelsForElement(roomKind, elementName) {
    if (roomKind === "kitchen") {
        const map = {
            Armoires: ["Armoires", "Poignées"],
            Comptoirs: ["Comptoirs"],
            Dosseret: ["Dosseret"],
            Plancher: ["Plancher"],
            Évier: ["Évier"],
            Robinetterie: ["Robinetterie"],
            Éclairage: ["Éclairage"],
            Poignées: ["Poignées"],
            "Cuisinière / Plaque": ["Cuisinière / Plaque"],
            Réfrigérateur: ["Réfrigérateur"]
        };

        return map[elementName] || [];
    }

    const map = {
        "Meuble lavabo": ["Meuble lavabo avec évier intégré", "Base de meuble lavabo", "Base de comptoir suspendu"],
        Lavabo: ["Matériau lavabo", "Type de lavabo"],
        "Comptoir lavabo": ["Comptoir meuble lavabo"],
        Plancher: ["Tuiles de sol"],
        "Tuiles murales": ["Tuiles murales"],
        Douche: ["Douche"],
        Bain: ["Bain"],
        Robinetterie: ["Robinetterie"],
        Toilettes: ["Toilette"],
        Éclairage: ["Éclairage"]
    };

    return map[elementName] || [];
}

function inferBathroomSinkCount(materialItems = [], resolvedMaterialSelections = {}) {
    const notePool = [
        ...((Array.isArray(materialItems) ? materialItems : []).map((item) => item?.note || "")),
        resolvedMaterialSelections?.Lavabo || "",
        resolvedMaterialSelections?.["Meuble lavabo"] || ""
    ].join(" ").toLowerCase();

    return /x2|double|deux/.test(notePool) ? 2 : 1;
}

function buildQuantityContext({ roomKind, estimateSource = null, materialItems = [], resolvedMaterialSelections = {} }) {
    const tileProject = estimateSource?.tileProject || null;
    const countertopProject = estimateSource?.countertopProject || null;
    const sinkCount = roomKind === "bathroom"
        ? inferBathroomSinkCount(materialItems, resolvedMaterialSelections)
        : 1;

    return {
        sinkCount,
        countertopInstalledAreaSqFt: Number(countertopProject?.totalInstalledAreaSqFt) || 0,
        countertopBilledAreaSqFt: Number(countertopProject?.billedAreaSqFt) || 0,
        countertopIslandAreaSqFt: Number(countertopProject?.islandAreaSqFt) || 0,
        backsplashAreaSqFt: Number(tileProject?.backsplashAreaSqFt) || 0,
        kitchenFloorAreaSqFt: Number(tileProject?.floorAreaSqFt) || 0,
        bathroomWallAreaSqFt: Number(tileProject?.wallAreaSqFt) || 0,
        bathroomFloorAreaSqFt: Number(tileProject?.floorAreaSqFt) || 0,
        bathroomShowerWallAreaSqFt: Number(tileProject?.showerWallAreaSqFt) || 0,
        bathroomNicheCount: Number(tileProject?.nicheCount) || 0,
        measurementSummary: uniqueStrings([
            countertopProject?.billedAreaSqFt ? `${Math.round(countertopProject.billedAreaSqFt)} pi² comptoirs facturables` : "",
            tileProject?.backsplashAreaSqFt ? `${Math.round(tileProject.backsplashAreaSqFt)} pi² dosseret` : "",
            tileProject?.wallAreaSqFt ? `${Math.round(tileProject.wallAreaSqFt)} pi² tuiles murales` : "",
            tileProject?.floorAreaSqFt ? `${Math.round(tileProject.floorAreaSqFt)} pi² plancher` : "",
            tileProject?.showerWallAreaSqFt ? `${Math.round(tileProject.showerWallAreaSqFt)} pi² zone douche` : "",
            sinkCount > 1 ? `${sinkCount} postes lavabo` : ""
        ])
    };
}

function computeQuantityMultiplier({ quantityMode, roomKind, actionKind, quantityContext, baseFactor }) {
    const safeBaseFactor = Number(baseFactor) || 0.01;
    const totalBathroomTileArea = quantityContext.bathroomWallAreaSqFt + quantityContext.bathroomFloorAreaSqFt;

    switch (quantityMode) {
        case "kitchen-countertop-area": {
            if (quantityContext.countertopInstalledAreaSqFt >= 55) {
                return 1.14;
            }

            if (quantityContext.countertopInstalledAreaSqFt >= 35) {
                return 1.06;
            }

            return 0.94;
        }
        case "kitchen-countertop-cutout-share": {
            if (quantityContext.countertopIslandAreaSqFt >= 10 || quantityContext.countertopBilledAreaSqFt >= 45) {
                return 1.18;
            }

            if (quantityContext.countertopBilledAreaSqFt >= 28) {
                return 1.05;
            }

            return 0.92;
        }
        case "kitchen-backsplash-area": {
            if (quantityContext.backsplashAreaSqFt >= 28) {
                return 1.12;
            }

            if (quantityContext.backsplashAreaSqFt > 0 && quantityContext.backsplashAreaSqFt <= 16) {
                return 0.9;
            }

            return 1;
        }
        case "kitchen-floor-area": {
            if (quantityContext.kitchenFloorAreaSqFt >= 80) {
                return 1.12;
            }

            if (quantityContext.kitchenFloorAreaSqFt > 0 && quantityContext.kitchenFloorAreaSqFt <= 35) {
                return 0.88;
            }

            return 1;
        }
        case "bathroom-floor-tile-share": {
            const share = totalBathroomTileArea > 0 ? quantityContext.bathroomFloorAreaSqFt / totalBathroomTileArea : 0;
            const desiredFactor = clampNumber(share > 0 ? share * 1.18 : baseFactor, 0.18, 0.48);
            return desiredFactor / safeBaseFactor;
        }
        case "bathroom-wall-tile-share": {
            const share = totalBathroomTileArea > 0 ? quantityContext.bathroomWallAreaSqFt / totalBathroomTileArea : 0;
            const desiredFactor = clampNumber(share > 0 ? share * 0.96 : baseFactor, 0.28, 0.68);
            return desiredFactor / safeBaseFactor;
        }
        case "bathroom-shower-waterproof-share": {
            const share = quantityContext.bathroomWallAreaSqFt > 0 ? quantityContext.bathroomShowerWallAreaSqFt / quantityContext.bathroomWallAreaSqFt : 0;
            const desiredFactor = clampNumber(share > 0 ? 0.38 + (share * 0.7) : baseFactor, 0.32, 0.88);
            return desiredFactor / safeBaseFactor;
        }
        case "bathroom-shower-tile-share": {
            const share = quantityContext.bathroomWallAreaSqFt > 0 ? quantityContext.bathroomShowerWallAreaSqFt / quantityContext.bathroomWallAreaSqFt : 0;
            const desiredFactor = clampNumber(share > 0 ? 0.26 + (share * 0.82) : baseFactor, 0.28, 0.86);
            return desiredFactor / safeBaseFactor;
        }
        case "bathroom-floor-wall-transition-share": {
            const combinedArea = quantityContext.bathroomWallAreaSqFt + quantityContext.bathroomFloorAreaSqFt;
            const desiredFactor = clampNumber(combinedArea > 0 ? 0.16 + Math.min(combinedArea / 220, 0.22) : baseFactor, 0.14, 0.38);
            return desiredFactor / safeBaseFactor;
        }
        case "bathroom-vanity-config": {
            if (quantityContext.sinkCount > 1) {
                return actionKind === "addition" ? 1.16 : 1.1;
            }

            return 1;
        }
        default:
            return 1;
    }
}

function appendQuantityContextToNote(note = "", { quantityMode, quantityContext, actionKind }) {
    const measurementNoteMap = {
        "kitchen-countertop-area": quantityContext.countertopInstalledAreaSqFt > 0
            ? `${Math.round(quantityContext.countertopInstalledAreaSqFt)} pi² installés${quantityContext.countertopBilledAreaSqFt > 0 ? ` • ${Math.round(quantityContext.countertopBilledAreaSqFt)} pi² facturables` : ""}`
            : "",
        "kitchen-countertop-cutout-share": quantityContext.countertopBilledAreaSqFt > 0
            ? `${Math.round(quantityContext.countertopBilledAreaSqFt)} pi² comptoirs facturables${quantityContext.countertopIslandAreaSqFt > 0 ? ` • îlot ${Math.round(quantityContext.countertopIslandAreaSqFt)} pi²` : ""}`
            : "",
        "kitchen-backsplash-area": quantityContext.backsplashAreaSqFt > 0 ? `${Math.round(quantityContext.backsplashAreaSqFt)} pi² dosseret` : "",
        "kitchen-floor-area": quantityContext.kitchenFloorAreaSqFt > 0 ? `${Math.round(quantityContext.kitchenFloorAreaSqFt)} pi² plancher` : "",
        "bathroom-floor-tile-share": quantityContext.bathroomFloorAreaSqFt > 0 ? `${Math.round(quantityContext.bathroomFloorAreaSqFt)} pi² plancher` : "",
        "bathroom-wall-tile-share": quantityContext.bathroomWallAreaSqFt > 0 ? `${Math.round(quantityContext.bathroomWallAreaSqFt)} pi² tuiles murales` : "",
        "bathroom-shower-waterproof-share": quantityContext.bathroomShowerWallAreaSqFt > 0 ? `${Math.round(quantityContext.bathroomShowerWallAreaSqFt)} pi² zone humide` : "",
        "bathroom-shower-tile-share": quantityContext.bathroomShowerWallAreaSqFt > 0
            ? `${Math.round(quantityContext.bathroomShowerWallAreaSqFt)} pi² douche${quantityContext.bathroomNicheCount > 0 ? ` • ${quantityContext.bathroomNicheCount} niche${quantityContext.bathroomNicheCount > 1 ? "s" : ""}` : ""}`
            : "",
        "bathroom-floor-wall-transition-share": quantityContext.bathroomWallAreaSqFt > 0 || quantityContext.bathroomFloorAreaSqFt > 0
            ? `${Math.round(quantityContext.bathroomWallAreaSqFt)} pi² murs • ${Math.round(quantityContext.bathroomFloorAreaSqFt)} pi² sol`
            : "",
        "bathroom-vanity-config": quantityContext.sinkCount > 1
            ? `${quantityContext.sinkCount} postes lavabo${actionKind === "addition" ? " • ajout coordonné" : ""}`
            : ""
    };
    const measurementNote = measurementNoteMap[quantityMode] || "";

    return uniqueStrings([note, measurementNote]).join(" • ");
}

function buildLaborTasks({ roomKind, scopedElements, elementProfiles = new Map(), estimateSource, actionProfile, targetedSinkPlumbingLaborRange = null, quantityContext }) {
    const catalog = ELEMENT_TASK_CATALOG[roomKind] || {};
    const actionKind = getActionKind(actionProfile);
    const availableLaborItems = new Map((Array.isArray(estimateSource?.laborItems) ? estimateSource.laborItems : []).map((item) => [item.label, item]));
    const tasks = [];

    scopedElements.forEach((elementName) => {
        const elementConfig = catalog[elementName];
        const elementProfile = elementProfiles.get(elementName) || {};
        const laborMultiplier = Number.isFinite(elementProfile.laborMultiplier) ? elementProfile.laborMultiplier : 1;

        (elementConfig?.laborTasks || []).forEach((task) => {
            const sourceItem = availableLaborItems.get(task.lineItemLabel);

            if (!sourceItem) {
                return;
            }

            if (typeof task.condition === "function" && !task.condition({
                roomKind,
                elementName,
                actionKind,
                sourceItem,
                scopedElements
            })) {
                return;
            }

            const taskFactor = resolveTaskFactor(task, actionKind);
            const quantityMultiplier = computeQuantityMultiplier({
                quantityMode: task.quantityMode,
                roomKind,
                actionKind,
                quantityContext,
                baseFactor: taskFactor
            });

            if (taskFactor <= 0 && !task.useTargetedSinkRange) {
                return;
            }

            const baseRange = task.useTargetedSinkRange && task.lineItemLabel === "Plomberie" && targetedSinkPlumbingLaborRange
                ? targetedSinkPlumbingLaborRange
                : sourceItem;
            const effectiveFactor = task.useTargetedSinkRange ? taskFactor : (taskFactor * laborMultiplier * quantityMultiplier);
            const range = scaleCostRange(baseRange, effectiveFactor);

            if (range.low <= 0 && range.high <= 0) {
                return;
            }

            tasks.push({
                id: `${task.id}-${elementName}`,
                element: elementName,
                kind: "labor",
                label: task.label,
                tradeLabel: task.tradeLabel,
                stageLabel: task.stageLabel,
                pricingLabel: task.lineItemLabel,
                dependencies: uniqueStrings(task.dependencies),
                hiddenWork: Boolean(task.hiddenWork),
                note: appendQuantityContextToNote(task.note, { quantityMode: task.quantityMode, quantityContext, actionKind }),
                source: sourceItem.source || estimateSource?.supplierReference || "Référence projet",
                low: range.low,
                high: range.high
            });
        });
    });

    (COMBINATION_RULES[roomKind] || []).forEach((rule) => {
        const scopedSet = new Set(scopedElements);

        if (!matchesElements(rule.requiredElements, scopedElements)) {
            return;
        }

        if (Array.isArray(rule.excludedElements) && rule.excludedElements.some((elementName) => scopedSet.has(elementName))) {
            return;
        }

        const sourceItem = availableLaborItems.get(rule.lineItemLabel);

        if (!sourceItem) {
            return;
        }

        const taskFactor = resolveTaskFactor(rule, actionKind);
        const quantityMultiplier = computeQuantityMultiplier({
            quantityMode: rule.quantityMode,
            roomKind,
            actionKind,
            quantityContext,
            baseFactor: taskFactor
        });
        const averageMultiplier = scopedElements.length > 0
            ? scopedElements.reduce((sum, elementName) => sum + (elementProfiles.get(elementName)?.laborMultiplier || 1), 0) / scopedElements.length
            : 1;
        const range = scaleCostRange(sourceItem, taskFactor * averageMultiplier * quantityMultiplier);

        if (range.low <= 0 && range.high <= 0) {
            return;
        }

        tasks.push({
            id: rule.id,
            element: rule.requiredElements.join(" + "),
            kind: "labor",
            label: rule.label,
            tradeLabel: rule.tradeLabel,
            stageLabel: rule.stageLabel,
            pricingLabel: rule.lineItemLabel,
            dependencies: uniqueStrings(rule.requiredElements),
            hiddenWork: Boolean(rule.hiddenWork),
            note: appendQuantityContextToNote(rule.note, { quantityMode: rule.quantityMode, quantityContext, actionKind }),
            source: sourceItem.source || estimateSource?.supplierReference || "Référence projet",
            low: range.low,
            high: range.high
        });
    });

    return tasks;
}

function aggregateLaborItems(tasks = []) {
    const itemMap = new Map();

    tasks.forEach((task) => {
        if (task.kind !== "labor") {
            return;
        }

        const currentEntry = itemMap.get(task.pricingLabel) || {
            label: task.pricingLabel,
            source: task.source,
            low: 0,
            high: 0,
            noteParts: [],
            relatedTasks: []
        };

        currentEntry.low += task.low || 0;
        currentEntry.high += task.high || 0;
        currentEntry.noteParts.push(task.note);
        currentEntry.relatedTasks.push(task.label);
        itemMap.set(task.pricingLabel, currentEntry);
    });

    return [...itemMap.values()].map((entry) => buildCostLineItem(
        entry.label,
        entry.source,
        createCostRange(entry.low, entry.high),
        uniqueStrings(entry.noteParts).join(" "),
        {
            relatedTasks: uniqueStrings(entry.relatedTasks)
        }
    ));
}

function buildTaskTradeSummary(tasks = []) {
    const tradeTotals = new Map();

    tasks.forEach((task) => {
        const tradeKey = task.tradeLabel || "Coordination";
        const currentEntry = tradeTotals.get(tradeKey) || createCostRange(0, 0);
        tradeTotals.set(tradeKey, createCostRange(
            currentEntry.low + (task.low || 0),
            currentEntry.high + (task.high || 0)
        ));
    });

    return [...tradeTotals.entries()]
        .map(([label, range]) => ({ label, ...range }))
        .sort((left, right) => left.label.localeCompare(right.label, "fr-CA"));
}

function buildConfidenceSummary({ roomKind, scopedElements, actionProfile, resolvedMaterialSelections = {}, hasVisualComparison = false, hiddenWorkCount = 0 }) {
    let score = 0.82;
    const actionKind = getActionKind(actionProfile);

    if (!hasVisualComparison) {
        score -= 0.08;
    }

    if (actionKind === "finish") {
        score -= 0.04;
    }

    if (actionKind === "addition") {
        score -= 0.03;
    }

    if (roomKind === "bathroom" && (scopedElements.includes("Douche") || scopedElements.includes("Tuiles murales"))) {
        score -= 0.04;
    }

    if (hiddenWorkCount >= 3) {
        score -= 0.05;
    } else if (hiddenWorkCount > 0) {
        score -= 0.02;
    }

    if (Object.keys(resolvedMaterialSelections || {}).length > 0) {
        score += 0.03;
    }

    const normalizedScore = clampNumber(score, 0.45, 0.94);

    return {
        score: Number(normalizedScore.toFixed(2)),
        label: normalizedScore >= 0.8
            ? "Confiance élevée"
            : normalizedScore >= 0.68
                ? "Confiance modérée"
                : "Confiance prudente",
        summary: normalizedScore >= 0.8
            ? "Portée bien cadrée par les éléments visibles et les tâches déclenchées."
            : normalizedScore >= 0.68
                ? "Portée cohérente, avec quelques ajustements cachés possibles à confirmer sur place."
                : "Portée utile pour pré-soumission, mais certains postes cachés doivent être validés sur chantier."
    };
}

export function buildRenovationTaskPlan({
    roomKind,
    scopedElements = [],
    actionProfile = null,
    elementProfiles = new Map(),
    estimateSource = null,
    resolvedMaterialSelections = {},
    materialItems = [],
    targetedSinkPlumbingLaborRange = null,
    hasVisualComparison = false
}) {
    const normalizedScopedElements = uniqueStrings(scopedElements);
    const quantityContext = buildQuantityContext({
        roomKind,
        estimateSource,
        materialItems,
        resolvedMaterialSelections
    });
    const laborTasks = buildLaborTasks({
        roomKind,
        scopedElements: normalizedScopedElements,
        elementProfiles,
        estimateSource,
        actionProfile,
        targetedSinkPlumbingLaborRange,
        quantityContext
    });
    const materialTasks = buildMaterialTasks({
        roomKind,
        scopedElements: normalizedScopedElements,
        materialItems,
        resolvedMaterialSelections
    });
    const assumptions = uniqueStrings(normalizedScopedElements.flatMap((elementName) => ELEMENT_TASK_CATALOG[roomKind]?.[elementName]?.assumptions || []));
    const hiddenWorkTasks = laborTasks.filter((task) => task.hiddenWork);
    const hiddenWorkNotes = hiddenWorkTasks.map((task) => task.label);
    const laborItems = aggregateLaborItems(laborTasks);
    const taskTradeSummary = buildTaskTradeSummary([...laborTasks, ...materialTasks]);
    const confidence = buildConfidenceSummary({
        roomKind,
        scopedElements: normalizedScopedElements,
        actionProfile,
        resolvedMaterialSelections,
        hasVisualComparison,
        hiddenWorkCount: hiddenWorkTasks.length
    });

    return {
        laborItems,
        tasks: [...laborTasks, ...materialTasks],
        laborTasks,
        materialTasks,
        hiddenWorkNotes,
        assumptions,
        taskTradeSummary,
        confidence,
        summaryLine: `${laborTasks.length} tâches de chantier sur ${taskTradeSummary.length} corps de métier${hiddenWorkTasks.length > 0 ? ` • ${hiddenWorkTasks.length} ajustement${hiddenWorkTasks.length > 1 ? "s" : ""} caché${hiddenWorkTasks.length > 1 ? "s" : ""} anticipé${hiddenWorkTasks.length > 1 ? "s" : ""}` : ""}.`,
        measurementSummary: quantityContext.measurementSummary,
        scopedMaterialLabels: uniqueStrings(normalizedScopedElements.flatMap((elementName) => resolveMaterialLabelsForElement(roomKind, elementName))),
        scopedElementsDescription: normalizedScopedElements.map((elementName) => buildElementDescriptor(elementName, resolvedMaterialSelections))
    };
}