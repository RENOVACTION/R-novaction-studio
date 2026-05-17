import { useEffect } from "react";

/* ─────────────────────────────────────────────
   Contextual help content per workspace panel
   ───────────────────────────────────────────── */

const AIDE_CONTENT = {
    planner: {
        fr: {
            title: "Aide — Planificateur",
            intro: "Le planificateur définit les surfaces de murs, plancher et plafond utilisées pour l'estimé. La décoration 3D est facultative — le plan suffit pour calculer.",
            sections: [
                {
                    heading: "Par où commencer",
                    items: [
                        "Entrez les dimensions rapides (ex : 12x10x8) et cliquez « Tracer la pièce » pour créer un contour automatique.",
                        "Ou utilisez « Démarrage rapide » pour charger une forme de pièce guidée (L, U, corridor…).",
                        "Sinon, sélectionnez l'outil Mur (W) et tracez manuellement mur par mur."
                    ]
                },
                {
                    heading: "Outils de dessin",
                    items: [
                        "Mur (W) — Tracez des murs en cliquant un point de départ puis un point d'arrivée. Entrez la longueur exacte en pieds dans le champ avant de cliquer.",
                        "Porte (D) — Cliquez sur un mur existant pour y placer une porte. Vous pouvez ajuster sa position en la glissant.",
                        "Fenêtre (F) — Même principe que la porte : cliquez sur un mur pour placer une fenêtre.",
                        "Caméra (C) — Placez des points de vue pour générer des rendus depuis un angle précis.",
                        "Éditer (ED) — Sélectionnez un élément pour le déplacer, le redimensionner ou le supprimer."
                    ]
                },
                {
                    heading: "Volume 3D et décoration",
                    items: [
                        "Basculez en « Volume 3D » pour voir la pièce en perspective. Un bandeau vert confirme que le plan est complet.",
                        "La décoration est optionnelle : le plan 2D suffit pour calculer les surfaces de l'estimé.",
                        "Le panneau de surfaces (🎨) permet de choisir peinture, carrelage ou plancher bois pour les murs et le sol.",
                        "6 presets de style (Nordique, Spa, Loft, Luxe…) appliquent un ensemble de finitions en un clic.",
                        "Glissez avec Shift enfoncé pour déplacer la caméra latéralement (mode panoramique)."
                    ]
                },
                {
                    heading: "Catalogue de fixtures",
                    items: [
                        "Cliquez « Catalogue » dans la barre d'outils pour accéder aux 79+ éléments : armoires, comptoirs, éviers, électroménagers, luminaires, etc.",
                        "Glissez un élément du catalogue vers le plan pour le placer.",
                        "En mode placement 3D, les guides au sol indiquent l'aimantation murale et les dégagements."
                    ]
                },
                {
                    heading: "Ce qu'il ne faut pas faire",
                    items: [
                        "Ne laissez pas de murs ouverts (non connectés) — fermez le contour pour que les surfaces se calculent correctement.",
                        "Ne négligez pas la hauteur : elle affecte les calculs de peinture et de céramique murale.",
                        "Inutile de tout décorer avant de passer à l'estimé — le volume suffit."
                    ]
                },
                {
                    heading: "Nouveautés 2026",
                    items: [
                        "🏚️ Mode sous-sol — Active des fenêtres basses (hublots) hautes en haut du mur, plus courtes et plus étroites, conformes au code pour les sous-sols.",
                        "☀️ Heure du soleil — Slider 0h-24h dans le rail de droite. Change l'éclairage de la 3D (aube, midi, dorée, crépuscule, nuit) pour visualiser la pièce à différents moments.",
                        "⏚ Symboles élec/plomberie/chauffage — Outil « Symboles » (Y) pour placer prises, interrupteurs, luminaires, drains, points d'eau, plinthes chauffantes et robinetterie directement sur le plan 2D. Glisse-dépose pour repositionner. Filtre par corps de métier dans la barre du haut.",
                        "⊢⊣ Cotation extérieure — Bouton « Cotation » affiche les chaînes de cotation type architecte (largeur totale + hauteur totale) à l'extérieur du plan, prêtes pour le permis.",
                        "📄 PDF du plan — Export PDF avec plan 2D + 4 vues 3D + page dédiée « Dimensions par pièce » (pour alléger la vue des plans) + page « Liste par pièce » des symboles triés par corps de métier (élec/chauffage/plomb).",
                        "🏠 Numéros de pièce — Bandeau blanc « Pièce N » placé au centre de chaque pièce détectée. Toujours visible dans le PDF.",
                        "✨ Aménagement IA par pièce — Dans la carte « Layout intelligent », choisis une pièce + un type (cuisine, salle de bain, chambre…) et clique « Aménager ». L'IA place automatiquement armoires, électros et accessoires en volume 3D. Tu peux aussi taper « fais-moi une cuisine dans la pièce 3 » dans le champ Génération de plan IA."
                    ]
                }
            ]
        },
        en: {
            title: "Help — Room Planner",
            intro: "The planner defines wall, floor and ceiling surfaces used for the estimate. 3D decoration is optional — the plan is enough to calculate.",
            sections: [
                {
                    heading: "Getting started",
                    items: [
                        "Enter quick dimensions (e.g. 12x10x8) and click 'Trace room' to auto-create an outline.",
                        "Or use 'Quick Start' to load a guided room shape (L, U, corridor…).",
                        "Otherwise, select the Wall tool (W) and draw walls manually one by one."
                    ]
                },
                {
                    heading: "Drawing tools",
                    items: [
                        "Wall (W) — Draw walls by clicking a start point then an end point. Enter exact length in feet before clicking.",
                        "Door (D) — Click on an existing wall to place a door. Drag to adjust position.",
                        "Window (F) — Same as doors: click on a wall to place a window.",
                        "Camera (C) — Place viewpoints to generate renders from a specific angle.",
                        "Edit (ED) — Select an element to move, resize, or delete it."
                    ]
                },
                {
                    heading: "3D volume and decoration",
                    items: [
                        "Switch to 'Volume 3D' to see the room in perspective. A green banner confirms the plan is complete.",
                        "Decoration is optional: the 2D plan is enough to calculate estimate surfaces.",
                        "The surfaces panel (🎨) lets you choose paint, tile, or wood floor for walls and floor.",
                        "6 style presets (Nordic, Spa, Loft, Luxe…) apply a full set of finishes in one click.",
                        "Drag with Shift held to pan the camera laterally."
                    ]
                },
                {
                    heading: "Fixture catalog",
                    items: [
                        "Click 'Catalog' in the toolbar to access 79+ elements: cabinets, countertops, sinks, appliances, lighting, etc.",
                        "Drag an element from the catalog onto the plan to place it.",
                        "In 3D placement mode, floor guides show wall snapping and clearance zones."
                    ]
                },
                {
                    heading: "What not to do",
                    items: [
                        "Don't leave walls open (unconnected) — close the outline so surfaces calculate properly.",
                        "Don't ignore height: it affects paint and wall tile calculations.",
                        "No need to fully decorate before moving to the estimate — the volume is enough."
                    ]
                },
                {
                    heading: "New in 2026",
                    items: [
                        "🏚️ Basement mode — Forces basement-style windows (short hoppers placed high on the wall) that match the code for below-grade rooms.",
                        "☀️ Sun hour — 0–24 h slider in the right rail. Changes the 3D lighting (dawn, noon, golden hour, dusk, night) so you can preview the room at different times.",
                        "⏚ Electrical/plumbing/heating symbols — 'Symbols' tool (Y) places outlets, switches, fixtures, drains, water points, baseboard heaters and faucets right on the 2D plan. Drag to reposition. Filter by trade in the top toolbar.",
                        "⊢⊣ Exterior dimensions — 'Outer dims' button shows architect-style dimension chains (total width + total height) outside the plan, ready for permit submission.",
                        "📄 Plan PDF — Export with 2D plan + 4 standard 3D views + dedicated 'Dimensions per room' page (keeps the plan views clean) + 'List per room' page grouping symbols by trade (elec/heating/plumbing).",
                        "🏠 Room numbers — A white 'Room N' tag is placed at the centre of every detected room. Always visible in the PDF.",
                        "✨ AI auto-furnish per room — In the 'Layout intelligence' card, pick a room + a type (kitchen, bathroom, bedroom…) and click 'Auto-furnish'. The AI places cabinets, appliances and accessories in 3D. You can also type 'make a kitchen in room 3' in the AI plan-generator field."
                    ]
                }
            ]
        }
    },

    generate: {
        fr: {
            title: "Aide — Retouches & Analyse",
            intro: "Cet espace sert à deux choses : générer des visuels de rénovation (Concepts / Modifier) et analyser une photo pour préparer l'estimé (Analyse A/B). L'objectif principal est la description précise des travaux, pas la perfection du rendu.",
            sections: [
                {
                    heading: "Les 3 modes",
                    items: [
                        "Concepts — L'IA génère 3 directions de style à partir de vos choix de finitions. Point de départ idéal.",
                        "Modifier — Retouche ciblée d'une zone (dosseret, plancher, mur) à partir d'une photo source existante.",
                        "Analyse A/B — Importe une photo de pièce, ajoute des notes de contexte, et lance l'analyse IA pour produire une description de travaux + fourchette de coût. C'est le chemin direct vers l'estimé."
                    ]
                },
                {
                    heading: "Mode Analyse — Notes pour l'estimé",
                    items: [
                        "Avant de lancer l'analyse, remplissez le champ « Notes pour l'estimé » pour cadrer le scope.",
                        "Utilisez les chips rapides : Cosmétique seulement / Démolition complète / Garder la plomberie / Dommages d'eau / Unité locative / Amiante suspecté.",
                        "Ces notes sont injectées directement dans l'analyse IA — plus c'est précis, plus la description des travaux sera juste.",
                        "La fourchette de coût absorbe l'incertitude de quantité. Ce qui compte, c'est la description séquencée des travaux."
                    ]
                },
                {
                    heading: "Photo source — les bonnes pratiques",
                    items: [
                        "Prenez la photo de face, bien éclairée, sans objets encombrants au premier plan.",
                        "Évitez les photos floues, trop sombres ou avec un grand angle extrême.",
                        "Une seule pièce par photo — deux pièces visibles confondent l'analyse.",
                        "Résolution minimale recommandée : 1024×1024 pixels."
                    ]
                },
                {
                    heading: "Visuels marchands 3D / 4K — plus économique",
                    items: [
                        "Bain Dépôt, Centura et Armoires Dépôt offrent souvent gratuitement des rendus 3D ou 4K de leurs produits et de pièces composées. Téléchargez ces images comme base de départ.",
                        "Réutiliser un visuel marchand déjà prêt puis l'optimiser dans Retouches est plus économique que de tout regénérer depuis zéro.",
                        "Ordre conseillé pour préserver la qualité des matériaux dans l'image : démolir / retirer d'abord les objets de la pièce, ajouter ensuite les appareils et éléments principaux, puis refaire les planchers, murs et plafonds.",
                        "Faire l'inverse (refaire d'abord les surfaces puis ajouter les appareils) tend à dégrader le rendu des matériaux déjà placés."
                    ]
                },
                {
                    heading: "Écrire une bonne directive (mode Modifier)",
                    items: [
                        "Soyez précis : « Dosseret en céramique subway blanche avec coulis gris » plutôt que « changer le dosseret ».",
                        "Mentionnez le matériau, la couleur, le style et la zone ciblée.",
                        "Évitez les instructions vagues comme « rends ça plus beau » ou « modernise tout ».",
                        "Si le résultat ne convient pas après 2-3 essais, reformulez — ne régénérez pas la même directive."
                    ]
                },
                {
                    heading: "Ce qu'il ne faut pas faire",
                    items: [
                        "N'attendez pas une précision architecturale d'un rendu IA — c'est un outil d'exploration.",
                        "Ne présentez pas un rendu comme un plan de construction.",
                        "En mode Analyse, ne sautez pas les notes de contexte — elles changent significativement la qualité de la description."
                    ]
                }
            ]
        },
        en: {
            title: "Help — Retouch & Analysis",
            intro: "This workspace serves two purposes: generating renovation visuals (Concepts / Modify) and analyzing a photo to prepare the estimate (A/B Analysis). The main goal is an accurate work description, not a perfect render.",
            sections: [
                {
                    heading: "The 3 modes",
                    items: [
                        "Concepts — AI generates 3 style directions from your finish selections. Ideal starting point.",
                        "Modify — Targeted retouch of a zone (backsplash, floor, wall) from an existing source photo.",
                        "A/B Analysis — Import a room photo, add context notes, and run AI analysis to produce a work description + cost range. This is the direct path to the estimate."
                    ]
                },
                {
                    heading: "Analysis mode — Estimation notes",
                    items: [
                        "Before launching analysis, fill in the 'Estimation notes' field to frame the scope.",
                        "Use the quick chips: Cosmetic only / Full gut / Keep plumbing / Water damage / Rental unit / Suspected asbestos.",
                        "These notes are injected directly into the AI analysis — the more precise, the better the work description.",
                        "The cost range absorbs quantity uncertainty. What matters is the sequenced work description."
                    ]
                },
                {
                    heading: "Source photo — best practices",
                    items: [
                        "Take the photo straight-on, well-lit, without cluttered foreground objects.",
                        "Avoid blurry, too dark, or extreme wide-angle photos.",
                        "One room per photo — two visible rooms confuse the analysis.",
                        "Minimum recommended resolution: 1024×1024 pixels."
                    ]
                },
                {
                    heading: "Merchant 3D / 4K visuals — more cost-effective",
                    items: [
                        "Bain Depot, Centura, and Armoires Depot often provide free 3D or 4K renders of their products and composed rooms. Download those images as a starting base.",
                        "Reusing a ready-made merchant visual and then refining it in Retouches is cheaper than regenerating everything from scratch.",
                        "Recommended order to preserve material quality in the image: demolish / remove room objects first, add the main fixtures and appliances next, then redo floors, walls, and ceilings.",
                        "Doing the reverse (redoing surfaces first, then adding fixtures) tends to degrade the rendering of materials already placed."
                    ]
                },
                {
                    heading: "Writing a good directive (Modify mode)",
                    items: [
                        "Be specific: 'White subway ceramic backsplash with gray grout' rather than 'change the backsplash'.",
                        "Mention material, color, style, and target area.",
                        "Avoid vague instructions like 'make it nicer' or 'modernize everything'.",
                        "If the result doesn't work after 2-3 tries, rephrase — don't regenerate the same directive."
                    ]
                },
                {
                    heading: "What not to do",
                    items: [
                        "Don't expect architectural precision from AI renders — it's an exploration tool.",
                        "Don't present a render as a construction plan.",
                        "In Analysis mode, don't skip the context notes — they significantly change the quality of the work description."
                    ]
                }
            ]
        }
    },

    "prepare-estimate": {
        fr: {
            title: "Aide — Budget & Matériaux",
            intro: "L'espace budget vous permet de bâtir votre planche de matériaux et de préparer l'estimé. L'estimé produit une description précise des travaux avec une fourchette de coût — pas un devis garanti.",
            sections: [
                {
                    heading: "Budget vs Soumission — quel parcours choisir ?",
                    items: [
                        "Parcours client / propriétaire — Commencez par Budget : analyse photo avant/après, planche de matériaux, fourchette d'estimé. Le résultat alimente automatiquement la Soumission.",
                        "Parcours entrepreneur expert — Sautez Budget et allez directement à Soumission pour saisir vos propres lignes (main-d'œuvre, matériaux, suppléments) avec vos prix.",
                        "La planche de matériaux se construit ET se verrouille uniquement ici. Soumission peut la consulter et l'enchâsser dans le devis, mais pas l'éditer.",
                        "En résumé : Budget = analyse + planche + estimé indicatif. Soumission = devis final éditable, signé, livré au client."
                    ]
                },
                {
                    heading: "Ce que l'estimé fait vraiment",
                    items: [
                        "L'IA analyse la photo + vos notes de contexte + vos choix de matériaux pour décrire les travaux.",
                        "La fourchette de coût (économique / équilibré / premium) absorbe l'incertitude — c'est normal et voulu.",
                        "Ce qui compte : la description séquencée des travaux (dépose, préparation, pose, finition) est précise.",
                        "L'estimé n'est PAS un devis d'entrepreneur — c'est un outil de discussion et de préparation."
                    ]
                },
                {
                    heading: "Planche de matériaux",
                    items: [
                        "Collez l'URL d'un produit chez un marchand québécois (RONA, Réno-Dépôt, Home Depot, etc.).",
                        "L'IA analyse la page et extrait : nom, prix, dimensions, matériau, couleur.",
                        "Les matériaux sélectionnés enrichissent la description des travaux (specs exactes dans l'estimé).",
                        "Vous pouvez ajouter plusieurs produits pour comparer (ex : 3 céramiques différentes)."
                    ]
                },
                {
                    heading: "Routes budgétaires",
                    items: [
                        "Économique — Matériaux d'entrée de gamme, finitions standard.",
                        "Équilibré — Rapport qualité-prix optimal, choix recommandés.",
                        "Premium — Matériaux haut de gamme, finitions sur mesure.",
                        "Chaque route montre l'impact sur le budget total avec les écarts détaillés."
                    ]
                },
                {
                    heading: "Travaux cachés et permis",
                    items: [
                        "Les travaux cachés (plomberie, électricité, structure) sont signalés comme risques à valider sur site.",
                        "Les permis requis (selon la municipalité) sont indiqués avec les frais estimés.",
                        "Ces postes sont affichés comme zones d'incertitude — ne les ignorez pas."
                    ]
                },
                {
                    heading: "Ce qu'il ne faut pas faire",
                    items: [
                        "Ne considérez pas la fourchette comme un prix final — validez toujours avec un entrepreneur RBQ.",
                        "N'ignorez pas les avertissements de travaux cachés — ils peuvent doubler un poste.",
                        "Ne sautez pas les notes de contexte dans l'analyse — elles améliorent directement la description."
                    ]
                }
            ]
        },
        en: {
            title: "Help — Budget & Materials",
            intro: "The budget workspace lets you build your material board and prepare the estimate. The estimate produces an accurate work description with a cost range — not a guaranteed quote.",
            sections: [
                {
                    heading: "Budget vs Soumission — which path to pick?",
                    items: [
                        "Owner / client path — Start with Budget: before/after photo analysis, material board, estimate range. The result automatically feeds the Soumission.",
                        "Expert contractor path — Skip Budget and go straight to Soumission to enter your own line items (labour, materials, supplements) with your prices.",
                        "The material board is built AND locked only here. Soumission can read it and embed it in the quote, but not edit it.",
                        "In short: Budget = analysis + material board + indicative range. Soumission = final editable, signed, client-facing quote."
                    ]
                },
                {
                    heading: "What the estimate actually does",
                    items: [
                        "AI analyzes the photo + your context notes + your material choices to describe the work.",
                        "The cost range (economical / balanced / premium) absorbs uncertainty — that's intentional.",
                        "What matters: the sequenced work description (demolition, prep, installation, finishing) is accurate.",
                        "The estimate is NOT a contractor quote — it's a discussion and preparation tool."
                    ]
                },
                {
                    heading: "Material board",
                    items: [
                        "Paste a product URL from a Quebec merchant (RONA, Réno-Dépôt, Home Depot, etc.).",
                        "AI analyzes the page and extracts: name, price, dimensions, material, color.",
                        "Selected materials enrich the work description (exact specs in the estimate).",
                        "You can add multiple products to compare (e.g. 3 different ceramics)."
                    ]
                },
                {
                    heading: "Budget routes",
                    items: [
                        "Economical — Entry-level materials, standard finishes.",
                        "Balanced — Optimal value-for-money, recommended choices.",
                        "Premium — High-end materials, custom finishes.",
                        "Each route shows the impact on total budget with detailed breakdowns."
                    ]
                },
                {
                    heading: "Hidden work and permits",
                    items: [
                        "Hidden work (plumbing, electrical, structural) is flagged as risks to validate on site.",
                        "Required permits (by municipality) are listed with estimated fees.",
                        "These items are shown as uncertainty zones — don't ignore them."
                    ]
                },
                {
                    heading: "What not to do",
                    items: [
                        "Don't treat the range as a final price — always validate with an RBQ-licensed contractor.",
                        "Don't ignore hidden work warnings — they can double a line item.",
                        "Don't skip context notes in the analysis — they directly improve the work description."
                    ]
                }
            ]
        }
    },

    studio: {
        fr: {
            title: "Aide — Dossier & Livrable",
            intro: "L'espace dossier rassemble tous les éléments de votre projet en un document cohérent prêt pour un entrepreneur ou un client. C'est la dernière étape avant l'action.",
            sections: [
                {
                    heading: "Étapes recommandées",
                    items: [
                        "1. Vérifiez que l'estimé est complet et à jour.",
                        "2. Passez en revue la planche de matériaux et les références marchands.",
                        "3. Validez le résumé de confiance (zones vertes, oranges, rouges).",
                        "4. Vérifiez les notes de validation site et les travaux cachés.",
                        "5. Exportez le dossier PDF pour partager avec un entrepreneur ou un client."
                    ]
                },
                {
                    heading: "Contenu du dossier",
                    items: [
                        "Résumé du projet — Pièce, type de rénovation, budget global.",
                        "Visuels avant/après — Les meilleures générations sélectionnées.",
                        "Planche matériaux — Produits référencés avec prix et sources marchands.",
                        "Estimé détaillé — Tous les postes avec hypothèses et confiance.",
                        "Notes de chantier — Travaux cachés, permis requis, séquence recommandée.",
                        "Subventions applicables — Programmes québécois pertinents au projet."
                    ]
                },
                {
                    heading: "Confiance et validation",
                    items: [
                        "Le dossier affiche un résumé de confiance par catégorie.",
                        "Vert — Donnée confirmée ou mesurée directement.",
                        "Orange — Donnée estimée avec hypothèses raisonnables.",
                        "Rouge — Donnée incertaine, validation sur site requise.",
                        "Les entrepreneurs apprécient la transparence : n'essayez pas de cacher les incertitudes."
                    ]
                },
                {
                    heading: "Export PDF",
                    items: [
                        "Le PDF est formaté pour être présenté à un entrepreneur ou un client.",
                        "Il inclut tous les visuels, l'estimé, les matériaux et les notes.",
                        "Vous pouvez régénérer le PDF après chaque modification du projet.",
                        "Le format est conçu pour imprimer ou envoyer par courriel."
                    ]
                },
                {
                    heading: "Ce qu'il ne faut pas faire",
                    items: [
                        "Ne présentez pas le dossier comme un devis formel — c'est un outil de discussion.",
                        "N'exportez pas avant d'avoir vérifié la confiance et les notes de chantier.",
                        "N'oubliez pas de mentionner les incertitudes à l'entrepreneur — elles sont là pour protéger tout le monde."
                    ]
                }
            ]
        },
        en: {
            title: "Help — Dossier & Deliverables",
            intro: "The dossier workspace assembles all your project elements into a coherent document ready for a contractor or client. It's the final step before action.",
            sections: [
                {
                    heading: "Recommended steps",
                    items: [
                        "1. Verify the estimate is complete and up to date.",
                        "2. Review the material board and merchant references.",
                        "3. Validate the confidence summary (green, orange, red zones).",
                        "4. Check site validation notes and hidden work items.",
                        "5. Export the PDF dossier to share with a contractor or client."
                    ]
                },
                {
                    heading: "Dossier contents",
                    items: [
                        "Project summary — Room, renovation type, overall budget.",
                        "Before/after visuals — Best selected generations.",
                        "Material board — Referenced products with prices and merchant sources.",
                        "Detailed estimate — All line items with assumptions and confidence.",
                        "Site notes — Hidden work, required permits, recommended sequence.",
                        "Applicable rebates — Relevant Quebec programs for the project."
                    ]
                },
                {
                    heading: "Confidence and validation",
                    items: [
                        "The dossier shows a confidence summary by category.",
                        "Green — Confirmed or directly measured data.",
                        "Orange — Estimated data with reasonable assumptions.",
                        "Red — Uncertain data, on-site validation required.",
                        "Contractors appreciate transparency: don't try to hide uncertainties."
                    ]
                },
                {
                    heading: "PDF export",
                    items: [
                        "The PDF is formatted for presenting to a contractor or client.",
                        "It includes all visuals, estimate, materials, and notes.",
                        "You can regenerate the PDF after each project modification.",
                        "The format is designed for printing or emailing."
                    ]
                },
                {
                    heading: "What not to do",
                    items: [
                        "Don't present the dossier as a formal quote — it's a discussion tool.",
                        "Don't export before checking confidence and site notes.",
                        "Don't forget to mention uncertainties to the contractor — they're there to protect everyone."
                    ]
                }
            ]
        }
    },

    soumission: {
        fr: {
            title: "Aide — Soumissions",
            intro: "L'espace soumissions transforme votre estimé en un document professionnel signable par le client. Numéro automatique, taxes TPS/TVQ, options de prix, escompte entrepreneur, fourchettes de prix, diagramme de budget, photos avant/après et matériaux sélectionnés.",
            sections: [
                {
                    heading: "Deux façons d'arriver à une soumission",
                    items: [
                        "Depuis Budget (parcours client) — Cliquez « Importer estimé » : tous les postes, descriptions et prix produits par l'analyse photo + planche de matériaux sont copiés ici.",
                        "Directement (parcours entrepreneur expert) — Sautez Budget. Créez une soumission vide, ajoutez vos propres lignes (main-d'œuvre, matériaux, suppléments) avec vos prix RBQ.",
                        "Vous pouvez mélanger : importer un estimé puis ajouter / remplacer des lignes manuellement.",
                        "La planche de matériaux verrouillée dans Budget reste accessible et peut être incluse dans le PDF (page « Matériaux sélectionnés »)."
                    ]
                },
                {
                    heading: "Bonnes habitudes",
                    items: [
                        "Démarrez toujours depuis l'estimé : le bouton « Importer estimé » remplit la soumission avec les bons postes, prix et descriptions.",
                        "Vérifiez le numéro de soumission affiché en haut — il s'incrémente automatiquement, ne le modifiez pas sauf si nécessaire.",
                        "Activez TPS/TVQ si vous facturez les taxes. Le calcul se fait automatiquement (sur le sous-total après escompte).",
                        "Personnalisez le thème (couleurs, logo) une fois — il est conservé pour toutes les soumissions futures.",
                        "Le brouillon est sauvegardé en continu : dans le navigateur (instantané) ET sur le cloud Supabase (versions historiques)."
                    ]
                },
                {
                    heading: "Barre d'outils de la soumission",
                    items: [
                        "👁 / 🙈 « Cacher les prix » — Bascule un mode où tous les montants disparaissent du PDF (utile pour envoyer la soumission au locataire d'un proprio sans révéler les prix).",
                        "« Détaillé / Totaux seuls » — Affiche chaque poste ligne par ligne, ou seulement les sous-totaux par section.",
                        "« × Un seul prix » — Apparaît s'il y a des options ; collapse toutes les options pour ne garder que le prix sélectionné par ligne.",
                        "🎨 Thème — Couleur principale, accent et couleur du texte du document.",
                        "⟲ « Récupérer brouillon » (vert) — Liste tous les brouillons sauvegardés localement (multi-projets, multi-pièces). Clic = restauration immédiate avec rechargement.",
                        "Nettoyer doublons — Fusionne les matériaux dupliqués (mêmes catégorie/description), garde la version avec prix et récupère les images des doublons."
                    ]
                },
                {
                    heading: "Postes, options de prix et escompte",
                    items: [
                        "Chaque ligne accepte une description, une quantité, une unité (forfait, pi², heures…) et un prix unitaire.",
                        "Cliquez « + option » pour offrir des alternatives : ex. Option 1 (premium) / Option 2 / Option 3 (économique). La fourchette globale s'affiche automatiquement.",
                        "Boîte verte « __ % rabais » à côté du prix : escompte entrepreneur sur cette ligne. Le prix brut s'affiche barré, le prix net en vert + pastille -X%. Pratique quand des marchands offrent un rabais entrepreneur.",
                        "Le footer affiche : sous-total avant escompte (barré), escompte total (vert), sous-total après escompte, taxes, TOTAL.",
                        "Glissez-déposez les lignes pour les réordonner ou pour changer leur catégorie."
                    ]
                },
                {
                    heading: "Fourchette de prix et scénarios",
                    items: [
                        "Si au moins une ligne a plusieurs options, deux lignes apparaissent sous le total : « Fourchette avant taxes de X $ à Y $ » et « Fourchette avec taxes ».",
                        "La section « Options de prix et impact sur le total » montre une carte par ligne avec options : chaque option indique le total final si elle est choisie (les autres lignes gardent leur prix actuel).",
                        "Sur le PDF, chaque option a une case à cocher vide ☐ : c'est le client qui choisit son niveau."
                    ]
                },
                {
                    heading: "Diagramme de répartition du budget",
                    items: [
                        "Un anneau (donut) s'affiche après le tableau : il montre quel pourcentage du budget va en main-d'œuvre, en matériaux et en suppléments.",
                        "Le sous-total après escompte est au centre, la légende donne le %, le montant et la couleur de chaque catégorie.",
                        "Les couleurs suivent le thème de la soumission. Masqué automatiquement en mode 🙈 prix cachés."
                    ]
                },
                {
                    heading: "Sections incluses",
                    items: [
                        "Descriptif des travaux — Texte riche (gras, listes, sauts de ligne) au-dessus du tableau.",
                        "Photos avant/après et plans — 7 emplacements (Avant, Avant 2, Après, Après 2, Plan 1-2-3). Récupérées automatiquement depuis l'IA, ou cliquez pour téléverser.",
                        "Matériaux sélectionnés — Mosaïque par catégorie (sol, murs, douche, lavabo…) avec image, titre, marchand, prix et lien direct.",
                        "Échéancier, notes, clauses (vices cachés, variation de prix), signatures contracteur/client."
                    ]
                },
                {
                    heading: "Imprimer / Envoyer",
                    items: [
                        "Cliquez « Imprimer / PDF » pour générer le document final.",
                        "Le PDF respecte la mise en page écran ; les images matériaux sont en proportions correctes (38 mm de haut max, contenu non étiré).",
                        "Toutes les options de prix sont imprimées avec une case ☐ vide — le client choisit son niveau au moment de signer.",
                        "Le client peut signer le PDF directement (Adobe Reader, Aperçu Mac) ou imprimer pour signature manuscrite."
                    ]
                },
                {
                    heading: "Ce qu'il ne faut pas faire",
                    items: [
                        "Ne soumettez jamais une soumission sans relire chaque poste — un copier-coller depuis l'estimé peut contenir des hypothèses encore floues.",
                        "Ne supprimez pas un numéro de soumission déjà envoyé : créez plutôt une nouvelle version pour la traçabilité.",
                        "Évitez d'ajuster les prix après envoi sans le mentionner explicitement au client (envoyez une nouvelle soumission révisée).",
                        "Ne révélez pas l'escompte entrepreneur si le marchand exige sa confidentialité — utilisez plutôt un rabais affiché en finalité (ex. -5% global)."
                    ]
                }
            ]
        },
        en: {
            title: "Help — Quotes",
            intro: "The quotes workspace turns your estimate into a professional client-signable document. Auto numbering, GST/QST taxes, price options, contractor discount, price ranges, budget chart, before/after photos and selected materials.",
            sections: [
                {
                    heading: "Two ways to land in Soumission",
                    items: [
                        "From Budget (client path) — Click 'Import estimate': every line, description and price produced by photo analysis + material board is copied here.",
                        "Direct (expert contractor path) — Skip Budget. Create an empty quote, add your own lines (labour, materials, supplements) at your RBQ prices.",
                        "You can mix: import an estimate then add or override lines manually.",
                        "The material board locked in Budget remains visible and can be embedded in the PDF ('Selected materials' page)."
                    ]
                },
                {
                    heading: "Best habits",
                    items: [
                        "Always start from the estimate: the 'Import estimate' button fills the quote with the right line items, prices, and descriptions.",
                        "Check the quote number at the top — it auto-increments, don't change it unless necessary.",
                        "Toggle GST/QST if you invoice taxes. Calculation is automatic (on the after-discount subtotal).",
                        "Customize the theme (colors, logo) once — it's kept for all future quotes.",
                        "Draft is saved continuously: in the browser (instant) AND in the Supabase cloud (versioned history)."
                    ]
                },
                {
                    heading: "Quote toolbar",
                    items: [
                        "👁 / 🙈 'Hide prices' — Toggles a mode where all amounts disappear from the PDF (handy for sending the quote to a tenant of an owner without revealing prices).",
                        "'Detailed / Totals only' — Show every item line, or only section subtotals.",
                        "'× Single price' — Appears if any line has options; collapses all options to keep only the selected price per line.",
                        "🎨 Theme — Primary color, accent and document text color.",
                        "⟲ 'Recover draft' (green) — Lists every locally saved draft (multi-project, multi-room). Click = immediate restore with reload.",
                        "Clean duplicates — Merges duplicated materials (same category/description), keeps the priced one and salvages images from duplicates."
                    ]
                },
                {
                    heading: "Line items, price options and discount",
                    items: [
                        "Each line accepts description, quantity, unit (lump sum, sq.ft., hours…) and unit price.",
                        "Click '+ option' to offer alternatives: e.g. Option 1 (premium) / 2 / 3 (economical). The global range shows automatically.",
                        "Green '__ % off' box next to the price: contractor discount on that line. Gross price shows struck-through, net price in green + tag -X%. Useful when a merchant gives a contractor rebate.",
                        "The footer shows: subtotal before discount (struck-through), total discount (green), subtotal after discount, taxes, TOTAL.",
                        "Drag-and-drop lines to reorder or change their category."
                    ]
                },
                {
                    heading: "Price range and scenarios",
                    items: [
                        "If at least one line has multiple options, two rows appear under TOTAL: 'Range without taxes from $X to $Y' and 'Range with taxes'.",
                        "The 'Price options & impact on total' section shows one card per option-line: each option indicates the final total if picked (other lines keep their current price).",
                        "On the PDF, each option has an empty ☐ checkbox: the client picks their tier."
                    ]
                },
                {
                    heading: "Budget breakdown chart",
                    items: [
                        "A donut chart shows after the table: it visualises what % of the budget goes to labour, materials and supplements.",
                        "The after-discount subtotal sits at the centre; the legend gives %, amount and colour for each category.",
                        "Colours follow the quote theme. Hidden automatically in 🙈 prices-hidden mode."
                    ]
                },
                {
                    heading: "Included sections",
                    items: [
                        "Work description — Rich text (bold, lists, line breaks) above the table.",
                        "Before/after and plans — 7 photo slots (Before, Before 2, After, After 2, Plan 1-2-3). Auto-pulled from AI generations, or click to upload.",
                        "Selected materials — Mosaic by category (floor, walls, shower, vanity…) with image, title, merchant, price and direct link.",
                        "Schedule, notes, clauses (hidden conditions, price variation), contractor/client signatures."
                    ]
                },
                {
                    heading: "Print / Send",
                    items: [
                        "Click 'Print / PDF' to generate the final document.",
                        "The PDF respects screen layout; material images keep correct proportions (max 38 mm tall, never stretched).",
                        "All price options print with an empty ☐ box — the client picks their tier at signing time.",
                        "Client can sign the PDF directly (Adobe Reader, macOS Preview) or print for handwritten signature."
                    ]
                },
                {
                    heading: "What not to do",
                    items: [
                        "Never submit a quote without re-reading every line — a paste from the estimate may carry assumptions still vague.",
                        "Don't delete a quote number already sent: create a new revision for traceability.",
                        "Avoid adjusting prices after sending without explicitly notifying the client (send a revised quote).",
                        "Don't reveal contractor discount if the merchant requires confidentiality — use a final-stage rebate instead (e.g. global -5%)."
                    ]
                }
            ]
        }
    },

    factures: {
        fr: {
            title: "Aide — Factures",
            intro: "L'espace factures gère l'encaissement après acceptation d'une soumission : conversion en un clic, suivi des paiements, statuts (brouillon, envoyée, payée), historique complet par client.",
            sections: [
                {
                    heading: "Bonnes habitudes",
                    items: [
                        "Convertissez la soumission acceptée en facture avec « Convertir soumission » — vous gardez la cohérence des postes et du numéro.",
                        "Numérotez vos factures de manière séquentielle (le système gère ça automatiquement).",
                        "Inscrivez chaque paiement reçu dans la section Paiements — le solde se met à jour en temps réel.",
                        "Imprimez/PDF chaque facture envoyée et conservez une copie locale."
                    ]
                },
                {
                    heading: "Statuts de facture",
                    items: [
                        "Brouillon — Vous travaillez encore dessus, le client ne l'a pas reçue.",
                        "Envoyée — Le PDF a été transmis, en attente de paiement.",
                        "Partiellement payée — Acompte reçu, solde restant affiché en rouge.",
                        "Payée — Solde à 0 $, statut vert. Marquée comme complète dans le tableau de bord."
                    ]
                },
                {
                    heading: "Paiements",
                    items: [
                        "Ajoutez chaque versement avec date, montant et méthode (virement, chèque, comptant).",
                        "Le solde restant est calculé automatiquement et affiché à droite de la barre d'outils.",
                        "Plusieurs paiements partiels sont supportés (acompte 30 %, mi-chantier 40 %, fin 30 %)."
                    ]
                },
                {
                    heading: "Liste des factures",
                    items: [
                        "Cliquez « Mes factures » pour voir toutes les factures, leur statut et leur solde.",
                        "Triez par client, date, ou statut.",
                        "Recherchez par numéro ou nom de client."
                    ]
                },
                {
                    heading: "Ce qu'il ne faut pas faire",
                    items: [
                        "Ne supprimez jamais une facture envoyée — créez plutôt une note de crédit ou une révision.",
                        "N'oubliez pas de saisir les paiements reçus : sinon le tableau de bord affichera de faux soldes en attente.",
                        "Évitez de réutiliser un numéro de facture annulé pour une nouvelle facture."
                    ]
                }
            ]
        },
        en: {
            title: "Help — Invoices",
            intro: "The invoices workspace handles collection after a quote is accepted: one-click conversion, payment tracking, statuses (draft, sent, paid), full per-client history.",
            sections: [
                {
                    heading: "Best habits",
                    items: [
                        "Convert the accepted quote into an invoice with 'Convert quote' — keeps line items and numbering consistent.",
                        "Number your invoices sequentially (the system handles this automatically).",
                        "Record every payment received in the Payments section — the balance updates in real time.",
                        "Print/PDF every invoice sent and keep a local copy."
                    ]
                },
                {
                    heading: "Invoice statuses",
                    items: [
                        "Draft — Still being worked on, client has not received it.",
                        "Sent — PDF transmitted, awaiting payment.",
                        "Partially paid — Deposit received, remaining balance shown in red.",
                        "Paid — $0 balance, green status. Marked complete in the dashboard."
                    ]
                },
                {
                    heading: "Payments",
                    items: [
                        "Add each payment with date, amount and method (transfer, cheque, cash).",
                        "Remaining balance is auto-calculated and displayed on the right side of the toolbar.",
                        "Multiple partial payments supported (30 % deposit, 40 % midway, 30 % final)."
                    ]
                },
                {
                    heading: "Invoice list",
                    items: [
                        "Click 'My invoices' to see all invoices, their status, and balance.",
                        "Sort by client, date, or status.",
                        "Search by invoice number or client name."
                    ]
                },
                {
                    heading: "What not to do",
                    items: [
                        "Never delete a sent invoice — issue a credit note or revision instead.",
                        "Don't forget to log received payments: otherwise the dashboard shows false outstanding balances.",
                        "Avoid reusing a cancelled invoice number for a new invoice."
                    ]
                }
            ]
        }
    },

    projets: {
        fr: {
            title: "Aide — Pipeline projets",
            intro: "Le pipeline regroupe tous vos projets actifs et leur état d'avancement (prospect → soumission → en cours → terminé). Vue Kanban ou liste, statistiques par étape.",
            sections: [
                {
                    heading: "Bonnes habitudes",
                    items: [
                        "Créez un projet dès le premier contact client — même avant la photo ou le plan.",
                        "Mettez à jour le statut au fur et à mesure : prospect, soumission envoyée, signée, en cours, terminée.",
                        "Glissez-déposez les cartes en mode Kanban pour faire avancer rapidement plusieurs projets.",
                        "Le pipeline alimente directement le tableau de bord (KPI, revenus prévus)."
                    ]
                },
                {
                    heading: "Vue Kanban vs Liste",
                    items: [
                        "Kanban — Colonnes par statut, idéal pour voir où chaque projet en est d'un coup d'œil.",
                        "Liste — Tri par date, client, montant. Pratique pour rechercher un projet précis ou exporter.",
                        "La barre de stats en haut montre le nombre de projets et la valeur totale par étape."
                    ]
                },
                {
                    heading: "Lien avec soumission/facture",
                    items: [
                        "Chaque projet est relié à sa soumission et à sa facture (s'il y a lieu).",
                        "Cliquer sur un projet ouvre tous les artefacts associés (estimé, planche, photos, soumission, facture).",
                        "Vous gardez ainsi un dossier client complet et historique."
                    ]
                },
                {
                    heading: "Statuts du pipeline",
                    items: [
                        "Prospect — Premier contact, pas encore de soumission.",
                        "Soumission — Document envoyé, en attente de signature.",
                        "Signée — Contrat accepté, prêt à démarrer.",
                        "En cours — Travaux en exécution, factures partielles possibles.",
                        "Terminée — Travaux complétés, paiement final encaissé.",
                        "Annulée — Projet abandonné par le client (utile pour stats de conversion)."
                    ]
                },
                {
                    heading: "Ce qu'il ne faut pas faire",
                    items: [
                        "Ne laissez pas de projets en statut « Prospect » trop longtemps — relancez ou archivez.",
                        "N'oubliez pas de marquer « Terminée » : sinon le tableau de bord pense que le projet est encore actif.",
                        "Évitez de supprimer un projet — préférez l'annulation pour garder l'historique de vos prospects perdus."
                    ]
                }
            ]
        },
        en: {
            title: "Help — Project pipeline",
            intro: "The pipeline groups all your active projects and their progress (lead → quote → in progress → done). Kanban or list view, stats per stage.",
            sections: [
                {
                    heading: "Best habits",
                    items: [
                        "Create a project at the first client contact — even before the photo or plan.",
                        "Update the status as you go: lead, quote sent, signed, in progress, completed.",
                        "Drag-and-drop cards in Kanban mode to quickly advance several projects.",
                        "The pipeline feeds the dashboard directly (KPIs, projected revenue)."
                    ]
                },
                {
                    heading: "Kanban vs List view",
                    items: [
                        "Kanban — Columns by status, ideal to see where each project stands at a glance.",
                        "List — Sort by date, client, amount. Useful to find a specific project or export.",
                        "The top stats bar shows the count of projects and total value per stage."
                    ]
                },
                {
                    heading: "Link to quote/invoice",
                    items: [
                        "Each project is tied to its quote and invoice (when applicable).",
                        "Clicking a project opens all related artifacts (estimate, board, photos, quote, invoice).",
                        "You keep a complete and historical client folder."
                    ]
                },
                {
                    heading: "Pipeline statuses",
                    items: [
                        "Lead — First contact, no quote yet.",
                        "Quote — Document sent, awaiting signature.",
                        "Signed — Contract accepted, ready to start.",
                        "In progress — Work being executed, partial invoices possible.",
                        "Completed — Work finished, final payment collected.",
                        "Cancelled — Project abandoned by the client (useful for conversion stats)."
                    ]
                },
                {
                    heading: "What not to do",
                    items: [
                        "Don't leave projects in 'Lead' status too long — follow up or archive.",
                        "Don't forget to mark 'Completed': otherwise the dashboard thinks the project is still active.",
                        "Avoid deleting a project — prefer cancellation to keep history of lost leads."
                    ]
                }
            ]
        }
    },

    dashboard: {
        fr: {
            title: "Aide — Tableau de bord",
            intro: "Le tableau de bord agrège vos données financières : facturation totale, encaissements, soldes en attente, revenus mensuels et trimestriels. Tout est calculé automatiquement à partir de vos factures.",
            sections: [
                {
                    heading: "Bonnes habitudes",
                    items: [
                        "Consultez le tableau de bord chaque semaine pour repérer les factures impayées.",
                        "Vérifiez les KPI mensuels pour suivre votre rythme de facturation.",
                        "Exportez en CSV en fin de mois ou de trimestre pour votre comptable.",
                        "Le tableau de bord ne reflète que les données entrées : tenez à jour les paiements pour avoir des chiffres fiables."
                    ]
                },
                {
                    heading: "KPI principaux",
                    items: [
                        "Facturé total — Somme de toutes vos factures émises.",
                        "Facturé année courante — Volume facturé sur l'année calendrier.",
                        "Encaissé — Total des paiements reçus.",
                        "En attente — Solde non encore payé (à relancer)."
                    ]
                },
                {
                    heading: "Graphique de revenus",
                    items: [
                        "Mode mensuel — 12 derniers mois, idéal pour voir la saisonnalité.",
                        "Mode trimestriel — 4 trimestres de l'année courante, pour planification.",
                        "Les barres montrent le facturé et l'encaissé séparément."
                    ]
                },
                {
                    heading: "Export CSV",
                    items: [
                        "Le bouton « Exporter CSV » télécharge toutes les factures en un fichier ouvrable dans Excel/Numbers.",
                        "Format : numéro, client, date, montant HT, TPS, TVQ, total, payé, solde, statut.",
                        "Pratique pour la déclaration de revenus ou un envoi à votre comptable."
                    ]
                },
                {
                    heading: "Ce qu'il ne faut pas faire",
                    items: [
                        "Ne vous fiez pas aveuglément aux chiffres : si vous oubliez de saisir un paiement, le solde « En attente » sera faux.",
                        "Évitez de juger votre rentabilité uniquement sur le facturé — soustrayez vos coûts (matériaux, sous-traitance, taxes).",
                        "N'utilisez pas l'export CSV comme déclaration officielle sans relecture comptable."
                    ]
                }
            ]
        },
        en: {
            title: "Help — Dashboard",
            intro: "The dashboard aggregates your financials: total billed, collected, outstanding balances, monthly and quarterly revenue. All auto-calculated from your invoices.",
            sections: [
                {
                    heading: "Best habits",
                    items: [
                        "Check the dashboard weekly to spot unpaid invoices.",
                        "Review monthly KPIs to track your billing rhythm.",
                        "Export to CSV at month-end or quarter-end for your accountant.",
                        "The dashboard only reflects entered data: keep payments up to date for reliable numbers."
                    ]
                },
                {
                    heading: "Main KPIs",
                    items: [
                        "Total billed — Sum of all your issued invoices.",
                        "Billed this year — Volume invoiced for the calendar year.",
                        "Collected — Total payments received.",
                        "Outstanding — Balance not yet paid (to follow up)."
                    ]
                },
                {
                    heading: "Revenue chart",
                    items: [
                        "Monthly mode — Last 12 months, great to see seasonality.",
                        "Quarterly mode — 4 quarters of current year, for planning.",
                        "Bars show billed and collected separately."
                    ]
                },
                {
                    heading: "CSV export",
                    items: [
                        "The 'Export CSV' button downloads all invoices as a file openable in Excel/Numbers.",
                        "Format: number, client, date, subtotal, GST, QST, total, paid, balance, status.",
                        "Useful for tax filing or sending to your accountant."
                    ]
                },
                {
                    heading: "What not to do",
                    items: [
                        "Don't trust the numbers blindly: if you forget to log a payment, the 'Outstanding' figure will be wrong.",
                        "Don't judge profitability solely on billed revenue — subtract your costs (materials, subcontracting, taxes).",
                        "Don't use the CSV export as an official tax filing without accountant review."
                    ]
                }
            ]
        }
    }
};

/* ─────────────────────────────────────────────
   WorkspaceAide component
   ───────────────────────────────────────────── */

export default function WorkspaceAide({ workspaceId, language, isOpen, onClose }) {
    const content = AIDE_CONTENT[workspaceId]?.[language === "en" ? "en" : "fr"];

    useEffect(() => {
        if (!isOpen) return;
        const handleKey = (e) => { if (e.key === "Escape") onClose(); };
        window.addEventListener("keydown", handleKey);
        return () => window.removeEventListener("keydown", handleKey);
    }, [isOpen, onClose]);

    if (!isOpen || !content) return null;

    return (
        <div className="workspace-aide-overlay" onClick={onClose}>
            <aside
                className="workspace-aide-panel"
                onClick={(e) => e.stopPropagation()}
                role="dialog"
                aria-label={content.title}
            >
                <header className="workspace-aide-header">
                    <div className="workspace-aide-header-copy">
                        <span className="workspace-aide-icon">?</span>
                        <h2>{content.title}</h2>
                    </div>
                    <button
                        className="workspace-aide-close"
                        onClick={onClose}
                        aria-label={language === "en" ? "Close help" : "Fermer l'aide"}
                    >
                        ✕
                    </button>
                </header>

                <div className="workspace-aide-body">
                    <p className="workspace-aide-intro">{content.intro}</p>

                    {content.sections.map((section, si) => (
                        <details key={si} className="workspace-aide-section" open={si === 0}>
                            <summary className="workspace-aide-section-heading">
                                <span className="workspace-aide-section-number">{si + 1}</span>
                                {section.heading}
                            </summary>
                            <ul className="workspace-aide-section-items">
                                {section.items.map((item, ii) => (
                                    <li key={ii}>{item}</li>
                                ))}
                            </ul>
                        </details>
                    ))}
                </div>

                <footer className="workspace-aide-footer">
                    <p>
                        {language === "en"
                            ? "Need more help? Use the ✦ Assistant button in the sidebar for personalized guidance."
                            : "Besoin de plus d'aide ? Utilisez le bouton ✦ Assistant dans la barre latérale pour un accompagnement personnalisé."}
                    </p>
                </footer>
            </aside>
        </div>
    );
}

/* ─────────────────────────────────────────────
   Aide trigger button (reusable)
   ───────────────────────────────────────────── */

export function AideButton({ language, onClick, className = "" }) {
    return (
        <button
            className={`workspace-aide-trigger ${className}`.trim()}
            onClick={onClick}
            title={language === "en" ? "Help for this page" : "Aide sur cette page"}
            aria-label={language === "en" ? "Help" : "Aide"}
        >
            <span className="workspace-aide-trigger-icon">?</span>
            <span className="workspace-aide-trigger-label">
                {language === "en" ? "Help" : "Aide"}
            </span>
        </button>
    );
}
