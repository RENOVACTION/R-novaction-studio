import { memo, useState } from "react";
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

    return (
        <svg aria-hidden="true" viewBox="0 0 20 20">
            <path d="M5 5h10v10H5z" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5"></path>
            <circle cx="10" cy="10" r="2" fill="currentColor" opacity="0.45"></circle>
        </svg>
    );
}

function getCompactPanelTitle(panelId, language) {
    const titles = {
        planner: language === "en" ? "Base" : "Base",
        generate: language === "en" ? "Choices" : "Choix",
        "prepare-estimate": language === "en" ? "Budget" : "Budget",
        studio: language === "en" ? "Dossier" : "Dossier",
        design: language === "en" ? "Design" : "Design"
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
    onStartNewProject,
    onToggleSidebar,
    onUpdateProjectUser,
    onUserSelect,
    onViewModeChange,
    viewMode,
    viewModes,
    workflowProgress,
    workflowSteps,
    workspacePanels
}) {
    const [isAccountSectionOpen, setIsAccountSectionOpen] = useState(false);
    const [isPreferencesOpen, setIsPreferencesOpen] = useState(false);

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
            <p className="sidebar-shortcut-note">{tx("Raccourcis : 1-4 changent de vue, Ctrl+B replie le panneau.")}</p>
        </div>
    );

    return (
        <>
            <aside className={isCollapsed ? "app-sidebar is-collapsed" : "app-sidebar"}>
                <div className={isTopRibbonMenuOpen ? "app-top-ribbon surface-card app-top-ribbon--menu-open" : "app-top-ribbon surface-card"}>
                <div className="app-top-ribbon-brand">
                    <div className="app-sidebar-utility-brand">
                        <img alt="DesIAgn Studio" className="app-sidebar-mini-logo app-top-ribbon-logo" src="/logo-removebg-preview.png" />
                        <div className="app-sidebar-utility-copy app-top-ribbon-brand-copy">
                            <span className="app-sidebar-utility-label">DesIAgn Studio</span>
                            <strong>{tx(activeWorkflowLabel || activePanel?.label || activeRoomLabel || currentStep?.label || "Studio")}</strong>
                        </div>
                    </div>
                    <button
                        aria-expanded={!isCollapsed}
                        aria-label={tx(isCollapsed ? "Afficher le panneau" : "Replier le panneau")}
                        className="app-sidebar-toggle-button app-top-ribbon-toggle"
                        onClick={() => {
                            closeTopRibbonMenus();
                            onToggleSidebar();
                        }}
                        title="Ctrl+B"
                        type="button"
                    >
                        <span className="app-sidebar-toggle-icon" aria-hidden="true">{isCollapsed ? "→" : "←"}</span>
                    </button>
                </div>

                <nav aria-label={tx("Navigation rapide")} className="app-nav app-top-ribbon-nav">
                    {(Array.isArray(workspacePanels) ? workspacePanels : []).map((panel) => (
                        <button
                            aria-pressed={activeWorkspacePanel === panel.id}
                            className={[
                                "app-nav-button",
                                "app-top-ribbon-nav-button",
                                `app-top-ribbon-nav-button--${panel.id}`,
                                activeWorkspacePanel === panel.id ? "active" : "",
                                panel.disabled ? "is-disabled" : ""
                            ].filter(Boolean).join(" ")}
                            data-panel-status={getCompactPanelStatusTone(panel)}
                            disabled={panel.disabled}
                            key={panel.id}
                            onClick={() => {
                                closeTopRibbonMenus();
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
                                <span className="app-top-ribbon-nav-label">{getCompactPanelTitle(panel.id, language)}</span>
                                <span className="app-top-ribbon-nav-meta">{tx(panel.eyebrow)}</span>
                            </span>
                        </button>
                    ))}
                </nav>

                <div className="app-top-ribbon-project">
                    <p className="panel-eyebrow">{tx("Projet actif")}</p>
                    <strong className="app-top-ribbon-project-title">{accountWorkspace?.currentProjectName || tx("Projet Rénovaction Studio")}</strong>
                    <p className="app-top-ribbon-project-meta">
                        {authUser?.email || activeProjectUser?.displayName || tx("Compte local")} • {tx(`${projectLibrary.length} projets`)} • {tx(`${totalSavedVersionCount} versions`)}
                        {authUser ? ` • ${isUnlimitedCredits ? "∞" : (creditBalance ?? "…")} ${tx("crédits")}` : ""}
                        {activeProjectUpdatedAt ? ` • ${tx("Mis à jour")} ${activeProjectUpdatedAt}` : ""}
                    </p>
                    <div className="app-top-ribbon-inline-actions">
                        <button className="app-primary-sidebar-button app-top-ribbon-primary" disabled={isSavingProject} onClick={onSaveProject} type="button">
                            {compactSaveActionLabel}
                        </button>
                        <button
                            aria-expanded={isAccountSectionOpen}
                            className="sidebar-section-toggle app-top-ribbon-secondary"
                            onClick={() => {
                                setIsPreferencesOpen(false);
                                setIsAccountSectionOpen((current) => !current);
                            }}
                            type="button"
                        >
                            <span>{language === "en" ? "Account" : "Compte"}</span>
                            <strong aria-hidden="true">+</strong>
                        </button>
                        {isAccountSectionOpen ? accountDrawer : null}
                    </div>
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
                    <div className="app-top-ribbon-preferences">
                        <span className="workflow-summary-pill">{compactViewModeLabel}</span>
                        <span className="workflow-summary-pill">{language.toUpperCase()}</span>
                        <button
                            aria-expanded={isPreferencesOpen}
                            className="sidebar-section-toggle app-top-ribbon-secondary"
                            onClick={() => {
                                setIsAccountSectionOpen(false);
                                setIsPreferencesOpen((current) => !current);
                            }}
                            type="button"
                        >
                            <span>{tx("Réglages")}</span>
                            <strong aria-hidden="true">+</strong>
                        </button>
                        {isPreferencesOpen ? preferencesDrawer : null}
                    </div>
                </div>

                </div>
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
