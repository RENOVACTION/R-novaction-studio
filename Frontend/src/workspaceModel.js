export function readStoredUiPreferences(storageKey) {
    if (typeof window === "undefined") {
        return {};
    }

    try {
        const rawValue = window.localStorage.getItem(storageKey);
        return rawValue ? JSON.parse(rawValue) : {};
    } catch {
        return {};
    }
}

export function writeStoredUiPreferences(storageKey, nextPreferences) {
    if (typeof window === "undefined") {
        return;
    }

    try {
        window.localStorage.setItem(storageKey, JSON.stringify(nextPreferences));
    } catch {
        // Ignore persistence failures so the UI remains usable even if storage is unavailable.
    }
}

export function getActiveRoomLabel(targetRoomKind) {
    return targetRoomKind === "bathroom" ? "Salle de bain" : "Cuisine";
}

export function getActiveWorkflowLabel(generationMode) {
    if (generationMode === "submission") {
        return "Estimation et dossier";
    }

    if (generationMode === "inpaint" || generationMode === "edit" || generationMode === "modify") {
        return "Raffinements ciblés";
    }

    if (generationMode === "simple") {
        return "Brief rapide";
    }

    return "Concepts et direction";
}

export function countActiveSelections(roomSelections = {}, noPaletteOption) {
    return Object.values(roomSelections).reduce((count, value) => {
        if (Array.isArray(value)) {
            return count + value.filter((entry) => Boolean(entry) && entry !== noPaletteOption).length;
        }

        return count + (value && value !== noPaletteOption ? 1 : 0);
    }, 0);
}

export function buildAppMetrics({
    activeRoomLabel,
    activeWorkflowLabel,
    planElementCount,
    activeSelectionCount,
    projectVersionCount,
    imageCount
}) {
    return [
        { label: "Pièce active", value: activeRoomLabel },
        { label: "Étape active", value: activeWorkflowLabel },
        { label: "Éléments du plan", value: String(planElementCount) },
        { label: "Choix actifs", value: String(activeSelectionCount) },
        { label: "Versions", value: String(projectVersionCount) },
        { label: "Images", value: String(imageCount) }
    ];
}

function textForLanguage(language, frenchText, englishText) {
    return language === "en" ? englishText : frenchText;
}

export function getStudioDossierStatus({
    activeStudioDossier = null,
    hasGeneratedImageEstimate = false
} = {}) {
    const normalizedStudioDossier = activeStudioDossier && typeof activeStudioDossier === "object"
        ? activeStudioDossier
        : null;
    const dossierPendingCount = Math.max(
        Number(normalizedStudioDossier?.summary?.pendingCount || 0) || 0,
        Array.isArray(normalizedStudioDossier?.pendingItems) ? normalizedStudioDossier.pendingItems.length : 0
    );
    const hasExportVisual = Boolean(hasGeneratedImageEstimate);
    const hasClientReadyDossier = Boolean(hasExportVisual && normalizedStudioDossier && dossierPendingCount === 0);
    const hasDossierInProgress = Boolean(normalizedStudioDossier || hasExportVisual);

    return {
        activeStudioDossier: normalizedStudioDossier,
        dossierPendingCount,
        hasClientReadyDossier,
        hasDossierInProgress,
        hasExportVisual
    };
}

function findConceptDirectionContext(entries = []) {
    return entries.find((entry) => {
        const requestSummary = entry?.requestSummary || {};

        return Boolean(
            requestSummary.conceptDirection
            || requestSummary.conceptDirectionLabel
            || requestSummary.compareVariantType === "concept-direction"
            || (Array.isArray(requestSummary.compareVariantDirections) && requestSummary.compareVariantDirections.length > 0)
        );
    }) || null;
}

export function buildDecisionStages({
    activeSelectionCount = 0,
    activeWorkspacePanel = "generate",
    generationHistory = [],
    generationMode = "rich",
    generationResult = null,
    hasClientReadyDossier = false,
    hasDossierInProgress = false,
    hasEstimatePreparationReady = false,
    hasGeneratedImageEstimate = false,
    language = "fr",
    projectVersionCount = 0
} = {}) {
    const generationEntries = [
        generationResult,
        ...(Array.isArray(generationHistory) ? generationHistory : [])
    ].filter(Boolean);
    const conceptContext = findConceptDirectionContext(generationEntries);
    const selectedConceptDirectionLabel = String(
        conceptContext?.requestSummary?.conceptDirectionLabel
        || conceptContext?.requestSummary?.compareVariantLabel
        || conceptContext?.requestSummary?.conceptDirection
        || ""
    ).trim();
    const hasConceptOptions = Boolean(conceptContext);
    const hasChosenDirection = Boolean(selectedConceptDirectionLabel);
    const refinementsStarted = (
        generationMode === "edit"
        || generationMode === "inpaint"
        || generationMode === "modify"
        || generationResult?.mode === "edit"
        || generationResult?.mode === "inpaint"
    );
    const estimateStageStarted = (
        activeWorkspacePanel === "prepare-estimate"
        || activeWorkspacePanel === "studio"
        || hasEstimatePreparationReady
        || hasDossierInProgress
        || hasGeneratedImageEstimate
        || projectVersionCount > 0
    );
    const briefCompleted = activeSelectionCount >= 4 || hasConceptOptions || hasChosenDirection || refinementsStarted || estimateStageStarted;
    const conceptCompleted = hasConceptOptions || hasChosenDirection || refinementsStarted || estimateStageStarted;
    const chosenCompleted = hasChosenDirection || refinementsStarted || estimateStageStarted;
    const refinementsCompleted = refinementsStarted;
    const estimateCompleted = Boolean(hasClientReadyDossier);

    let currentStageId = "inspiration-brief";

    if (estimateStageStarted) {
        currentStageId = "estimate-dossier";
    } else if (refinementsStarted) {
        currentStageId = "precision-refinements";
    } else if (hasChosenDirection) {
        currentStageId = "chosen-direction";
    } else if (conceptCompleted || briefCompleted) {
        currentStageId = "concept-options";
    }

    const buildStatusLabel = (stageId, completed, current) => {
        if (current) {
            return textForLanguage(language, "Actuel", "Current");
        }

        if (completed) {
            return textForLanguage(language, "Prêt", "Ready");
        }

        if (stageId === "precision-refinements" && currentStageId === "estimate-dossier") {
            return textForLanguage(language, "Optionnel", "Optional");
        }

        return textForLanguage(language, "À venir", "Upcoming");
    };

    const buildStage = ({ id, index, label, detail, completed }) => {
        const current = id === currentStageId;

        return {
            id,
            index,
            label,
            detail,
            completed,
            current,
            statusLabel: buildStatusLabel(id, completed, current),
            state: current ? "active" : completed ? "done" : "pending"
        };
    };

    return [
        buildStage({
            id: "inspiration-brief",
            index: "01",
            label: textForLanguage(language, "Brief d'inspiration", "Inspiration brief"),
            detail: briefCompleted
                ? textForLanguage(language, "Les choix dominants cadrent déjà la pièce pour la suite.", "The dominant selections already frame the room for the next step.")
                : textForLanguage(language, "Fixe les choix dominants qui changent vraiment l'ambiance et le budget.", "Lock the dominant choices that materially change the mood and the budget."),
            completed: briefCompleted
        }),
        buildStage({
            id: "concept-options",
            index: "02",
            label: textForLanguage(language, "Options de concept", "Concept options"),
            detail: conceptCompleted
                ? textForLanguage(language, "Les directions comparables sont prêtes pour la décision.", "Comparable directions are ready for the decision.")
                : textForLanguage(language, "Génère les directions à partir du brief avant toute retouche.", "Generate the directions from the brief before any refinement."),
            completed: conceptCompleted
        }),
        buildStage({
            id: "chosen-direction",
            index: "03",
            label: textForLanguage(language, "Direction retenue", "Chosen direction"),
            detail: hasChosenDirection
                ? textForLanguage(language, `Direction ${selectedConceptDirectionLabel} active pour la suite.`, `The ${selectedConceptDirectionLabel} direction is active for the next step.`)
                : textForLanguage(language, "Choisis la piste la plus crédible avant les corrections localisées.", "Choose the most credible path before localized refinements."),
            completed: chosenCompleted
        }),
        buildStage({
            id: "precision-refinements",
            index: "04",
            label: textForLanguage(language, "Raffinements précis", "Precision refinements"),
            detail: refinementsCompleted
                ? textForLanguage(language, "Les corrections localisées protègent la direction retenue.", "Localized refinements are protecting the chosen direction.")
                : textForLanguage(language, "Corrige seulement les zones utiles si la pièce a encore besoin de précision.", "Correct only the useful zones if the room still needs more precision."),
            completed: refinementsCompleted
        }),
        buildStage({
            id: "estimate-dossier",
            index: "05",
            label: textForLanguage(language, "Estimé + dossier", "Estimate + dossier"),
            detail: estimateCompleted
                ? textForLanguage(language, "Le dossier est prêt pour l'export. Finalise le PDF ou compare encore les versions avant partage.", "The dossier is ready for export. Finalize the PDF or compare versions one last time before sharing.")
                : estimateStageStarted
                    ? textForLanguage(language, "Budget, brouillon PDF et version partagée sont en consolidation.", "Budget, PDF draft, and shared version are being consolidated.")
                    : textForLanguage(language, "Resserre matériaux, mesures et hypothèses avant de préparer l'export du dossier.", "Tighten materials, measurements, and assumptions before preparing the dossier export."),
            completed: estimateCompleted
        })
    ];
}

export function buildWorkflowSteps({
    planElementCount,
    activeSelectionCount,
    hasGenerationImage,
    hasEstimatePreparationReady,
    hasClientReadyDossier = false,
    hasDossierInProgress = false,
    hasGeneratedImageEstimate,
    projectVersionCount
}) {
    const plannerCompleted = planElementCount >= 4;
    const generateCompleted = Boolean(hasGenerationImage);
    const preparationCompleted = Boolean(hasEstimatePreparationReady);
    const studioCompleted = Boolean(hasClientReadyDossier);

    return [
        {
            id: "planner",
            index: "01",
            label: "Base pièce",
            actionLabel: "Ancrer le volume de départ",
            completed: plannerCompleted,
            locked: false,
            lockedReason: "",
            note: plannerCompleted
                ? `${planElementCount} repères spatiaux prêts.`
                : "Plan optionnel, mais utile pour ancrer les concepts."
        },
        {
            id: "generate",
            index: "02",
            label: "Brief + concepts",
            actionLabel: "Cadrer puis comparer les directions",
            completed: generateCompleted,
            locked: false,
            lockedReason: "",
            note: generateCompleted
                ? "Direction active prête pour affinage, budget et montage du dossier."
                : activeSelectionCount >= 4
                    ? `${activeSelectionCount} choix dominants prêts. Lance les concepts.`
                    : "Fixe quelques choix dominants pour cadrer les concepts et la comparaison."
        },
        {
            id: "prepare-estimate",
            index: "03",
            label: "Affinage + budget",
            actionLabel: "Resserer matières et hypothèses",
            completed: preparationCompleted,
            locked: false,
            lockedReason: "",
            note: preparationCompleted
                ? "Mesures, matières et hypothèses budget cadrées."
                : "Affiner matériaux, hypothèses et mesures avant le montage du dossier."
        },
        {
            id: "studio",
            index: "04",
            label: "Dossier final",
            actionLabel: "Valider puis partager",
            completed: studioCompleted,
            locked: false,
            lockedReason: "",
            note: studioCompleted
                ? "Le dossier est prêt pour l'export. Finalise le PDF ou compare encore les versions avant partage."
                : hasDossierInProgress || hasGeneratedImageEstimate || projectVersionCount > 0
                    ? "Budget, brouillon PDF et version partagée sont en consolidation."
                : "Le dossier prend sa valeur dès qu'une première décision budget est cadrée."
        }
    ];
}

export function getNextWorkflowStep(steps) {
    return steps.find((step) => !step.locked && !step.completed) || steps[steps.length - 1];
}

export function getRecommendedNextStep(currentPanelId, steps) {
    const currentIndex = steps.findIndex((step) => step.id === currentPanelId);

    if (currentIndex === -1) {
        return null;
    }

    const currentStep = steps[currentIndex];

    if (!currentStep?.completed) {
        return null;
    }

    for (let index = currentIndex + 1; index < steps.length; index += 1) {
        const step = steps[index];

        if (!step.locked && !step.completed) {
            return step;
        }
    }

    return null;
}

export function getNearestAccessibleStep(steps, panelId) {
    const targetIndex = steps.findIndex((step) => step.id === panelId);

    if (targetIndex === -1) {
        return steps[0] || null;
    }

    for (let index = targetIndex; index >= 0; index -= 1) {
        if (!steps[index].locked) {
            return steps[index];
        }
    }

    return steps[0] || null;
}

export function buildWorkspacePanels(workflowSteps) {
    const workflowById = new Map(workflowSteps.map((step) => [step.id, step]));
    const panelDefinitions = [
        {
            id: "planner",
            label: "Base pièce",
            eyebrow: "Ancrage",
            description: "Fixer le volume, les ouvertures et les proportions qui guideront la suite.",
            keyboardHint: "1",
            focusTitle: "Ancrer la pièce réelle",
            focusDescription: "Trace le contour principal puis ajoute les ouvertures utiles pour cadrer une base spatiale crédible.",
            focusMeta: "Volume + ouvertures"
        },
        {
            id: "generate",
            label: "Concepts et choix",
            eyebrow: "Décisions",
            description: "Transformer le brief en directions visuelles, puis retenir la bonne piste avant d'affiner.",
            keyboardHint: "2",
            focusTitle: "Comparer les directions avant d'affiner",
            focusDescription: "Le brief, les concepts et le choix de direction restent regroupés ici avant les corrections ciblées.",
            focusMeta: "Brief + concepts"
        },
        {
            id: "prepare-estimate",
            label: "Affinage budget",
            eyebrow: "Validation",
            description: "Resserer matériaux, hypothèses et mesures pour fiabiliser le budget.",
            keyboardHint: "3",
            focusTitle: "Fiabiliser la décision",
            focusDescription: "Resserre l'estimé avec la planche matériaux, les repères marchands et les mesures utiles.",
            focusMeta: "Matières + hypothèses"
        },
        {
            id: "studio",
            label: "Dossier",
            eyebrow: "Livrable",
            description: "Transformer la direction retenue en budget lisible, PDF et versions partageables.",
            keyboardHint: "4",
            focusTitle: "Finaliser la décision",
            focusDescription: "Transforme la direction retenue en dossier clair avec budget, PDF partageable et versions du projet.",
            focusMeta: "Budget + PDF"
        },
        {
            id: "soumission",
            label: "Soumission",
            eyebrow: "Contrat",
            description: "Générer une soumission structurée à partir des données du projet, éditer les lignes et exporter en PDF.",
            keyboardHint: "5",
            focusTitle: "Monter la soumission client",
            focusDescription: "Les données du plan, des matériaux et des prix alimentent automatiquement la grille. Édite les lignes, ajuste les totaux, puis exporte en PDF prêt à envoyer.",
            focusMeta: "Lignes + PDF"
        },
        {
            id: "factures",
            label: "Factures",
            eyebrow: "Paiements",
            description: "Convertir une soumission en facture, suivre les versements et gérer les paiements reçus.",
            keyboardHint: "6",
            focusTitle: "Facturation & versements",
            focusDescription: "Convertis une soumission acceptée en facture, enregistre les versements et surveille les soldes en attente.",
            focusMeta: "Factures + soldes"
        },
        {
            id: "projets",
            label: "Projets",
            eyebrow: "Pipeline",
            description: "Visualiser l'état de tous les projets dans le pipeline : soumission, accepté, en cours, facturé, payé.",
            keyboardHint: "7",
            focusTitle: "Pipeline projets",
            focusDescription: "Suis l'avancement de chaque projet de la soumission au paiement final.",
            focusMeta: "Statuts + pipeline"
        },
        {
            id: "dashboard",
            label: "Dashboard",
            eyebrow: "Rapports",
            description: "Graphiques de revenus mensuels et trimestriels, export CSV pour comptable.",
            keyboardHint: "8",
            focusTitle: "Tableau de bord financier",
            focusDescription: "Analyse les revenus par mois et par trimestre, exporte les données pour la comptabilité.",
            focusMeta: "Revenus + rapports"
        },
        {
            id: "clients",
            label: "Clients",
            eyebrow: "CRM",
            description: "Base de données centrale : coordonnées, lien Dropbox, historique de facturation et notes par client.",
            keyboardHint: "9",
            focusTitle: "Base de données clients",
            focusDescription: "Gère tes contacts, accède à leurs photos Dropbox et suis leur historique de facturation.",
            focusMeta: "Contacts + Dropbox"
        },
        {
            id: "agenda",
            label: "Agenda",
            eyebrow: "Organisation",
            description: "Calendrier, rendez-vous, échéances et notes journalières liés aux clients et chantiers.",
            keyboardHint: "0",
            focusTitle: "Agenda et échéancier",
            focusDescription: "Planifie tes RDV, visites de chantier et échéances. Notes du jour pour les rappels.",
            focusMeta: "Calendrier + RDV"
        },
        {
            id: "expenses",
            label: "Dépenses",
            eyebrow: "Budget",
            description: "Suivi des dépenses matériaux, outillage et sous-traitance par projet, avec calcul auto des taxes.",
            keyboardHint: "-",
            focusTitle: "Dépenses & budget matériaux",
            focusDescription: "Enregistre chaque achat lié à un chantier et compare au montant facturé pour repérer les dépassements.",
            focusMeta: "Budget + factures fournisseurs"
        },
        {
            id: "labor",
            label: "Main-d'œuvre",
            eyebrow: "Équipe",
            description: "Suivi des heures travaillées par employé et calcul du coût réel de la main-d'œuvre par projet.",
            keyboardHint: "-",
            focusTitle: "Main-d'œuvre interne",
            focusDescription: "Saisis les feuilles de temps de tes employés pour connaître le coût réel (heures + charges) de chaque projet.",
            focusMeta: "Heures + coût chargé"
        }
    ];

    return panelDefinitions.map((panel) => {
        const relatedStep = workflowById.get(panel.id);

        return {
            ...panel,
            completed: Boolean(relatedStep?.completed),
            actionLabel: relatedStep?.actionLabel || "Continuer",
            disabled: Boolean(relatedStep?.locked),
            statusLabel: relatedStep?.locked ? "Verrouillé" : relatedStep?.completed ? "Prêt" : "En cours",
            statusReason: relatedStep?.lockedReason || relatedStep?.note || "",
            focusTitle: panel.id === "generate" && relatedStep?.completed
                ? "Direction prête pour affinage et budget"
                : panel.focusTitle,
            focusDescription: panel.id === "generate" && relatedStep?.completed
                ? "La direction active est prête. Tu peux maintenant corriger localement, ouvrir le budget ou préparer le dossier."
                : panel.focusDescription
        };
    });
}

export function buildGenerationGuidance(workflowSteps, hasGenerationImage) {
    if (!workflowSteps[0]?.completed) {
        return "Tu peux avancer sans plan, mais un volume propre aide à comparer des directions crédibles.";
    }

    if (hasGenerationImage) {
        return "Les concepts sont prêts. Choisis la direction à poursuivre, affine seulement les zones utiles, puis ouvre le budget.";
    }

    return "Ce poste sert d'abord à cadrer le brief, générer les directions et retenir la bonne piste avant les corrections ciblées.";
}

export function buildStudioGuidance({ hasGeneratedImageEstimate, hasClientReadyDossier = false }) {
    if (!hasGeneratedImageEstimate) {
        return "Prépare d'abord une direction visuelle puis l'estimé initial. Le dossier se construit à partir d'une décision déjà cadrée.";
    }

    if (!hasClientReadyDossier) {
        return "Le dossier prend forme. Vérifie le brouillon PDF et ferme les derniers points avant export.";
    }

    return "Le dossier est prêt. Finalise l'export ou compare encore les versions avant envoi.";
}