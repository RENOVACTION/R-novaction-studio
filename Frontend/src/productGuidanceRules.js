function normalizeForGuidance(value) {
    return String(value || "")
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()
        .trim();
}

function hasAnyMatch(sourceText, keywords) {
    const normalizedSource = normalizeForGuidance(sourceText);

    return keywords.some((keyword) => normalizedSource.includes(normalizeForGuidance(keyword)));
}

function getRoomSelections(roomKind, selections) {
    return selections?.[roomKind] || {};
}

function mergeFixturePatchIntoSelections(roomKind, selections, fixture) {
    return {
        ...(selections || {}),
        [roomKind]: {
            ...getRoomSelections(roomKind, selections),
            ...(fixture?.selectionPatch || {})
        }
    };
}

function buildBudgetImpactLabel(fixture, language) {
    const isEnglish = language === "en";
    const category = normalizeForGuidance(fixture?.category);
    const finish = normalizeForGuidance(fixture?.finish);

    if (category.includes("lavabo") && (finish.includes("pierre") || finish.includes("taillee") || finish.includes("taillée"))) {
        return isEnglish ? "Premium impact" : "Impact premium";
    }

    if (category.includes("evier") || category.includes("évier") || category.includes("eclairage") || category.includes("éclairage") || category.includes("poignee") || category.includes("poignées") || category.includes("robinetterie")) {
        return isEnglish ? "Moderate upgrade" : "Impact modéré";
    }

    return isEnglish ? "Targeted impact" : "Impact ciblé";
}

function formatCadAmount(value, language) {
    return new Intl.NumberFormat(language === "en" ? "en-CA" : "fr-CA", {
        style: "currency",
        currency: "CAD",
        maximumFractionDigits: 0
    }).format(Math.abs(Number(value) || 0));
}

function formatSignedCadAmount(value, language) {
    const numericValue = Number(value) || 0;

    if (numericValue === 0) {
        return formatCadAmount(0, language);
    }

    return `${numericValue > 0 ? "+" : "-"}${formatCadAmount(numericValue, language)}`;
}

function buildBudgetDeltaMeta(deltaRange, language) {
    const isEnglish = language === "en";
    const low = Number(deltaRange?.low) || 0;
    const high = Number(deltaRange?.high) || 0;

    if (Math.abs(low) < 1 && Math.abs(high) < 1) {
        return {
            label: isEnglish ? "Budget neutral" : "Budget neutre",
            tone: "neutral",
            summary: isEnglish ? "This preset should not materially move the estimate by itself." : "Ce preset ne devrait pas faire bouger l'estimation de façon significative à lui seul."
        };
    }

    if (low >= 0 && high >= 0) {
        return {
            label: isEnglish
                ? `Estimated delta ${formatSignedCadAmount(low, language)} to ${formatSignedCadAmount(high, language)}`
                : `Delta estimé ${formatSignedCadAmount(low, language)} à ${formatSignedCadAmount(high, language)}`,
            tone: "increase",
            summary: isEnglish ? "This upgrade likely pushes the room upward rather than staying cosmetic-only." : "Cette amélioration a de bonnes chances de tirer la pièce vers le haut plutôt que de rester purement cosmétique."
        };
    }

    if (low <= 0 && high <= 0) {
        return {
            label: isEnglish
                ? `Potential savings ${formatSignedCadAmount(low, language)} to ${formatSignedCadAmount(high, language)}`
                : `Économie potentielle ${formatSignedCadAmount(low, language)} à ${formatSignedCadAmount(high, language)}`,
            tone: "savings",
            summary: isEnglish ? "This preset leans toward value retention or savings compared with the current room direction." : "Ce preset s'oriente davantage vers la maîtrise du budget ou l'économie par rapport à la direction actuelle."
        };
    }

    return {
        label: isEnglish
            ? `Variable impact ${formatSignedCadAmount(low, language)} to ${formatSignedCadAmount(high, language)}`
            : `Impact variable ${formatSignedCadAmount(low, language)} à ${formatSignedCadAmount(high, language)}`,
        tone: "variable",
        summary: isEnglish ? "The final budget effect depends on execution details and what this preset displaces in the current scope." : "L'effet budgétaire final dépend des détails d'exécution et de ce que ce preset remplace dans la portée actuelle."
    };
}

function buildFixtureGroupMeta(fixture, language) {
    const isEnglish = language === "en";
    const groupKey = String(fixture?.groupHint || "").trim().toLowerCase();

    if (groupKey === "safe") {
        return {
            key: groupKey,
            label: isEnglish ? "Safe choices" : "Choix sûrs",
            order: 1
        };
    }

    if (groupKey === "diy") {
        return {
            key: groupKey,
            label: isEnglish ? "DIY-friendly" : "DIY favorable",
            order: 2
        };
    }

    if (groupKey === "premium") {
        return {
            key: groupKey,
            label: isEnglish ? "Premium upgrades" : "Montées en gamme",
            order: 3
        };
    }

    if (groupKey === "bold") {
        return {
            key: groupKey,
            label: isEnglish ? "Bold moves" : "Gestes audacieux",
            order: 4
        };
    }

    return {
        key: "other",
        label: isEnglish ? "Targeted changes" : "Changements ciblés",
        order: 5
    };
}

function getRoomMetrics(guidanceContext = {}) {
    const metrics = guidanceContext.roomMetrics || {};

    return {
        widthFeet: Number(metrics.widthFeet) || 0,
        depthFeet: Number(metrics.depthFeet) || 0,
        areaSqFt: Number(metrics.areaSqFt) || 0
    };
}

function buildFixtureWarningNotes({ roomKind, fixture, language = "fr", guidanceContext = {} }) {
    const isEnglish = language === "en";
    const category = normalizeForGuidance(fixture?.category);
    const finish = normalizeForGuidance(fixture?.finish);
    const name = normalizeForGuidance(fixture?.name);
    const roomMetrics = getRoomMetrics(guidanceContext);
    const warnings = [];

    if ((category.includes("evier") || category.includes("évier") || category.includes("lavabo")) && !guidanceContext.hasManualRoomDimensions) {
        warnings.push(isEnglish
            ? "Exact fit is still to verify because the room envelope is not locked with manual dimensions."
            : "Le bon ajustement reste à vérifier car l'enveloppe de la pièce n'est pas verrouillée par des dimensions manuelles.");
    }

    if (category.includes("evier") || category.includes("évier")) {
        warnings.push(isEnglish
            ? "Confirm base cabinet width, cutout compatibility, and faucet reach before treating this sink as installation-ready."
            : "Valide la largeur du caisson, la compatibilité des découpes et la portée du robinet avant de considérer cet évier prêt à poser.");

        if (roomKind === "kitchen" && roomMetrics.widthFeet > 0 && roomMetrics.widthFeet < 9) {
            warnings.push(isEnglish
                ? "This kitchen reads as compact, so a statement sink needs extra attention on frontage, clearance, and visual proportion."
                : "La cuisine paraît compacte, donc un évier plus affirmé demande une attention supplémentaire sur le frontage, les dégagements et les proportions visuelles.");
        }
    }

    if (category.includes("lavabo") && (finish.includes("pierre") || name.includes("vasque"))) {
        warnings.push(isEnglish
            ? "A vessel or carved-stone sink raises height, splash, and support questions that should be checked on the vanity assembly."
            : "Une vasque ou un lavabo en pierre soulève des questions de hauteur, d'éclaboussures et de support à vérifier sur l'assemblage de vanité.");

        if (roomKind === "bathroom" && roomMetrics.widthFeet > 0 && roomMetrics.widthFeet < 5.5) {
            warnings.push(isEnglish
                ? "In a narrow bathroom, vessel sinks need extra discipline on counter depth and side clearances."
                : "Dans une salle de bain étroite, une vasque demande plus de rigueur sur la profondeur du comptoir et les dégagements latéraux.");
        }
    }

    if (category.includes("robinetterie")) {
        warnings.push(isEnglish
            ? "Verify faucet hole spacing, shutoff access, and reach against the current basin before installation."
            : "Vérifie l'entraxe des perçages, l'accès aux arrêts d'eau et la portée du bec par rapport au lavabo actuel avant installation.");
    }

    if (category.includes("eclairage") || category.includes("éclairage")) {
        warnings.push(isEnglish
            ? "Check junction box placement, spacing, and mirror or countertop alignment so the fixture does not look right in render but wrong on site."
            : "Contrôle l'emplacement des boîtes électriques, les espacements et l'alignement avec miroir ou comptoir pour éviter un rendu juste mais une pose incohérente sur place.");

        if (roomKind === "kitchen" && roomMetrics.areaSqFt > 0 && roomMetrics.areaSqFt < 100) {
            warnings.push(isEnglish
                ? "On a smaller kitchen footprint, decorative pendants should be checked against circulation and visual clutter."
                : "Sur une petite cuisine, des suspensions décoratives doivent être vérifiées contre la circulation et la surcharge visuelle.");
        }
    }

    if (!guidanceContext.hasGeneratedImageEstimate) {
        warnings.push(isEnglish
            ? "The visual placement is still theoretical until a generated or edited image confirms the upgrade in context."
            : "Le placement visuel reste théorique tant qu'une image générée ou éditée ne confirme pas l'amélioration dans son contexte.");
    }

    return warnings.slice(0, 2);
}

function buildFixtureWhyItWorks({ roomKind, roomSelections, fixture, language = "fr" }) {
    const isEnglish = language === "en";
    const category = normalizeForGuidance(fixture?.category);
    const finish = normalizeForGuidance(fixture?.finish);
    const style = normalizeForGuidance(roomSelections.Styles || "");
    const countertop = normalizeForGuidance(roomSelections.Comptoirs || roomSelections["Type de comptoir"] || "");

    if (category.includes("evier") || category.includes("évier")) {
        if (finish.includes("noir") || finish.includes("graphite")) {
            return isEnglish
                ? "It works because the darker sink gives the wet zone a clear focal point and adds controlled contrast against lighter counters or cabinetry."
                : "Cela fonctionne parce que l'évier plus foncé donne un point focal clair à la zone humide et crée un contraste maîtrisé contre des comptoirs ou armoires plus clairs.";
        }

        return isEnglish
            ? "It works because the sink changes the room at eye level without forcing a full cabinetry rewrite."
            : "Cela fonctionne parce que l'évier change la lecture de la pièce à hauteur de regard sans obliger à reprendre toute la cuisine.";
    }

    if (category.includes("poignee") || category.includes("poignées")) {
        return isEnglish
            ? "It works because hardware updates sharpen the finish level quickly with limited demolition and strong perceived-value upside."
            : "Cela fonctionne parce qu'un changement de poignées rehausse rapidement le niveau de finition avec peu de démolition et un bon gain de valeur perçue.";
    }

    if (category.includes("robinetterie")) {
        return finish.includes("noir")
            ? (isEnglish
                ? "It works because a matte black faucet redraws the vanity silhouette and gives immediate contrast without changing the whole assembly."
                : "Cela fonctionne parce qu'une robinetterie noir mat redessine la silhouette de la vanité et apporte un contraste immédiat sans changer tout l'ensemble.")
            : (isEnglish
                ? "It works because the faucet is one of the fastest ways to lift the vanity reading without touching the full layout."
                : "Cela fonctionne parce que la robinetterie est l'un des moyens les plus rapides de relever la lecture de la vanité sans toucher au layout complet.");
    }

    if (category.includes("lavabo")) {
        return isEnglish
            ? "It works because the sink becomes the signature object of the vanity zone and can shift the room from standard to spa-like."
            : "Cela fonctionne parce que le lavabo devient l'objet signature de la zone vanité et peut faire passer la pièce d'un registre standard à un registre plus spa.";
    }

    if (category.includes("eclairage") || category.includes("éclairage")) {
        if (style.includes("moderne") || style.includes("minimal")) {
            return isEnglish
                ? "It works because the lighting reinforces the room line without adding another bulky material decision."
                : "Cela fonctionne parce que l'éclairage renforce la ligne de la pièce sans ajouter une nouvelle décision matière trop lourde.";
        }

        return isEnglish
            ? "It works because lighting changes atmosphere fast and can make the rest of the room feel more intentional."
            : "Cela fonctionne parce que l'éclairage change vite l'ambiance et peut rendre le reste de la pièce plus intentionnel.";
    }

    if (countertop.includes("quartz") || countertop.includes("marbre")) {
        return isEnglish
            ? "It works because the preset supports a more premium material direction already present in the room."
            : "Cela fonctionne parce que le preset soutient une direction matière plus premium déjà présente dans la pièce.";
    }

    return isEnglish
        ? "It works because it improves one visible layer of the room without forcing a full redesign."
        : "Cela fonctionne parce qu'il améliore une couche visible de la pièce sans obliger une refonte complète.";
}

function buildFixturePairingNote({ roomKind, roomSelections, fixture, language = "fr" }) {
    const isEnglish = language === "en";
    const category = normalizeForGuidance(fixture?.category);
    const finish = normalizeForGuidance(fixture?.finish);
    const style = normalizeForGuidance(roomSelections.Styles || "");
    const hardware = normalizeForGuidance(roomSelections.Poignées || roomSelections.Robinetterie || "");
    const countertop = normalizeForGuidance(roomSelections.Comptoirs || roomSelections["Type de comptoir"] || "");

    if (category.includes("robinetterie") && finish.includes("noir")) {
        return isEnglish
            ? "Best paired with restrained hardware, warm lighting, and a lighter vanity top so the contrast stays intentional instead of heavy."
            : "À mieux associer avec une quincaillerie sobre, un éclairage chaud et un dessus plus clair pour que le contraste reste intentionnel plutôt que lourd.";
    }

    if ((category.includes("evier") || category.includes("évier")) && (finish.includes("noir") || finish.includes("graphite"))) {
        return countertop.includes("quartz") || countertop.includes("blanc")
            ? (isEnglish
                ? "Best paired with the current lighter counter direction, because that keeps the sink contrast crisp and controlled."
                : "S'accorde bien avec la direction actuelle de comptoir plus clair, car cela garde un contraste net et maîtrisé autour de l'évier.")
            : (isEnglish
                ? "Best paired with a simpler backsplash and cleaner hardware so the darker sink does not compete with too many accents."
                : "À mieux associer avec un dosseret simple et une quincaillerie plus sobre pour que l'évier plus foncé ne concurrence pas trop d'accents à la fois.");
    }

    if (category.includes("poignee") || category.includes("poignées")) {
        return hardware.includes("nickel") || hardware.includes("chrome")
            ? (isEnglish
                ? "This pairs well with the current metal family and helps the room feel more finished without reopening other choices."
                : "Cela s'accorde bien avec la famille métallique actuelle et aide la pièce à paraître plus finie sans rouvrir d'autres choix.")
            : (isEnglish
                ? "Best paired with matching faucet or lighting accents so the hardware does not become an isolated finish."
                : "À mieux associer avec une robinetterie ou un éclairage coordonné pour que la poignée ne devienne pas un fini isolé.");
    }

    if (category.includes("lavabo")) {
        return isEnglish
            ? "Best paired with a quiet vanity top and a refined faucet line so the sink remains the feature instead of fighting nearby details."
            : "À mieux associer avec un dessus de vanité discret et une ligne de robinetterie raffinée pour que le lavabo reste la pièce forte sans se battre avec les détails voisins.";
    }

    if (category.includes("eclairage") || category.includes("éclairage")) {
        return style.includes("moderne") || style.includes("minimal")
            ? (isEnglish
                ? "Best paired with clean wall finishes and disciplined hardware so the lighting carries the accent role by itself."
                : "À mieux associer avec des murs sobres et une quincaillerie disciplinée pour que l'éclairage porte l'accent à lui seul.")
            : (isEnglish
                ? "Best paired with one or two repeated accents only, so the room feels layered rather than visually busy."
                : "À mieux associer avec un ou deux accents répétés seulement, pour que la pièce paraisse composée plutôt que chargée.");
    }

    return roomKind === "bathroom"
        ? (isEnglish ? "Best paired with a restrained material palette so the vanity zone reads clearly." : "À mieux associer avec une palette matière maîtrisée pour que la zone vanité reste lisible.")
        : (isEnglish ? "Best paired with no more than a few visible finishes so the kitchen stays coherent." : "À mieux associer avec un nombre limité de finis visibles pour que la cuisine reste cohérente.");
}

function getVisibleFinishSignature(roomSelections = {}) {
    return [
        roomSelections.Poignées,
        roomSelections.Robinetterie,
        roomSelections.Comptoirs,
        roomSelections["Type de comptoir"],
        roomSelections.Dosserets,
        roomSelections["Matériau lavabo"],
        roomSelections.Évier,
        roomSelections.Éclairage,
        roomSelections.Palettes,
        roomSelections.Styles
    ]
        .flat()
        .filter(Boolean)
        .map((value) => normalizeForGuidance(value))
        .join(" ");
}

function buildConfidenceMeta(score, language) {
    const isEnglish = language === "en";

    if (score >= 82) {
        return {
            label: isEnglish ? "High confidence" : "Confiance élevée",
            level: "high"
        };
    }

    if (score >= 64) {
        return {
            label: isEnglish ? "Good fit" : "Bon fit",
            level: "good"
        };
    }

    if (score >= 48) {
        return {
            label: isEnglish ? "Conditional fit" : "Fit conditionnel",
            level: "conditional"
        };
    }

    return {
        label: isEnglish ? "Low fit" : "Fit faible",
        level: "low"
    };
}

function evaluateFixtureFit({ roomKind, currentRoomSelections, patchedRoomSelections, fixture, guidanceContext = {} }) {
    const category = normalizeForGuidance(fixture?.category);
    const finish = normalizeForGuidance(fixture?.finish);
    const style = normalizeForGuidance(currentRoomSelections?.Styles || "");
    const palette = normalizeForGuidance(currentRoomSelections?.Palettes || "");
    const currentVisibleFinishes = getVisibleFinishSignature(currentRoomSelections);
    const patchedVisibleFinishes = getVisibleFinishSignature(patchedRoomSelections);
    const roomMetrics = getRoomMetrics(guidanceContext);
    const reasons = [];
    let score = 58;

    if (!currentVisibleFinishes) {
        score += 6;
        reasons.push("baseline-open-room");
    }

    if (finish && currentVisibleFinishes.includes(finish)) {
        score += 22;
        reasons.push("matching-finish-family");
    }

    if (finish && patchedVisibleFinishes.includes(finish) && !currentVisibleFinishes.includes(finish)) {
        score += 4;
        reasons.push("coherent-with-patched-room");
    }

    if ((finish.includes("noir") || finish.includes("graphite")) && (currentVisibleFinishes.includes("chrome") || currentVisibleFinishes.includes("nickel"))) {
        score -= 10;
        reasons.push("metal-family-shift");
    }

    if ((finish.includes("nickel") || finish.includes("chrome")) && (currentVisibleFinishes.includes("noir") || currentVisibleFinishes.includes("graphite"))) {
        score -= 8;
        reasons.push("metal-family-shift");
    }

    if (category.includes("eclairage") || category.includes("éclairage")) {
        if (style.includes("moderne") || style.includes("contemporain") || style.includes("minimal")) {
            score += 8;
            reasons.push("style-supports-lighting");
        }

        if (roomKind === "kitchen" && roomMetrics.areaSqFt > 0 && roomMetrics.areaSqFt < 90) {
            score -= 18;
            reasons.push("compact-kitchen-lighting");
        }
    }

    if (category.includes("evier") || category.includes("évier")) {
        if (roomKind === "kitchen" && roomMetrics.widthFeet > 0 && roomMetrics.widthFeet < 8.5) {
            score -= 20;
            reasons.push("sink-too-assertive-for-width");
        }

        if ((finish.includes("noir") || finish.includes("graphite")) && (currentVisibleFinishes.includes("chrome") || currentVisibleFinishes.includes("nickel"))) {
            score -= 8;
            reasons.push("dark-sink-versus-light-metal-family");
        }

        if (palette.includes("graphite") || currentVisibleFinishes.includes("quartz blanc") || currentVisibleFinishes.includes("blanc")) {
            score += 10;
            reasons.push("sink-contrast-supported");
        }
    }

    if (category.includes("lavabo")) {
        if (roomMetrics.widthFeet > 0 && roomMetrics.widthFeet < 5) {
            score -= 20;
            reasons.push("narrow-vanity-zone");
        }

        if (finish.includes("pierre") && (style.includes("spa") || style.includes("zen") || palette.includes("ivoire") || palette.includes("champagne"))) {
            score += 12;
            reasons.push("spa-material-coherence");
        }
    }

    if (category.includes("robinetterie")) {
        if (currentVisibleFinishes.includes("noir") && finish.includes("noir")) {
            score += 16;
            reasons.push("existing-black-accent");
        }

        if ((style.includes("minimal") || style.includes("moderne")) && finish.includes("noir")) {
            score += 10;
            reasons.push("minimal-style-support");
        }
    }

    if (category.includes("poignee") || category.includes("poignées")) {
        if (currentVisibleFinishes.includes("nickel") || currentVisibleFinishes.includes("chrome")) {
            score += 14;
            reasons.push("hardware-family-match");
        }

        if (style.includes("transition") || style.includes("classique")) {
            score += 8;
            reasons.push("style-supports-hardware");
        }
    }

    const boundedScore = Math.max(0, Math.min(100, score));
    const hiddenReasonKey = boundedScore < 46 ? reasons[reasons.length - 1] || "low-fit" : "";

    return {
        score: boundedScore,
        confidence: buildConfidenceMeta(boundedScore, guidanceContext.language || "fr"),
        shouldDisplay: boundedScore >= 46,
        hiddenReasonKey,
        reasons
    };
}

function buildKitchenDiyGuidance(roomSelections, language) {
    const isEnglish = language === "en";
    const countertopText = String(roomSelections.Comptoirs || "").trim();
    const backsplashText = [roomSelections.Dosserets, roomSelections["Tuiles murales - format"], roomSelections["Couleur tuiles murales"]].filter(Boolean).join(" ");
    const floorTileText = [roomSelections["Tuiles de sol - format"], roomSelections["Couleur tuiles de sol"]].filter(Boolean).join(" ");
    const hardwareText = String(roomSelections.Poignées || roomSelections.Robinetterie || roomSelections.Éclairage || "").trim();
    const diyItems = [];

    if (countertopText) {
        if (hasAnyMatch(countertopText, ["quartz", "granite", "granit", "marble", "marbre"])) {
            diyItems.push({
                label: isEnglish ? "Countertop replacement" : "Remplacement du comptoir",
                level: isEnglish ? "Pro recommended" : "Pro recommandé",
                detail: isEnglish
                    ? "Stone fabrication, leveling, cutouts, and sealing are precision-sensitive and usually not homeowner-friendly."
                    : "La fabrication de pierre, le nivellement, les découpes et le scellement demandent une précision généralement peu adaptée à l'auto-rénovation."
            });
        } else {
            diyItems.push({
                label: isEnglish ? "Countertop refresh" : "Mise à niveau du comptoir",
                level: isEnglish ? "Advanced DIY" : "DIY avancé",
                detail: isEnglish
                    ? "Laminate-style surfaces can be more accessible, but alignment, sink cutouts, and sealing still need care."
                    : "Les surfaces de type stratifié sont plus accessibles, mais l'alignement, les découpes d'évier et le scellement restent délicats."
            });
        }
    }

    if (backsplashText) {
        diyItems.push({
            label: isEnglish ? "Backsplash tile" : "Tuile de dosseret",
            level: hasAnyMatch(backsplashText, ["metro", "subway", "ceramique", "céramique", "mosaique", "mosaïque"])
                ? (isEnglish ? "DIY possible" : "DIY possible")
                : (isEnglish ? "Advanced DIY" : "DIY avancé"),
            detail: isEnglish
                ? "This is often a realistic DIY upgrade, but spacing, cuts, and finishing lines strongly affect the final look."
                : "C'est souvent une amélioration réaliste en auto-rénovation, mais l'espacement, les coupes et les lignes de finition changent beaucoup le résultat."
        });
    }

    if (floorTileText) {
        diyItems.push({
            label: isEnglish ? "Floor tile" : "Tuile de plancher",
            level: hasAnyMatch(floorTileText, ["grand format", "large format"])
                ? (isEnglish ? "Pro recommended" : "Pro recommandé")
                : (isEnglish ? "Advanced DIY" : "DIY avancé"),
            detail: isEnglish
                ? "Floor tile is less forgiving than it looks because leveling, layout, and transitions drive the realism of the result."
                : "La tuile de plancher pardonne moins qu'elle n'en a l'air, car le nivellement, le calepinage et les transitions déterminent le réalisme final."
        });
    }

    if (hardwareText) {
        diyItems.push({
            label: isEnglish ? "Hardware and fixture refresh" : "Quincaillerie et petites finitions",
            level: isEnglish ? "DIY possible" : "DIY possible",
            detail: isEnglish
                ? "Handles, decorative lighting, and some fixture swaps are accessible wins if power and shutoff steps are handled safely."
                : "Les poignées, l'éclairage décoratif et certains remplacements de fixtures sont accessibles si l'électricité et les fermetures d'eau sont gérées prudemment."
        });
    }

    return diyItems.slice(0, 4);
}

function buildBathroomDiyGuidance(roomSelections, language) {
    const isEnglish = language === "en";
    const vanityText = String(roomSelections["Type de comptoir"] || roomSelections["Meuble lavabo"] || "").trim();
    const wallTileText = [roomSelections["Tuiles murales - format"], roomSelections["Couleur tuiles murales"]].filter(Boolean).join(" ");
    const floorTileText = [roomSelections["Tuiles de sol - format"], roomSelections["Couleur tuiles de sol"]].filter(Boolean).join(" ");
    const showerText = String(roomSelections.Douches || roomSelections.Bain || "").trim();
    const diyItems = [];

    if (vanityText) {
        diyItems.push({
            label: isEnglish ? "Vanity refresh" : "Mise à niveau de la vanité",
            level: hasAnyMatch(vanityText, ["quartz", "granite", "granit", "marble", "marbre"])
                ? (isEnglish ? "Pro recommended" : "Pro recommandé")
                : (isEnglish ? "Advanced DIY" : "DIY avancé"),
            detail: isEnglish
                ? "A vanity can be approachable, but plumbing reconnection, level setup, and heavy tops quickly raise the difficulty."
                : "Une vanité peut rester accessible, mais le rebranchement de plomberie, le niveau et les dessus lourds font vite monter la difficulté."
        });
    }

    if (wallTileText || floorTileText) {
        diyItems.push({
            label: isEnglish ? "Bathroom tile" : "Carrelage salle de bain",
            level: hasAnyMatch([wallTileText, floorTileText].join(" "), ["grand format", "large format"]) || hasAnyMatch(showerText, ["walk-in", "italienne"])
                ? (isEnglish ? "Pro recommended" : "Pro recommandé")
                : (isEnglish ? "Advanced DIY" : "DIY avancé"),
            detail: isEnglish
                ? "Bathrooms are moisture-sensitive, so waterproofing, slope, alignment, and edge finishing matter as much as the tile itself."
                : "La salle de bain est sensible à l'humidité, donc l'étanchéité, les pentes, l'alignement et les finitions comptent autant que la tuile elle-même."
        });
    }

    if (showerText) {
        diyItems.push({
            label: isEnglish ? "Shower or tub work" : "Travaux douche ou bain",
            level: isEnglish ? "Pro recommended" : "Pro recommandé",
            detail: isEnglish
                ? "Any shower or tub change affects waterproofing, plumbing, and sequencing, so this should be treated as specialist work."
                : "Tout changement de douche ou de bain touche à l'étanchéité, à la plomberie et au séquençage, donc il vaut mieux le traiter comme un travail spécialisé."
        });
    }

    return diyItems.slice(0, 4);
}

export function buildDiyGuidance({ roomKind, selections, language = "fr" }) {
    const roomSelections = getRoomSelections(roomKind, selections);
    const isEnglish = language === "en";
    const items = roomKind === "bathroom"
        ? buildBathroomDiyGuidance(roomSelections, language)
        : buildKitchenDiyGuidance(roomSelections, language);

    const hasProRecommendation = items.some((item) => normalizeForGuidance(item.level).includes("pro"));
    const hasDiyPossible = items.some((item) => normalizeForGuidance(item.level).includes("possible"));

    return {
        headline: hasProRecommendation
            ? (isEnglish ? "Mixed scope: DIY plus specialist work" : "Portée mixte : DIY et travail spécialisé")
            : hasDiyPossible
                ? (isEnglish ? "DIY-friendly upgrades are available" : "Des améliorations restent favorables au DIY")
                : (isEnglish ? "Precision-sensitive work" : "Travaux sensibles à la précision"),
        summary: hasProRecommendation
            ? (isEnglish
                ? "The current room direction includes some accessible upgrades, but at least one high-risk element should stay professional."
                : "La direction actuelle combine des améliorations accessibles et au moins un élément à risque qui devrait rester professionnel.")
            : (isEnglish
                ? "The current scope leans toward manageable improvements if execution stays disciplined and realistic."
                : "La portée actuelle reste orientée vers des améliorations gérables si l'exécution reste disciplinée et réaliste."),
        items
    };
}

export function buildRealismGuidance({
    language = "fr",
    hasGeneratedImageEstimate,
    hasActiveImageMaterialBoard,
    shouldPreferImageDrivenMaterialBoard,
    validationHighlights = [],
    hasManualRoomDimensions = false,
    hasManualCountertopMeasurements = false,
    hasManualTileMeasurements = false,
    shouldFocusOnModificationEstimate = false
}) {
    const isEnglish = language === "en";
    let score = 0;
    const evidence = [];

    if (hasGeneratedImageEstimate) {
        score += 2;
        evidence.push(isEnglish ? "A generated or analyzed visual is available." : "Un visuel généré ou analysé est disponible.");
    } else {
        evidence.push(isEnglish ? "No active visual is available yet, so realism is still mostly theoretical." : "Aucun visuel actif n'est encore disponible, donc le réalisme reste surtout théorique.");
    }

    if (hasActiveImageMaterialBoard && shouldPreferImageDrivenMaterialBoard) {
        score += 2;
        evidence.push(isEnglish ? "The material reading is tied to the active image instead of selections alone." : "La lecture matière est liée à l'image active plutôt qu'aux seuls choix déclarés.");
    }

    if (hasManualRoomDimensions) {
        score += 1;
        evidence.push(isEnglish ? "Manual room dimensions improve surface and scope stability." : "Les dimensions manuelles stabilisent mieux les surfaces et la portée.");
    }

    if (hasManualCountertopMeasurements || hasManualTileMeasurements) {
        score += 1;
        evidence.push(isEnglish ? "Manual site measurements reduce guesswork on high-cost surfaces." : "Les mesures chantier manuelles réduisent l'approximation sur les surfaces coûteuses.");
    }

    if (shouldFocusOnModificationEstimate) {
        score += 1;
        evidence.push(isEnglish ? "The estimate is focused on modified elements only, which narrows interpretation risk." : "L'estimation est recentrée sur les éléments modifiés, ce qui réduit le risque d'interprétation.");
    }

    if (Array.isArray(validationHighlights) && validationHighlights.length > 0) {
        score -= 2;
        evidence.push(isEnglish ? "The visual validation layer still reports points to verify." : "La couche de validation visuelle signale encore des points à vérifier.");
    }

    let level = isEnglish ? "Balanced confidence" : "Confiance équilibrée";
    let summary = isEnglish
        ? "The current output is useful for direction and discussion, but some assumptions still need on-site confirmation."
        : "Le résultat actuel est utile pour cadrer et discuter, mais certaines hypothèses demandent encore une validation sur place.";

    if (score >= 5) {
        level = isEnglish ? "Elevated confidence" : "Confiance élevée";
        summary = isEnglish
            ? "The visual and budget reading are relatively grounded for an early-stage renovation workflow."
            : "La lecture visuelle et budgétaire est relativement bien ancrée pour une phase amont de rénovation.";
    } else if (score <= 1) {
        level = isEnglish ? "Caution" : "Prudence";
        summary = isEnglish
            ? "Treat the output as a concept direction first, not a reality-checked plan yet."
            : "Il faut traiter le résultat d'abord comme une direction conceptuelle, pas encore comme un plan validé par le réel.";
    }

    return {
        level,
        summary,
        evidence: evidence.slice(0, 4)
    };
}

export function buildEducationalInsights({ roomKind, selections, language = "fr" }) {
    const roomSelections = getRoomSelections(roomKind, selections);
    const isEnglish = language === "en";
    const insights = [];
    const countertopText = String(roomSelections.Comptoirs || roomSelections["Type de comptoir"] || "").trim();
    const styleText = String(roomSelections.Styles || "").trim();
    const wallTileText = [roomSelections["Tuiles murales - format"], roomSelections["Couleur tuiles murales"]].filter(Boolean).join(" ");
    const floorTileText = [roomSelections["Tuiles de sol - format"], roomSelections["Couleur tuiles de sol"]].filter(Boolean).join(" ");

    if (countertopText) {
        if (hasAnyMatch(countertopText, ["quartz"])) {
            insights.push({
                title: isEnglish ? "Quartz is premium because it stays stable in the composition" : "Le quartz est premium car il stabilise bien la composition",
                detail: isEnglish
                    ? "Quartz usually reads as durable and clean in renders and presentations, but the real-world tradeoff is specialist fabrication and installation."
                    : "Le quartz donne souvent une lecture durable et nette dans les rendus comme dans la présentation, mais sa contrepartie réelle reste la fabrication et la pose spécialisées."
            });
        } else if (hasAnyMatch(countertopText, ["stratifie", "stratifié", "laminate"])) {
            insights.push({
                title: isEnglish ? "Laminate is strong on accessibility, weaker on premium perception" : "Le stratifié est fort sur l'accessibilité, moins sur l'effet premium",
                detail: isEnglish
                    ? "It helps keep the project approachable and budget-aware, but it needs careful pairing with backsplash and hardware to avoid feeling flat."
                    : "Il garde le projet plus accessible et plus cadré côté budget, mais il demande un bon appui du dosseret et de la quincaillerie pour éviter un rendu trop plat."
            });
        }
    }

    if (wallTileText) {
        insights.push({
            title: isEnglish ? "Wall tile drives texture faster than budget" : "La tuile murale change plus vite la texture que le budget global",
            detail: isEnglish
                ? "A backsplash or shower wall can transform the room visually, but alignment, cut quality, and finish edges determine whether it feels refined."
                : "Un dosseret ou un mur de douche peut transformer très vite la pièce visuellement, mais l'alignement, les coupes et les finitions déterminent l'effet raffiné ou non."
        });
    }

    if (floorTileText && hasAnyMatch(floorTileText, ["grand format", "large format"])) {
        insights.push({
            title: isEnglish ? "Large-format tile looks cleaner but raises execution sensitivity" : "Le grand format paraît plus net mais augmente la sensibilité d'exécution",
            detail: isEnglish
                ? "It can reduce visual noise and feel more premium, but the substrate, leveling, and layout discipline become more important."
                : "Il peut réduire le bruit visuel et paraître plus haut de gamme, mais le support, le nivellement et la rigueur du calepinage deviennent plus importants."
        });
    }

    if (roomKind === "kitchen" && hasAnyMatch(styleText, ["moderne"])) {
        insights.push({
            title: isEnglish ? "Modern kitchens win when visible finishes stay disciplined" : "Une cuisine moderne fonctionne mieux quand les finis visibles restent disciplinés",
            detail: isEnglish
                ? "The cleaner the line, the less room there is for one conflicting material or fixture to break the overall effect."
                : "Plus la ligne est sobre, moins il y a de marge pour qu'un matériau ou une fixture discordante casse l'ensemble."
        });
    }

    return insights.slice(0, 4);
}

export function buildProductGuidanceBundle(options) {
    return {
        diy: buildDiyGuidance(options),
        realism: buildRealismGuidance(options),
        education: buildEducationalInsights(options)
    };
}

export function buildFixtureGuidancePreview({ roomKind, selections, fixture, language = "fr", guidanceContext = {}, budgetDeltaRange = null }) {
    const patchedSelections = mergeFixturePatchIntoSelections(roomKind, selections, fixture);
    const currentRoomSelections = getRoomSelections(roomKind, selections);
    const roomSelections = getRoomSelections(roomKind, patchedSelections);
    const bundle = buildProductGuidanceBundle({
        roomKind,
        selections: patchedSelections,
        language,
        ...guidanceContext
    });
    const groupMeta = buildFixtureGroupMeta(fixture, language);
    const budgetDeltaMeta = buildBudgetDeltaMeta(budgetDeltaRange, language);
    const fitEvaluation = evaluateFixtureFit({
        roomKind,
        currentRoomSelections,
        patchedRoomSelections: roomSelections,
        fixture,
        guidanceContext: {
            ...guidanceContext,
            language
        }
    });

    return {
        ...fixture,
        budgetImpactLabel: buildBudgetImpactLabel(fixture, language),
        budgetDeltaLabel: budgetDeltaMeta.label,
        budgetDeltaTone: budgetDeltaMeta.tone,
        budgetDeltaSummary: budgetDeltaMeta.summary,
        diyLevel: bundle.diy?.items?.[0]?.level || bundle.diy?.headline || "",
        groupKey: groupMeta.key,
        groupLabel: groupMeta.label,
        groupOrder: groupMeta.order,
        confidenceLabel: fitEvaluation.confidence.label,
        confidenceLevel: fitEvaluation.confidence.level,
        confidenceScore: fitEvaluation.score,
        realismLevel: bundle.realism?.level || "",
        rationale: bundle.education?.[0]?.detail || bundle.diy?.summary || bundle.realism?.summary || "",
        whyItWorks: buildFixtureWhyItWorks({ roomKind, roomSelections, fixture, language }),
        bestPairedWith: buildFixturePairingNote({ roomKind, roomSelections: currentRoomSelections, fixture, language }),
        learningTitle: bundle.education?.[0]?.title || "",
        warningNotes: buildFixtureWarningNotes({ roomKind, fixture, language, guidanceContext }),
        shouldDisplay: fitEvaluation.shouldDisplay,
        fitReasonKeys: fitEvaluation.reasons,
        hiddenReasonKey: fitEvaluation.hiddenReasonKey
    };
}