/**
 * Scope Analysis Service
 *
 * Structured work-scope analysis layer that translates room observations
 * and renovation intent into zone-level scope decisions and work packages.
 *
 * This is the missing translation layer between photo evidence and priced estimate.
 */

const { normalizeEstimateRoomKind, getEstimateRoomFamily } = require("../utils/estimateRoomKind");

// ─── Scope decision types ────────────────────────────────────────────────────

const SCOPE_DECISIONS = Object.freeze([
    "keep",         // Leave as-is, no work
    "protect",      // Mask/protect during adjacent work
    "remove",       // Demolish and discard
    "move",         // Relocate (triggers trade work)
    "add",          // New element where none exists
    "rebuild",      // Gut and reconstruct
    "refinish",     // Surface refresh only (paint, resurface, reglaze)
    "verify"        // Ambiguous — needs site validation
]);

// ─── Renovation class classification ─────────────────────────────────────────

const RENOVATION_CLASSES = Object.freeze({
    "finish-refresh":  { label: "Rafraîchissement de finitions", laborMultiplier: 0.3, contingencyRate: 0.08 },
    "fixture-swap":    { label: "Remplacement de fixtures",      laborMultiplier: 0.5, contingencyRate: 0.10 },
    "partial-rebuild": { label: "Rénovation partielle",          laborMultiplier: 0.75, contingencyRate: 0.12 },
    "full-gut":        { label: "Rénovation complète",           laborMultiplier: 1.0,  contingencyRate: 0.15 }
});

// ─── Zone definitions per room family ────────────────────────────────────────

const ROOM_ZONES = Object.freeze({
    kitchen: [
        { id: "cabinetry",     label: "Armoires",       trades: ["carpentry", "demolition"] },
        { id: "countertop",    label: "Comptoirs",      trades: ["countertop-install", "carpentry"] },
        { id: "backsplash",    label: "Dosseret",       trades: ["tile"] },
        { id: "floor",         label: "Plancher",       trades: ["flooring", "demolition"] },
        { id: "plumbing",      label: "Plomberie",      trades: ["plumbing"] },
        { id: "electrical",    label: "Électricité",    trades: ["electrical"] },
        { id: "appliances",    label: "Électroménagers", trades: ["appliance-install"] },
        { id: "lighting",      label: "Éclairage",      trades: ["electrical"] },
        { id: "walls",         label: "Murs",           trades: ["drywall", "painting"] },
        { id: "ventilation",   label: "Ventilation",    trades: ["hvac"] }
    ],
    bathroom: [
        { id: "vanity",        label: "Meuble lavabo",  trades: ["carpentry", "plumbing"] },
        { id: "shower",        label: "Douche",         trades: ["plumbing", "tile", "waterproofing"] },
        { id: "bath",          label: "Bain",           trades: ["plumbing"] },
        { id: "toilet",        label: "Toilette",       trades: ["plumbing"] },
        { id: "wall-tile",     label: "Tuiles murales", trades: ["tile", "waterproofing"] },
        { id: "floor",         label: "Plancher",       trades: ["tile", "waterproofing", "flooring"] },
        { id: "plumbing",      label: "Plomberie",      trades: ["plumbing"] },
        { id: "electrical",    label: "Électricité",    trades: ["electrical"] },
        { id: "lighting",      label: "Éclairage",      trades: ["electrical"] },
        { id: "ventilation",   label: "Ventilation",    trades: ["hvac"] }
    ],
    "powder-room": [
        { id: "vanity",        label: "Meuble lavabo",  trades: ["carpentry", "plumbing"] },
        { id: "toilet",        label: "Toilette",       trades: ["plumbing"] },
        { id: "floor",         label: "Plancher",       trades: ["tile", "flooring"] },
        { id: "lighting",      label: "Éclairage",      trades: ["electrical"] },
        { id: "walls",         label: "Murs",           trades: ["painting"] }
    ],
    laundry: [
        { id: "cabinetry",     label: "Armoires",       trades: ["carpentry"] },
        { id: "countertop",    label: "Comptoir",       trades: ["countertop-install"] },
        { id: "floor",         label: "Plancher",       trades: ["flooring"] },
        { id: "plumbing",      label: "Plomberie",      trades: ["plumbing"] },
        { id: "electrical",    label: "Électricité",    trades: ["electrical"] },
        { id: "storage",       label: "Rangement",      trades: ["carpentry"] }
    ],
    mudroom: [
        { id: "floor",         label: "Plancher",       trades: ["flooring"] },
        { id: "storage",       label: "Rangement",      trades: ["carpentry"] },
        { id: "bench",         label: "Banc",           trades: ["carpentry"] },
        { id: "walls",         label: "Murs",           trades: ["painting"] },
        { id: "lighting",      label: "Éclairage",      trades: ["electrical"] }
    ],
    bedroom: [
        { id: "floor",         label: "Plancher",       trades: ["flooring"] },
        { id: "walls",         label: "Murs",           trades: ["painting", "drywall"] },
        { id: "trim",          label: "Moulures",       trades: ["carpentry"] },
        { id: "closet",        label: "Garde-robe",     trades: ["carpentry"] },
        { id: "lighting",      label: "Éclairage",      trades: ["electrical"] },
        { id: "windows",       label: "Fenêtres",       trades: ["window-install"] }
    ],
    "living-room": [
        { id: "floor",         label: "Plancher",       trades: ["flooring"] },
        { id: "walls",         label: "Murs",           trades: ["painting", "drywall"] },
        { id: "trim",          label: "Moulures",       trades: ["carpentry"] },
        { id: "fireplace",     label: "Foyer",          trades: ["gas-fitting", "electrical", "carpentry"] },
        { id: "built-in",      label: "Rangement intégré", trades: ["carpentry"] },
        { id: "lighting",      label: "Éclairage",      trades: ["electrical"] },
        { id: "windows",       label: "Fenêtres",       trades: ["window-install"] }
    ]
});

// ─── Work package templates ──────────────────────────────────────────────────

const WORK_PACKAGES = Object.freeze({
    demolition:  { label: "Démolition et disposition",    phase: 1, trades: ["demolition"] },
    disposal:    { label: "Disposition des débris",       phase: 1, trades: ["demolition"] },
    prep:        { label: "Préparation des surfaces",     phase: 2, trades: ["drywall", "carpentry"] },
    roughIn:     { label: "Travaux bruts (plomberie, élec, ventilation)", phase: 2, trades: ["plumbing", "electrical", "hvac"] },
    waterproof:  { label: "Imperméabilisation",           phase: 2, trades: ["waterproofing"] },
    insulation:  { label: "Isolation",                    phase: 2, trades: ["insulation"] },
    framing:     { label: "Charpente et structure",       phase: 2, trades: ["carpentry"] },
    drywall:     { label: "Gypse et joints",              phase: 3, trades: ["drywall"] },
    tiling:      { label: "Pose de carrelage",            phase: 3, trades: ["tile"] },
    flooring:    { label: "Revêtement de sol",            phase: 3, trades: ["flooring"] },
    cabinetry:   { label: "Installation armoires",        phase: 4, trades: ["carpentry"] },
    countertop:  { label: "Installation comptoirs",       phase: 4, trades: ["countertop-install"] },
    plumbing:    { label: "Raccordements plomberie",      phase: 4, trades: ["plumbing"] },
    electrical:  { label: "Raccordements électriques",    phase: 4, trades: ["electrical"] },
    painting:    { label: "Peinture et finitions",        phase: 5, trades: ["painting"] },
    trim:        { label: "Moulures et plinthes",         phase: 5, trades: ["carpentry"] },
    fixtures:    { label: "Installation appareils et accessoires", phase: 5, trades: ["plumbing", "electrical", "appliance-install"] },
    cleanup:     { label: "Nettoyage et inspection",      phase: 6, trades: [] }
});

// ─── Scope analysis functions ────────────────────────────────────────────────

/**
 * Build a structured scope delta from current-state observations and target intent.
 *
 * @param {Object} options
 * @param {string} options.roomKind - Canonical room kind
 * @param {Object} options.currentState - Zone-level observations from photo analysis
 * @param {Object} options.targetState - Zone-level intent from chosen concept + planner + selections
 * @returns {Object} Structured scope delta
 */
function buildScopeDelta({ roomKind, currentState = {}, targetState = {} }) {
    const normalizedRoomKind = normalizeEstimateRoomKind(roomKind, "kitchen");
    const family = getEstimateRoomFamily(normalizedRoomKind);
    const zones = ROOM_ZONES[normalizedRoomKind] || ROOM_ZONES[family] || ROOM_ZONES.kitchen;

    const zoneScopeDecisions = zones.map((zone) => {
        const current = currentState[zone.id] || {};
        const target = targetState[zone.id] || {};

        const decision = classifyZoneScopeDecision(zone, current, target);

        return {
            zoneId: zone.id,
            zoneLabel: zone.label,
            trades: zone.trades,
            decision: decision.type,
            confidence: decision.confidence,
            reason: decision.reason,
            validationNeeded: decision.type === "verify" || decision.confidence < 0.6,
            validationQuestion: decision.validationQuestion || null
        };
    });

    const renovationClass = classifyRenovationClass(zoneScopeDecisions);
    const requiredWorkPackages = deriveWorkPackages(zoneScopeDecisions, normalizedRoomKind);
    const missingValidations = zoneScopeDecisions
        .filter((z) => z.validationNeeded)
        .map((z) => ({
            zoneId: z.zoneId,
            zoneLabel: z.zoneLabel,
            question: z.validationQuestion || `Confirmez l'état de la zone « ${z.zoneLabel} » pour affiner l'estimé.`
        }));

    return {
        roomKind: normalizedRoomKind,
        renovationClass: renovationClass.type,
        renovationClassLabel: renovationClass.label,
        laborMultiplier: renovationClass.laborMultiplier,
        contingencyRate: renovationClass.contingencyRate,
        zones: zoneScopeDecisions,
        workPackages: requiredWorkPackages,
        missingValidations,
        tradesSummary: summarizeRequiredTrades(zoneScopeDecisions),
        scopeConfidence: computeScopeConfidence(zoneScopeDecisions)
    };
}

function classifyZoneScopeDecision(zone, current, target) {
    const hasTarget = Boolean(target.material || target.style || target.action);
    const hasCurrent = Boolean(current.condition || current.material || current.exists !== undefined);

    // No target intent — keep or protect
    if (!hasTarget) {
        return {
            type: "keep",
            confidence: 0.9,
            reason: "Aucun changement demandé pour cette zone."
        };
    }

    // Explicit user action
    if (target.action) {
        const actionMap = {
            remove: { type: "remove", confidence: 0.95, reason: "Retrait demandé explicitement." },
            add: { type: "add", confidence: 0.9, reason: "Ajout d'un nouvel élément." },
            move: { type: "move", confidence: 0.85, reason: "Déplacement demandé — vérifier la faisabilité plomberie/structure.", validationQuestion: `Le déplacement de « ${zone.label} » touche-t-il un mur porteur ou un renvoi principal?` },
            rebuild: { type: "rebuild", confidence: 0.85, reason: "Reconstruction complète de la zone." },
            refinish: { type: "refinish", confidence: 0.9, reason: "Rafraîchissement de surface uniquement." }
        };
        return actionMap[target.action] || { type: "verify", confidence: 0.5, reason: "Action ambiguë." };
    }

    // Target material differs from current
    if (hasCurrent && target.material && current.material) {
        const targetNorm = String(target.material).toLowerCase().trim();
        const currentNorm = String(current.material).toLowerCase().trim();
        if (targetNorm === currentNorm) {
            return { type: "keep", confidence: 0.8, reason: "Matériau identique au concept — pas de changement." };
        }
    }

    // Current condition is poor
    if (current.condition === "poor" || current.condition === "damaged") {
        return {
            type: "rebuild",
            confidence: 0.7,
            reason: "État actuel dégradé — reconstruction recommandée.",
            validationQuestion: `L'état de « ${zone.label} » nécessite-t-il une reconstruction complète ou seulement une retouche?`
        };
    }

    // Current exists and target wants change — default to refinish or rebuild depending on scope
    if (hasCurrent && current.exists !== false) {
        const isStructural = zone.trades.some((t) => ["plumbing", "electrical", "hvac", "gas-fitting"].includes(t));
        if (isStructural) {
            return {
                type: "verify",
                confidence: 0.5,
                reason: "Changement sur zone technique — vérification requise.",
                validationQuestion: `Le changement de « ${zone.label} » implique-t-il un déplacement de conduite ou une mise à jour du branchement?`
            };
        }
        return { type: "refinish", confidence: 0.7, reason: "Changement de finition — surface existante réutilisable." };
    }

    // Element doesn't exist yet
    if (current.exists === false) {
        return { type: "add", confidence: 0.85, reason: "Élément absent — ajout nécessaire." };
    }

    return { type: "verify", confidence: 0.4, reason: "Données insuffisantes pour décider.", validationQuestion: `Pouvez-vous confirmer l'état actuel de « ${zone.label} »?` };
}

function classifyRenovationClass(zoneScopeDecisions) {
    const counts = { keep: 0, protect: 0, remove: 0, move: 0, add: 0, rebuild: 0, refinish: 0, verify: 0 };
    zoneScopeDecisions.forEach((z) => { counts[z.decision] = (counts[z.decision] || 0) + 1; });

    const total = zoneScopeDecisions.length;
    const heavyWork = counts.remove + counts.move + counts.rebuild + counts.add;
    const lightWork = counts.refinish;
    const unchanged = counts.keep + counts.protect;

    if (heavyWork >= total * 0.6) return { ...RENOVATION_CLASSES["full-gut"], type: "full-gut" };
    if (heavyWork >= total * 0.3) return { ...RENOVATION_CLASSES["partial-rebuild"], type: "partial-rebuild" };
    if (lightWork > 0 && heavyWork <= 1) return { ...RENOVATION_CLASSES["fixture-swap"], type: "fixture-swap" };
    if (unchanged >= total * 0.7) return { ...RENOVATION_CLASSES["finish-refresh"], type: "finish-refresh" };

    return { ...RENOVATION_CLASSES["partial-rebuild"], type: "partial-rebuild" };
}

function deriveWorkPackages(zoneScopeDecisions, roomKind) {
    const activePackages = new Set();
    const family = getEstimateRoomFamily(roomKind);

    zoneScopeDecisions.forEach((zone) => {
        if (zone.decision === "keep" || zone.decision === "protect") return;

        if (zone.decision === "remove" || zone.decision === "rebuild") {
            activePackages.add("demolition");
            activePackages.add("disposal");
        }

        if (zone.decision === "rebuild" || zone.decision === "add") {
            activePackages.add("prep");
            if (zone.trades.includes("plumbing") || zone.trades.includes("electrical") || zone.trades.includes("hvac")) {
                activePackages.add("roughIn");
            }
        }

        if (zone.trades.includes("waterproofing") && (family === "bathroom" || family === "kitchen")) {
            activePackages.add("waterproof");
        }

        if (zone.trades.includes("drywall")) activePackages.add("drywall");
        if (zone.trades.includes("tile")) activePackages.add("tiling");
        if (zone.trades.includes("flooring")) activePackages.add("flooring");
        if (zone.trades.includes("carpentry") && zone.zoneId === "cabinetry") activePackages.add("cabinetry");
        if (zone.trades.includes("countertop-install")) activePackages.add("countertop");
        if (zone.trades.includes("plumbing") && zone.decision !== "remove") activePackages.add("plumbing");
        if (zone.trades.includes("electrical") && zone.decision !== "remove") activePackages.add("electrical");
        if (zone.trades.includes("painting")) activePackages.add("painting");
        if (zone.trades.includes("carpentry") && zone.zoneId === "trim") activePackages.add("trim");
    });

    // Always add cleanup
    activePackages.add("cleanup");

    return Array.from(activePackages)
        .map((key) => ({ key, ...WORK_PACKAGES[key] }))
        .sort((a, b) => a.phase - b.phase);
}

function summarizeRequiredTrades(zoneScopeDecisions) {
    const trades = new Set();
    zoneScopeDecisions.forEach((zone) => {
        if (zone.decision !== "keep" && zone.decision !== "protect") {
            zone.trades.forEach((t) => trades.add(t));
        }
    });
    return Array.from(trades).sort();
}

function computeScopeConfidence(zoneScopeDecisions) {
    if (zoneScopeDecisions.length === 0) return 0;
    const totalConfidence = zoneScopeDecisions.reduce((sum, z) => sum + z.confidence, 0);
    return Math.round((totalConfidence / zoneScopeDecisions.length) * 100) / 100;
}

// ─── Exports ─────────────────────────────────────────────────────────────────

module.exports = {
    SCOPE_DECISIONS,
    RENOVATION_CLASSES,
    ROOM_ZONES,
    WORK_PACKAGES,
    buildScopeDelta,
    classifyRenovationClass,
    classifyZoneScopeDecision,
    deriveWorkPackages,
    computeScopeConfidence,
    summarizeRequiredTrades
};
