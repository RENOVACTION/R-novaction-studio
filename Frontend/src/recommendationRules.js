function normalizeText(value) {
    return String(value || "")
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()
        .trim();
}

function flattenSelectionTexts(roomSelections = {}) {
    return Object.values(roomSelections)
        .flat()
        .filter(Boolean)
        .map((value) => normalizeText(value));
}

function countVisibleFinishFamilies(roomSelections = {}) {
    const texts = flattenSelectionTexts(roomSelections);
    const families = new Set();

    texts.forEach((text) => {
        if (!text) {
            return;
        }

        if (/(noir|graphite)/.test(text)) {
            families.add("dark");
        }
        if (/(chrome)/.test(text)) {
            families.add("chrome");
        }
        if (/(nickel|inox)/.test(text)) {
            families.add("nickel");
        }
        if (/(laiton|brass|or brosse|gold|champagne)/.test(text)) {
            families.add("brass");
        }
        if (/(quartz|marbre|marble|granit|granite|pierre|dekton)/.test(text)) {
            families.add("stone");
        }
        if (/(bois|chene|chêne|noyer|wood)/.test(text)) {
            families.add("wood");
        }
        if (/(blanc|ivoire|lin|sable|beige|creme|crème)/.test(text)) {
            families.add("light");
        }
        if (/(metro|subway|hexag|ceramique|céramique|mosai|mosaï|tuile)/.test(text)) {
            families.add("tile");
        }
    });

    return families.size;
}

function buildConfidenceMeta(score, language) {
    const isEnglish = language === "en";

    if (score >= 86) {
        return {
            label: isEnglish ? "High confidence" : "Confiance élevée",
            level: "high"
        };
    }

    if (score >= 72) {
        return {
            label: isEnglish ? "Solid read" : "Lecture solide",
            level: "good"
        };
    }

    return {
        label: isEnglish ? "Needs validation" : "À valider",
        level: "watch"
    };
}

function buildImpactMeta(score, language) {
    const isEnglish = language === "en";

    if (score >= 86) {
        return {
            label: isEnglish ? "High leverage" : "Fort levier",
            level: "high"
        };
    }

    if (score >= 72) {
        return {
            label: isEnglish ? "Clear gain" : "Gain clair",
            level: "medium"
        };
    }

    return {
        label: isEnglish ? "Support move" : "Appui utile",
        level: "support"
    };
}

function createRecommendation({ id, title, summary, reason, action, score, language, actionType = "open-design", actionLabel = "", actionPayload = null }) {
    const confidence = buildConfidenceMeta(score, language);
    const impact = buildImpactMeta(score, language);

    return {
        id,
        title,
        summary,
        reason,
        action,
        score,
        actionType,
        actionLabel,
        actionPayload,
        confidenceLabel: confidence.label,
        confidenceLevel: confidence.level,
        impactLabel: impact.label,
        impactLevel: impact.level
    };
}

export function formatRecommendationLine(recommendation, language = "fr") {
    if (!recommendation) {
        return "";
    }

    if (typeof recommendation === "string") {
        return recommendation;
    }

    const isEnglish = language === "en";
    const segments = [
        recommendation.title,
        recommendation.summary,
        recommendation.action ? `${isEnglish ? "Next move" : "Prochaine action"}: ${recommendation.action}` : ""
    ].filter(Boolean);

    return segments.join(" ");
}

export function buildRecommendations({
    roomKind,
    roomSelections = {},
    language = "fr",
    estimate = null,
    productGuidance = null,
    hasGeneratedImageEstimate = false,
    hasManualRoomDimensions = false,
    fixtureLibrary = [],
    pricingTier = "milieu",
    cabinetTierMeta = null
}) {
    const isEnglish = language === "en";
    const recommendations = [];
    const style = normalizeText(roomSelections.Styles || "");
    const countertop = String(roomSelections.Comptoirs || roomSelections["Type de comptoir"] || "").trim();
    const sinkType = String(roomSelections["Type de lavabo"] || roomSelections["Matériau lavabo"] || roomSelections.Évier || "").trim();
    const palette = normalizeText(roomSelections.Palettes || "");
    const visibleFinishCount = countVisibleFinishFamilies(roomSelections);
    const premiumSurface = /quartz|marbre|marble|granit|granite|dekton|pierre/i.test(countertop) || /vasque|pierre/i.test(sinkType);
    const topFixture = [...(Array.isArray(fixtureLibrary) ? fixtureLibrary : [])]
        .filter((fixture) => fixture?.shouldDisplay !== false)
        .sort((left, right) => (Number(right?.confidenceScore) || 0) - (Number(left?.confidenceScore) || 0))[0];
    const topDiyConstraint = productGuidance?.diy?.items?.find((item) => /(pro recommande|pro recommended)/i.test(String(item?.level || "")));
    const realismLevel = normalizeText(productGuidance?.realism?.level || "");
    const estimateSpread = Math.max(0, (Number(estimate?.high) || 0) - (Number(estimate?.low) || 0));
    const estimateMid = Number(estimate?.mid) || 0;
    const hasManualExecutionMeasurements = hasManualRoomDimensions || Boolean(productGuidance?.diy?.items?.length);

    if (visibleFinishCount >= 4 || ((style.includes("moderne") || style.includes("minimal")) && visibleFinishCount >= 3)) {
        recommendations.push(createRecommendation({
            id: "composition-discipline",
            title: isEnglish ? "Tighten the visible finish story" : "Resserre l'histoire des finis visibles",
            summary: isEnglish
                ? `The room already reads with ${visibleFinishCount} visible finish families, so another accent risks making the scene feel assembled instead of designed.`
                : `La pièce affiche déjà ${visibleFinishCount} familles de finis visibles, donc un accent de plus risque de la faire paraître assemblée plutôt que composée.`,
            reason: isEnglish
                ? "The rest of the studio already pushes disciplined compositions, especially for modern and premium rooms."
                : "Le reste du studio pousse déjà une composition disciplinée, surtout sur les pièces modernes et premium.",
            action: roomKind === "kitchen"
                ? (isEnglish ? "Keep the countertop or backsplash as the hero, then calm the hardware and lighting." : "Garde le comptoir ou le dosseret comme pièce forte, puis calme la quincaillerie et l'éclairage.")
                : (isEnglish ? "Let the vanity zone lead, then simplify nearby tile and metal accents." : "Laisse la zone vanité mener, puis simplifie les tuiles et accents métalliques autour."),
            score: 92,
            language,
            actionType: "open-design",
            actionLabel: isEnglish ? "Review finishes" : "Revoir les finis",
            actionPayload: {
                roomKind
            }
        }));
    }

    if (premiumSurface) {
        recommendations.push(createRecommendation({
            id: "premium-anchor",
            title: isEnglish ? "Let the premium surface lead" : "Laisse la surface premium mener",
            summary: isEnglish
                ? `The current selection already contains a premium anchor with ${countertop || sinkType}, so the surrounding choices should support it instead of competing with it.`
                : `La sélection actuelle contient déjà un ancrage premium avec ${countertop || sinkType}, donc les choix autour doivent le soutenir plutôt que lui faire concurrence.`,
            reason: isEnglish
                ? "This is the cleanest way to create perceived value without forcing a full redesign."
                : "C'est la manière la plus propre de créer de la valeur perçue sans forcer une refonte complète.",
            action: isEnglish
                ? "Use quieter hardware, simpler tile, or more disciplined lighting around that hero material."
                : "Utilise des poignées plus sobres, une tuile plus simple ou un éclairage plus discipliné autour de ce matériau vedette.",
            score: 88,
            language,
            actionType: "open-design",
            actionLabel: isEnglish ? "Tune the finish mix" : "Ajuster les finis",
            actionPayload: {
                roomKind
            }
        }));
    }

    if (!hasGeneratedImageEstimate || !hasManualRoomDimensions || (!realismLevel.includes("elevee") && !realismLevel.includes("elevated"))) {
        const shouldOpenGenerate = !hasGeneratedImageEstimate || (!realismLevel.includes("elevee") && !realismLevel.includes("elevated"));

        recommendations.push(createRecommendation({
            id: "validation-gap",
            title: isEnglish ? "Strengthen proof before selling the direction" : "Renforce la preuve avant de vendre la direction",
            summary: isEnglish
                ? "The current recommendation quality is still limited by missing image confirmation, room dimensions, or realism evidence."
                : "La qualité actuelle de la recommandation reste limitée par l'absence de confirmation image, de dimensions verrouillées ou de preuves de réalisme.",
            reason: isEnglish
                ? "A beautiful recommendation feels weaker when the execution proof is still soft."
                : "Même une belle recommandation paraît faible si la preuve d'exécution reste molle.",
            action: isEnglish
                ? "Lock manual dimensions and generate or edit one confirming visual before pushing a premium story."
                : "Verrouille les dimensions manuelles et génère ou édite un visuel de confirmation avant de pousser un angle premium.",
            score: hasGeneratedImageEstimate && hasManualRoomDimensions ? 70 : 90,
            language,
            actionType: shouldOpenGenerate ? "open-generate" : "open-room-dimensions",
            actionLabel: shouldOpenGenerate
                ? (isEnglish ? "Open visuals" : "Ouvrir les visuels")
                : (isEnglish ? "Open room dimensions" : "Ouvrir les dimensions"),
            actionPayload: {
                roomKind
            }
        }));
    }

    if (topDiyConstraint) {
        recommendations.push(createRecommendation({
            id: "execution-boundary",
            title: isEnglish ? "Separate design promise from execution risk" : "Sépare la promesse design du risque d'exécution",
            summary: isEnglish
                ? `${topDiyConstraint.label} already falls into a pro-sensitive zone, so the recommendation should frame it as a controlled upgrade, not a casual swap.`
                : `${topDiyConstraint.label} tombe déjà dans une zone sensible côté pro, donc la recommandation doit le présenter comme une amélioration contrôlée, pas comme un simple swap.`,
            reason: isEnglish
                ? "This keeps the advice credible with both DIY-minded users and contractors."
                : "Cela garde le conseil crédible autant pour un utilisateur DIY que pour un entrepreneur.",
            action: isEnglish
                ? "Keep the design angle, but explicitly hand off the fabrication or install-sensitive step."
                : "Garde l'angle design, mais transfère explicitement l'étape sensible de fabrication ou de pose.",
            score: 84,
            language,
            actionType: hasManualExecutionMeasurements ? "open-budget" : "open-room-dimensions",
            actionLabel: hasManualExecutionMeasurements
                ? (isEnglish ? "Open execution frame" : "Ouvrir le cadre d'exécution")
                : (isEnglish ? "Lock measurements first" : "Verrouiller les mesures"),
            actionPayload: {
                roomKind
            }
        }));
    }

    if (topFixture) {
        recommendations.push(createRecommendation({
            id: `next-move-${topFixture.id}`,
            title: isEnglish ? `Best next move: ${topFixture.name}` : `Meilleur prochain levier: ${topFixture.name}`,
            summary: isEnglish
                ? "Among the available presets, this is currently the cleanest fit for the room and the strongest way to move the project without reopening everything."
                : "Parmi les presets disponibles, c'est actuellement le fit le plus propre pour la pièce et le levier le plus fort pour faire avancer le projet sans tout rouvrir.",
            reason: topFixture.whyItWorks || topFixture.rationale || (isEnglish ? "It aligns with the current direction." : "Il s'aligne avec la direction actuelle."),
            action: topFixture.bestPairedWith || (isEnglish ? "Test this upgrade before adding another material family." : "Teste cette amélioration avant d'ajouter une autre famille de matériau."),
            score: Math.max(76, Number(topFixture.confidenceScore) || 0),
            language,
            actionType: "apply-fixture",
            actionLabel: isEnglish ? "Apply this upgrade" : "Appliquer cette amélioration",
            actionPayload: {
                fixtureId: topFixture.id,
                roomKind
            }
        }));
    }

    if (estimateMid > 0 && estimateSpread > (estimateMid * 0.32)) {
        recommendations.push(createRecommendation({
            id: "budget-focus",
            title: isEnglish ? "Narrow the budget story" : "Resserre l'histoire budget",
            summary: isEnglish
                ? "The current estimate range is still wide enough that a client may hear uncertainty instead of control."
                : "La plage de budget actuelle reste assez large pour qu'un client entende surtout de l'incertitude plutôt qu'un cadre maîtrisé.",
            reason: isEnglish
                ? "A sharper scope often improves recommendation credibility more than another decorative idea."
                : "Une portée plus nette augmente souvent plus la crédibilité d'une recommandation qu'une nouvelle idée décorative.",
            action: isEnglish
                ? "Freeze one premium move, one support finish, and one execution assumption before presenting the range."
                : "Fige un geste premium, un fini d'appui et une hypothèse d'exécution avant de présenter la fourchette.",
            score: 80,
            language,
            actionType: "open-budget",
            actionLabel: isEnglish ? "Open the budget frame" : "Ouvrir le budget",
            actionPayload: {
                roomKind
            }
        }));
    }

    // Cabinet tier recommendation — kitchen only, when tier meta is available
    if (roomKind === "kitchen" && cabinetTierMeta) {
        const cabinetSelection = String(roomSelections.Armoires || "").trim();
        const tierLabels = {
            economique: isEnglish ? "budget (melamine ready-to-assemble)" : "bas de gamme (mélamine prêt-à-poser)",
            milieu: isEnglish ? "mid-range (thermoplastic / semi-custom)" : "milieu de gamme (thermoplastique / semi-fini)",
            haut: isEnglish ? "high-end (lacquered MDF / wood veneer)" : "haut de gamme (MDF laqué / placage bois)"
        };
        const supplierLabels = Array.isArray(cabinetTierMeta.preferredSuppliers) && cabinetTierMeta.preferredSuppliers.length > 0
            ? cabinetTierMeta.preferredSuppliers.slice(0, 3).join(" · ")
            : "";
        recommendations.push(createRecommendation({
            id: `cabinet-tier-${pricingTier}`,
            title: isEnglish
                ? `Cabinet direction: ${cabinetTierMeta.label}`
                : `Direction armoires : ${cabinetTierMeta.label}`,
            summary: isEnglish
                ? `The current budget frame targets ${tierLabels[pricingTier] || cabinetTierMeta.label} cabinets in the ${cabinetTierMeta.budgetHint} range. ${cabinetSelection ? `Selected finish: ${cabinetSelection}.` : "No specific finish selected yet."}`
                : `Le cadre budgétaire actuel cible des armoires ${tierLabels[pricingTier] || cabinetTierMeta.label} dans la fourchette ${cabinetTierMeta.budgetHint}. ${cabinetSelection ? `Finition sélectionnée : ${cabinetSelection}.` : "Aucune finition précise sélectionnée."}`,
            reason: isEnglish
                ? `This tier drives the comparable search and the material board recommendations. Switching tier updates the budget line, preferred suppliers, and comparable card results.`
                : `Cette gamme pilote la recherche de comparables et les recommandations de la planche matériaux. Changer de gamme met à jour la ligne budgétaire, les fournisseurs prioritaires et les cartes comparables.`,
            action: isEnglish
                ? `Browse ${cabinetTierMeta.constructionLabel} options${supplierLabels ? ` at ${supplierLabels}` : ""}. Confirm measurements before committing to a supplier.`
                : `Explorez les options ${cabinetTierMeta.constructionLabel}${supplierLabels ? ` chez ${supplierLabels}` : ""}. Confirmez les mesures avant de vous engager avec un fournisseur.`,
            score: cabinetSelection ? 87 : 78,
            language,
            actionType: "open-material-board",
            actionLabel: isEnglish ? "Browse cabinet options" : "Explorer les armoires",
            actionPayload: {
                roomKind,
                targetElement: "Armoires"
            }
        }));
    }

    return recommendations
        .sort((left, right) => right.score - left.score)
        .slice(0, 4)
        .map((recommendation, index) => ({
            ...recommendation,
            priorityLabel: isEnglish ? `Priority ${index + 1}` : `Priorité ${index + 1}`
        }));
}

function buildClientAudienceOverride(recommendation, language) {
    const isEnglish = language === "en";

    if (!recommendation) {
        return null;
    }

    if (recommendation.id === "composition-discipline") {
        return {
            title: isEnglish ? "Clarify the finish direction" : "Clarifie la direction des finis",
            summary: isEnglish
                ? "Keep the project coherent around one main material story so the final room feels intentional and easy to approve."
                : "Garde le projet cohérent autour d'une histoire matériau principale pour que la pièce finale paraisse claire et facile à approuver.",
            reason: isEnglish
                ? "Clients react better when the room reads as one controlled concept instead of a list of separate ideas."
                : "Le projet rassure mieux quand la pièce se lit comme un concept maîtrisé plutôt que comme une suite d'idées séparées.",
            action: isEnglish
                ? "Choose the hero finish to keep, then simplify the surrounding accents before finalizing the direction."
                : "Choisis le fini vedette à conserver, puis simplifie les accents autour avant de figer la direction.",
            actionLabel: isEnglish ? "Review the project look" : "Revoir l'allure du projet"
        };
    }

    if (recommendation.id === "premium-anchor") {
        return {
            title: isEnglish ? "Build the room around the premium anchor" : "Construis la pièce autour de l'ancrage premium",
            summary: isEnglish
                ? "The project already has one strong premium move, so the rest should support that value instead of competing with it."
                : "Le projet possède déjà un geste premium fort, donc le reste doit soutenir cette valeur au lieu de lui faire concurrence.",
            reason: isEnglish
                ? "This keeps the renovation feeling elevated without pushing unnecessary upgrades."
                : "Cela garde la rénovation valorisante sans pousser des ajouts inutiles.",
            action: isEnglish
                ? "Validate the hero material first, then keep the nearby finishes quieter and easier to live with."
                : "Valide d'abord le matériau vedette, puis garde les finis voisins plus sobres et plus faciles à assumer.",
            actionLabel: isEnglish ? "Confirm the hero material" : "Confirmer le matériau vedette"
        };
    }

    if (recommendation.id === "validation-gap") {
        return {
            title: isEnglish ? "Confirm the project before deciding" : "Confirme le projet avant de décider",
            summary: isEnglish
                ? "The room still needs stronger proof so the proposed direction feels safe, concrete, and aligned with the real space."
                : "La pièce a encore besoin de preuves plus fortes pour que la décision reste concrète, rassurante et alignée sur l'espace réel.",
            reason: isEnglish
                ? "A validated visual and locked dimensions reduce hesitation and make approvals faster."
                : "Un visuel validé et des dimensions verrouillées réduisent l'hésitation et facilitent l'approbation.",
            action: isEnglish
                ? "Lock the room dimensions and confirm one visual that matches the intended final result."
                : "Verrouille les dimensions de la pièce et confirme un visuel qui correspond au résultat final visé.",
            actionLabel: isEnglish ? "Confirm the project" : "Confirmer le projet"
        };
    }

    if (recommendation.id === "execution-boundary") {
        return {
            title: isEnglish ? "Route sensitive work to the right pro" : "Confie les travaux sensibles au bon pro",
            summary: isEnglish
                ? "Some upgrades should stay in the plan, but they need the right installer or fabricator to protect the final result."
                : "Certaines améliorations méritent de rester dans le projet, mais elles demandent le bon installateur ou fabricant pour protéger le résultat final.",
            reason: isEnglish
                ? "This keeps the project attractive without creating avoidable execution risk."
                : "Cela garde le projet attrayant sans créer de risque d'exécution évitable.",
            action: isEnglish
                ? "Keep the design intent, then flag the specialized step to validate with the contractor."
                : "Garde l'intention design, puis signale l'étape spécialisée à valider avec l'entrepreneur.",
            actionLabel: isEnglish ? "Flag execution points" : "Signaler les points d'exécution"
        };
    }

    if (recommendation.id === "budget-focus") {
        return {
            title: isEnglish ? "Tighten the project budget story" : "Resserre l'histoire budget du projet",
            summary: isEnglish
                ? "The project range still needs a cleaner frame so the client can compare options without feeling the budget is drifting."
                : "La fourchette du projet a encore besoin d'un cadre plus net pour comparer les options sans impression de dérive budgétaire.",
            reason: isEnglish
                ? "A clearer scope makes the renovation easier to approve and easier to defend later."
                : "Une portée plus claire rend la rénovation plus simple à approuver et plus simple à défendre ensuite.",
            action: isEnglish
                ? "Freeze the must-keep upgrade, the optional finish, and the main execution assumption before reviewing the budget."
                : "Fige l'amélioration essentielle, le fini optionnel et l'hypothèse principale d'exécution avant de revoir le budget.",
            actionLabel: isEnglish ? "Review the budget" : "Revoir le budget"
        };
    }

    if (String(recommendation.id || "").startsWith("next-move-")) {
        return {
            title: isEnglish ? `Prioritize ${recommendation.title.replace(/^Best next move:\s*/i, "")}` : `Priorise ${recommendation.title.replace(/^Meilleur prochain levier:\s*/i, "")}`,
            summary: isEnglish
                ? "This upgrade is the cleanest way to improve the project without reopening the whole direction."
                : "Cette amélioration est la façon la plus propre de faire progresser le projet sans rouvrir toute la direction.",
            reason: isEnglish
                ? "It adds visible value while keeping the room understandable and easy to approve."
                : "Elle ajoute de la valeur visible tout en gardant la pièce lisible et facile à approuver.",
            action: isEnglish
                ? "Test this upgrade against the current room, then confirm whether it becomes part of the final scope."
                : "Teste cette amélioration sur la pièce actuelle, puis confirme si elle entre dans la portée finale.",
            actionLabel: isEnglish ? "Review this upgrade" : "Évaluer cette amélioration"
        };
    }

    return null;
}

function buildContractorAudienceOverride(recommendation, language) {
    const isEnglish = language === "en";

    if (!recommendation) {
        return null;
    }

    if (recommendation.id === "composition-discipline") {
        return {
            title: isEnglish ? "Present a tighter finish scope" : "Présente une portée de finis plus cadrée",
            summary: isEnglish
                ? "A more disciplined palette makes the quote easier to explain and reduces late finish changes during submission review."
                : "Une palette plus disciplinée rend la soumission plus facile à expliquer et réduit les changements tardifs de finis.",
            reason: isEnglish
                ? "A cleaner finish story signals control and helps the client understand what is actually included."
                : "Une histoire de finis plus nette montre une meilleure maîtrise et aide le client à comprendre ce qui est réellement inclus.",
            action: isEnglish
                ? "Identify the hero material in the quote and simplify the supporting accents in the same submission."
                : "Identifie le matériau vedette dans la soumission et simplifie les accents d'appui dans le même envoi.",
            actionLabel: isEnglish ? "Refine quote framing" : "Affiner le cadrage"
        };
    }

    if (recommendation.id === "premium-anchor") {
        return {
            title: isEnglish ? "Sell the value around the premium anchor" : "Vends la valeur autour de l'ancrage premium",
            summary: isEnglish
                ? "One premium surface can carry the offer if the rest of the scope is framed as support rather than stacked extras."
                : "Une surface premium peut porter l'offre si le reste de la portée est cadré comme appui plutôt que comme accumulation d'extras.",
            reason: isEnglish
                ? "That makes the quote feel intentional and protects margin without overselling the room."
                : "Cela rend la soumission plus intentionnelle et protège la marge sans survendre la pièce.",
            action: isEnglish
                ? "Lead the proposal with the hero surface, then explain how the adjacent finishes protect that investment."
                : "Ouvre la proposition avec la surface vedette, puis explique comment les finis voisins protègent cet investissement.",
            actionLabel: isEnglish ? "Strengthen proposal value" : "Renforcer la valeur proposée"
        };
    }

    if (recommendation.id === "validation-gap") {
        return {
            title: isEnglish ? "Strengthen proof before submission" : "Renforce les preuves avant la soumission",
            summary: isEnglish
                ? "The current file still needs stronger confirmation so the quote feels defensible and professional on first review."
                : "Le dossier a encore besoin de confirmations plus fortes pour que la soumission paraisse défendable et professionnelle dès la première lecture.",
            reason: isEnglish
                ? "Visual proof and locked dimensions reduce back-and-forth and help the estimate land with more confidence."
                : "Les preuves visuelles et des dimensions verrouillées réduisent les allers-retours et rendent l'estimation plus convaincante.",
            action: isEnglish
                ? "Confirm one final visual, lock the measurements, and send the quote with a tighter proof package."
                : "Confirme un visuel final, verrouille les mesures et envoie la soumission avec un dossier de preuve plus serré.",
            actionLabel: isEnglish ? "Prepare the submission" : "Préparer la soumission"
        };
    }

    if (recommendation.id === "execution-boundary") {
        return {
            title: isEnglish ? "Frame execution risk clearly" : "Cadre clairement le risque d'exécution",
            summary: isEnglish
                ? "This scope includes pro-sensitive work, so the proposal should show where expertise starts and why it matters."
                : "Cette portée comprend des travaux sensibles côté pro, donc la proposition doit montrer où commence l'expertise et pourquoi elle compte.",
            reason: isEnglish
                ? "Clear execution boundaries improve trust and make the contractor look deliberate instead of vague."
                : "Des limites d'exécution claires renforcent la confiance et donnent une image plus solide de l'entrepreneur.",
            action: isEnglish
                ? "Call out the fabrication or install-sensitive step directly in the quote and in the walkthrough."
                : "Nomme directement l'étape sensible de fabrication ou de pose dans la soumission et dans la présentation.",
            actionLabel: isEnglish ? "Clarify execution scope" : "Clarifier la portée"
        };
    }

    if (recommendation.id === "budget-focus") {
        return {
            title: isEnglish ? "Present a more defensible budget range" : "Présente une fourchette budgétaire plus défendable",
            summary: isEnglish
                ? "The quote will land better if the price range is tied to a sharper scope and fewer open assumptions."
                : "La soumission passera mieux si la fourchette de prix repose sur une portée plus nette et moins d'hypothèses ouvertes.",
            reason: isEnglish
                ? "Clients read a tighter range as preparation and control, not just cheaper pricing."
                : "Les clients lisent une fourchette plus resserrée comme une preuve de préparation et de contrôle, pas seulement comme un prix plus bas.",
            action: isEnglish
                ? "State the core inclusion set, the premium option, and the key assumption before showing the range."
                : "Énonce le noyau d'inclusions, l'option premium et l'hypothèse clé avant d'afficher la fourchette.",
            actionLabel: isEnglish ? "Tighten budget framing" : "Resserrer le cadrage budgétaire"
        };
    }

    if (String(recommendation.id || "").startsWith("next-move-")) {
        const cleanedTitle = recommendation.title
            .replace(/^Best next move:\s*/i, "")
            .replace(/^Meilleur prochain levier:\s*/i, "");

        return {
            title: isEnglish ? `Use ${cleanedTitle} as the visible differentiator` : `Utilise ${cleanedTitle} comme différenciateur visible`,
            summary: isEnglish
                ? "This is a strong quoting lever because it upgrades perception without forcing a wider redesign discussion."
                : "C'est un bon levier de soumission parce qu'il valorise le projet sans forcer une discussion de refonte plus large.",
            reason: isEnglish
                ? "A precise visible upgrade helps the contractor look selective, not generic."
                : "Une amélioration visible et précise aide l'entrepreneur à paraître sélectif plutôt que générique.",
            action: isEnglish
                ? "Show this upgrade as the polished move that elevates the room while keeping the rest of the quote controlled."
                : "Présente cette amélioration comme le geste poli qui élève la pièce tout en gardant le reste de la soumission maîtrisé.",
            actionLabel: isEnglish ? "Use in the proposal" : "Utiliser dans la proposition"
        };
    }

    return null;
}

export function buildAudienceRecommendations(recommendations = [], { audience = "client", language = "fr" } = {}) {
    const normalizedRecommendations = Array.isArray(recommendations) ? recommendations : [];

    return normalizedRecommendations.map((recommendation) => {
        const override = audience === "contractor"
            ? buildContractorAudienceOverride(recommendation, language)
            : buildClientAudienceOverride(recommendation, language);

        return override
            ? {
                ...recommendation,
                ...override
            }
            : recommendation;
    });
}