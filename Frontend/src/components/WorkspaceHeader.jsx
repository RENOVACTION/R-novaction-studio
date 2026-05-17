import { memo } from "react";
import { translateUiLabel } from "../i18n.js";

const PROMISE_PILLARS = [
    {
        key: "visual",
        title: "Concepts crédibles",
        copy: "Passe du brief matière à des directions comparables sans quitter le même poste."
    },
    {
        key: "edits",
        title: "Raffinements utiles",
        copy: "Corrige seulement les éléments utiles au chantier au lieu de relancer toute la pièce."
    },
    {
        key: "estimate",
        title: "Budget justifié",
        copy: "Garde les hypothèses, les matériaux et la lecture chantier alignés dans le même flux de décision."
    },
    {
        key: "output",
        title: "Dossier défendable",
        copy: "Transforme la direction retenue en dossier clair, partageable et défendable plus vite."
    }
];

function WorkspaceHeader({
    activeWorkspaceMeta,
    activeWorkflowStep,
    projectName,
    activeRoomLabel,
    activeWorkflowLabel,
    nextStep,
    workflowProgress,
    workspacePanels,
    activeWorkspacePanel,
    onPanelSelect,
    onToggleSidebar,
    isSidebarCollapsed,
    language
}) {
    const tx = (value) => translateUiLabel(language, value);
    const isGenerateWorkspace = activeWorkspacePanel === "generate";
    const isBusinessPanel = ["soumission", "factures", "projets", "dashboard"].includes(activeWorkspacePanel);
    const quickPanels = Array.isArray(workspacePanels) ? workspacePanels.slice(0, 4) : [];
    const promiseLead = tx("Du brief d'inspiration jusqu'au montage du dossier, tout reste dans le même espace de travail.");
    const completedStepCount = Number(workflowProgress?.completedStepCount) || 0;
    const totalStepCount = Number(workflowProgress?.totalStepCount) || quickPanels.length;
    const progressPercent = Number(workflowProgress?.progressPercent) || 0;
    const materialsLinked = Number(workflowProgress?.materialsLinked) || 0;
    const materialsBoardTotal = Number(workflowProgress?.materialsBoardTotal) || 0;
    const hasMeasurements = Boolean(workflowProgress?.hasMeasurements);
    const hasPlanDimensions = Boolean(workflowProgress?.hasPlanDimensions);
    const hasLockedBoard = Boolean(workflowProgress?.hasLockedBoard);
    const currentMission = tx(activeWorkspaceMeta.focusTitle || activeWorkflowStep?.actionLabel || activeWorkspaceMeta.label);
    const nextUnlock = nextStep && nextStep.id !== activeWorkspacePanel
        ? tx(nextStep.label)
        : tx("Consolider le dossier");
    const paceLabel = progressPercent >= 75
        ? tx("Dossier en consolidation")
        : tx("Mode léger");

    if (isBusinessPanel) {
        return (
            <header className="workspace-header workspace-header--business surface-card">
                <div className="workspace-header-business-bar">
                    <div className="workspace-header-business-identity">
                        <span className="workspace-eyebrow workspace-eyebrow--pill">{tx(activeWorkspaceMeta.eyebrow)}</span>
                        <h2 className="workspace-header-business-title">{tx(activeWorkspaceMeta.label)}</h2>
                        <p className="workspace-header-business-desc">{tx(activeWorkspaceMeta.description)}</p>
                    </div>
                    <div className="workspace-header-business-controls">
                        <span className="shape-indicator-pill">{projectName}</span>
                        <button
                            aria-expanded={!isSidebarCollapsed}
                            className="workspace-sidebar-toggle workspace-sidebar-toggle-mobile"
                            onClick={onToggleSidebar}
                            title="Ctrl+B"
                            type="button"
                        >
                            {tx(isSidebarCollapsed ? "Afficher le panneau" : "Masquer le panneau")}
                        </button>
                    </div>
                </div>
            </header>
        );
    }

    return (
        <header className={isGenerateWorkspace ? "workspace-header workspace-header-compact surface-card" : "workspace-header surface-card"}>
            <div className="workspace-header-main">
                <div className="workspace-header-intro">
                    <div className="workspace-header-heading">
                        <p className="workspace-eyebrow">{tx(activeWorkspaceMeta.eyebrow)}</p>
                        <h2>{tx(activeWorkspaceMeta.label)}</h2>
                        <p className="workspace-description">{tx(activeWorkspaceMeta.description)}</p>
                        {!isGenerateWorkspace ? <p className="workspace-promise-lead">{promiseLead}</p> : null}
                    </div>
                    <div className="workspace-header-pills">
                        <span className="shape-indicator-pill">{projectName}</span>
                        <span className="shape-indicator-pill">{tx(activeRoomLabel)}</span>
                        <span className="shape-indicator-pill">{tx(activeWorkflowLabel)}</span>
                    </div>
                </div>
                {!isGenerateWorkspace ? (
                    <>
                        <div className="workspace-playbar" aria-label={tx("Pilotage rapide du projet")}>
                            <article className="workspace-play-card is-primary">
                                <span className="workspace-play-label">{tx("Mission active")}</span>
                                <strong>{currentMission}</strong>
                                <p>{tx(activeWorkspaceMeta.focusDescription || activeWorkspaceMeta.description)}</p>
                            </article>
                            <article className="workspace-play-card">
                                <span className="workspace-play-label">{tx("Progression")}</span>
                                <strong>{progressPercent}%</strong>
                                <p>{tx(`${completedStepCount}/${totalStepCount || 4} étapes prêtes`)}</p>
                            </article>
                            <article className="workspace-play-card">
                                <span className="workspace-play-label">{tx("Déblocage suivant")}</span>
                                <strong>{nextUnlock}</strong>
                                <p>{paceLabel}</p>
                            </article>
                        </div>
                        <div className="workspace-readiness-strip" aria-label={tx("État de préparation du dossier")}>
                            <span className={`workspace-readiness-pill${hasPlanDimensions ? " is-ready" : ""}`}>
                                {hasPlanDimensions ? "✓" : "○"} {tx("Plan")}
                            </span>
                            <span className={`workspace-readiness-pill${materialsBoardTotal > 0 && materialsLinked > 0 ? " is-ready" : ""}`}>
                                {materialsLinked > 0 ? "✓" : "○"} {tx("Matériaux")} {materialsBoardTotal > 0 ? `${materialsLinked}/${materialsBoardTotal}` : ""}
                            </span>
                            <span className={`workspace-readiness-pill${hasMeasurements ? " is-ready" : ""}`}>
                                {hasMeasurements ? "✓" : "○"} {tx("Mesures")}
                            </span>
                            <span className={`workspace-readiness-pill${hasLockedBoard ? " is-ready" : ""}`}>
                                {hasLockedBoard ? "✓" : "○"} {tx("Planche verrouillée")}
                            </span>
                        </div>
                        <div className="workspace-promise-grid" aria-label={tx("Pourquoi ce studio est différent") }>
                            {PROMISE_PILLARS.map((pillar) => (
                                <article className="workspace-promise-card" key={pillar.key}>
                                    <span className="workspace-promise-title">{tx(pillar.title)}</span>
                                    <p>{tx(pillar.copy)}</p>
                                </article>
                            ))}
                        </div>
                        <div className="workspace-header-focus">
                            <div className="workspace-stage-orb" aria-hidden="true">
                                <strong>{progressPercent}%</strong>
                                <span>{tx("complété")}</span>
                            </div>
                            <div className="workspace-header-focus-main">
                                <span className="workspace-focus-label">{tx("Action maintenant")}</span>
                                <strong>{tx(activeWorkspaceMeta.focusTitle || activeWorkspaceMeta.label)}</strong>
                                <p>{tx(activeWorkspaceMeta.focusDescription || activeWorkspaceMeta.description)}</p>
                            </div>
                            <div className="workspace-header-focus-footer">
                                <div className="workspace-header-focus-meta">
                                    <span className="workspace-header-focus-chip">{tx("Cap de section")}</span>
                                    <strong>{tx(activeWorkspaceMeta.label)}</strong>
                                    {activeWorkspaceMeta.focusMeta ? <small>{tx(activeWorkspaceMeta.focusMeta)}</small> : null}
                                </div>
                                {nextStep && nextStep.id !== activeWorkspacePanel ? (
                                    <button className="workspace-focus-button" onClick={() => onPanelSelect(nextStep.id)} type="button">
                                        {`${tx("Ensuite:")} ${tx(nextStep.label)}`}
                                    </button>
                                ) : null}
                            </div>
                        </div>
                    </>
                ) : null}
            </div>

            <div className="workspace-header-actions">
                <div className="workspace-header-toolbar">
                    <div className="workspace-header-toolbar-copy">
                        <span className="workspace-focus-label">{tx("Navigation rapide")}</span>
                        <strong>{tx("Passe à la bonne étape sans chercher")}</strong>
                    </div>
                    <button
                        aria-expanded={!isSidebarCollapsed}
                        className="workspace-sidebar-toggle workspace-sidebar-toggle-mobile"
                        onClick={onToggleSidebar}
                        title="Ctrl+B"
                        type="button"
                    >
                        {tx(isSidebarCollapsed ? "Afficher le panneau" : "Masquer le panneau")}
                    </button>
                </div>
                <div className="workspace-quick-actions" aria-label={tx("Navigation rapide")}>
                    {quickPanels.map((panel) => (
                        <button
                            key={panel.id}
                            className={panel.id === activeWorkspacePanel ? "workspace-quick-action active" : "workspace-quick-action"}
                            disabled={panel.disabled}
                            onClick={() => onPanelSelect(panel.id)}
                            title={panel.disabled ? `${tx(panel.label)}: ${tx(panel.statusReason)}` : `${tx(panel.label)} (${panel.keyboardHint})`}
                            type="button"
                        >
                            <span className="workspace-quick-action-index">{panel.keyboardHint}</span>
                            <div className="workspace-quick-action-copy">
                                <div className="workspace-quick-action-topline">
                                    <strong>{tx(panel.label)}</strong>
                                    <small>{tx(panel.statusLabel)}</small>
                                </div>
                                <p>{tx(panel.description)}</p>
                            </div>
                        </button>
                    ))}
                </div>
            </div>
        </header>
    );
}

export default memo(WorkspaceHeader);