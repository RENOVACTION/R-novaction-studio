/*
 * bomInstallationGuide.js — Génération automatique du descriptif d'exécution
 * à partir du métré (BOM) du plan.
 *
 * Le client veut qu'au moment de produire la soumission, l'app convertisse
 * automatiquement la liste de matériaux en un descriptif des travaux avec
 * étapes et méthodes d'installation, conforme aux pratiques québécoises
 * (codes CCQ / RBQ, CSA, CNB applicable).
 *
 * Hypothèses :
 *  - On reçoit `materials` (sortie de computeBom().materials) regroupé par
 *    `category` + `name`.
 *  - On reçoit `rooms` (les pièces actives du plan, déjà filtrées par
 *    exclusion) pour pouvoir nommer le scope.
 *  - On reçoit le `plannerFloorLevel` (sous-sol / 1er / 2e / sous-toit)
 *    pour ajuster certaines précisions (ex : plafond inter-étage = pas
 *    d'isolation thermique mais acoustique).
 *
 * Sortie :
 *  - `buildInstallationGuide(...)` renvoie un tableau de phases :
 *      { id, title, steps: string[], norms: string[], vigilance: string[] }
 *  - `formatInstallationGuideAsHtml(guide)` rend l'objet en HTML compatible
 *    avec `RichTextArea` (h4 + ol + ul). Le HTML reste 100 % éditable par
 *    l'entrepreneur après génération.
 */

/* ───────────────────────────────────────────────────────────────────────
 * 1. Catalogue de méthodes — une fiche par phase de chantier.
 *
 *    Les phases sont volontairement ordonnées dans l'ordre d'exécution
 *    réel d'un chantier de rénovation intérieure :
 *      1. Protection + démolition
 *      2. Charpente / structure
 *      3. Rough-in plomberie
 *      4. Rough-in électricité + ventilation + chauffage
 *      5. Isolation + pare-vapeur
 *      6. Gypse + joints + plâtre
 *      7. Plancher (céramique, bois, vinyle, flottant, dalle)
 *      8. Peinture
 *      9. Cuisine / salle de bain (finitions)
 *     10. Plinthes & moulures + portes
 *     11. Finitions électriques (luminaires, prises, thermostats)
 *     12. Nettoyage final
 *
 *    Chaque entrée a :
 *      - `matchCategories` : catégories BOM qui activent la phase
 *      - `matchName?`       : regex optionnelle pour activer la phase
 *                             selon un nom d'item (ex : Salle de bain
 *                             active uniquement la sous-fiche douche
 *                             si « Membrane RedGard » présent)
 *      - `title(lang)`      : intitulé de la section
 *      - `steps(lang, ctx)` : étapes numérotées (déjà rédigées)
 *      - `norms(lang, ctx)` : normes/codes à mentionner
 *      - `vigilance(lang, ctx)` : points de vigilance, dépendances
 * ───────────────────────────────────────────────────────────────────── */

const FR = "fr";

function pickLang(lang) {
    return lang === "en" ? "en" : FR;
}

/* Phases en français — la base. La version EN est fournie pour les
 * libellés principaux ; les étapes restent en FR pour le moment, car
 * l'app cible le marché québécois. */
const PHASE_TEMPLATES = [
    /* ───────────── 1. Protection + démolition ───────────── */
    {
        id: "demolition",
        matchCategories: ["Démolition"],
        title: () => "Phase 1 — Protection du chantier et démolition",
        steps: () => [
            "Installer les bâches pare-poussière 6 mil sur toutes les ouvertures donnant sur les zones occupées (couloirs, escaliers), avec ruban à zipper pour conserver une circulation contrôlée.",
            "Protéger les planchers existants conservés avec papier kraft renforcé + carton + bâche, sur l'ensemble du parcours de sortie des débris.",
            "Couper l'alimentation électrique des circuits des pièces concernées au panneau, condamner les disjoncteurs et vérifier l'absence de tension à la prise témoin.",
            "Fermer les valves d'eau locales et purger les conduites avant toute dépose de plomberie.",
            "Déposer dans l'ordre : luminaires, portes, plinthes, revêtements de sol, gypse de finition (mur + plafond), isolation existante, puis structure secondaire non porteuse.",
            "Trier les débris à la sortie : bois, métal, gypse, plastiques, matières dangereuses (peinture au plomb potentielle dans les maisons d'avant 1978 — tester si doute).",
            "Évacuer dans le conteneur ou les big-bags selon planning ; tenir un registre simple des voyages à l'écocentre."
        ],
        norms: () => [
            "CNB 2020 — section 8 : sécurité incendie & sortie de secours pendant les travaux.",
            "CSA Z180.1 (qualité de l'air) si plus d'un occupant reste dans le bâtiment.",
            "RBQ — obligation de gérer les matières résiduelles de construction (tri obligatoire au Québec)."
        ],
        vigilance: () => [
            "Vérifier la présence d'amiante ou de vermiculite dans les isolants antérieurs à 1990 (analyse labo recommandée).",
            "Identifier les murs porteurs avant toute coupe — consulter le plan structural au besoin.",
            "Aspirateur HEPA recommandé dès qu'on coupe du gypse, plâtre ou bois ancien."
        ]
    },

    /* ───────────── 2. Charpente / structure ───────────── */
    {
        id: "framing",
        matchCategories: ["Charpente"],
        title: () => "Phase 2 — Charpente et structure",
        steps: () => [
            "Tracer au cordeau les lignes de cloisons sur la dalle / le sous-plancher, en vérifiant l'équerrage par triangulation 3-4-5.",
            "Poser la lisse basse (treated si en contact béton) fixée au Tapcon ou à la cloueuse poudre, puis la double sablière (top plates) raboutée à clous 3¼″.",
            "Couper et insérer les montants 2x4 SPF à 16″ centre-à-centre, d'aplomb (niveau 4 pi) et clouer en biais à la base et au sommet.",
            "Doubler les montants aux coins (intersection en L) et aux extrémités de cloison pour offrir un fond de clouage au gypse.",
            "Encadrer chaque ouverture : montants principaux pleins continus, montants d'appui sous le linteau, linteau 2x10, montants de tête au-dessus, allège 2x4 et montants d'allège pour les fenêtres.",
            "Installer les entremises horizontales (blocking) là où viendront des charges murales : barres d'appui SDB, comptoirs flottants, téléviseur muraux, armoires hautes.",
            "Sceller le pourtour de chaque cloison contre la dalle avec un cordon de calfeutrant acoustique Tremco pour réduire la transmission sonore."
        ],
        norms: () => [
            "CNB 2020 — partie 9, section 9.23 (charpente en bois).",
            "Espacement maximal des montants : 16″ o.c. pour murs de 8 pi sous une charge normale.",
            "Linteau minimum 2-2x10 pour ouverture < 8 pi dans un mur non porteur ; consulter ingénieur si porteur."
        ],
        vigilance: () => [
            "Sécher le bois SPF à l'intérieur 48 h avant pose si stocké à l'extérieur en hiver.",
            "Toute modification d'un mur porteur exige un avis d'ingénieur (signé/scellé pour permis municipal).",
            "Prévoir entremises de support derrière la robinetterie de bain/douche AVANT pose de cementboard."
        ]
    },

    /* ───────────── 3. Rough-in plomberie ───────────── */
    {
        id: "plumbing-roughin",
        matchCategories: ["Plomberie"],
        title: () => "Phase 3 — Plomberie (rough-in)",
        steps: () => [
            "Tracer les emplacements des appareils sanitaires sur la dalle/le plancher selon le plan : centres de toilette, drains de douche/bain, alimentations lavabo, raccord lave-linge le cas échéant.",
            "Ouvrir les tranchées (dalle) ou percements (solives) en respectant les règles de coupe NCB 9.23 : pas plus du tiers de la hauteur d'une solive, à plus de 2″ du bord.",
            "Installer le DWV (drain-waste-vent) en ABS Ø3″ pour toilette, Ø1½″ pour lavabo/baignoire, raccordés à la colonne principale avec pente min. 1 % (¼″ par pied).",
            "Tirer les alimentations cuivre L ½″ chaude/froide jusqu'aux sorties murales ; brasure ou raccord PEX à compression A selon préférence chantier.",
            "Pression-tester le réseau d'eau à 100 psi pendant 1 h et le DWV à l'eau ou à l'air (10 psi) avant fermeture des murs.",
            "Sceller les pénétrations de plancher/murs au coupe-feu (calfeutrant intumescent) là où requis."
        ],
        norms: () => [
            "CNB 2020 — partie 7 (plomberie) + Code de plomberie du Québec.",
            "Travaux à confier à un plombier détenteur de la licence CMMTQ.",
            "Permis municipal requis dans la majorité des municipalités."
        ],
        vigilance: () => [
            "Vérifier la disponibilité d'un évent dans les 5 pi du drain (sinon ajouter un AAV homologué).",
            "Bain en îlot : drain doit traverser la dalle — coordonner avec la phase démolition de la dalle si applicable.",
            "Prévoir une vanne d'arrêt accessible derrière chaque appareil pour faciliter l'entretien futur."
        ]
    },

    /* ───────────── 4. Rough-in électricité + ventilation + chauffage ───────────── */
    {
        id: "electrical-roughin",
        matchCategories: ["Électricité", "Ventilation", "Chauffage"],
        title: () => "Phase 4 — Électricité, ventilation et chauffage (rough-in)",
        steps: () => [
            "Positionner toutes les boîtes électriques (1G prises, 4×4 plinthes 240 V, octogonales plafonniers, encastrés) selon le plan d'éclairage et hauteurs CNB (12″ pour prises, 48″ pour interrupteurs).",
            "Tirer le câble NMD-90 14/2 (15 A circuits généraux), 14/3 (3 voies), 12/2 (20 A cuisine/SDB/plinthes 240 V), 18/5 (thermostats), agrafé tous les 4½ pi et à 12″ de chaque boîte.",
            "Identifier chaque circuit à la marrette par ruban et numéroter au panneau provisoirement ; raccordements finaux à la phase 11.",
            "Installer le ventilateur de SDB (min. 80 CFM continu) avec conduit isolé flex 4″ jusqu'au capot mural extérieur, jamais dans le grenier seul.",
            "Poser les plinthes chauffantes 240 V sur leur disjoncteur double pôle dédié 20 A ; câbler les thermostats Cl. 2 jusqu'à l'emplacement mural cible.",
            "Installer le détecteur de fumée/CO câblé en série dans chaque chambre et un par étage (selon CNB 9.10.19)."
        ],
        norms: () => [
            "Code canadien de l'électricité (CSA C22.1) — édition en vigueur.",
            "Travaux à confier à un maître électricien membre CMEQ ; permis CMEQ obligatoire.",
            "Ventilation : conformité au CNB 9.32 (échange d'air mécanique)."
        ],
        vigilance: () => [
            "Circuits SDB exigent une protection GFCI (DDFT) à l'origine ; idem comptoirs cuisine à moins de 1,5 m d'un évier.",
            "Distances minimales : luminaires encastrés non-IC à 3″ de toute isolation ; préférer modèles IC-AT pour étanchéité à l'air.",
            "Vérifier la capacité du panneau (100 A vs 200 A) avant d'ajouter plus de 6 nouveaux circuits."
        ]
    },

    /* ───────────── 5. Isolation + pare-vapeur ───────────── */
    {
        id: "insulation",
        matchCategories: ["Isolation", "Pare-vapeur"],
        title: () => "Phase 5 — Isolation thermique, acoustique et pare-vapeur",
        steps: (lang, ctx) => {
            const lines = [
                "Inspecter et corriger les défauts d'étanchéité à l'air apparents (calfeutrer fissures dalle, contour de fenêtres, traversées de conduits) avant toute pose d'isolant.",
                "Installer les nattes de laine minérale en cavité (R-20 murs ext., R-12 acoustique murs int.) sans compression, en découpant proprement autour des boîtes électriques.",
                ctx.floorLevel === "attic"
                    ? "Plafond sous-toit : poser la natte R-31 (ou R-40) entre solives, puis souffler de la cellulose au-dessus si requis pour atteindre la cible énergétique."
                    : "Plafond inter-étage / sous-sol : poser la natte R-14 acoustique (Safe'n'Sound) entre solives pour atténuer le bruit d'impact (chocs au plancher supérieur).",
                "Poser le pare-vapeur polythène 6 mil côté chaud (intérieur), feuilles continues, joints recouverts de 6″ et scellés au ruban Tuck.",
                "Sceller le pare-vapeur sur tout son périmètre (lisse basse, sablière, coins, contour des prises) au calfeutrant acoustique Tremco pour atteindre l'étanchéité L1-L2.",
                "Photographier les murs ouverts AVANT la pose du gypse — preuve d'exécution pour le client et pour l'inspection éventuelle."
            ];
            return lines;
        },
        norms: () => [
            "CNB 2020 — partie 9.25 (résistance thermique et étanchéité à l'air).",
            "Code de construction du Québec : R-24,5 murs ext., R-31 plafond inter-étage non chauffé, R-41 sous combles.",
            "Pare-vapeur continu requis côté chaud dans le climat zone 7A/7B (la majorité du Québec)."
        ],
        vigilance: () => [
            "Ne jamais comprimer la laine — chaque pouce de compression coûte environ 6 % de valeur R.",
            "Pour murs avec foam rigide extérieur, calculer le ratio iso ext./iso int. pour éviter la condensation interstitielle.",
            "Boîtes électriques sur mur extérieur : utiliser des manchons étanches à l'air (ex : Lessco)."
        ]
    },

    /* ───────────── 6. Gypse + joints + plâtre ───────────── */
    {
        id: "drywall",
        matchCategories: ["Murs & Gypse", "Plafond"],
        title: () => "Phase 6 — Pose de gypse, jointage et plâtre",
        steps: (lang, ctx) => {
            const lines = [];
            if (ctx.hasFurring) {
                lines.push("Plafond : poser les fourrures 1x3 perpendiculairement aux solives à 16″ o.c., en commençant par une rangée pleine contre chaque mur, fixées au clou 2½″ galvanisé.");
            }
            lines.push("Plafond AVANT mur : poser d'abord le gypse ⅝″ au plafond (vis 1⅝″ à 12″ o.c. au champ, 8″ aux joints), puis le gypse ½″ aux murs (vis 1¼″) qui supporte le bord du plafond.");
            lines.push("Sceller les coupures et boîtes électriques au calfeutrant acoustique pour préserver l'étanchéité du pare-vapeur poseur antérieurement.");
            lines.push("Premier jointage : ruban papier sur joints à plat + composé à joints standard ; coins extérieurs en corner bead métallique cloué/colle ; coins intérieurs en ruban papier ou métal paper-faced selon les exigences.");
            lines.push("Deuxième jointage : composé léger, lissé à la spatule 10″ ; ratisser et laisser sécher 12 h.");
            lines.push("Troisième jointage : composé de finition à la spatule 12″ pour fondre les bords ; sablage final au papier 220 + éponge humide pour finir au niveau 4 (cuisine/SDB) ou niveau 5 (chambres en lumière rasante).");
            lines.push("Dépoussiérer à l'aspirateur HEPA et à la moppe avant la phase peinture.");
            return lines;
        },
        norms: () => [
            "ASTM C840 — pose des panneaux de gypse.",
            "Gypse hydrofuge (vert) obligatoire dans SDB ; cementboard derrière toute zone tuilée mouillée.",
            "Niveau de finition (Level 1 à 5) selon l'éclairage final — niveau 4 standard, niveau 5 si lumière rasante."
        ],
        vigilance: () => [
            "Ne jamais visser à moins de ⅜″ du bord — fissure assurée.",
            "Ventiler 24-48 h après chaque couche de composé ; humidité > 70 % retarde le séchage.",
            "Si pose en saison froide : maintenir 13 °C minimum pendant 48 h après le dernier jointage."
        ]
    },

    /* ───────────── 7. Plancher ───────────── */
    {
        id: "flooring",
        matchCategories: ["Plancher"],
        title: () => "Phase 7 — Revêtement de plancher",
        steps: (lang, ctx) => {
            const lines = [
                "Vérifier la planéité du sous-plancher à la règle 6 pi : maximum 3/16″ d'écart sur 6 pi pour bois/flottant, 1/8″ sur 10 pi pour céramique. Niveler à l'auto-niveleur si requis.",
                "Acclimater le revêtement bois ou flottant 48-72 h dans la pièce, à l'humidité d'usage (40-55 %)."
            ];
            if (ctx.hasTileFloor) {
                lines.push("Plancher céramique : poser la membrane de découplage (Ditra ou équivalent) collée au mortier mince ; chevaucher les joints de 2″, sceller au ruban Schluter Kerdi-Band.");
                lines.push("Étaler le mortier polymère à la truelle ⅜″×⅜″ (carrés ≤12″) ou ½″×½″ (carrés >12″), poser les carreaux en double-encollage avec espaceurs uniformes ; couper aux abords avec scie humide à diamant.");
                lines.push("Coulis sablé 24 h après la pose ; nettoyage à l'éponge humide en 3 passes croisées, dernier essuyage au chiffon microfibre une fois la voile cristallisée.");
            }
            if (ctx.hasWoodFloor) {
                lines.push("Plancher bois franc : dérouler le papier feutre 15 lb, joints chevauchés ; poser les lames perpendiculairement aux solives, première rangée clouée face + dos, suivantes au cloueur pneumatique T-cleat tous les 8-10″.");
                lines.push("Laisser un jeu de dilatation de 12 mm contre tous les murs, comblé ensuite par le quart-de-rond.");
            }
            if (ctx.hasFloatingFloor) {
                lines.push("Plancher flottant : dérouler la sous-couche mousse 2 mm (ou IXPE intégrée), joints à plat sans recouvrement, ruban adhésif d'aluminium aux joints.");
                lines.push("Assembler les lames par cliquage angle-vers-le-bas, joints décalés de min. 8″, espace de dilatation 10 mm contre chaque mur et obstacle fixe.");
            }
            lines.push("Poser les quarts-de-rond/seuils de transition à la fin pour cacher le jeu périphérique ; clouer dans la plinthe, jamais dans le plancher.");
            return lines;
        },
        norms: () => [
            "ANSI A108 (pose de céramique) et TCNA Handbook pour les détails de membrane.",
            "NWFA (National Wood Flooring Association) — espacement de dilatation et acclimatation.",
            "Le manufacturier du produit prime ; conserver la fiche technique avec la soumission."
        ],
        vigilance: () => [
            "Plancher chauffant : laisser le système éteint 48 h avant et après la pose du carrelage.",
            "Sous-sol : foam rigide XPS 1″ + plywood ⅝″ requis sous tout plancher fini pour rompre la chaîne thermique.",
            "Bois franc : ne JAMAIS poser sous-niveau (sous-sol) — utiliser de l'ingénieur ou du flottant."
        ]
    },

    /* ───────────── 8. Peinture ───────────── */
    {
        id: "paint",
        matchCategories: ["Peinture"],
        title: () => "Phase 8 — Peinture",
        steps: () => [
            "Protéger les planchers finis avec papier kraft + ruban FrogTape de qualité chantier ; masquer plinthes, cadrages et plafonniers.",
            "Appliquer une couche d'apprêt pour gypse neuf (PVA ou bloqueur) sur toutes les surfaces de gypse jointées ; les zones de retouche de plâtre absorbent davantage et nécessitent une 2ᵉ couche locale.",
            "Plafonds : 2 couches de peinture mat blanc, au rouleau ⅜″ poils courts, croisé puis tiré dans le sens de la longueur. Délai 4 h entre couches.",
            "Murs : 2 couches latex mat/satin (chambres/séjour) ou satin lavable (cuisine/SDB), au rouleau ½″, finition au tirage vertical.",
            "Cadrages et plinthes : peinture émail ou alkyde uréthane, au pinceau angulaire 2½″ ; ponçage léger 220 entre couches.",
            "Retouches finales après la pose des appareils sanitaires et électriques (coups inévitables)."
        ],
        norms: () => [
            "Norme CGSB 1-GP-78 (peintures latex intérieures).",
            "COV faibles obligatoires en milieu résidentiel — favoriser les produits Green Seal/GreenGuard.",
            "Application entre 10 °C et 28 °C, humidité < 70 %."
        ],
        vigilance: () => [
            "Ne pas appliquer sur composé à joints frais : 24 h minimum, 48 h idéal.",
            "Aérer pendant et 48 h après application ; éviter d'occuper la pièce avec enfants/animaux pendant 24 h.",
            "Conserver une boîte de chaque couleur dans le local technique pour retouches futures."
        ]
    },

    /* ───────────── 9. Cuisine ───────────── */
    {
        id: "kitchen",
        matchCategories: ["Cuisine"],
        title: () => "Phase 9a — Cuisine (céramique dosseret et finitions)",
        steps: () => [
            "Tracer les lignes de niveau pour le dosseret (bottom of upper cabinet jusqu'au comptoir, généralement 18″).",
            "Étaler le mortier mince à la truelle ¼″×¼″ sur surface propre et sèche.",
            "Poser la céramique du dosseret en démarrant du centre vers les extrémités, espaceurs 1/16″ ou 1/8″ selon le format ; couper aux abords des prises avec scie humide.",
            "Coulis non sablé (joints ≤ 1/8″) ou sablé selon largeur ; nettoyage à l'éponge humide en 3 passes croisées.",
            "Calfeutrer la jonction dosseret/comptoir au silicone 100 % sanitaire pour absorber les micro-mouvements."
        ],
        norms: () => [
            "Calfeutrant 100 % silicone obligatoire à la jonction comptoir/dosseret.",
            "Prises de courant à 4″ minimum du comptoir, GFCI obligatoire sur tout circuit de comptoir."
        ],
        vigilance: () => [
            "Si comptoir en quartz/granit : poser le dosseret APRÈS le comptoir, jamais avant.",
            "Pour mosaïque verre, utiliser mortier blanc — la couleur grise transparaît."
        ]
    },

    /* ───────────── 9b. Salle de bain ───────────── */
    {
        id: "bathroom",
        matchCategories: ["Salle de bain"],
        title: () => "Phase 9b — Salle de bain (étanchéité douche/bain et finitions)",
        steps: () => [
            "Cementboard (½″) vissé sur les murs douche avec vis cementboard 1¼″ à 8″ o.c., joints renforcés au ruban en fibre + mortier mince.",
            "Membrane d'étanchéité RedGard (ou Hydro Ban) appliquée en 2 couches croisées au rouleau, sur l'ensemble des murs douche + plancher de la receveuse, jusqu'à 6″ au-dessus de la pomme.",
            "Poser le drain linéaire ou central avec bride d'étanchéité serrée sur la membrane ; tester à l'eau (24 h) avant pose de la céramique.",
            "Céramique murale et de plancher : mortier polymère, espaceurs uniformes, joints décalés ≥ 1/3 pour les rectangulaires.",
            "Coulis sablé pour joints ≥ 1/8″ ; calfeutrant silicone 100 % sanitaire à TOUS les angles intérieurs (mur/mur, mur/plancher, mur/bain) — jamais de coulis dans ces angles.",
            "Installation finale des accessoires (barre, robinetterie, porte de douche) AVEC joint silicone sur la base."
        ],
        norms: () => [
            "TCNA Handbook B415/B421 (étanchéité douche).",
            "Code de plomberie Québec — drain de plancher exigé dans toute salle de bain finie.",
            "Ventilateur 80 CFM minimum, raccordé à l'extérieur, sur interrupteur ou détecteur d'humidité."
        ],
        vigilance: () => [
            "Pente de la receveuse : 1/4″ par pied vers le drain.",
            "Tester l'étanchéité (water test) AVANT pose des carreaux — 24 h d'eau stagnante sur la membrane.",
            "Pose des accessoires (barre d'appui) : prévoir entremise 2x6 derrière le cementboard (phase 2)."
        ]
    },

    /* ───────────── 10. Plinthes & moulures + portes ───────────── */
    {
        id: "trim-doors",
        matchCategories: ["Plinthes & Moulures", "Portes"],
        title: () => "Phase 10 — Plinthes, moulures et portes intérieures",
        steps: () => [
            "Portes prémontées : positionner le cadre dans l'ouverture, caler à l'aide de wedges en haut et au bas de chaque montant, vérifier d'aplomb sur 2 axes.",
            "Fixer le cadre au cloueur 18 ga (clous 2″) en perçant à travers les cales pour garantir l'équerrage ; combler le pourtour à la mousse à isoler basse expansion.",
            "Poser la quincaillerie (poignée, charnières si non posées en usine, butoir, plaque de gâche) après pose du cadre.",
            "Plinthes MDF 4″ : couper en onglet 45° aux coins extérieurs, en cope aux coins intérieurs ; fixer au cloueur 18 ga dans le mur (montants).",
            "Cadrages portes/fenêtres : poser le cadre supérieur d'abord (linteau ressorti de ⅛″ au-dessus du jambage), puis les jambages en onglet 45°.",
            "Calfeutrer toutes les jonctions plinthe/mur et cadrage/mur au calfeutrant peinturable AVANT la peinture finale (retouche d'apprêt + finition).",
            "Quart-de-rond ou shoe molding cloué dans la plinthe (jamais dans le plancher) pour absorber les mouvements saisonniers du sol."
        ],
        norms: () => [
            "Hauteur libre standard porte : 6'8″ ; 7'0″ pour portes contemporaines.",
            "Cadrages peints : MDF apprêté de série suffisant ; bois clair si vernis.",
            "Joints des moulures : silicone peinturable uniquement, jamais silicone sanitaire (ne se peint pas)."
        ],
        vigilance: () => [
            "Porte coulissante grange : prévoir l'entremise structurelle 2x10 au-dessus de l'ouverture (phase 2).",
            "Porte galandage : valider qu'il n'y a aucun service (élec, plomberie, ventilation) dans la cavité avant la pose.",
            "Plinthes en sous-sol : laisser un jeu de ¼″ avec le plancher fini pour le mouvement saisonnier."
        ]
    },

    /* ───────────── 11. Finitions électriques ───────────── */
    {
        id: "electrical-trim",
        matchCategories: ["Électricité"],
        nameMatch: /prise|interrupteur|plaque|plafonnier|encastr[ée]|luminaire|thermostat/i,
        title: () => "Phase 11 — Finition électrique (filage, dispositifs, luminaires)",
        steps: () => [
            "Dénuder les fils dans chaque boîte, raccorder les neutres (blanc) en marrette + queue de cochon, idem pour les terres (vert/nu) ; les dispositifs sont raccordés à la dernière étape.",
            "Installer les prises, interrupteurs, prises GFCI (SDB et comptoir cuisine) ; respecter le couple de serrage du fabricant pour les bornes à vis.",
            "Installer les plafonniers et encastrés DEL ; raccorder la mise à la terre directement au luminaire et non à la boîte seulement.",
            "Programmer les thermostats électroniques selon les zones de chauffage ; étiqueter chaque thermostat au panneau.",
            "Énergiser progressivement chaque circuit au panneau et tester chaque dispositif (détecteur de tension + DDFT test/reset)."
        ],
        norms: () => [
            "CSA C22.1 — Code canadien de l'électricité.",
            "GFCI (DDFT) obligatoire : SDB, cuisine ≤ 1,5 m d'un évier, sous-sol non-fini, extérieur, garage.",
            "AFCI (DDAF) obligatoire sur tous les circuits 15 A et 20 A des espaces de vie (chambres, séjour, couloir)."
        ],
        vigilance: () => [
            "Vérifier la polarité de chaque prise au testeur 3 lumières.",
            "Détecteurs fumée/CO : tester avec bouton + simulateur de fumée APRÈS énergisation finale.",
            "Faire signer la fiche de fermeture par le maître électricien (CMEQ) avant remise au client."
        ]
    },

    /* ───────────── 12. Nettoyage final ───────────── */
    {
        id: "cleanup",
        matchCategories: ["Divers chantier"],
        title: () => "Phase 12 — Nettoyage final et livraison",
        steps: () => [
            "Aspirateur HEPA sur l'ensemble des surfaces : plafonds (poussière fine de gypse), murs, plinthes, rebords de fenêtre, intérieur d'armoires.",
            "Nettoyage des planchers : balai humide microfibre, eau tiède + savon neutre (pH 7) pour la céramique ; nettoyant spécifique pour vinyle ou bois.",
            "Polissage des surfaces vitrées (fenêtres, portes douche, miroirs) et chrome (robinetterie).",
            "Retrait des protections (papier kraft, bâches, ruban) ; inspection visuelle de toutes les pièces sous lumière rasante pour identifier les retouches.",
            "Visite de pré-livraison avec le client : punchlist signée, fiches techniques et garanties remises (porte-document plastifié)."
        ],
        norms: () => [
            "Garantie main-d'œuvre RBQ : 1 an minimum sur l'ensemble du contrat.",
            "Garantie des matériaux : conserver les factures et fiches techniques dans un dossier client."
        ],
        vigilance: () => [
            "Documenter par photos avant remise des clés (qualité du finit, état des planchers).",
            "Programmer un suivi à 30 jours pour ajustement des portes (jeu saisonnier) et de la quincaillerie."
        ]
    }
];

/* ───────────────────────────────────────────────────────────────────────
 * 2. Construction du guide à partir d'un BOM
 * ─────────────────────────────────────────────────────────────────── */

/**
 * @param {Object} args
 * @param {Array}  args.materials       Sortie de computeBom().materials
 * @param {Array}  [args.rooms]         Pièces actives (pour l'introduction)
 * @param {string} [args.plannerFloorLevel] "basement"|"floor1"|"floor2"|"attic"
 * @param {string} [args.language]      "fr" (par défaut) ou "en"
 * @returns {{ intro: string, phases: Array<{ id, title, steps, norms, vigilance }> }}
 */
export function buildInstallationGuide({
    materials = [],
    rooms = [],
    plannerFloorLevel = "",
    language = "fr"
} = {}) {
    const lang = pickLang(language);

    /* Set des catégories effectivement présentes dans le BOM, pour ne
     * générer que les phases pertinentes (un projet de peinture seule
     * n'aura pas la phase plomberie ou charpente). */
    const presentCategories = new Set();
    /* Set d'items nommés (pour les sous-règles), normalisé en minuscules. */
    const presentItemNames = new Set();

    materials.forEach((m) => {
        if (m && m.category) presentCategories.add(String(m.category));
        if (m && m.name) presentItemNames.add(String(m.name).toLowerCase());
    });

    /* Contexte enrichi passé aux templates pour ajuster les étapes selon
     * la nature du projet (céramique vs bois, sous-sol vs sous-toit, …). */
    const ctx = {
        floorLevel: plannerFloorLevel || "",
        hasTileFloor: Array.from(presentItemNames).some((n) => /céramique sol|membrane découplage ditra|mortier polymère/i.test(n)),
        hasWoodFloor: Array.from(presentItemNames).some((n) => /bois franc|t-cleat|papier feutre/i.test(n)),
        hasFloatingFloor: Array.from(presentItemNames).some((n) => /plancher flottant|sous-couche mousse|sous-couche ixpe/i.test(n)),
        hasFurring: Array.from(presentItemNames).some((n) => /fourrure/i.test(n))
    };

    const phases = [];
    for (const tpl of PHASE_TEMPLATES) {
        const catMatch = tpl.matchCategories.some((cat) => presentCategories.has(cat));
        if (!catMatch) continue;
        if (tpl.nameMatch) {
            const itemMatch = Array.from(presentItemNames).some((n) => tpl.nameMatch.test(n));
            if (!itemMatch) continue;
        }
        phases.push({
            id: tpl.id,
            title: tpl.title(lang, ctx),
            steps: tpl.steps(lang, ctx).filter(Boolean),
            norms: tpl.norms(lang, ctx).filter(Boolean),
            vigilance: tpl.vigilance(lang, ctx).filter(Boolean)
        });
    }

    /* Phrase d'introduction qui résume le scope (X pièces, Y postes). */
    const roomCount = Array.isArray(rooms) ? rooms.length : 0;
    const matCount = Array.isArray(materials) ? materials.length : 0;
    const floorLabel = ({
        basement: "sous-sol",
        floor1: "1er étage",
        floor2: "2e étage",
        attic: "sous-toit"
    })[plannerFloorLevel] || "";
    const introParts = [];
    if (roomCount > 0) {
        introParts.push(`${roomCount} pièce${roomCount > 1 ? "s" : ""}`);
    }
    if (matCount > 0) {
        introParts.push(`${matCount} poste${matCount > 1 ? "s" : ""} de matériaux`);
    }
    if (floorLabel) {
        introParts.push(`étage : ${floorLabel}`);
    }
    const intro = introParts.length > 0
        ? `Descriptif d'exécution généré à partir du métré du plan (${introParts.join(" • ")}). Les étapes ci-dessous reflètent les meilleures pratiques québécoises ; valider avec les fiches techniques fabricants et les autorités locales (RBQ, CMMTQ, CMEQ, municipalité).`
        : "Descriptif d'exécution généré à partir du métré du plan. Les étapes ci-dessous reflètent les meilleures pratiques québécoises ; valider avec les fiches techniques fabricants et les autorités locales (RBQ, CMMTQ, CMEQ, municipalité).";

    return { intro, phases };
}

/* ───────────────────────────────────────────────────────────────────────
 * 3. Rendu HTML pour `RichTextArea` (workDescription).
 *
 *    On évite les <h1>/<h2> (la zone est éditée comme un paragraphe
 *    riche) et on utilise <p><strong>…</strong></p> pour les titres de
 *    phase, <ol> pour les étapes, <ul> pour les normes et vigilance.
 *
 *    L'utilisateur peut ensuite éditer chaque ligne à la main si
 *    nécessaire — le HTML reste 100 % manipulable.
 * ─────────────────────────────────────────────────────────────────── */

function escapeHtml(s) {
    return String(s || "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");
}

export function formatInstallationGuideAsHtml(guide) {
    if (!guide || !Array.isArray(guide.phases) || guide.phases.length === 0) return "";

    const blocks = [];
    if (guide.intro) {
        blocks.push(`<p><em>${escapeHtml(guide.intro)}</em></p>`);
    }
    for (const phase of guide.phases) {
        blocks.push(`<p><strong>${escapeHtml(phase.title)}</strong></p>`);

        if (phase.steps.length > 0) {
            const lis = phase.steps.map((s) => `<li>${escapeHtml(s)}</li>`).join("");
            blocks.push(`<ol>${lis}</ol>`);
        }
        if (phase.norms.length > 0) {
            const lis = phase.norms.map((n) => `<li>${escapeHtml(n)}</li>`).join("");
            blocks.push(`<p><strong>Normes &amp; références :</strong></p><ul>${lis}</ul>`);
        }
        if (phase.vigilance.length > 0) {
            const lis = phase.vigilance.map((v) => `<li>${escapeHtml(v)}</li>`).join("");
            blocks.push(`<p><strong>Points de vigilance :</strong></p><ul>${lis}</ul>`);
        }
    }
    return blocks.join("\n");
}

/* Helper d'usage direct depuis un plan + BOM : le SubmissionSection
 * passe par ici pour brancher le bouton « Générer le descriptif ».
 */
export function generateInstallationGuideHtml({
    materials = [],
    rooms = [],
    plannerFloorLevel = "",
    language = "fr"
} = {}) {
    const guide = buildInstallationGuide({ materials, rooms, plannerFloorLevel, language });
    return formatInstallationGuideAsHtml(guide);
}
