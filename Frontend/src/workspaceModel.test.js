import { describe, expect, it } from "vitest";

import {
    buildDecisionStages,
    buildGenerationGuidance,
    buildStudioGuidance,
    buildWorkspacePanels,
    buildWorkflowSteps,
    getStudioDossierStatus,
    getActiveWorkflowLabel
} from "./workspaceModel.js";

describe("workspaceModel", () => {
    it("uses decision-first workflow labels", () => {
        expect(getActiveWorkflowLabel("submission")).toBe("Estimation et dossier");
        expect(getActiveWorkflowLabel("edit")).toBe("Raffinements ciblés");
        expect(getActiveWorkflowLabel("simple")).toBe("Brief rapide");
        expect(getActiveWorkflowLabel("rich")).toBe("Concepts et direction");
    });

    it("builds the reordered workflow steps around base, concepts, budget, and dossier", () => {
        const steps = buildWorkflowSteps({
            planElementCount: 5,
            activeSelectionCount: 6,
            hasGenerationImage: true,
            hasClientReadyDossier: true,
            hasEstimatePreparationReady: false,
            hasGeneratedImageEstimate: true,
            projectVersionCount: 1
        });

        expect(steps.map((step) => step.id)).toEqual([
            "planner",
            "generate",
            "prepare-estimate",
            "studio"
        ]);
        expect(steps.map((step) => step.label)).toEqual([
            "Base pièce",
            "Brief + concepts",
            "Affinage + budget",
            "Dossier final"
        ]);
        expect(steps[1].note).toBe("Direction active prête pour affinage, budget et montage du dossier.");
        expect(steps[3]).toMatchObject({
            completed: true,
            note: "Le dossier est prêt pour l'export. Finalise le PDF ou compare encore les versions avant partage."
        });
    });

    it("keeps the final workflow step in consolidation until the dossier is truly export-ready", () => {
        const steps = buildWorkflowSteps({
            planElementCount: 5,
            activeSelectionCount: 6,
            hasGenerationImage: true,
            hasEstimatePreparationReady: true,
            hasGeneratedImageEstimate: true,
            hasDossierInProgress: true,
            projectVersionCount: 2
        });

        expect(steps[3]).toMatchObject({
            completed: false,
            note: "Budget, brouillon PDF et version partagée sont en consolidation."
        });
    });

    it("maps the visible panels to decision-first labels and order", () => {
        const panels = buildWorkspacePanels(buildWorkflowSteps({
            planElementCount: 0,
            activeSelectionCount: 2,
            hasGenerationImage: false,
            hasEstimatePreparationReady: false,
            hasGeneratedImageEstimate: false,
            projectVersionCount: 0
        }));

        expect(panels.map((panel) => panel.id)).toEqual([
            "planner",
            "generate",
            "prepare-estimate",
            "studio",
            "soumission",
            "factures",
            "projets",
            "dashboard",
            "clients",
            "agenda",
            "expenses",
            "labor"
        ]);
        expect(panels.map((panel) => panel.label)).toEqual([
            "Base pièce",
            "Concepts et choix",
            "Affinage budget",
            "Dossier",
            "Soumission",
            "Factures",
            "Projets",
            "Dashboard",
            "Clients",
            "Agenda",
            "Dépenses",
            "Main-d'œuvre"
        ]);
        expect(panels[2].keyboardHint).toBe("3");
        expect(panels[3].keyboardHint).toBe("4");
    });

    it("updates the generation and studio guidance to the decision-first language", () => {
        const steps = buildWorkflowSteps({
            planElementCount: 0,
            activeSelectionCount: 0,
            hasGenerationImage: false,
            hasEstimatePreparationReady: false,
            hasGeneratedImageEstimate: false,
            projectVersionCount: 0
        });

        expect(buildGenerationGuidance(steps, false)).toBe("Tu peux avancer sans plan, mais un volume propre aide à comparer des directions crédibles.");
        expect(buildGenerationGuidance(buildWorkflowSteps({
            planElementCount: 5,
            activeSelectionCount: 5,
            hasGenerationImage: true,
            hasEstimatePreparationReady: false,
            hasGeneratedImageEstimate: false,
            projectVersionCount: 0
        }), true)).toBe("Les concepts sont prêts. Choisis la direction à poursuivre, affine seulement les zones utiles, puis ouvre le budget.");
        expect(buildStudioGuidance({ hasGeneratedImageEstimate: false, projectVersionCount: 0 })).toBe("Prépare d'abord une direction visuelle puis l'estimé initial. Le dossier se construit à partir d'une décision déjà cadrée.");
        expect(buildStudioGuidance({ hasGeneratedImageEstimate: true, hasClientReadyDossier: false })).toBe("Le dossier prend forme. Vérifie le brouillon PDF et ferme les derniers points avant export.");
        expect(buildStudioGuidance({ hasGeneratedImageEstimate: true, hasClientReadyDossier: true })).toBe("Le dossier est prêt. Finalise l'export ou compare encore les versions avant envoi.");
    });

    it("computes dossier-ready status from export visual and pending checks", () => {
        expect(getStudioDossierStatus({
            activeStudioDossier: {
                summary: {
                    pendingCount: 1
                },
                pendingItems: []
            },
            hasGeneratedImageEstimate: true
        })).toMatchObject({
            dossierPendingCount: 1,
            hasClientReadyDossier: false,
            hasDossierInProgress: true,
            hasExportVisual: true
        });

        expect(getStudioDossierStatus({
            activeStudioDossier: {
                summary: {
                    pendingCount: 0
                },
                pendingItems: []
            },
            hasGeneratedImageEstimate: true
        })).toMatchObject({
            dossierPendingCount: 0,
            hasClientReadyDossier: true,
            hasDossierInProgress: true,
            hasExportVisual: true
        });
    });

    it("builds five explicit decision stages inside the current panel workflow", () => {
        const stages = buildDecisionStages({
            activeSelectionCount: 6,
            generationMode: "rich",
            generationResult: {
                mode: "rich",
                requestSummary: {
                    conceptDirection: "balanced",
                    conceptDirectionLabel: "Équilibrée",
                    compareVariantType: "concept-direction"
                }
            },
            generationHistory: [],
            language: "fr"
        });

        expect(stages.map((stage) => stage.id)).toEqual([
            "inspiration-brief",
            "concept-options",
            "chosen-direction",
            "precision-refinements",
            "estimate-dossier"
        ]);
        expect(stages[2]).toMatchObject({
            label: "Direction retenue",
            current: true,
            statusLabel: "Actuel"
        });
    });

    it("marks precision refinements as optional when the flow jumps directly to estimate and dossier", () => {
        const stages = buildDecisionStages({
            activeSelectionCount: 6,
            activeWorkspacePanel: "prepare-estimate",
            generationMode: "rich",
            generationResult: {
                mode: "rich",
                requestSummary: {
                    conceptDirection: "balanced",
                    conceptDirectionLabel: "Balanced",
                    compareVariantType: "concept-direction"
                }
            },
            hasEstimatePreparationReady: true,
            language: "en"
        });

        expect(stages[3]).toMatchObject({
            label: "Precision refinements",
            completed: false,
            statusLabel: "Optional"
        });
        expect(stages[4]).toMatchObject({
            label: "Estimate + dossier",
            current: true
        });
    });

    it("keeps the estimate and dossier stage active until the dossier is truly ready for export", () => {
        const stages = buildDecisionStages({
            activeSelectionCount: 6,
            activeWorkspacePanel: "studio",
            generationMode: "rich",
            hasGeneratedImageEstimate: true,
            hasDossierInProgress: true,
            language: "en",
            projectVersionCount: 2
        });

        expect(stages[4]).toMatchObject({
            label: "Estimate + dossier",
            current: true,
            completed: false,
            detail: "Budget, PDF draft, and shared version are being consolidated."
        });
    });
});