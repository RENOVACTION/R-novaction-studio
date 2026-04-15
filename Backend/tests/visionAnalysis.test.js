const test = require("node:test");
const assert = require("node:assert/strict");

const {
    applyBusinessValidationLayer,
    buildMaterialBoardFromStructuredAnalysis,
    buildStructuredComparisonPrompt,
    buildStructuredMaterialBoardPrompt,
    buildStructuredPhotoAnalysisPrompt,
    compareStructuredAnalyses,
    normalizeStructuredProductReferenceResult,
    normalizeStructuredVisionResult,
    mergeStructuredVisionResults
} = require("../services/visionAnalysis");

test("buildMaterialBoardFromStructuredAnalysis preserves cabinet details for pricing", () => {
    const board = buildMaterialBoardFromStructuredAnalysis({
        elements: {
            Armoires: {
                label: "Armoires",
                present: true,
                description: "armoires cuisine",
                confidence: "high",
                material: "mélamine",
                color: "cachemire",
                finish: "mat",
                style: "shaker",
                count: "armoires basses 12 pi lin. • armoires hautes 9 pi lin.",
                format: "modules muraux + bases",
                notes: "Validation visuelle requise sur place"
            }
        }
    }, "kitchen");

    assert.equal(board.length, 1);
    assert.equal(board[0].categoryName, "Armoires");
    assert.match(board[0].value, /mélamine/i);
    assert.match(board[0].value, /cachemire/i);
    assert.match(board[0].value, /12 pi/i);
    assert.match(board[0].details, /modules muraux/i);
});

test("buildMaterialBoardFromStructuredAnalysis keeps appearance cues for merchant matching", () => {
    const board = buildMaterialBoardFromStructuredAnalysis({
        elements: {
            Dosseret: {
                label: "Dosseret",
                present: true,
                description: "dosseret hexagonal blanc mat",
                confidence: "high",
                material: "céramique",
                color: "blanc",
                finish: "mat",
                style: "moderne",
                pattern: "hex",
                shape: "hexagonale",
                appearanceSignature: "petites tuiles hexagonales blanches mates avec joints discrets",
                finishReflectance: "faible lustre",
                patternScale: "petit format répétitif",
                surfaceVariation: "variation tonale légère",
                edgeProfile: "arêtes nettes",
                searchKeywords: ["dosseret hexagonal blanc", "tuile mat"]
            }
        }
    }, "kitchen");

    assert.equal(board.length, 1);
    assert.equal(board[0].pattern, "hex");
    assert.equal(board[0].shape, "hexagonale");
    assert.match(board[0].appearanceSignature, /hexagonales blanches mates/i);
    assert.match(board[0].patternScale, /petit format/i);
    assert.equal(board[0].searchKeywords[0], "dosseret hexagonal blanc");
});

test("buildMaterialBoardFromStructuredAnalysis enriches sink mounting, material, and count from description", () => {
    const board = buildMaterialBoardFromStructuredAnalysis({
        elements: {
            "Évier": {
                label: "Évier",
                present: true,
                description: "évier simple inox sous plan",
                confidence: "high"
            }
        }
    }, "kitchen");

    assert.equal(board.length, 1);
    assert.equal(board[0].material, "inox");
    assert.equal(board[0].count, "simple bac");
    assert.equal(board[0].format, "sous plan");
    assert.ok(board[0].searchKeywords.some((keyword) => /evier cuisine simple bac inox/i.test(keyword)));
});

test("buildMaterialBoardFromStructuredAnalysis enriches tile format and finish from a generic description", () => {
    const board = buildMaterialBoardFromStructuredAnalysis({
        elements: {
            "Tuiles murales": {
                label: "Tuiles murales",
                present: true,
                description: "grandes tuiles murales 12x24 greige mates",
                confidence: "high"
            }
        }
    }, "bathroom");

    assert.equal(board.length, 1);
    assert.equal(board[0].format, "12x24");
    assert.equal(board[0].finish, "mat");
    assert.equal(board[0].color, "greige");
    assert.equal(board[0].pattern, "grand format");
    assert.ok(board[0].searchKeywords.some((keyword) => /12x24/i.test(keyword)));
});

test("buildMaterialBoardFromStructuredAnalysis enriches vanity and faucet cues for merchant matching", () => {
    const board = buildMaterialBoardFromStructuredAnalysis({
        elements: {
            "Meuble lavabo": {
                label: "Meuble lavabo",
                present: true,
                description: "meuble lavabo flottant en noyer avec 2 tiroirs double lavabo",
                confidence: "high"
            },
            Robinetterie: {
                label: "Robinetterie",
                present: true,
                description: "robinet noir mat col de cygne monotrou",
                confidence: "high"
            }
        }
    }, "bathroom");

    const vanityEntry = board.find((entry) => entry.categoryName === "Meuble lavabo");
    const faucetEntry = board.find((entry) => entry.categoryName === "Robinetterie");

    assert.equal(vanityEntry.format, "flottant");
    assert.equal(vanityEntry.color, "noyer");
    assert.match(vanityEntry.count, /2 tiroirs/i);
    assert.ok(vanityEntry.searchKeywords.some((keyword) => /meuble lavabo flottant/i.test(keyword)));

    assert.equal(faucetEntry.color, "noir");
    assert.equal(faucetEntry.finish, "mat");
    assert.equal(faucetEntry.style, "col de cygne");
    assert.equal(faucetEntry.format, "monotrou");
    assert.ok(faucetEntry.searchKeywords.some((keyword) => /robinet noir mat/i.test(keyword)));
});

test("buildStructuredMaterialBoardPrompt calls out merchant-ready specificity for generic categories", () => {
    const prompt = buildStructuredMaterialBoardPrompt({ roomKind: "bathroom" });

    assert.match(prompt, /For Évier or Lavabo/i);
    assert.match(prompt, /For Robinetterie, Poignées, and Éclairage/i);
    assert.match(prompt, /For Meuble lavabo, Miroir, and Pharmacie/i);
    assert.match(prompt, /For Dosseret, Tuiles murales, and Plancher/i);
});

test("buildStructuredMaterialBoardPrompt distinguishes quartz counters from laminate cues", () => {
    const prompt = buildStructuredMaterialBoardPrompt({ roomKind: "kitchen" });

    assert.match(prompt, /"material":"quartz"/i);
    assert.match(prompt, /Do not default a white smooth surface to stratifie/i);
    assert.match(prompt, /sous plan sink/i);
});

test("buildStructuredPhotoAnalysisPrompt asks for slab-versus-laminate countertop discrimination", () => {
    const prompt = buildStructuredPhotoAnalysisPrompt({ roomKind: "kitchen" });

    assert.match(prompt, /Do not default a white smooth counter to stratifie/i);
    assert.match(prompt, /Use quartz or surface minerale/i);
    assert.match(prompt, /ABS edging/i);
});

test("buildStructuredComparisonPrompt also asks for merchant-usable surface details", () => {
    const prompt = buildStructuredComparisonPrompt({ roomKind: "kitchen" });

    assert.match(prompt, /For fixed renovation elements/i);
    assert.match(prompt, /For Évier or Lavabo/i);
    assert.match(prompt, /For Robinetterie, Poignées, and Éclairage/i);
    assert.match(prompt, /searchKeywords must stay short/i);
});

test("applyBusinessValidationLayer reclassifies kitchen evidence even if raw roomType says bathroom", () => {
    const result = applyBusinessValidationLayer({
        roomType: "bathroom",
        visibleProgram: "petite cuisinette murale",
        summary: "armoires et evier visibles",
        warnings: [],
        elements: {
            Armoires: {
                label: "Armoires",
                present: true,
                description: "armoires melamine cachemire",
                confidence: "high"
            },
            Comptoirs: {
                label: "Comptoirs",
                present: true,
                description: "comptoir stratifie",
                confidence: "high"
            },
            "Évier": {
                label: "Évier",
                present: true,
                description: "evier simple inox",
                confidence: "high"
            }
        }
    }, {
        roomKind: "kitchen"
    }, "comparison-after");

    assert.equal(result.roomType, "kitchenette");
    assert.equal(result.validation.effectiveRoomKind, "kitchen");
});

test("buildMaterialBoardFromStructuredAnalysis enriches cabinet standards when description is specific", () => {
    const board = buildMaterialBoardFromStructuredAnalysis({
        elements: {
            Armoires: {
                label: "Armoires",
                present: true,
                description: "armoires hautes et basses en melamine grise shaker avec poignees noires",
                confidence: "high",
                material: "",
                color: "",
                finish: "",
                style: "",
                count: "",
                format: "",
                notes: ""
            }
        }
    }, "kitchen");

    assert.match(board[0].details, /mélamine/i);
    assert.match(board[0].details, /gris/i);
    assert.match(board[0].details, /shaker/i);
    assert.match(board[0].details, /12 po/i);
    assert.match(board[0].details, /24 po/i);
    assert.match(board[0].notes, /poignées noires/i);
});

test("buildMaterialBoardFromStructuredAnalysis infers quartz when slab cues dominate", () => {
    const board = buildMaterialBoardFromStructuredAnalysis({
        elements: {
            Comptoirs: {
                label: "Comptoirs",
                present: true,
                description: "comptoir blanc avec veinage mineral leger et evier sous plan",
                confidence: "medium",
                material: "",
                color: "",
                finish: "",
                style: "",
                count: "",
                format: "",
                pattern: "",
                shape: "",
                notes: "",
                appearanceSignature: "surface blanche minerale a veinage subtil",
                edgeProfile: "arête droite",
                searchKeywords: ["comptoir blanc", "veinage leger"]
            }
        }
    }, "kitchen");

    assert.equal(board.length, 1);
    assert.equal(board[0].material, "quartz");
    assert.equal(board[0].pattern, "veiné");
    assert.equal(board[0].edgeProfile, "arête droite");
    assert.ok(board[0].searchKeywords.some((keyword) => /quartz/i.test(keyword)));
});

test("buildMaterialBoardFromStructuredAnalysis preserves laminate when postformed cues are explicit", () => {
    const board = buildMaterialBoardFromStructuredAnalysis({
        elements: {
            Comptoirs: {
                label: "Comptoirs",
                present: true,
                description: "comptoir blanc postforme avec dosseret integre et joint de stratifie visible",
                confidence: "high",
                material: "",
                color: "",
                finish: "",
                style: "",
                count: "",
                format: "",
                pattern: "",
                shape: "",
                notes: "",
                appearanceSignature: "surface blanche lisse de feuille imprimee",
                edgeProfile: "",
                searchKeywords: ["comptoir blanc", "postforme"]
            }
        }
    }, "kitchen");

    assert.equal(board.length, 1);
    assert.equal(board[0].material, "stratifie");
    assert.equal(board[0].edgeProfile, "postformé");
    assert.ok(board[0].searchKeywords.some((keyword) => /stratifie/i.test(keyword)));
});

test("applyBusinessValidationLayer flags missing faucet when sink is visible in a kitchen", () => {
    const result = applyBusinessValidationLayer({
        roomType: "kitchen",
        visibleProgram: "cuisine lineaire avec armoires, comptoir et evier visibles",
        summary: "armoires et evier visibles sur le mur principal",
        warnings: [],
        elements: {
            Armoires: {
                label: "Armoires",
                present: true,
                description: "armoires shaker blanches hautes et basses",
                confidence: "high"
            },
            Comptoirs: {
                label: "Comptoirs",
                present: true,
                description: "comptoir quartz blanc",
                confidence: "high"
            },
            "Évier": {
                label: "Évier",
                present: true,
                description: "evier simple inox",
                confidence: "high"
            },
            Robinetterie: {
                label: "Robinetterie",
                present: false,
                description: "",
                confidence: "low"
            }
        }
    }, {
        roomKind: "kitchen"
    }, "photo");

    assert.equal(result.validation.costReadiness, "manual-validation");
    assert.ok(result.validation.costGuardrails.some((issue) => issue.label === "Robinetterie"));
    assert.match(result.elements.Robinetterie.notes, /[ée]vier visible sans robinetterie fiable/i);
});

test("mergeStructuredVisionResults prefers audited kitchen detail when the audit is more specific", () => {
    const merged = mergeStructuredVisionResults({
        roomType: "kitchen",
        roomTypeConfidence: "medium",
        summary: "cuisine visible",
        cameraViewpoint: "vue depuis l'entree",
        visibleProgram: "cuisine lineaire",
        excludedObjects: [],
        absentElements: [],
        editableZones: [],
        boardScope: [],
        warnings: [],
        spatialLayout: { placements: {} },
        elements: {
            Armoires: { label: "Armoires", present: true, description: "armoires cuisine", confidence: "medium", material: "", finish: "", color: "", style: "", count: "", format: "", notes: "" },
            Dosseret: { label: "Dosseret", present: false, description: "", confidence: "low", material: "", finish: "", color: "", style: "", count: "", format: "", notes: "" },
            Robinetterie: { label: "Robinetterie", present: false, description: "", confidence: "low", material: "", finish: "", color: "", style: "", count: "", format: "", notes: "" }
        }
    }, {
        roomType: "kitchen",
        roomTypeConfidence: "high",
        summary: "audit precis cuisine",
        visibleProgram: "mur principal avec armoires, dosseret et evier",
        excludedObjects: [],
        absentElements: [],
        editableZones: [],
        boardScope: [],
        warnings: [],
        spatialLayout: { placements: {} },
        elements: {
            Armoires: { label: "Armoires", present: true, description: "armoires hautes et basses en melamine blanche shaker avec poignees noires", confidence: "high", material: "mélamine", finish: "mat", color: "blanc", style: "shaker", count: "armoires hautes et basses", format: "run mural", notes: "" },
            Dosseret: { label: "Dosseret", present: true, description: "dosseret tuile metro blanche", confidence: "medium", material: "céramique", finish: "lisse", color: "blanc", style: "métro", count: "zone entre comptoir et armoires", format: "petit format", notes: "" },
            Robinetterie: { label: "Robinetterie", present: true, description: "robinet chrome moderne col de cygne", confidence: "high", material: "chrome", finish: "brillant", color: "argent", style: "col de cygne", count: "1", format: "monotrou", notes: "" }
        }
    }, {
        roomKind: "kitchen"
    }, "photo");

    assert.match(merged.elements.Armoires.description, /melamine blanche shaker/i);
    assert.equal(merged.elements.Dosseret.present, true);
    assert.match(merged.elements.Dosseret.description, /metro blanche/i);
    assert.equal(merged.elements.Robinetterie.present, true);
    assert.match(merged.elements.Robinetterie.description, /chrome moderne/i);
});

test("normalizeStructuredVisionResult keeps bathroom wall tile, mirror, and pharmacy labels", () => {
    const normalized = normalizeStructuredVisionResult({
        roomType: "bathroom",
        roomTypeConfidence: "high",
        summary: "salle de bain contemporaine",
        elements: {
            "Tuiles murales": {
                present: true,
                description: "grandes tuiles murales 12x24 greige dans la douche",
                confidence: "high",
                material: "porcelaine",
                format: "12x24"
            },
            Miroir: {
                present: true,
                description: "miroir rectangulaire del rétro éclairé au-dessus de la vanité",
                confidence: "high"
            },
            Pharmacie: {
                present: true,
                description: "colonne de rangement en bois à côté du meuble lavabo",
                confidence: "medium"
            }
        }
    }, {
        roomKind: "bathroom"
    }, "photo");

    assert.equal(normalized.elements["Tuiles murales"].present, true);
    assert.match(normalized.elements["Tuiles murales"].description, /12x24/i);
    assert.equal(normalized.elements.Miroir.present, true);
    assert.match(normalized.elements.Miroir.description, /rétro éclairé|retro eclaire/i);
    assert.equal(normalized.elements.Pharmacie.present, true);
    assert.match(normalized.elements.Pharmacie.description, /colonne de rangement/i);
});

test("normalizeStructuredVisionResult preserves architecture cues for comparison analysis", () => {
    const normalized = normalizeStructuredVisionResult({
        roomType: "bathroom",
        roomTypeConfidence: "high",
        summary: "salle de bain claire avec fenetre au fond",
        cameraViewpoint: "vue depuis l'entree vers la vanite",
        framing: "cadrage moyen montrant la vanite, la douche et la fenetre",
        visibleProgram: "vanite au premier plan, douche a droite",
        roomShell: "piece rectangulaire etroite avec mur du fond fenetre",
        openings: {
            doors: ["porte d'entree blanche a gauche"],
            windows: ["fenetre horizontale sur le mur du fond"]
        },
        elements: {
            "Meuble lavabo": {
                present: true,
                description: "meuble lavabo flottant blanc",
                confidence: "high"
            }
        }
    }, {
        roomKind: "bathroom"
    }, "comparison-before");

    assert.match(normalized.cameraViewpoint, /vue depuis l'entree/i);
    assert.match(normalized.framing, /cadrage moyen/i);
    assert.match(normalized.roomShell, /rectangulaire/i);
    assert.equal(normalized.openings.doors.length, 1);
    assert.equal(normalized.openings.windows.length, 1);
    assert.match(normalized.openings.windows[0], /mur du fond/i);
});

test("compareStructuredAnalyses flags architecture drift when openings and camera change", () => {
    const comparison = compareStructuredAnalyses({
        roomType: "bathroom",
        summary: "salle de bain etroite avec fenetre au fond",
        cameraViewpoint: "vue depuis l'entree vers la vanite et la fenetre du fond",
        framing: "cadrage moyen montrant la porte, la douche et la fenetre",
        visibleProgram: "vanite au premier plan, douche a droite, fenetre au fond",
        roomShell: "piece rectangulaire etroite avec mur du fond fenetre",
        openings: {
            doors: ["porte d'entree pleine sur la gauche"],
            windows: ["fenetre horizontale sur le mur du fond"]
        },
        elements: {
            "Meuble lavabo": { label: "Meuble lavabo", present: true, description: "meuble lavabo flottant blanc", confidence: "high" },
            Douche: { label: "Douche", present: true, description: "douche vitree a droite", confidence: "high" }
        }
    }, {
        roomType: "bathroom",
        summary: "salle de bain plus large sans fenetre au fond",
        cameraViewpoint: "vue rapprochee centree sur la vanite",
        framing: "gros plan sur la vanite sans montrer la porte",
        visibleProgram: "vanite seule au premier plan, douche partielle",
        roomShell: "piece plus large avec mur lateral visible",
        openings: {
            doors: [],
            windows: ["petite fenetre verticale sur le mur de gauche"]
        },
        elements: {
            "Meuble lavabo": { label: "Meuble lavabo", present: true, description: "meuble lavabo flottant blanc", confidence: "high" },
            Douche: { label: "Douche", present: true, description: "douche vitree a droite", confidence: "high" }
        }
    }, "bathroom");

    assert.equal(comparison.changedElements.length, 0);
    assert.equal(comparison.architectureDrift.detected, true);
    assert.equal(comparison.architectureDrift.retryRecommended, true);
    assert.ok(comparison.architectureDrift.changedSignals.includes("camera-viewpoint"));
    assert.ok(comparison.architectureDrift.changedSignals.includes("visible-doors"));
    assert.ok(comparison.architectureDrift.changedSignals.includes("visible-windows"));
    assert.match(comparison.architectureDrift.summary, /derive architecturale/i);
});

test("compareStructuredAnalyses flags a sink line when placement changes even if descriptions stay the same", () => {
    const comparison = compareStructuredAnalyses({
        roomType: "kitchen",
        elements: {
            "Évier": { label: "Évier", present: true, description: "evier simple inox", confidence: "high" },
            Robinetterie: { label: "Robinetterie", present: true, description: "robinet chrome moderne", confidence: "high" }
        },
        spatialLayout: {
            placements: {
                "Évier": { wallRelation: "left-of-entry", alignment: "left" },
                Robinetterie: { wallRelation: "left-of-entry", alignment: "left" }
            }
        }
    }, {
        roomType: "kitchen",
        elements: {
            "Évier": { label: "Évier", present: true, description: "evier simple inox", confidence: "high" },
            Robinetterie: { label: "Robinetterie", present: true, description: "robinet chrome moderne", confidence: "high" }
        },
        spatialLayout: {
            placements: {
                "Évier": { wallRelation: "facing-entry", alignment: "center" },
                Robinetterie: { wallRelation: "facing-entry", alignment: "center" }
            }
        }
    }, "kitchen");

    assert.ok(comparison.changedElements.includes("Évier"));
    assert.ok(comparison.changedElements.includes("Robinetterie"));
    assert.ok(comparison.comparisons.some((entry) => entry.element === "Évier" && entry.placementChanged));
});

test("applyBusinessValidationLayer flags missing bathroom mirror and wall tile when vanity and shower are visible", () => {
    const result = applyBusinessValidationLayer({
        roomType: "bathroom",
        visibleProgram: "zone vanite avec douche vitree visible",
        summary: "meuble lavabo flottant et douche au fond",
        warnings: [],
        elements: {
            "Meuble lavabo": {
                label: "Meuble lavabo",
                present: true,
                description: "meuble lavabo flottant en noyer",
                confidence: "high"
            },
            Lavabo: {
                label: "Lavabo",
                present: true,
                description: "lavabo blanc simple",
                confidence: "high"
            },
            Douche: {
                label: "Douche",
                present: true,
                description: "douche vitree alcove",
                confidence: "high"
            },
            Miroir: {
                label: "Miroir",
                present: false,
                description: "",
                confidence: "low"
            },
            "Tuiles murales": {
                label: "Tuiles murales",
                present: false,
                description: "",
                confidence: "low"
            },
            "Éclairage": {
                label: "Éclairage",
                present: false,
                description: "",
                confidence: "low"
            }
        }
    }, {
        roomKind: "bathroom"
    }, "photo");

    assert.equal(result.validation.effectiveRoomKind, "bathroom");
    assert.ok(result.validation.costGuardrails.some((issue) => issue.label === "Miroir"));
    assert.ok(result.validation.costGuardrails.some((issue) => issue.label === "Tuiles murales"));
    assert.ok(result.validation.costGuardrails.some((issue) => issue.label === "Éclairage"));
    assert.match(result.elements.Miroir.notes, /miroir/i);
    assert.match(result.elements["Tuiles murales"].notes, /murs carrelés|mur derrière la vanité/i);
});

test("normalizeStructuredProductReferenceResult reclassifies a vanity even when the UI target prefers Dosseret", () => {
    const normalized = normalizeStructuredProductReferenceResult({
        productTitle: "Vanité murale 30 po avec lavabo",
        roomTypeFit: "kitchen",
        targetElement: "Dosseret",
        category: "product reference",
        summary: "vanité murale en bois clair avec lavabo intégré"
    }, {
        roomKind: "kitchen",
        preferredTargetElement: "Dosseret",
        sourceTitle: "LUXO MARBRE RELAX Vanité Murale 30 po. à 1 Tiroir, Avec Lavabo"
    });

    assert.equal(normalized.roomTypeFit, "bathroom");
    assert.equal(normalized.targetElement, "Meuble lavabo");
});

test("normalizeStructuredProductReferenceResult keeps backsplash classification even when the UI target prefers Meuble lavabo", () => {
    const normalized = normalizeStructuredProductReferenceResult({
        productTitle: "Tuile métro blanche pour dosseret",
        roomTypeFit: "bathroom",
        targetElement: "Meuble lavabo",
        category: "backsplash tile",
        summary: "tuile métro blanche brillante pour cuisine"
    }, {
        roomKind: "bathroom",
        preferredTargetElement: "Meuble lavabo",
        sourceTitle: "Tuile métro blanche lustrée pour cuisine et dosseret"
    });

    assert.equal(normalized.roomTypeFit, "kitchen");
    assert.equal(normalized.targetElement, "Dosseret");
});