import { useCallback, useEffect, useMemo, useState } from "react";

const STORAGE_KEY = "renovaction_onboarding_done";

const TOUR_STEPS = {
    fr: [
        {
            target: ".app-top-ribbon-nav",
            title: "1. Navigation par étapes",
            text: "Chaque onglet correspond à une étape du processus de rénovation. Suivez-les dans l'ordre : Base → Choix → Budget → Dossier. Commencez par choisir votre type de pièce dans l'espace Base.",
            position: "bottom"
        },
        {
            target: ".app-top-ribbon-nav-button--planner",
            title: "2. Planifiez votre espace",
            text: "Dessinez les murs, placez les meubles et les appareils, ajoutez portes et fenêtres. Le plan 3D se construit en temps réel.",
            position: "bottom"
        },
        {
            target: ".app-top-ribbon-nav-button--generate",
            title: "3. Générez des concepts IA",
            text: "Uploadez une photo de votre pièce actuelle, décrivez le style souhaité et laissez l'IA générer des visuels de rénovation. Comparez plusieurs concepts.",
            position: "bottom"
        },
        {
            target: ".app-top-ribbon-nav-button--prepare-estimate",
            title: "4. Validez le budget",
            text: "La planche matériaux regroupe vos choix de finis, les prix marchands et l'estimé des travaux. Resserrez le chiffrage avant de le partager.",
            position: "bottom"
        },
        {
            target: ".app-top-ribbon-nav-button--studio",
            title: "5. Montez le dossier",
            text: "Le dossier livrable compile tout : visuels, estimé, matériaux, subventions et clauses contractuelles. Exportez en PDF pour un entrepreneur ou un client.",
            position: "bottom"
        },
        {
            target: ".workspace-aide-trigger",
            title: "6. Aide contextuelle",
            text: "Chaque page a un bouton Aide (?) qui explique tous les outils disponibles, l'ordre de travail recommandé et les bonnes pratiques.",
            position: "left"
        }
    ],
    en: [
        {
            target: ".app-top-ribbon-nav",
            title: "1. Step-by-step navigation",
            text: "Each tab corresponds to a renovation workflow step. Follow them in order: Base → Choices → Budget → Dossier. Start by choosing your room type in the Base workspace.",
            position: "bottom"
        },
        {
            target: ".app-top-ribbon-nav-button--planner",
            title: "2. Plan your space",
            text: "Draw walls, place furniture and appliances, add doors and windows. The 3D plan builds in real time.",
            position: "bottom"
        },
        {
            target: ".app-top-ribbon-nav-button--generate",
            title: "3. Generate AI concepts",
            text: "Upload a photo of your current room, describe the desired style, and let the AI generate renovation visuals. Compare multiple concepts.",
            position: "bottom"
        },
        {
            target: ".app-top-ribbon-nav-button--prepare-estimate",
            title: "4. Validate the budget",
            text: "The material board groups your finish choices, merchant prices, and work estimates. Tighten the costing before sharing.",
            position: "bottom"
        },
        {
            target: ".app-top-ribbon-nav-button--studio",
            title: "5. Build the project file",
            text: "The deliverable file compiles everything: visuals, estimates, materials, rebates, and contract clauses. Export as PDF for a contractor or client.",
            position: "bottom"
        },
        {
            target: ".workspace-aide-trigger",
            title: "6. Contextual help",
            text: "Each page has a Help (?) button that explains all available tools, the recommended workflow, and best practices.",
            position: "left"
        }
    ]
};

function findTargetElement(selector) {
    if (!selector) return null;
    const selectors = selector.split(",").map(s => s.trim());
    for (const sel of selectors) {
        try {
            const el = document.querySelector(sel);
            if (el) return el;
        } catch { /* skip invalid selectors */ }
    }
    return null;
}

function getTooltipStyle(targetEl, position) {
    if (!targetEl) {
        return { top: "50%", left: "50%", transform: "translate(-50%, -50%)" };
    }

    const rect = targetEl.getBoundingClientRect();
    const pad = 16;

    switch (position) {
        case "right":
            return { top: `${rect.top + rect.height / 2}px`, left: `${rect.right + pad}px`, transform: "translateY(-50%)" };
        case "left":
            return { top: `${rect.top + rect.height / 2}px`, left: `${rect.left - pad}px`, transform: "translate(-100%, -50%)" };
        case "bottom":
            return { top: `${rect.bottom + pad}px`, left: `${rect.left + rect.width / 2}px`, transform: "translateX(-50%)" };
        case "top":
            return { top: `${rect.top - pad}px`, left: `${rect.left + rect.width / 2}px`, transform: "translate(-50%, -100%)" };
        default:
            return { top: `${rect.bottom + pad}px`, left: `${rect.left + rect.width / 2}px`, transform: "translateX(-50%)" };
    }
}

function getHighlightStyle(targetEl) {
    if (!targetEl) return null;
    const rect = targetEl.getBoundingClientRect();
    const pad = 6;
    return {
        top: `${rect.top - pad}px`,
        left: `${rect.left - pad}px`,
        width: `${rect.width + pad * 2}px`,
        height: `${rect.height + pad * 2}px`
    };
}

export default function OnboardingTour({ language = "fr" }) {
    const [step, setStep] = useState(0);
    const [visible, setVisible] = useState(false);

    const steps = useMemo(() => TOUR_STEPS[language] || TOUR_STEPS.fr, [language]);

    useEffect(() => {
        try {
            if (localStorage.getItem(STORAGE_KEY)) return;
            const timer = setTimeout(() => setVisible(true), 1500);
            return () => clearTimeout(timer);
        } catch { /* localStorage blocked */ }
    }, []);

    const dismiss = useCallback(() => {
        setVisible(false);
        try { localStorage.setItem(STORAGE_KEY, "1"); } catch { /* ignore */ }
    }, []);

    const next = useCallback(() => {
        if (step >= steps.length - 1) {
            dismiss();
        } else {
            setStep(s => s + 1);
        }
    }, [step, steps.length, dismiss]);

    const prev = useCallback(() => {
        setStep(s => Math.max(0, s - 1));
    }, []);

    useEffect(() => {
        if (!visible) return;
        const handler = (e) => { if (e.key === "Escape") dismiss(); };
        window.addEventListener("keydown", handler);
        return () => window.removeEventListener("keydown", handler);
    }, [visible, dismiss]);

    if (!visible) return null;

    const current = steps[step];
    const targetEl = findTargetElement(current?.target);
    const tooltipStyle = getTooltipStyle(targetEl, current?.position);
    const highlightStyle = getHighlightStyle(targetEl);

    return (
        <div className="onboarding-overlay" onClick={dismiss}>
            {highlightStyle && (
                <div className="onboarding-highlight" style={highlightStyle} />
            )}
            <div
                className="onboarding-tooltip"
                style={tooltipStyle}
                onClick={(e) => e.stopPropagation()}
            >
                <div className="onboarding-tooltip-header">
                    <span className="onboarding-tooltip-title">{current?.title}</span>
                    <button className="onboarding-tooltip-close" onClick={dismiss} aria-label={language === "en" ? "Close tour" : "Fermer le tour"}>✕</button>
                </div>
                <p className="onboarding-tooltip-text">{current?.text}</p>
                <div className="onboarding-tooltip-footer">
                    <span className="onboarding-tooltip-progress">
                        {step + 1} / {steps.length}
                    </span>
                    <div className="onboarding-tooltip-actions">
                        {step > 0 && (
                            <button className="onboarding-btn-secondary" onClick={prev}>
                                {language === "en" ? "Back" : "Retour"}
                            </button>
                        )}
                        <button className="onboarding-btn-skip" onClick={dismiss}>
                            {language === "en" ? "Skip" : "Passer"}
                        </button>
                        <button className="onboarding-btn-primary" onClick={next}>
                            {step >= steps.length - 1
                                ? (language === "en" ? "Done" : "Terminé")
                                : (language === "en" ? "Next" : "Suivant")}
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
}
