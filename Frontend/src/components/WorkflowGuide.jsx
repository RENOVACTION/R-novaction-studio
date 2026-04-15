import { memo } from "react";
import { translateUiLabel } from "../i18n.js";

function WorkflowStepIcon({ stepId }) {
    if (stepId === "planner") {
        return (
            <svg aria-hidden="true" viewBox="0 0 20 20">
                <path d="M4 5.5h12v9H4z" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5"></path>
                <path d="M6.5 8h7M6.5 11h4.5" fill="none" stroke="currentColor" strokeLinecap="round" strokeWidth="1.5"></path>
                <circle cx="14.5" cy="13.2" r="1.2" fill="currentColor" opacity="0.4"></circle>
            </svg>
        );
    }

    if (stepId === "design") {
        return (
            <svg aria-hidden="true" viewBox="0 0 20 20">
                <path d="M10 3.8l5 2.9v6.6l-5 2.9-5-2.9V6.7z" fill="none" stroke="currentColor" strokeLinejoin="round" strokeWidth="1.5"></path>
                <path d="M10 3.8v5.9M5 6.7l5 3 5-3" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5"></path>
            </svg>
        );
    }

    if (stepId === "generate") {
        return (
            <svg aria-hidden="true" viewBox="0 0 20 20">
                <path d="M10 3.5l1.5 4 4 1.5-4 1.5-1.5 4-1.5-4-4-1.5 4-1.5z" fill="none" stroke="currentColor" strokeLinejoin="round" strokeWidth="1.5"></path>
                <path d="M14.8 4.6l.6 1.6 1.6.6-1.6.6-.6 1.6-.6-1.6-1.6-.6 1.6-.6z" fill="currentColor" opacity="0.38"></path>
            </svg>
        );
    }

    return (
        <svg aria-hidden="true" viewBox="0 0 20 20">
            <path d="M4.5 5h11v10h-11z" fill="none" stroke="currentColor" strokeLinejoin="round" strokeWidth="1.5"></path>
            <path d="M7 8h6M7 10.5h6M7 13h4.5" fill="none" stroke="currentColor" strokeLinecap="round" strokeWidth="1.5"></path>
            <path d="M12.8 5v10" fill="none" stroke="currentColor" strokeOpacity="0.28" strokeWidth="1.4"></path>
        </svg>
    );
}

function WorkflowGuide({ currentPanelId, isExpanded, nextStepId, onStepSelect, onToggleExpanded, steps, language }) {
    const tx = (value) => translateUiLabel(language, value);
    const currentStep = steps.find((step) => step.id === currentPanelId) || steps[0];
    const nextStep = steps.find((step) => step.id === nextStepId);
    const completedStepCount = steps.filter((step) => step.completed).length;
    const remainingStepCount = Math.max(steps.length - completedStepCount, 0);
    const progressPercent = steps.length > 0 ? Math.round((completedStepCount / steps.length) * 100) : 0;
    const guideKpis = [
        {
            label: "Complété",
            value: `${completedStepCount}/${steps.length}`
        },
        {
            label: "En cours",
            value: currentStep?.label || "Projet"
        },
        {
            label: "À faire",
            value: String(remainingStepCount)
        }
    ];

    if (!isExpanded) {
        return (
            <section className="workflow-guide workflow-guide-collapsed surface-card" aria-label={tx("Navigation rapide")}>
                <div className="workflow-guide-summary">
                    <div className="workflow-guide-summary-copy">
                        <p className="panel-eyebrow">{tx("Guide replié")}</p>
                        <strong className="workflow-guide-collapsed-title">{tx("Pilotage rapide des décisions")}</strong>
                        <div className="workflow-guide-summary-line">
                            <span className="workflow-summary-pill">{`${tx("En cours:")} ${tx(currentStep?.label)}`}</span>
                            {nextStep && nextStep.id !== currentPanelId ? <span className="workflow-summary-pill is-next">{`${tx("Suite:")} ${tx(nextStep.label)}`}</span> : null}
                        </div>
                        <div className="workflow-guide-progress-inline" aria-hidden="true">
                            <span>{tx(`${completedStepCount}/${steps.length} étapes prêtes`)}</span>
                            <div className="workflow-progress-track">
                                <span className="workflow-progress-fill" style={{ width: `${progressPercent}%` }}></span>
                            </div>
                        </div>
                        <div className="workflow-guide-mini-metrics" aria-hidden="true">
                            {guideKpis.map((item) => (
                                <span className="workflow-guide-mini-metric" key={item.label}>
                                    <small>{item.label}</small>
                                    <strong>{item.value}</strong>
                                </span>
                            ))}
                        </div>
                    </div>
                    <div className="workflow-guide-actions">
                        {nextStep && nextStep.id !== currentPanelId ? (
                            <button className="secondary-action-button workflow-next-button" onClick={() => onStepSelect(nextStep.id)} type="button">
                                {tx(nextStep.label)}
                            </button>
                        ) : null}
                        <button className="secondary-action-button workflow-toggle-button" onClick={onToggleExpanded} type="button">
                            {tx("Étapes")}
                        </button>
                    </div>
                </div>
            </section>
        );
    }

    return (
        <section className="workflow-guide surface-card" aria-label={tx("Navigation rapide")}>
            <div className="workflow-guide-header">
                <div className="workflow-guide-heading">
                    <p className="panel-eyebrow">Decision flow</p>
                    <h3>{tx("Suivi des décisions")}</h3>
                    <p className="workflow-guide-lead">{tx("Une lecture claire de l'étape active, de la prochaine décision et du passage au dossier.")}</p>
                    <div className="workflow-guide-progress-inline">
                        <span>{tx(`${completedStepCount}/${steps.length} étapes prêtes`)}</span>
                        <div className="workflow-progress-track">
                            <span className="workflow-progress-fill" style={{ width: `${progressPercent}%` }}></span>
                        </div>
                    </div>
                </div>
                <div className="workflow-guide-actions">
                    {nextStep && nextStep.id !== currentPanelId ? (
                        <button className="secondary-action-button workflow-next-button" onClick={() => onStepSelect(nextStep.id)} type="button">
                            {tx(nextStep.label)}
                        </button>
                    ) : null}
                    <button className="secondary-action-button workflow-toggle-button" onClick={onToggleExpanded} type="button">
                        {tx("Réduire")}
                    </button>
                </div>
            </div>
            <div className="workflow-guide-overview">
                <div className="workflow-guide-spotlight">
                    <div className="workflow-guide-orbit" aria-hidden="true" style={{ "--progress": `${progressPercent * 3.6}deg` }}>
                        <strong>{progressPercent}%</strong>
                        <span>{tx("complété")}</span>
                    </div>
                    <div className="workflow-guide-spotlight-copy">
                        <p className="panel-eyebrow">{tx("Cap actuel")}</p>
                        <strong>{tx(currentStep?.actionLabel || currentStep?.label)}</strong>
                        <p>{nextStep && nextStep.id !== currentPanelId ? `${tx("Ensuite:")} ${tx(nextStep.label)}.` : tx("Le projet peut maintenant avancer vers la consolidation du dossier.")}</p>
                    </div>
                </div>
                <div className="workflow-guide-kpi-grid">
                    {guideKpis.map((item) => (
                        <div className="workflow-guide-kpi-card" key={item.label}>
                            <span>{item.label}</span>
                            <strong>{item.value}</strong>
                        </div>
                    ))}
                </div>
            </div>
            <div className="workflow-route-map" aria-hidden="true">
                {steps.map((step) => (
                    <div
                        className={[
                            "workflow-route-step",
                            currentPanelId === step.id ? "is-current" : "",
                            step.completed ? "is-complete" : "",
                            step.locked ? "is-locked" : ""
                        ].filter(Boolean).join(" ")}
                        key={step.id}
                    >
                        <span className="workflow-route-step-dot"></span>
                        <span className="workflow-route-step-icon" aria-hidden="true">
                            <WorkflowStepIcon stepId={step.id} />
                        </span>
                        <span className="workflow-route-step-label">{tx(step.label)}</span>
                    </div>
                ))}
            </div>
            <div className="workflow-step-grid">
                {steps.map((step) => (
                    <button
                        className={[
                            "workflow-step-card",
                            currentPanelId === step.id ? "is-current" : "",
                            step.completed ? "is-complete" : "",
                            step.locked ? "is-locked" : ""
                        ].filter(Boolean).join(" ")}
                        disabled={step.locked}
                        key={step.id}
                        onClick={() => onStepSelect(step.id)}
                        title={step.lockedReason || step.note}
                        type="button"
                    >
                        <div className="workflow-step-topline">
                            <div className="workflow-step-identity">
                                <span className="workflow-step-index">{step.index}</span>
                                <span className="workflow-step-icon" aria-hidden="true">
                                    <WorkflowStepIcon stepId={step.id} />
                                </span>
                            </div>
                            <span className="workflow-step-status">{tx(step.locked ? "Verrouillé" : step.completed ? "Prêt" : "À faire")}</span>
                        </div>
                        <strong className="workflow-step-title">{tx(step.label)}</strong>
                        <span className="workflow-step-action">{tx(step.actionLabel)}</span>
                        <span className="workflow-step-note">{tx(step.locked ? step.lockedReason : step.note)}</span>
                    </button>
                ))}
            </div>
        </section>
    );
}

export default memo(WorkflowGuide);