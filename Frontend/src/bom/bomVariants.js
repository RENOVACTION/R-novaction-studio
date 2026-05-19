/* Catalogue de variantes pour le pré-menu BOM.
 *
 * Clé = nom EXACT tel qu'écrit dans bomKits.js.
 * Valeur = tableau d'alternatives (le premier élément doit toujours être le
 *          nom original pour rester l'option « par défaut »).
 *
 * Le BomCustomizerModal lit ce catalogue : si une clé existe, il affiche un
 * dropdown ; sinon, l'utilisateur peut quand même renommer librement la ligne
 * via un champ texte.
 *
 * On ne couvre PAS chaque ligne du métré — seulement les fournitures que
 * l'utilisateur final personnalise typiquement (sanitaire, cuisine, plancher,
 * isolation, gypse, chauffage, éclairage, portes/fenêtres).
 */

export const BOM_ITEM_VARIANTS = {
    /* ── Plomberie / Sanitaire ─────────────────────────────────────── */
    "Bain acrylique 60″": [
        "Bain acrylique 60″",
        "Bain alcôve fibre de verre 60″",
        "Bain podium 72″ acrylique",
        "Bain autoportant îlot 60″",
        "Bain japonais soaker 54″",
        "Bain à jets thérapeutique 60″"
    ],
    "Base de douche 36x48": [
        "Base de douche 36x48",
        "Base de douche 32x32",
        "Base de douche 36x36",
        "Base de douche 36x60",
        "Base de douche italienne ciment carrelable",
        "Base sur mesure (lattes/membrane)"
    ],
    "Porte de douche en verre 36″": [
        "Porte de douche en verre 36″",
        "Porte de douche pivotante 36″",
        "Porte de douche coulissante 60″",
        "Panneau fixe douche italienne 48″",
        "Rideau de douche (omis verre)"
    ],
    "Robinetterie bain/douche cartouche": [
        "Robinetterie bain/douche cartouche",
        "Robinetterie thermostatique bain/douche",
        "Robinetterie 3 fonctions (bain+douche+pluie)",
        "Robinetterie murale style industriel"
    ],
    "Robinetterie douche cartouche": [
        "Robinetterie douche cartouche",
        "Robinetterie thermostatique douche",
        "Set douche pluie + douchette",
        "Système douche multi-jets"
    ],
    "Robinet lavabo monocommande": [
        "Robinet lavabo monocommande",
        "Robinet lavabo 2 poignées (8″ centerset)",
        "Robinet lavabo mural",
        "Robinet lavabo grand col haut",
        "Robinet sans contact à pile"
    ],
    "Robinet cuisine col de cygne": [
        "Robinet cuisine col de cygne",
        "Robinet cuisine douchette extractible",
        "Robinet cuisine professionnel ressort",
        "Robinet cuisine 2 poignées classique",
        "Robinet cuisine sans contact"
    ],
    "Toilette 2 pièces 1.28 GPF": [
        "Toilette 2 pièces 1.28 GPF",
        "Toilette 1 pièce allongée 1.28 GPF",
        "Toilette suspendue mur (réservoir caché)",
        "Toilette bidet intelligent (Toto/Kohler)",
        "Toilette à compostage"
    ],
    "Lavabo encastré porcelaine": [
        "Lavabo encastré porcelaine",
        "Lavabo sur-comptoir (drop-in) porcelaine",
        "Lavabo vasque sur comptoir céramique",
        "Lavabo sous-comptoir porcelaine",
        "Lavabo console suspendu",
        "Lavabo double vasque",
        "Lavabo semi-encastré (semi-recessed)"
    ],
    "Évier cuisine sous-comptoir inox": [
        "Évier cuisine sous-comptoir inox",
        "Évier cuisine sur-comptoir (drop-in) inox",
        "Évier cuisine ferme-cuisson (apron) inox",
        "Évier cuisine 2 bacs sous-comptoir",
        "Évier cuisine 2 bacs sur-comptoir (drop-in)",
        "Évier cuisine granite composite sous-comptoir",
        "Évier cuisine granite composite sur-comptoir",
        "Évier cuisine céramique blanc 30″",
        "Évier cuisine ferraille (slop sink) atelier"
    ],
    "Vanité 36″ avec comptoir quartz": [
        "Vanité 36″ avec comptoir quartz",
        "Vanité 30″ avec comptoir quartz",
        "Vanité 48″ avec comptoir quartz",
        "Vanité 60″ double vasque quartz",
        "Vanité flottante mur 36″",
        "Vanité bois massif sur mesure"
    ],

    /* ── Cuisine ───────────────────────────────────────────────────── */
    "Armoire de cuisine module 30″": [
        "Armoire de cuisine module 30″",
        "Armoire mélamine thermoplastique 30″",
        "Armoire MDF laqué 30″",
        "Armoire bois massif (érable/chêne) 30″",
        "Armoire IKEA Sektion 30″",
        "Armoire sur mesure ébéniste 30″"
    ],
    "Cuisinière électrique 30″": [
        "Cuisinière électrique 30″",
        "Cuisinière à induction 30″",
        "Cuisinière au gaz 30″",
        "Plaque cuisson encastrée + four mural",
        "Cuisinière professionnelle 36″"
    ],
    "Réfrigérateur encastrable 36″": [
        "Réfrigérateur encastrable 36″",
        "Réfrigérateur français 33″",
        "Réfrigérateur côte à côte 36″",
        "Réfrigérateur encastré panneau personnalisé",
        "Réfrigérateur compteur (24″ encastré)"
    ],
    "Lave-vaisselle 24″": [
        "Lave-vaisselle 24″",
        "Lave-vaisselle 24″ panneau encastré",
        "Lave-vaisselle 18″ compact",
        "Lave-vaisselle tiroir double"
    ],

    /* ── Revêtements de plancher ──────────────────────────────────── */
    "Plancher flottant 12 mm": [
        "Plancher flottant 12 mm",
        "Plancher flottant 8 mm AC4 économique",
        "Plancher flottant 14 mm haut de gamme AC5",
        "Plancher SPC rigide 6 mm waterproof"
    ],
    "Vinyle de luxe (LVP) 5 mm": [
        "Vinyle de luxe (LVP) 5 mm",
        "Vinyle LVP 4 mm économique",
        "Vinyle LVP 6 mm rigide WPC",
        "Vinyle LVP 8 mm SPC premium",
        "Vinyle en feuille collé"
    ],
    "Bois franc ¾″ chêne sélect": [
        "Bois franc ¾″ chêne sélect",
        "Bois franc ¾″ érable nature",
        "Bois franc ¾″ chêne caractère",
        "Bois franc ingénierie ⅝″",
        "Bois franc ⅝″ noyer américain"
    ],
    "Céramique sol 12x24": [
        "Céramique sol 12x24",
        "Céramique sol 24x24 grand format",
        "Porcelaine sol 12x24 rectifiée",
        "Porcelaine effet bois 8x48",
        "Mosaïque hexagonale 2″",
        "Céramique antidérapante salle d'eau"
    ],

    /* ── Céramique murale ─────────────────────────────────────────── */
    "Céramique murale autour bain": [
        "Céramique murale autour bain",
        "Subway tile 3x6 blanc classique",
        "Céramique murale 4x12 mat",
        "Mosaïque marbre Carrare",
        "Grands panneaux 24x48 effet marbre",
        "Céramique zellige artisanale"
    ],
    "Céramique murale (parois douche)": [
        "Céramique murale (parois douche)",
        "Porcelaine grand format douche 24x48",
        "Mosaïque pierre naturelle douche",
        "Subway tile 3x6 douche",
        "Panneau composite stone (sans joints)"
    ],

    /* ── Isolation ────────────────────────────────────────────────── */
    "Laine R-12 acoustique (cavité 2x4)": [
        "Laine R-12 acoustique (cavité 2x4)",
        "Laine R-14 acoustique (cavité 2x4 haute densité)",
        "Laine fibre de bois R-12 écologique",
        "Mousse acoustique projetée (sound spray)",
        "Aucune (cloison sèche seule)"
    ],
    "Laine R-22 (cavité 2x6)": [
        "Laine R-22 (cavité 2x6)",
        "Laine R-24 haute densité (cavité 2x6)",
        "Mousse uréthane projetée 2 lb R-24",
        "Cellulose soufflée R-22",
        "Panneau rigide XPS R-10 + R-12 supplémentaire"
    ],
    "Laine R-24 (cavité 2x6 mur extérieur)": [
        "Laine R-24 (cavité 2x6 mur extérieur)",
        "Laine R-22 standard (cavité 2x6)",
        "Mousse uréthane projetée 2 lb R-12.6/po",
        "Panneau rigide polyiso R-6/po + laine"
    ],
    "Laine R-31 plafond / dessus combles": [
        "Laine R-31 plafond / dessus combles",
        "Laine R-40 grenier (toit cathédrale)",
        "Laine R-50 grenier accessible",
        "Cellulose soufflée R-40 combles",
        "Mousse uréthane 2 lb sous toit R-31"
    ],
    "Pare-vapeur polyéthylène 6 mil": [
        "Pare-vapeur polyéthylène 6 mil",
        "Pare-vapeur intelligent (membrane variable)",
        "Pare-air-vapeur scellé (peinture barrière)"
    ],

    /* ── Gypse / cloison sèche ───────────────────────────────────── */
    "Gypse régulier ½″ 4x8": [
        "Gypse régulier ½″ 4x8",
        "Gypse régulier ½″ 4x12 (moins de joints)",
        "Gypse léger UltraLight ½″",
        "Gypse acoustique QuietRock ½″"
    ],
    "Gypse hydrofuge vert ½″ 4x8": [
        "Gypse hydrofuge vert ½″ 4x8",
        "Gypse antimoisissure (papier traité) ½″",
        "Cementboard ½″ (zone humide)",
        "DensShield (antimoisissure + résiste eau)"
    ],
    "Gypse type X ⅝″ 4x8 (coupe-feu)": [
        "Gypse type X ⅝″ 4x8 (coupe-feu)",
        "Gypse type X UltraLight ⅝″",
        "Gypse type C ⅝″ (haute performance feu)"
    ],

    /* ── Chauffage ────────────────────────────────────────────────── */
    "Plinthe chauffante 1500W 240V 48″": [
        "Plinthe chauffante 1500W 240V 48″",
        "Plinthe chauffante 1000W 240V 36″",
        "Plinthe chauffante 2000W 240V 60″",
        "Plinthe chauffante hydronique eau chaude",
        "Plinthe convecteur design (Stelpro Sti/Convectair)"
    ],
    "Chaufferette murale 1500W 240V soufflerie": [
        "Chaufferette murale 1500W 240V soufflerie",
        "Chaufferette murale 2000W 240V",
        "Chaufferette radiante céramique 1500W",
        "Chaufferette salle de bain avec minuterie"
    ],
    "Thermostat programmable WiFi": [
        "Thermostat programmable WiFi",
        "Thermostat électronique non-programmable",
        "Thermostat programmable Sinopé (intégration ZigBee)",
        "Thermostat connecté Nest/Ecobee"
    ],

    /* ── Éclairage ────────────────────────────────────────────────── */
    "Encastré DEL 4″ gradable": [
        "Encastré DEL 4″ gradable",
        "Encastré DEL 6″ gradable",
        "Encastré DEL 4″ IC airtight (plafond isolé)",
        "Encastré DEL ultra-mince (no can) 4″",
        "Encastré DEL couleur ajustable 2700-5000K"
    ],
    "Plafonnier DEL 14″": [
        "Plafonnier DEL 14″",
        "Plafonnier DEL semi-encastré décoratif",
        "Suspension cuisine îlot 3 lumières",
        "Lustre décoratif 24″ (entrée/salle à manger)",
        "Rail de spots orientables 4 lampes"
    ],
    "Ventilateur de salle de bain 110 CFM": [
        "Ventilateur de salle de bain 110 CFM",
        "Ventilateur 80 CFM économique",
        "Ventilateur 150 CFM + capteur humidité",
        "Ventilateur silencieux Panasonic WhisperGreen",
        "Ventilateur + DEL combiné"
    ],

    /* ── Portes / Fenêtres ────────────────────────────────────────── */
    "Porte intérieure 32″ prémontée": [
        "Porte intérieure 32″ prémontée",
        "Porte intérieure 30″ prémontée",
        "Porte intérieure 28″ prémontée",
        "Porte intérieure 36″ prémontée",
        "Porte coupe-feu 30 min (20 min UL) 32″ prémontée",
        "Porte coupe-feu 45 min 32″ prémontée acier",
        "Porte coupe-feu 60 min 1¾″ acier 32″ prémontée",
        "Porte coupe-feu 60 min 1¾″ acier 36″ prémontée",
        "Porte coulissante grange (barn door)",
        "Porte vitrée française (paire)",
        "Porte pliante closet"
    ],
    "Fenêtre PVC battant 24x36": [
        "Fenêtre PVC battant 24x36",
        "Fenêtre PVC coulissante 36x36",
        "Fenêtre PVC hopper sous-sol 24x16",
        "Fenêtre bois/aluminium battant haut de gamme",
        "Fenêtre fibre de verre triple verre"
    ]
};

/* Niveaux de gamme globaux (réservé pour évolution future :
 * appliquer en masse un upgrade/downgrade à tous les items). */
export const BOM_TIER_PRESETS = {
    economique: "Économique",
    standard: "Standard",
    "haut-de-gamme": "Haut de gamme"
};

export function getVariantsForItem(itemName) {
    if (!itemName) return null;
    return BOM_ITEM_VARIANTS[itemName] || null;
}
