/**
 * quebecIntelligenceService.js
 *
 * Client-side service that resolves Quebec-specific renovation intelligence:
 * - Rebate/subvention programs matching the active room and scope
 * - Municipal permit requirements based on region and room
 * - Hidden cost risk alerts for the current scope
 * - Seasonal renovation tips
 * - Contract protection checklist
 * - Quote benchmark comparison
 */

/* ------------------------------------------------------------------ */
/*  Embedded data – kept inline to avoid async fetch during render     */
/* ------------------------------------------------------------------ */

const REBATE_PROGRAMS = [
    {
        id: "renoclimat-2026",
        programName: "Rénoclimat",
        provider: "Transition énergétique Québec",
        category: "energy-efficiency",
        roomKinds: ["kitchen", "bathroom", "basement", "living-room", "bedroom"],
        eligibleWorkTypes: ["insulation", "windows", "doors", "air-sealing", "heating-system", "ventilation"],
        rebateRange: { low: 275, high: 6500 },
        requiresPreAudit: true,
        applicationTiming: "before-work-starts",
        combinableWith: ["greener-homes-federal-2026"],
        titleFr: "Rénoclimat — Aide pour rénovations écoénergétiques",
        titleEn: "Rénoclimat — Energy-efficient renovation aid",
        summaryFr: "Subvention provinciale pour améliorer l'efficacité énergétique. Exige une évaluation avant et après travaux.",
        summaryEn: "Provincial subsidy to improve energy efficiency. Requires before and after evaluation.",
        actionFr: "Commander une évaluation Rénoclimat AVANT de commencer les travaux.",
        actionEn: "Order a Rénoclimat evaluation BEFORE starting work.",
        warningFr: "Si les travaux commencent avant l'évaluation initiale, la subvention est perdue.",
        warningEn: "If work starts before the initial evaluation, the subsidy is forfeited.",
        sourceUrl: "https://www.quebec.ca/habitation-territoire/chauffage-consommation-energie/aide-financiere-renovation-ecoenergetique"
    },
    {
        id: "logivert-2026",
        programName: "LogisVert",
        provider: "Hydro-Québec",
        category: "energy-efficiency",
        roomKinds: ["kitchen", "bathroom", "basement", "living-room", "bedroom"],
        eligibleWorkTypes: ["insulation", "windows", "doors", "heating-system", "water-heater", "heat-pump"],
        rebateRange: { low: 400, high: 8000 },
        requiresPreAudit: true,
        applicationTiming: "before-work-starts",
        combinableWith: ["greener-homes-federal-2026"],
        titleFr: "LogisVert — Rénovation écoénergétique",
        titleEn: "LogisVert — Energy renovation program",
        summaryFr: "Programme Hydro-Québec offrant des aides financières pour des travaux et équipements écoénergétiques résidentiels.",
        summaryEn: "Hydro-Québec program offering financial support for residential energy-efficiency upgrades and equipment.",
        actionFr: "Vérifier l'admissibilité et inscrire le projet avant le début des travaux.",
        actionEn: "Check eligibility and register the project before work begins.",
        warningFr: "L'inscription doit être faite AVANT le début des travaux.",
        warningEn: "Registration must be done BEFORE work begins.",
        sourceUrl: "https://www.hydroquebec.com/residentiel/mieux-consommer/aides-financieres/logisvert.html"
    },
    {
        id: "chauffez-vert-2026",
        programName: "Chauffez vert",
        provider: "Transition énergétique Québec",
        category: "heating-conversion",
        roomKinds: ["kitchen", "bathroom", "basement", "living-room", "bedroom"],
        eligibleWorkTypes: ["heating-system", "heat-pump", "oil-to-electric-conversion"],
        rebateRange: { low: 1250, high: 5000 },
        requiresPreAudit: false,
        applicationTiming: "after-work-done",
        combinableWith: [],
        titleFr: "Chauffez vert — Conversion du chauffage",
        titleEn: "Chauffez vert — Heating conversion",
        summaryFr: "Aide pour remplacer un chauffage fossile par un système électrique ou thermopompe.",
        summaryEn: "Aid to replace fossil fuel heating with electric system or heat pump.",
        actionFr: "Confirmer le type de chauffage actuel et le remplacement prévu.",
        actionEn: "Confirm current heating type and planned replacement.",
        warningFr: "Applicable seulement depuis les combustibles fossiles.",
        warningEn: "Only applicable for conversion from fossil fuels.",
        sourceUrl: "https://www.quebec.ca/habitation-territoire/chauffage-consommation-energie/aide-financiere-renovation-ecoenergetique"
    },
    {
        id: "adaptation-domicile-2026",
        programName: "Programme d'adaptation de domicile (PAD)",
        provider: "Société d'habitation du Québec",
        category: "accessibility",
        roomKinds: ["bathroom", "kitchen", "hallway", "entryway", "bedroom"],
        eligibleWorkTypes: ["accessibility-adaptation", "grab-bars", "walk-in-shower", "ramp", "stair-lift", "door-widening"],
        rebateRange: { low: 1500, high: 16000 },
        requiresPreAudit: true,
        applicationTiming: "before-work-starts",
        combinableWith: [],
        titleFr: "PAD — Adaptation de domicile pour personnes handicapées",
        titleEn: "PAD — Home adaptation for persons with disabilities",
        summaryFr: "Subvention pour adapter le domicile d'une personne handicapée.",
        summaryEn: "Grant to adapt the home of a person with a disability.",
        actionFr: "Obtenir une évaluation par un ergothérapeute avant de déposer la demande.",
        actionEn: "Get an occupational therapist assessment before submitting.",
        warningFr: "Évaluation professionnelle requise avant l'approbation.",
        warningEn: "Professional assessment required before approval.",
        sourceUrl: "https://www.quebec.ca/habitation-territoire/construction-renovation/adapter-etablissement-ou-domicile-personnes-handicapees"
    },
    {
        id: "ecorenov-municipal-montreal-2026",
        programName: "Programmes municipaux — Montréal",
        provider: "Ville de Montréal",
        category: "municipal-grant",
        roomKinds: ["kitchen", "bathroom", "basement", "living-room", "bedroom"],
        eligibleWorkTypes: ["insulation", "windows", "green-roof", "water-management", "decontamination"],
        rebateRange: { low: 500, high: 12000 },
        requiresPreAudit: false,
        applicationTiming: "varies",
        combinableWith: ["renoclimat-2026", "logivert-2026"],
        titleFr: "Programmes municipaux Montréal — Subventions éco et patrimoine",
        titleEn: "Montreal municipal programs — Eco and heritage grants",
        summaryFr: "Montréal offre plusieurs programmes de subventions pour rénovation écoresponsable et patrimoine.",
        summaryEn: "Montreal offers several grants for eco-responsible renovation and heritage.",
        actionFr: "Vérifier les programmes actifs de l'arrondissement avant de démarrer.",
        actionEn: "Check active borough programs before starting.",
        warningFr: "Les programmes varient par arrondissement et les enveloppes sont limitées.",
        warningEn: "Programs vary by borough and funding envelopes are limited.",
        sourceUrl: "https://montreal.ca/programmes"
    },
    {
        id: "greener-homes-federal-2026",
        programName: "Maisons plus vertes / Greener Homes",
        provider: "Ressources naturelles Canada",
        category: "federal-energy",
        roomKinds: ["kitchen", "bathroom", "basement", "living-room", "bedroom"],
        eligibleWorkTypes: ["insulation", "windows", "doors", "air-sealing", "heating-system", "heat-pump", "solar"],
        rebateRange: { low: 125, high: 5000 },
        requiresPreAudit: true,
        applicationTiming: "before-work-starts",
        combinableWith: ["renoclimat-2026", "logivert-2026"],
        titleFr: "Maisons plus vertes — Subvention fédérale écoénergétique",
        titleEn: "Canada Greener Homes — Federal energy grant",
        summaryFr: "Subvention fédérale combinable avec les programmes québécois.",
        summaryEn: "Federal grant combinable with Quebec programs.",
        actionFr: "Inscrire le domicile et planifier l'audit ÉnerGuide AVANT les travaux.",
        actionEn: "Register home and schedule EnerGuide audit BEFORE work.",
        warningFr: "L'audit pré-travaux est obligatoire.",
        warningEn: "Pre-work audit is mandatory.",
        sourceUrl: "https://natural-resources.canada.ca/energy-efficiency/homes/canada-greener-homes-initiative/24831"
    }
];

const SEASONAL_TIPS = [
    { months: [3, 4, 5], seasonFr: "Printemps", seasonEn: "Spring", tipFr: "Les entrepreneurs commencent à booker. Demande 3 soumissions maintenant pour sécuriser un bon créneau.", tipEn: "Contractors start booking up. Get 3 quotes now to secure a good slot.", urgency: "high" },
    { months: [6, 7, 8], seasonFr: "Été", seasonEn: "Summer", tipFr: "Haute saison — prix et délais au maximum. Reporte les travaux non urgents à l'automne.", tipEn: "Peak season — prices and delays at max. Defer non-urgent work to fall.", urgency: "medium" },
    { months: [9, 10, 11], seasonFr: "Automne", seasonEn: "Fall", tipFr: "Meilleur rapport qualité-prix pour les travaux intérieurs. Entrepreneurs plus disponibles.", tipEn: "Best value for interior work. Contractors more available.", urgency: "low" },
    { months: [12, 1, 2], seasonFr: "Hiver", seasonEn: "Winter", tipFr: "Période idéale pour planifier, faire les audits énergétiques et demander les subventions.", tipEn: "Ideal time for planning, energy audits, and subsidy applications.", urgency: "low" }
];

const CONTRACT_CHECKLIST = [
    { id: "rbq-license", titleFr: "Licence RBQ de l'entrepreneur", titleEn: "Contractor RBQ license", descriptionFr: "Travaux > 5 000 $ = licence RBQ active obligatoire.", descriptionEn: "Work > $5,000 = active RBQ license mandatory.", checkUrl: "https://www.rbq.gouv.qc.ca/services-en-ligne/licence/verification-dune-licence/", priority: "critical", category: "legal" },
    { id: "written-contract", titleFr: "Contrat écrit détaillé", titleEn: "Detailed written contract", descriptionFr: "Description des travaux, matériaux, calendrier, prix total, paiement, clause de modification.", descriptionEn: "Work description, materials, schedule, total price, payment terms, change clause.", priority: "critical", category: "legal" },
    { id: "payment-schedule", titleFr: "Calendrier 30-40-20-10", titleEn: "Payment schedule 30-40-20-10", descriptionFr: "Maximum 30 % dépôt, 40 % mi-parcours, 20 % fin, 10 % après inspection.", descriptionEn: "Max 30% deposit, 40% mid-point, 20% completion, 10% after inspection.", priority: "critical", category: "financial" },
    { id: "insurance-proof", titleFr: "Preuve d'assurance responsabilité", titleEn: "Liability insurance proof", descriptionFr: "L'entrepreneur doit fournir une preuve d'assurance couvrant les dommages.", descriptionEn: "Contractor must provide insurance proof covering damages.", priority: "high", category: "legal" },
    { id: "warranty-terms", titleFr: "Garanties écrites", titleEn: "Written warranties", descriptionFr: "Exiger une garantie écrite sur les travaux et les matériaux installés.", descriptionEn: "Require written warranty on work and installed materials.", priority: "high", category: "legal" },
    { id: "change-order-clause", titleFr: "Clause pour imprévus", titleEn: "Change order clause", descriptionFr: "Procédure pour travaux supplémentaires : approbation écrite, taux convenu, plafond.", descriptionEn: "Extra work procedure: written approval, agreed rate, cap.", priority: "high", category: "financial" },
    { id: "lien-protection", titleFr: "Protection hypothèques légales", titleEn: "Legal hypothec protection", descriptionFr: "Exiger des quittances de paiement des sous-traitants et fournisseurs.", descriptionEn: "Require payment releases from subcontractors and suppliers.", priority: "high", category: "legal" }
];

const HIDDEN_COST_TRIGGERS = [
    { id: "lead-paint", roomKinds: ["kitchen", "bathroom", "bedroom", "living-room"], triggerFr: "Peinture au plomb (maison pré-1960)", triggerEn: "Lead paint (pre-1960 home)", impactRange: { low: 320, high: 1450 }, probability: "medium" },
    { id: "asbestos-flooring", roomKinds: ["kitchen", "bathroom", "basement"], triggerFr: "Amiante dans les revêtements de sol anciens", triggerEn: "Asbestos in old flooring", impactRange: { low: 420, high: 2100 }, probability: "medium" },
    { id: "slab-moisture", roomKinds: ["basement", "bathroom"], triggerFr: "Humidité et nivellement de la dalle", triggerEn: "Slab moisture and leveling", impactRange: { low: 820, high: 3600 }, probability: "medium" },
    { id: "plumbing-relocation", roomKinds: ["kitchen", "bathroom"], triggerFr: "Relocalisation de la plomberie", triggerEn: "Plumbing relocation", impactRange: { low: 650, high: 2800 }, probability: "high" },
    { id: "electrical-panel-upgrade", roomKinds: ["kitchen", "bathroom", "basement"], triggerFr: "Mise à niveau du panneau électrique", triggerEn: "Electrical panel upgrade", impactRange: { low: 800, high: 3200 }, probability: "medium" },
    { id: "wall-rot-behind-tile", roomKinds: ["bathroom"], triggerFr: "Pourriture derrière les tuiles de douche", triggerEn: "Wall rot behind shower tiles", impactRange: { low: 400, high: 2500 }, probability: "high" },
    { id: "cabinet-wall-repair", roomKinds: ["kitchen"], triggerFr: "Réparation des murs derrière les armoires", triggerEn: "Wall repair behind cabinets", impactRange: { low: 220, high: 980 }, probability: "medium" },
    { id: "backsplash-tearout", roomKinds: ["kitchen"], triggerFr: "Réparation du mur après retrait du dosseret", triggerEn: "Wall repair after backsplash removal", impactRange: { low: 140, high: 620 }, probability: "high" },
    { id: "floor-height-transition", roomKinds: ["kitchen", "bathroom", "basement"], triggerFr: "Transition de hauteur de plancher", triggerEn: "Floor height transition", impactRange: { low: 240, high: 960 }, probability: "medium" },
    { id: "ventilation-code-upgrade", roomKinds: ["bathroom", "basement"], triggerFr: "Mise aux normes de la ventilation", triggerEn: "Ventilation code upgrade", impactRange: { low: 180, high: 950 }, probability: "medium" }
];

const OFFICIAL_PROGRAM_URL_ALIASES = new Map([
    ["https://transitionenergetique.gouv.qc.ca/residentiel/programmes/renoclimat", "https://www.quebec.ca/habitation-territoire/chauffage-consommation-energie/aide-financiere-renovation-ecoenergetique"],
    ["https://transitionenergetique.gouv.qc.ca/residentiel/programmes/chauffez-vert", "https://www.quebec.ca/habitation-territoire/chauffage-consommation-energie/aide-financiere-renovation-ecoenergetique"],
    ["https://transitionenergetique.gouv.qc.ca/residentiel/programmes/novoclimat", "https://www.quebec.ca/habitation-territoire/chauffage-consommation-energie/aide-financiere-novoclimat"],
    ["https://www.habitation.gouv.qc.ca/logivert", "https://www.hydroquebec.com/residentiel/mieux-consommer/aides-financieres/logisvert.html"],
    ["https://www.habitation.gouv.qc.ca/programme-adaptation-domicile", "https://www.quebec.ca/habitation-territoire/construction-renovation/adapter-etablissement-ou-domicile-personnes-handicapees"],
    ["https://montreal.ca/sujets/subventions-en-habitation", "https://montreal.ca/programmes"]
]);

function normalizeOfficialProgramUrl(url = "") {
    const normalizedUrl = String(url || "").trim();
    return OFFICIAL_PROGRAM_URL_ALIASES.get(normalizedUrl) || normalizedUrl;
}

/* ------------------------------------------------------------------ */
/*  Public API                                                         */
/* ------------------------------------------------------------------ */

/**
 * Returns rebate programs relevant to the given room kind.
 */
export function getMatchingRebatePrograms(roomKind) {
    if (!roomKind) return REBATE_PROGRAMS;
    return REBATE_PROGRAMS.filter((program) =>
        program.roomKinds.length === 0 || program.roomKinds.includes(roomKind)
    );
}

/**
 * Computes the maximum possible combined rebate across all matching programs.
 */
export function getMaxPotentialRebate(roomKind) {
    const matching = getMatchingRebatePrograms(roomKind);
    return matching.reduce((total, program) => total + program.rebateRange.high, 0);
}

/**
 * Returns the seasonal tip for the current month.
 */
export function getCurrentSeasonalTip(language) {
    const currentMonth = new Date().getMonth() + 1;
    const tip = SEASONAL_TIPS.find((entry) => entry.months.includes(currentMonth));
    if (!tip) return null;
    return {
        season: language === "en" ? tip.seasonEn : tip.seasonFr,
        tip: language === "en" ? tip.tipEn : tip.tipFr,
        urgency: tip.urgency
    };
}

/**
 * Returns the full contract protection checklist.
 */
export function getContractChecklist(language) {
    return CONTRACT_CHECKLIST.map((item) => ({
        id: item.id,
        title: language === "en" ? item.titleEn : item.titleFr,
        description: language === "en" ? item.descriptionEn : item.descriptionFr,
        checkUrl: item.checkUrl || null,
        priority: item.priority,
        category: item.category
    }));
}

/**
 * Returns hidden cost risk alerts for a specific room kind.
 */
export function getHiddenCostAlerts(roomKind, language) {
    const matching = roomKind
        ? HIDDEN_COST_TRIGGERS.filter((trigger) => trigger.roomKinds.includes(roomKind))
        : HIDDEN_COST_TRIGGERS;
    return matching.map((trigger) => ({
        id: trigger.id,
        label: language === "en" ? trigger.triggerEn : trigger.triggerFr,
        impactRange: trigger.impactRange,
        probability: trigger.probability,
        impactLabel: `${trigger.impactRange.low}$ – ${trigger.impactRange.high}$`
    }));
}

/**
 * Compares a contractor quote line against internal benchmarks.
 * Returns a verdict: "fair", "high", "low", or "unknown".
 */
export function compareQuoteLine(category, quotedAmount, benchmarkEstimate) {
    if (!Number.isFinite(quotedAmount) || !Number.isFinite(benchmarkEstimate) || benchmarkEstimate <= 0) {
        return { verdict: "unknown", deviation: 0, deviationPercent: 0 };
    }
    const deviation = quotedAmount - benchmarkEstimate;
    const deviationPercent = Math.round((deviation / benchmarkEstimate) * 100);
    let verdict = "fair";
    if (deviationPercent > 20) verdict = "high";
    else if (deviationPercent < -15) verdict = "low";
    return { verdict, deviation, deviationPercent };
}

/**
 * Builds the full Quebec intelligence snapshot for a given room.
 * This is the main entry point used by the UI component.
 */
export function buildQuebecIntelligenceSnapshot({ roomKind, language, estimate, propertyContext }) {
    const region = propertyContext?.region || "Grand Montreal";
    const city = propertyContext?.city || "Montreal";
    const postalCode = propertyContext?.postalCode || "";

    const rebatePrograms = getMatchingRebatePrograms(roomKind).map((program) => ({
        id: program.id,
        programName: program.programName,
        provider: program.provider,
        category: program.category,
        title: language === "en" ? program.titleEn : program.titleFr,
        summary: language === "en" ? program.summaryEn : program.summaryFr,
        action: language === "en" ? program.actionEn : program.actionFr,
        warning: language === "en" ? program.warningEn : program.warningFr,
        rebateRange: program.rebateRange,
        requiresPreAudit: program.requiresPreAudit,
        applicationTiming: program.applicationTiming,
        sourceUrl: normalizeOfficialProgramUrl(program.sourceUrl)
    }));

    const maxPotentialRebate = getMaxPotentialRebate(roomKind);
    const seasonalTip = getCurrentSeasonalTip(language);
    const contractChecklist = getContractChecklist(language);
    const hiddenCostAlerts = getHiddenCostAlerts(roomKind, language);
    const totalHiddenCostRange = {
        low: hiddenCostAlerts.reduce((sum, alert) => sum + alert.impactRange.low, 0),
        high: hiddenCostAlerts.reduce((sum, alert) => sum + alert.impactRange.high, 0)
    };

    return {
        region,
        city,
        postalCode,
        roomKind: roomKind || "default",
        rebatePrograms,
        rebateProgramCount: rebatePrograms.length,
        maxPotentialRebate,
        seasonalTip,
        contractChecklist,
        contractChecklistCount: contractChecklist.length,
        hiddenCostAlerts,
        hiddenCostAlertCount: hiddenCostAlerts.length,
        totalHiddenCostRange
    };
}
