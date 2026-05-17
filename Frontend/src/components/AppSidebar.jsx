import { memo, useState, useRef, useEffect } from "react";
import { translateUiLabel } from "../i18n.js";

function SidebarPanelIcon({ panelId }) {
    if (panelId === "planner") {
        return (
            <svg aria-hidden="true" viewBox="0 0 20 20">
                <path d="M4 5.5h12v9H4z" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5"></path>
                <path d="M6.5 8h7M6.5 11h4.5" fill="none" stroke="currentColor" strokeLinecap="round" strokeWidth="1.5"></path>
                <circle cx="14.5" cy="13.2" r="1.2" fill="currentColor" opacity="0.4"></circle>
            </svg>
        );
    }

    if (panelId === "generate") {
        return (
            <svg aria-hidden="true" viewBox="0 0 20 20">
                <path d="M5.25 5.5h9.5v9h-9.5z" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5"></path>
                <path d="M7.2 7.7l5.6 5.1M12.8 7.7l-5.6 5.1" fill="none" stroke="currentColor" strokeLinecap="round" strokeWidth="1.4"></path>
            </svg>
        );
    }

    if (panelId === "prepare-estimate") {
        return (
            <svg aria-hidden="true" viewBox="0 0 20 20">
                <path d="M5 4.75h10v10.5H5z" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5"></path>
                <path d="M7 8h6M7 10.8h6M7 13.6h3.4" fill="none" stroke="currentColor" strokeLinecap="round" strokeWidth="1.4"></path>
            </svg>
        );
    }

    if (panelId === "studio") {
        return (
            <svg aria-hidden="true" viewBox="0 0 20 20">
                <path d="M5.2 6.2h9.6v7.6H5.2z" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5"></path>
                <path d="M7.3 9.1h5.4M7.3 11.7h4.2" fill="none" stroke="currentColor" strokeLinecap="round" strokeWidth="1.4"></path>
                <path d="M7.3 4.8h5.4" fill="none" stroke="currentColor" strokeLinecap="round" strokeWidth="1.4"></path>
            </svg>
        );
    }

    if (panelId === "soumission") {
        return (
            <svg aria-hidden="true" viewBox="0 0 20 20">
                <path d="M5 4h8l2 2v10.5a.5.5 0 0 1-.5.5H5.5A.5.5 0 0 1 5 16.5z" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.4"></path>
                <path d="M13 4v2.5H15" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.2"></path>
                <path d="M7.5 9.5h5M7.5 12h5M7.5 14.5h3" fill="none" stroke="currentColor" strokeLinecap="round" strokeWidth="1.3"></path>
            </svg>
        );
    }

    if (panelId === "clients") {
        return (
            <svg aria-hidden="true" viewBox="0 0 20 20">
                <circle cx="10" cy="7.5" r="2.6" fill="none" stroke="currentColor" strokeWidth="1.5"></circle>
                <path d="M4.5 16c.6-2.8 2.9-4.4 5.5-4.4s4.9 1.6 5.5 4.4" fill="none" stroke="currentColor" strokeLinecap="round" strokeWidth="1.5"></path>
            </svg>
        );
    }

    if (panelId === "agenda") {
        return (
            <svg aria-hidden="true" viewBox="0 0 20 20">
                <rect x="4" y="5" width="12" height="11" rx="1.6" fill="none" stroke="currentColor" strokeWidth="1.5"></rect>
                <path d="M4 8.5h12" fill="none" stroke="currentColor" strokeWidth="1.5"></path>
                <path d="M7.5 4v2M12.5 4v2" fill="none" stroke="currentColor" strokeLinecap="round" strokeWidth="1.5"></path>
                <circle cx="7.5" cy="11.5" r="0.9" fill="currentColor"></circle>
                <circle cx="10" cy="11.5" r="0.9" fill="currentColor" opacity="0.5"></circle>
            </svg>
        );
    }

    if (panelId === "expenses") {
        return (
            <svg aria-hidden="true" viewBox="0 0 20 20">
                <path d="M4 6h12v9H4z" fill="none" stroke="currentColor" strokeLinejoin="round" strokeWidth="1.5"></path>
                <path d="M4 9h12" fill="none" stroke="currentColor" strokeWidth="1.5"></path>
                <path d="M9 12h2" fill="none" stroke="currentColor" strokeLinecap="round" strokeWidth="1.5"></path>
                <circle cx="7" cy="12.5" r="0.6" fill="currentColor"></circle>
            </svg>
        );
    }

    if (panelId === "labor") {
        return (
            <svg aria-hidden="true" viewBox="0 0 20 20">
                <path d="M6 13l-2-2 4-4 2 2-4 4z" fill="none" stroke="currentColor" strokeLinejoin="round" strokeWidth="1.5"></path>
                <path d="M11 8l4-4" fill="none" stroke="currentColor" strokeLinecap="round" strokeWidth="1.5"></path>
                <circle cx="15.5" cy="4.5" r="1.3" fill="none" stroke="currentColor" strokeWidth="1.5"></circle>
                <path d="M5 15l-1 1" fill="none" stroke="currentColor" strokeLinecap="round" strokeWidth="1.5"></path>
            </svg>
        );
    }

    return (
        <svg aria-hidden="true" viewBox="0 0 20 20">
            <path d="M5 5h10v10H5z" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5"></path>
            <circle cx="10" cy="10" r="2" fill="currentColor" opacity="0.45"></circle>
        </svg>
    );
}

function getCompactPanelTitle(panelId, language) {
    const titles = {
        planner: language === "en" ? "Plan" : "Plan",
        generate: language === "en" ? "Retouches" : "Retouches",
        "prepare-estimate": language === "en" ? "Budget" : "Budget",
        studio: language === "en" ? "Estimé" : "Estimé",
        design: language === "en" ? "Design" : "Design",
        soumission: language === "en" ? "Quote" : "Soumission",
        factures: language === "en" ? "Invoices" : "Factures",
        projets: language === "en" ? "Projects" : "Projets",
        dashboard: language === "en" ? "Dashboard" : "Tableau",
        clients: language === "en" ? "Clients" : "Clients",
        agenda: language === "en" ? "Agenda" : "Agenda",
        expenses: language === "en" ? "Expenses" : "Dépenses",
        labor: language === "en" ? "Labor" : "Main-d'œuvre"
    };

    return titles[panelId] || panelId;
}

function getCompactPanelStatusTone(panel) {
    return panel?.disabled ? "locked" : "ready";
}

function formatProjectTimestamp(value, language) {
    if (!value) {
        return "";
    }

    try {
        return new Intl.DateTimeFormat(language === "en" ? "en-CA" : "fr-CA", {
            dateStyle: "medium",
            timeStyle: "short"
        }).format(new Date(value));
    } catch {
        return "";
    }
}

function AppSidebar({
    activeWorkspacePanel,
    activeRoomLabel,
    activeWorkflowLabel,
    accountWorkspace,
    appMetrics,
    authUser,
    creditBalance,
    isUnlimitedCredits,
    onBuyCredits,
    onSignOut,
    currentStep,
    demoProjectTemplates,
    isAdvisorChatOpen,
    isCollapsed,
    language,
    nextStep,
    onCreateProjectUser,
    onDeleteProject,
    onDeleteProjectVersion,
    onLoadDemoProject,
    onLoadProjectVersion,
    onLanguageChange,
    onPanelSelect,
    onProjectNameChange,
    onProjectSelect,
    onProjectUserDraftChange,
    onResumeProject,
    onSaveProject,
    onSaveProjectAsNew,
    onShareProject,
    onStartNewProject,
    onToggleAdvisorChat,
    onToggleSidebar,
    onUpdateProjectUser,
    onUserSelect,
    onOpenLegalPage,
    onOpenAccountSettings,
    onOpenHelpFaq,
    onOpenInbox,
    onViewModeChange,
    inboxUnreadCount,
    viewMode,
    viewModes,
    workflowProgress,
    workflowSteps,
    workspacePanels
}) {
    const [isAccountSectionOpen, setIsAccountSectionOpen] = useState(false);
    const [isPreferencesOpen, setIsPreferencesOpen] = useState(false);
    const [missionCompleteMsg, setMissionCompleteMsg] = useState(null);
    const [isMoreMenuOpen, setIsMoreMenuOpen] = useState(false);
    const moreMenuRef = useRef(null);
    const prevCompletedStepsRef = useRef(new Set());

    useEffect(() => {
        if (!isMoreMenuOpen) return;
        const onClickAway = (e) => {
            if (moreMenuRef.current && !moreMenuRef.current.contains(e.target)) setIsMoreMenuOpen(false);
        };
        document.addEventListener("mousedown", onClickAway);
        return () => document.removeEventListener("mousedown", onClickAway);
    }, [isMoreMenuOpen]);

    useEffect(() => {
        if (!Array.isArray(workflowSteps)) return;
        const nowCompleted = new Set(workflowSteps.filter((s) => s.completed).map((s) => s.id));
        let justCompletedLabel = null;
        for (const id of nowCompleted) {
            if (!prevCompletedStepsRef.current.has(id)) {
                const step = workflowSteps.find((s) => s.id === id);
                justCompletedLabel = step?.label || "Étape";
            }
        }
        prevCompletedStepsRef.current = nowCompleted;
        if (justCompletedLabel) {
            setMissionCompleteMsg(justCompletedLabel);
            const timer = setTimeout(() => setMissionCompleteMsg(null), 3800);
            return () => clearTimeout(timer);
        }
    }, [workflowSteps]);

    const tx = (label) => translateUiLabel(language, label);
    const activePanel = Array.isArray(workspacePanels)
        ? workspacePanels.find((panel) => panel.id === activeWorkspacePanel) || null
        : null;
    const activeProjectUser = accountWorkspace?.activeProjectUser || null;
    const activeProjectSummary = accountWorkspace?.activeProjectSummary || null;
    const projectUsers = Array.isArray(accountWorkspace?.projectUsers) ? accountWorkspace.projectUsers : [];
    const projectLibrary = Array.isArray(accountWorkspace?.projectLibrary) ? accountWorkspace.projectLibrary : [];
    const activeProjectVersions = Array.isArray(accountWorkspace?.activeProjectVersions) ? accountWorkspace.activeProjectVersions : [];
    const availableDemoProjects = Array.isArray(demoProjectTemplates) ? demoProjectTemplates : [];
    const isSavingProject = Boolean(accountWorkspace?.isSavingProject);
    const isAccountLoading = Boolean(accountWorkspace?.isLoading);
    const saveFeedback = typeof accountWorkspace?.saveFeedback === "string" ? accountWorkspace.saveFeedback.trim() : "";
    const selectedProjectEntry = projectLibrary.find((projectEntry) => projectEntry.id === accountWorkspace?.selectedProjectId) || null;
    const totalSavedVersionCount = projectLibrary.reduce((sum, projectEntry) => sum + Number(projectEntry?.versionCount || 0), 0);
    const activeProjectUpdatedAt = formatProjectTimestamp(
        selectedProjectEntry?.updatedAt || activeProjectSummary?.updatedAt || activeProjectVersions[0]?.createdAt,
        language
    );
    const completedStepCount = Number(workflowProgress?.completedSteps)
        || (Array.isArray(workflowSteps)
            ? workflowSteps.filter((step) => {
                const normalizedState = String(step?.status || step?.state || "").toLowerCase();
                return step?.isReady || step?.isComplete || normalizedState === "ready" || normalizedState === "done" || normalizedState === "completed";
            }).length
            : 0);
    const totalStepCount = Number(workflowProgress?.totalSteps) || (Array.isArray(workflowSteps) ? workflowSteps.length : 0);
    const progressPercent = Math.max(
        0,
        Math.min(
            100,
            Math.round(
                Number.isFinite(Number(workflowProgress?.percent))
                    ? Number(workflowProgress.percent)
                    : (totalStepCount > 0 ? (completedStepCount / totalStepCount) * 100 : 0)
            )
        )
    );
    const assetPreviews = Array.isArray(activeProjectSummary?.assetPreviews) ? activeProjectSummary.assetPreviews.slice(0, 6) : [];
    const compactViewModeLabel = viewMode === viewModes?.client
        ? (language === "en" ? "Client" : "Client")
        : (language === "en" ? "Pro" : "Pro");
    const saveProjectLabel = accountWorkspace?.selectedProjectId ? tx("Mettre à jour la sauvegarde") : tx("Sauvegarder le projet");
    const compactSaveProjectLabel = accountWorkspace?.selectedProjectId ? tx("Mettre à jour") : tx("Sauvegarder");
    const saveActionLabel = isSavingProject ? (language === "en" ? "Saving..." : "Enregistrement...") : saveProjectLabel;
    const compactSaveActionLabel = isSavingProject ? (language === "en" ? "Saving..." : "Enregistrement...") : compactSaveProjectLabel;
    const createAccountLabel = projectUsers.length > 0 ? tx("Créer un autre compte") : tx("Créer le compte");
    const updateAccountLabel = activeProjectUser?.id ? tx("Mettre à jour le compte actif") : tx("Enregistrer le compte actif");
    const hasActiveAccount = Boolean(activeProjectUser?.id || accountWorkspace?.selectedUserId);
    const saveStatusTone = isSavingProject
        ? "saving"
        : activeProjectUpdatedAt
            ? "saved"
            : hasActiveAccount
                ? "draft"
                : "blocked";
    const saveStatusLabel = isSavingProject
        ? (language === "en" ? "Saving now" : "Sauvegarde en cours")
        : activeProjectUpdatedAt
            ? (language === "en" ? "Saved project linked" : "Projet lié prêt")
            : hasActiveAccount
                ? (language === "en" ? "Ready to save" : "Prêt à sauvegarder")
                : (language === "en" ? "Account required" : "Compte requis");
    const saveHelperText = saveFeedback || (isSavingProject
        ? (language === "en"
            ? "Syncing the active room, saved versions, and working assets."
            : "Synchronisation de la pièce active, des versions sauvegardées et des visuels de travail.")
        : activeProjectUpdatedAt
            ? (language === "en"
                ? "A new version will be added to the selected project under the active account."
                : "Une nouvelle version sera ajoutée au projet sélectionné sous le compte actif.")
            : hasActiveAccount
                ? (language === "en"
                    ? "Name the draft clearly, then save to create the first reusable version."
                    : "Donne un nom clair au brouillon puis sauvegarde pour créer la première version réutilisable.")
                : (language === "en"
                    ? "Create or select an account so the project save has an owner."
                    : "Crée ou sélectionne un compte pour rattacher la sauvegarde à un espace de travail."));
    const isTopRibbonMenuOpen = isAccountSectionOpen || isPreferencesOpen;
    const fallbackRibbonMetrics = [
        { label: language === "en" ? "Projects" : "Projets", value: String(projectLibrary.length) },
        { label: language === "en" ? "Versions" : "Versions", value: String(totalSavedVersionCount) },
        { label: language === "en" ? "Images" : "Images", value: String(activeProjectSummary?.assetCount || 0) },
        { label: language === "en" ? "Next" : "Suite", value: nextStep?.label ? tx(nextStep.label) : `${progressPercent}%` }
    ];
    const ribbonMetricsSource = Array.isArray(appMetrics)
        ? appMetrics
        : Array.isArray(appMetrics?.items)
            ? appMetrics.items
            : fallbackRibbonMetrics;
    const ribbonMetrics = ribbonMetricsSource.slice(0, 4).map((metric, index) => ({
        label: metric?.label || metric?.title || fallbackRibbonMetrics[index]?.label || "",
        value: metric?.value ?? metric?.displayValue ?? metric?.count ?? fallbackRibbonMetrics[index]?.value ?? ""
    }));

    function closeTopRibbonMenus() {
        setIsAccountSectionOpen(false);
        setIsPreferencesOpen(false);
    }

    const accountDrawer = (
        <div className="app-sidebar-card surface-card app-topbar-drawer app-topbar-inline-drawer app-account-drawer">
            <div className="sidebar-section-heading sidebar-section-heading-collapsible">
                <div>
                    <p className="panel-eyebrow">{tx("Espace utilisateur")}</p>
                    <p className="panel-caption">{authUser ? authUser.email : tx("Compte local, projets sauvegardés et banque d'images de travail.")}</p>
                </div>
                <button className="sidebar-section-toggle is-open" onClick={() => setIsAccountSectionOpen(false)} type="button">
                    <span>{tx("Fermer")}</span>
                    <strong aria-hidden="true">×</strong>
                </button>
            </div>
            <div className="app-session-highlight app-account-highlight">
                {!authUser ? (
                <div className="app-sidebar-field">
                    <label htmlFor="project-user-select">{tx("Compte actif")}</label>
                    <select id="project-user-select" disabled={isAccountLoading || projectUsers.length === 0} onChange={(event) => onUserSelect(event.target.value)} value={accountWorkspace?.selectedUserId || ""}>
                        {projectUsers.length === 0
                            ? <option value="">{isAccountLoading ? tx("Chargement des comptes…") : tx("Aucun compte — créer un compte ci-dessous")}</option>
                            : null}
                        {projectUsers.map((userEntry) => (
                            <option key={userEntry.id} value={userEntry.id}>{userEntry.displayName}</option>
                        ))}
                    </select>
                </div>
                ) : null}
                <span className="app-session-label">{tx("Espace courant")}</span>
                <strong className="app-session-value">{authUser?.email || activeProjectUser?.displayName || tx("Créer un compte local")}</strong>
                <p className="app-session-note">{authUser ? tx("Projets sauvegardés dans le cloud.") : (activeProjectUser?.email || tx("Les sauvegardes restent rattachées à ce compte dans l'atelier local."))}</p>
                <div className="app-account-stat-grid" aria-hidden="true">
                    <div className="app-account-stat-card">
                        <span className="app-account-stat-label">{tx("Projets")}</span>
                        <strong className="app-account-stat-value">{projectLibrary.length}</strong>
                    </div>
                    <div className="app-account-stat-card">
                        <span className="app-account-stat-label">{tx("Versions")}</span>
                        <strong className="app-account-stat-value">{totalSavedVersionCount}</strong>
                    </div>
                    <div className="app-account-stat-card">
                        <span className="app-account-stat-label">{tx("Visuels")}</span>
                        <strong className="app-account-stat-value">{activeProjectSummary?.assetCount || 0}</strong>
                    </div>
                    {authUser ? (
                        <div className="app-account-stat-card">
                            <span className="app-account-stat-label">{tx("Crédits")}</span>
                            <strong className="app-account-stat-value">{isUnlimitedCredits ? "∞" : (creditBalance ?? "…")}</strong>
                        </div>
                    ) : null}
                </div>
                {authUser && !isUnlimitedCredits ? (
                    <div className="app-sidebar-action-row" style={{ marginTop: "8px", marginBottom: "4px" }}>
                        <button className="app-primary-sidebar-button" onClick={onBuyCredits} type="button" style={{ background: "#2d6a4f", fontSize: "13px", padding: "8px 16px" }}>
                            {tx("Acheter des crédits")}
                        </button>
                    </div>
                ) : null}
                <div className="app-session-progress" aria-hidden="true">
                    <div className="app-session-progress-meta">
                        <span>{tx("Progression")}</span>
                        <strong>{progressPercent}%</strong>
                    </div>
                    <div className="workflow-progress-track app-session-progress-track">
                        <span className="workflow-progress-fill" style={{ width: `${progressPercent}%` }}></span>
                    </div>
                    <div className="app-session-progress-pills">
                        <span className="workflow-summary-pill">{tx(`${completedStepCount}/${totalStepCount || 4} étapes prêtes`)}</span>
                        <span className="workflow-summary-pill">{tx(`${projectLibrary.length} projets suivis`)}</span>
                    </div>
                </div>
            </div>
            <div aria-busy={isSavingProject} className="app-project-workspace-card">
                <div className="app-project-library-heading">
                    <strong>{tx("Projet actif")}</strong>
                    <span>{accountWorkspace?.selectedProjectId ? tx("Projet sélectionné") : tx("Brouillon en cours")}</span>
                </div>
                <div className="app-project-save-status">
                    <span className={`app-project-save-pill is-${saveStatusTone}`}>{saveStatusLabel}</span>
                    <p className="app-project-save-helper">{saveHelperText}</p>
                </div>
                <div className="app-sidebar-field">
                    <label htmlFor="active-project-name">{tx("Nom du projet")}</label>
                    <input
                        id="active-project-name"
                        onChange={(event) => onProjectNameChange(event.target.value)}
                        placeholder={tx("Ex. Cuisine principale Dupont")}
                        type="text"
                        value={accountWorkspace?.currentProjectName || ""}
                    />
                </div>
                <p className="app-session-note">
                    {activeProjectUpdatedAt
                        ? `${tx("Dernière sauvegarde")} ${activeProjectUpdatedAt}`
                        : tx("Renomme le projet puis sauvegarde pour créer une base claire dans l'atelier.")}
                </p>
                <div className="app-project-quick-actions">
                    <button className="app-primary-sidebar-button" disabled={isSavingProject} onClick={onSaveProject} type="button">
                        {saveActionLabel}
                    </button>
                    <button className="app-secondary-sidebar-button" disabled={isSavingProject} onClick={onSaveProjectAsNew} type="button">
                        {tx("Sauvegarder comme nouveau projet")}
                    </button>
                    <button className="app-secondary-sidebar-button" disabled={isSavingProject} onClick={onStartNewProject} type="button">
                        {tx("Préparer un nouveau projet")}
                    </button>
                    {onShareProject && authUser ? (
                        <button className="app-secondary-sidebar-button app-share-project-btn" onClick={onShareProject} type="button">
                            📤 {tx("Partager ce projet")}
                        </button>
                    ) : null}
                </div>
            </div>
            {authUser ? (
                <div className="app-project-account-editor">
                    <div className="app-project-library-heading">
                        <strong>{tx("Compte connecté")}</strong>
                        <span>{authUser.email}</span>
                    </div>
                    <div className="app-sidebar-action-row">
                        <button className="app-secondary-sidebar-button" onClick={onSignOut} type="button">
                            {tx("Déconnexion")}
                        </button>
                    </div>
                </div>
            ) : (
            <div className="app-project-account-editor">
                <div className="app-project-library-heading">
                    <strong>{tx("Compte de travail")}</strong>
                    <span>{activeProjectUser?.id ? tx("Modifie le compte actif ou crée un autre espace") : tx("Crée un premier compte local")}</span>
                </div>
                <div className="app-sidebar-field-grid">
                    <div className="app-sidebar-field">
                        <label htmlFor="project-user-name">{tx("Nom du compte")}</label>
                        <input id="project-user-name" onChange={(event) => onProjectUserDraftChange("displayName", event.target.value)} placeholder={tx("Ex. Julie Tremblay")} type="text" value={accountWorkspace?.draft?.displayName || ""} />
                    </div>
                    <div className="app-sidebar-field">
                        <label htmlFor="project-user-email">{tx("Courriel")}</label>
                        <input id="project-user-email" onChange={(event) => onProjectUserDraftChange("email", event.target.value)} placeholder={tx("Optionnel")} type="email" value={accountWorkspace?.draft?.email || ""} />
                    </div>
                </div>
                <div className="app-sidebar-action-row app-sidebar-action-row-double">
                    <button className="app-secondary-sidebar-button" onClick={onCreateProjectUser} type="button">
                        {createAccountLabel}
                    </button>
                    <button className="app-secondary-sidebar-button" onClick={onUpdateProjectUser} type="button">
                        {updateAccountLabel}
                    </button>
                </div>
            </div>
            )}
            {accountWorkspace?.error ? <p className="app-sidebar-inline-error">{tx(accountWorkspace.error)}</p> : null}
            {availableDemoProjects.length > 0 ? (
                <div className="app-project-library-block">
                    <div className="app-project-library-heading">
                        <strong>{tx("Projets démo")}</strong>
                        <span>{language === "en" ? "Ready-to-review scenarios" : "Scénarios prêts à relire"}</span>
                    </div>
                    <div className="app-project-library-list">
                        {availableDemoProjects.map((template) => (
                            <div className="app-project-library-card" key={template.id}>
                                <button className="app-project-library-main" onClick={() => onLoadDemoProject(template.id)} type="button">
                                    <span className="app-project-library-card-top">
                                        <span className="app-project-library-title">{template.projectName}</span>
                                        <span className="app-project-library-badge">{template.badgeLabel}</span>
                                    </span>
                                    <span className="app-project-library-meta">{template.roomLabel} • planner + estimate + dossier</span>
                                    <span className="app-project-library-meta">{template.summary}</span>
                                </button>
                                <div className="app-project-library-actions">
                                    <button className="app-project-library-open" onClick={() => onLoadDemoProject(template.id)} type="button">
                                        {language === "en" ? "Load demo" : "Charger la démo"}
                                    </button>
                                </div>
                            </div>
                        ))}
                    </div>
                </div>
            ) : null}
            <div className="app-project-library-block">
                <div className="app-project-library-heading">
                    <strong>{tx("Projets sauvegardés")}</strong>
                    <span>{tx(`${activeProjectVersions.length} versions dans le projet actif`)}</span>
                </div>
                {projectLibrary.length > 0 ? (
                    <div className="app-project-library-list">
                        {projectLibrary.map((projectEntry) => {
                            const isActiveProject = accountWorkspace?.selectedProjectId === projectEntry.id;
                            const projectUpdatedAt = formatProjectTimestamp(projectEntry.updatedAt, language);

                            return (
                                <div className={isActiveProject ? "app-project-library-card active" : "app-project-library-card"} key={projectEntry.id}>
                                    <button className="app-project-library-main" onClick={() => onProjectSelect(projectEntry.id)} type="button">
                                        <span className="app-project-library-card-top">
                                            <span className="app-project-library-title">{projectEntry.projectName}</span>
                                            {isActiveProject ? <span className="app-project-library-badge">{tx("Actif")}</span> : null}
                                        </span>
                                        <span className="app-project-library-meta">{tx(projectEntry.targetRoomKind === "bathroom" ? "Salle de bain" : "Cuisine")} • {tx(`${projectEntry.versionCount} versions`)}</span>
                                        {projectUpdatedAt ? <span className="app-project-library-meta">{tx("Mis à jour")} {projectUpdatedAt}</span> : null}
                                    </button>
                                    <div className="app-project-library-actions">
                                        <button className="app-project-library-open" onClick={() => onResumeProject(projectEntry.id)} type="button">
                                            {tx("Reprendre")}
                                        </button>
                                        <button className="app-project-library-delete" onClick={() => onDeleteProject(projectEntry.id)} type="button">
                                            {tx("Effacer")}
                                        </button>
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                ) : <p className="app-session-note">{isAccountLoading ? tx("Chargement des projets…") : tx("Aucun projet sauvegardé pour ce compte pour le moment. Renomme le projet actif puis utilise la sauvegarde principale pour démarrer une base propre.")}</p>}
            </div>
            {accountWorkspace?.selectedProjectId && activeProjectVersions.length > 0 ? (
                <div className="app-project-library-block">
                    <div className="app-project-library-heading">
                        <strong>{tx("Versions du projet sélectionné")}</strong>
                        <span>{tx(`${activeProjectVersions.length} versions`)}</span>
                    </div>
                    <div className="app-project-version-list">
                        {activeProjectVersions.map((versionEntry) => (
                            <div className="app-project-version-row" key={versionEntry.id}>
                                <button className="app-project-version-main" onClick={() => onLoadProjectVersion(versionEntry)} type="button">
                                    <span className="app-project-library-title">{versionEntry.projectName}</span>
                                    <span className="app-project-library-meta">{formatProjectTimestamp(versionEntry.createdAt, language)}</span>
                                </button>
                                <div className="app-project-library-actions">
                                    <button className="app-project-library-open" onClick={() => onProjectSelect(versionEntry.projectId)} type="button">
                                        {tx("Sélectionner")}
                                    </button>
                                    <button className="app-project-library-delete" onClick={() => onDeleteProjectVersion(versionEntry.id)} type="button">
                                        {tx("Effacer")}
                                    </button>
                                </div>
                            </div>
                        ))}
                    </div>
                </div>
            ) : null}
            {activeProjectSummary ? (
                <div className="app-project-bank">
                    <div className="app-project-library-heading">
                        <strong>{activeProjectSummary.projectName || accountWorkspace?.currentProjectName || tx("Projet actif")}</strong>
                        <span>{activeProjectUpdatedAt ? `${tx("Mis à jour")} ${activeProjectUpdatedAt}` : tx("Projet prêt à reprendre")}</span>
                    </div>
                    <div className="app-session-reward-row app-project-bank-meta">
                        <span className="app-session-reward-label">{tx("Banque média")}</span>
                        <strong>{tx(`${activeProjectSummary.assetCount || 0} visuels conservés`)}</strong>
                    </div>
                    {assetPreviews.length > 0 ? (
                        <div className="app-project-asset-grid">
                            {assetPreviews.map((assetEntry) => (
                                <figure className="app-project-asset-card" key={assetEntry.id}>
                                    <img alt={assetEntry.label} loading="lazy" src={assetEntry.url} />
                                    <figcaption>{assetEntry.label}</figcaption>
                                </figure>
                            ))}
                        </div>
                    ) : <p className="app-session-note">{tx("Les futures images générées, modifiées ou importées seront conservées ici.")}</p>}
                </div>
            ) : null}
        </div>
    );

    const preferencesDrawer = (
        <div className="app-sidebar-card surface-card app-topbar-drawer app-topbar-inline-drawer app-preferences-drawer">
            <div className="sidebar-section-heading sidebar-section-heading-collapsible">
                <div>
                    <p className="panel-eyebrow">{tx("Préférences")}</p>
                    <p className="panel-caption">{tx("Basculer entre lecture client et pilotage entrepreneur.")}</p>
                </div>
                <button className="sidebar-section-toggle is-open" onClick={() => setIsPreferencesOpen(false)} type="button">
                    <span>{tx("Fermer")}</span>
                    <strong aria-hidden="true">×</strong>
                </button>
            </div>
            <div className="app-toggle-pair" role="tablist" aria-label={tx("Mode d'affichage studio")}>
                <button
                    aria-selected={viewMode === viewModes?.client}
                    className={viewMode === viewModes?.client ? "active" : ""}
                    onClick={() => onViewModeChange(viewModes?.client || viewMode)}
                    type="button"
                >
                    {tx("Vue client")}
                </button>
                <button
                    aria-selected={viewMode === viewModes?.contractor}
                    className={viewMode === viewModes?.contractor ? "active" : ""}
                    onClick={() => onViewModeChange(viewModes?.contractor || viewMode)}
                    type="button"
                >
                    {tx("Vue entrepreneur")}
                </button>
            </div>
            <div className="app-toggle-pair" role="tablist" aria-label={tx("Langue")}>
                <button aria-selected={language === "fr"} className={language === "fr" ? "active" : ""} onClick={() => onLanguageChange("fr")} type="button">FR</button>
                <button aria-selected={language === "en"} className={language === "en" ? "active" : ""} onClick={() => onLanguageChange("en")} type="button">EN</button>
            </div>
            {authUser && onOpenAccountSettings ? (
                <button
                    className="app-primary-sidebar-button"
                    onClick={() => { setIsPreferencesOpen(false); onOpenAccountSettings(); }}
                    type="button"
                    style={{ marginTop: "8px", width: "100%", padding: "9px 14px", borderRadius: "8px", border: "1px solid var(--input-border, #d4cbbf)", background: "var(--surface-card, #fff)", color: "var(--text-secondary, #3a3127)", fontSize: "13px", fontWeight: 600, cursor: "pointer", textAlign: "center" }}
                >
                    {language === "en" ? "My Account — Province, city, preferences" : "Mon compte — Province, ville, préférences"}
                </button>
            ) : null}
            <p className="sidebar-shortcut-note">{tx("Raccourcis : 1-4 changent de vue, Ctrl+B replie le panneau.")}</p>
        </div>
    );

    return (
        <>
            {missionCompleteMsg ? (
                <div className="mission-complete-toast" key={missionCompleteMsg}>
                    {[
                        { tx: '-32px', ty: '-22px', delay: '20ms', bg: '#34d399' },
                        { tx: '32px',  ty: '-26px', delay: '55ms', bg: '#6ee7b7' },
                        { tx: '-24px', ty: '28px',  delay: '10ms', bg: '#10b981' },
                        { tx: '26px',  ty: '26px',  delay: '75ms', bg: '#a7f3d0' },
                        { tx: '-38px', ty: '4px',   delay: '35ms', bg: '#34d399' },
                        { tx: '40px',  ty: '-4px',  delay: '15ms', bg: '#6ee7b7' },
                        { tx: '8px',   ty: '-34px', delay: '62ms', bg: '#d1fae5' },
                        { tx: '-8px',  ty: '34px',  delay: '44ms', bg: '#10b981' },
                    ].map((p, i) => (
                        <span
                            key={i}
                            className="mission-toast-particle"
                            style={{ '--tx': p.tx, '--ty': p.ty, '--delay': p.delay, background: p.bg }}
                        />
                    ))}
                    <span className="mission-complete-icon" aria-hidden="true">✦</span>
                    <div>
                        <strong>{language === "en" ? "Mission complete!" : "Mission accomplie !"}</strong>
                        <span>{tx(missionCompleteMsg)}</span>
                    </div>
                </div>
            ) : null}
            <aside className={isCollapsed ? "app-sidebar is-collapsed" : "app-sidebar"}>
                <div className={isTopRibbonMenuOpen ? "app-top-ribbon surface-card app-top-ribbon--menu-open" : "app-top-ribbon surface-card"} style={{ '--project-progress': `${progressPercent}%` }}>
                <div className="app-top-ribbon-brand">
                    <div className="app-sidebar-utility-brand">
                        <img alt="DesIAgn Studio" className="app-sidebar-mini-logo app-top-ribbon-logo" src="/logo-removebg-preview.png" />
                        <div className="app-sidebar-utility-copy app-top-ribbon-brand-copy">
                            <span className="app-sidebar-utility-label">DesIAgn Studio</span>
                            <strong>{tx(activeWorkflowLabel || activePanel?.label || activeRoomLabel || currentStep?.label || "Studio")}</strong>
                        </div>
                    </div>
                </div>

                <nav aria-label={tx("Navigation rapide")} className="app-nav app-top-ribbon-nav app-top-ribbon-nav--compact">
                    {(() => {
                        const PRIMARY_IDS = ["planner", "generate", "prepare-estimate", "studio", "soumission", "factures", "projets", "agenda"];
                        const allPanels = Array.isArray(workspacePanels) ? workspacePanels : [];
                        const byId = new Map(allPanels.map((p) => [p.id, p]));
                        const primary = PRIMARY_IDS.map((id) => byId.get(id)).filter(Boolean);
                        const overflow = allPanels.filter((p) => !PRIMARY_IDS.includes(p.id));
                        const renderBtn = (panel) => (
                            <button
                                aria-pressed={activeWorkspacePanel === panel.id}
                                className={[
                                    "app-nav-button",
                                    "app-top-ribbon-nav-button",
                                    `app-top-ribbon-nav-button--${panel.id}`,
                                    activeWorkspacePanel === panel.id ? "active" : "",
                                    panel.disabled ? "is-disabled" : "",
                                    panel.completed ? "is-mission-done" : ""
                                ].filter(Boolean).join(" ")}
                                data-panel-status={getCompactPanelStatusTone(panel)}
                                data-step-completed={panel.completed ? "true" : "false"}
                                disabled={panel.disabled}
                                key={panel.id}
                                onClick={() => {
                                    closeTopRibbonMenus();
                                    setIsMoreMenuOpen(false);
                                    onPanelSelect(panel.id);
                                }}
                                title={panel.disabled ? `${tx(panel.label)}: ${tx(panel.statusReason)}` : `${tx(panel.label)} (${panel.keyboardHint})`}
                                type="button"
                            >
                                <span className="app-nav-index">{panel.keyboardHint}</span>
                                <span aria-hidden="true" className="app-top-ribbon-nav-key">{panel.keyboardHint}</span>
                                <span className="app-nav-glyph" aria-hidden="true">
                                    <SidebarPanelIcon panelId={panel.id} />
                                </span>
                                <span className="app-nav-text">
                                    <span className="app-nav-eyebrow">{tx(panel.eyebrow)}</span>
                                    <strong>{tx(panel.label)}</strong>
                                    <span className="app-nav-status">{tx(panel.statusLabel)}</span>
                                    <span className="app-nav-copy">{tx(panel.actionLabel)}</span>
                                </span>
                                <span className="app-top-ribbon-nav-copy">
                                    <span className="app-top-ribbon-step-dot" aria-hidden="true">
                                        {panel.completed ? "✓" : "·"}
                                    </span>
                                    <span className="app-top-ribbon-nav-label">{getCompactPanelTitle(panel.id, language)}</span>
                                </span>
                            </button>
                        );
                        const overflowActive = overflow.some((p) => p.id === activeWorkspacePanel);
                        return (
                            <>
                                {primary.map(renderBtn)}
                                {(overflow.length > 0 || onOpenHelpFaq) && (
                                    <div className="app-nav-more" ref={moreMenuRef}>
                                        <button
                                            type="button"
                                            className={`app-nav-button app-top-ribbon-nav-button app-nav-more-trigger${overflowActive ? " active" : ""}${isMoreMenuOpen ? " is-open" : ""}`}
                                            aria-haspopup="menu"
                                            aria-expanded={isMoreMenuOpen}
                                            onClick={() => setIsMoreMenuOpen((v) => !v)}
                                            title={tx("Plus d'outils")}
                                        >
                                            <span className="app-nav-glyph" aria-hidden="true">
                                                <svg viewBox="0 0 20 20" width="16" height="16">
                                                    <circle cx="5" cy="10" r="1.5" fill="currentColor"/>
                                                    <circle cx="10" cy="10" r="1.5" fill="currentColor"/>
                                                    <circle cx="15" cy="10" r="1.5" fill="currentColor"/>
                                                </svg>
                                            </span>
                                            <span className="app-top-ribbon-nav-copy">
                                                <span className="app-top-ribbon-nav-label">
                                                    {overflowActive ? tx(byId.get(activeWorkspacePanel)?.label || "Plus") : tx("Plus")}
                                                </span>
                                            </span>
                                        </button>
                                        {isMoreMenuOpen && (
                                            <div className="app-nav-more-menu" role="menu">
                                                {overflow.map((panel) => (
                                                    <button
                                                        key={panel.id}
                                                        role="menuitem"
                                                        type="button"
                                                        disabled={panel.disabled}
                                                        className={`app-nav-more-item${activeWorkspacePanel === panel.id ? " active" : ""}${panel.disabled ? " is-disabled" : ""}`}
                                                        onClick={() => {
                                                            closeTopRibbonMenus();
                                                            setIsMoreMenuOpen(false);
                                                            onPanelSelect(panel.id);
                                                        }}
                                                    >
                                                        <span className="app-nav-more-icon">
                                                            <SidebarPanelIcon panelId={panel.id} />
                                                        </span>
                                                        <span className="app-nav-more-text">
                                                            <strong>{tx(panel.label)}</strong>
                                                            <span>{tx(panel.eyebrow)}</span>
                                                        </span>
                                                        {panel.completed && <span className="app-nav-more-check">✓</span>}
                                                    </button>
                                                ))}
                                                {onOpenHelpFaq ? (
                                                    <button
                                                        role="menuitem"
                                                        type="button"
                                                        className="app-nav-more-item"
                                                        onClick={() => {
                                                            closeTopRibbonMenus();
                                                            setIsMoreMenuOpen(false);
                                                            onOpenHelpFaq();
                                                        }}
                                                    >
                                                        <span className="app-nav-more-icon" aria-hidden="true" style={{ fontSize: "16px" }}>❓</span>
                                                        <span className="app-nav-more-text">
                                                            <strong>{language === "en" ? "Help & FAQ" : "Aide & FAQ"}</strong>
                                                            <span>{language === "en" ? "Search every feature" : "Recherche par mot-clé"}</span>
                                                        </span>
                                                    </button>
                                                ) : null}
                                            </div>
                                        )}
                                    </div>
                                )}
                            </>
                        );
                    })()}
                </nav>

                <div className="app-top-ribbon-project-wrap">
                <button
                    type="button"
                    aria-expanded={isAccountSectionOpen}
                    className={`app-top-ribbon-project app-top-ribbon-project-button${isAccountSectionOpen ? " is-active" : ""}`}
                    onClick={() => {
                        setIsPreferencesOpen(false);
                        setIsAccountSectionOpen((current) => !current);
                    }}
                    title={authUser?.email || activeProjectUser?.displayName || tx("Ouvrir l'espace compte")}
                >
                    <p className="panel-eyebrow">{tx("Projet actif")}</p>
                    <strong className="app-top-ribbon-project-title">{accountWorkspace?.currentProjectName || tx("Projet Rénovaction Studio")}</strong>
                    <p className="app-top-ribbon-project-meta">
                        {authUser?.email || activeProjectUser?.displayName || tx("Compte local")} • {tx(`${projectLibrary.length} projets`)} • {tx(`${totalSavedVersionCount} versions`)}
                        {authUser ? ` • ${isUnlimitedCredits ? "∞" : (creditBalance ?? "…")} ${tx("crédits")}` : ""}
                        {activeProjectUpdatedAt ? ` • ${tx("Mis à jour")} ${activeProjectUpdatedAt}` : ""}
                    </p>
                    <span className="app-top-ribbon-project-caret" aria-hidden="true">{isAccountSectionOpen ? "▲" : "▼"}</span>
                </button>
                {isAccountSectionOpen ? accountDrawer : null}
                </div>

                <div className="app-top-ribbon-status">
                    <div className="app-top-ribbon-metric-strip">
                        {ribbonMetrics.map((metric) => (
                            <div className="app-top-ribbon-metric" key={`${metric.label}-${metric.value}`}>
                                <span>{metric.label}</span>
                                <strong>{metric.value}</strong>
                            </div>
                        ))}
                    </div>
                    <div className="app-top-ribbon-toolkit">
                        <div className="ribbon-toolkit-pills">
                            <span className="ribbon-pill ribbon-pill--tier" title={compactViewModeLabel}>{compactViewModeLabel}</span>
                            <button
                                type="button"
                                className="ribbon-pill ribbon-pill--lang"
                                onClick={() => onLanguageChange(language === "fr" ? "en" : "fr")}
                                title={language === "fr" ? "Switch to English" : "Passer en français"}
                            >
                                {language.toUpperCase()}
                            </button>
                        </div>

                        <button
                            type="button"
                            className="ribbon-save-btn"
                            disabled={isSavingProject}
                            onClick={onSaveProject}
                            title={compactSaveActionLabel}
                        >
                            <span className="ribbon-save-icon" aria-hidden="true">
                                <svg viewBox="0 0 20 20" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                                    <path d="M4 4h10l3 3v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1z"/>
                                    <path d="M7 4v4h6V4"/>
                                    <rect x="6" y="11" width="8" height="5" rx="0.5"/>
                                </svg>
                            </span>
                            <span className="ribbon-save-label">{compactSaveActionLabel}</span>
                        </button>

                        <div className="ribbon-icon-cluster">
                            <button
                                type="button"
                                aria-pressed={isAdvisorChatOpen}
                                className={`ribbon-icon-btn${isAdvisorChatOpen ? " is-active" : ""}`}
                                onClick={onToggleAdvisorChat}
                                title={tx("Assistant IA")}
                            >
                                <span className="ribbon-icon-glyph" aria-hidden="true">✦</span>
                                <span className="ribbon-icon-label">{tx("IA")}</span>
                            </button>
                            {onShareProject && authUser ? (
                                <button
                                    type="button"
                                    className="ribbon-icon-btn"
                                    onClick={onShareProject}
                                    title={tx("Partager")}
                                >
                                    <span className="ribbon-icon-glyph" aria-hidden="true">
                                        <svg viewBox="0 0 20 20" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                                            <circle cx="6" cy="10" r="2"/>
                                            <circle cx="14" cy="5" r="2"/>
                                            <circle cx="14" cy="15" r="2"/>
                                            <path d="M7.7 9 12.3 6.1M7.7 11l4.6 2.9"/>
                                        </svg>
                                    </span>
                                    <span className="ribbon-icon-label">{tx("Partager")}</span>
                                </button>
                            ) : null}
                            {onOpenInbox ? (
                                <button
                                    type="button"
                                    className="ribbon-icon-btn ribbon-icon-btn--inbox"
                                    onClick={onOpenInbox}
                                    title={tx("Boîte de réception")}
                                >
                                    <span className="ribbon-icon-glyph" aria-hidden="true">
                                        <svg viewBox="0 0 20 20" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                                            <path d="M3 12V6a1 1 0 0 1 1-1h12a1 1 0 0 1 1 1v6"/>
                                            <path d="M3 12h4l1 2h4l1-2h4v3a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z"/>
                                        </svg>
                                    </span>
                                    <span className="ribbon-icon-label">{tx("Boîte")}</span>
                                    {(inboxUnreadCount || 0) > 0 ? (
                                        <strong className="ribbon-icon-badge">{inboxUnreadCount}</strong>
                                    ) : null}
                                </button>
                            ) : null}
                        <button
                            type="button"
                            aria-expanded={isPreferencesOpen}
                            className={`ribbon-icon-btn${isPreferencesOpen ? " is-active" : ""}`}
                            onClick={() => {
                                setIsAccountSectionOpen(false);
                                setIsPreferencesOpen((current) => !current);
                            }}
                            title={tx("Réglages")}
                        >
                            <span className="ribbon-icon-glyph" aria-hidden="true">
                                <svg viewBox="0 0 20 20" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
                                    <circle cx="10" cy="10" r="2.4"/>
                                    <path d="M10 2v2M10 16v2M2 10h2M16 10h2M4.3 4.3l1.4 1.4M14.3 14.3l1.4 1.4M4.3 15.7l1.4-1.4M14.3 5.7l1.4-1.4"/>
                                </svg>
                            </span>
                            <span className="ribbon-icon-label">{tx("Réglages")}</span>
                        </button>
                        </div>

                        {isPreferencesOpen ? preferencesDrawer : null}
                    </div>
                </div>

                </div>
                {onOpenLegalPage ? (
                    <div className="app-sidebar-legal" style={{ display: "flex", justifyContent: "center", gap: "10px", padding: "8px 12px 10px", fontSize: "11px", borderTop: "1px solid var(--sidebar-separator, rgba(122,110,95,0.12))" }}>
                        <button onClick={() => onOpenLegalPage("privacy")} type="button" style={{ background: "none", border: "none", color: "var(--sidebar-muted, #9a8e7f)", cursor: "pointer", fontSize: "11px", textDecoration: "underline", padding: 0 }}>
                            {language === "en" ? "Privacy" : "Confidentialité"}
                        </button>
                        <span style={{ color: "var(--sidebar-muted, #c4b9a8)" }}>·</span>
                        <button onClick={() => onOpenLegalPage("terms")} type="button" style={{ background: "none", border: "none", color: "var(--sidebar-muted, #9a8e7f)", cursor: "pointer", fontSize: "11px", textDecoration: "underline", padding: 0 }}>
                            {language === "en" ? "Terms" : "Conditions"}
                        </button>
                        <span style={{ color: "var(--sidebar-muted, #c4b9a8)" }}>·</span>
                        <span style={{ color: "var(--sidebar-muted, #9a8e7f)" }}>© 2026</span>
                    </div>
                ) : null}
            </aside>

            {isTopRibbonMenuOpen ? (
                <button
                    aria-label={isAccountSectionOpen ? tx("Fermer l'espace utilisateur") : tx("Fermer les préférences")}
                    className="app-topbar-drawer-scrim"
                    onClick={closeTopRibbonMenus}
                    type="button"
                ></button>
            ) : null}
        </>
    );
}

export default memo(AppSidebar);
