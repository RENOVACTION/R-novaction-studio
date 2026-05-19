/* ────────────────────────────────────────────────────────────────
 * BOM pricing — Québec 2026
 *
 * Mapping item name → unit price range { low, high } in CAD$ before
 * taxes. Used by `estimateFromPlan.js` to convert the BOM (matériaux
 * + quantités) into editable line items in the Estimé view.
 *
 * Prices are conservative MVP figures derived from Rona / Home Depot /
 * Patrick Morin / suppliers Q1-Q2 2026. The user can always edit each
 * line in the contractor pricing draft / soumission flow.
 *
 * IMPORTANT: prices are PER `unit` field of the BOM item (pi², pi, u,
 * sac, paquet, boîte, panneau, tonne, voyage, forfait, etc.). Items
 * not listed here fall back to a generic estimate from the unit string
 * (see `priceUnitFallback`).
 * ─────────────────────────────────────────────────────────────── */

import { getRetailPriceForVariant } from "./retailPriceCatalog.js";

export const BOM_PRICE_BOOK = {
    // ── Plancher ────────────────────────────────────────────────
    "Plancher flottant 12 mm":                 { low: 2.50, high: 4.80 },   // pi²
    "Vinyle de luxe (LVP) 5 mm":               { low: 3.20, high: 5.60 },   // pi²
    "Bois franc ¾″ chêne sélect":              { low: 6.50, high: 11.00 },  // pi²
    "Céramique sol 12x24":                     { low: 3.80, high: 9.00 },   // pi²
    "Sous-couche mousse 2 mm":                 { low: 0.35, high: 0.75 },   // pi²
    "Sous-couche IXPE intégrée":               { low: 0.55, high: 0.95 },   // pi²
    "Papier feutre 15 lb":                     { low: 0.20, high: 0.35 },   // pi²
    "Membrane découplage Ditra":               { low: 1.85, high: 2.40 },   // pi²
    "Mortier polymère (sac 25 kg)":            { low: 24, high: 38 },       // sac
    "Coulis sablé (sac 10 lb)":                { low: 12, high: 24 },       // sac
    "Coulis non sablé (sac 5 lb)":             { low: 14, high: 22 },       // sac
    "Mortier mince à céramique (sac 10 kg)":   { low: 18, high: 28 },       // sac
    "Vis cementboard 1¼″":                     { low: 14, high: 22 },       // boîte
    "Clous T-cleat (boîte)":                   { low: 28, high: 42 },       // boîte
    "Seuil de transition":                     { low: 18, high: 45 },       // u
    "Sous-plancher contreplaqué 5/8″ (4x8)":   { low: 1.40, high: 2.10 },   // pi²
    "Vis béton Tapcon 2¼″":                    { low: 22, high: 32 },       // boîte
    // ── Dalle de béton (démolition + reconstruction sous-sol) ──
    "Disque coupe béton 14″ (paquet 2)":       { low: 55, high: 95 },       // paquet
    "Location marteau-piqueur électrique":     { low: 75, high: 120 },      // jour
    "Location mini-pelle / brouette à béton":  { low: 180, high: 280 },     // jour
    "Conteneur déchets béton 10 vg³":          { low: 450, high: 650 },     // conteneur
    "Sacs robustes débris béton":              { low: 18, high: 28 },       // paquet 10
    "Pierre concassée 0-¾ (sac 30 kg)":        { low: 4.50, high: 6.50 },   // sac — uniquement pour petites retouches
    "Béton préparé 30 MPa (sac 30 kg)":        { low: 8.50, high: 12.50 },  // sac — uniquement pour petites retouches
    // Pour toute dalle > ~3 m³ (~300 pi² à 4″), camion-toupie + vrac
    // livré sont la réalité contractuelle au Québec en 2026. Les
    // tarifs incluent livraison; surcharge short-load (<6 m³) déjà
    // intégrée dans la borne haute. Le pompage est facturé à part
    // (voir "Pompe à béton (service forfait)").
    "Pierre concassée 0-¾ livrée vrac (m³)":  { low: 55, high: 90 },        // m³ livré vrac
    "Béton 30 MPa livré camion-toupie (m³)":  { low: 240, high: 310 },      // m³ camion-toupie
    "Treillis métallique 6×6 W1.4 (5×10 ft)":  { low: 0.55, high: 0.90 },   // pi²
    "Joints de contrôle + cordon scellement":  { low: 6, high: 12 },        // u
    "Membrane de cure béton (3,78 L)":         { low: 28, high: 42 },       // boîte
    "Truelle / taloche + cordeau (kit)":       { low: 65, high: 110 },      // kit
    "Pompe à béton (service forfait)":         { low: 600, high: 900 },     // forfait
    // ── Murs & Gypse / Plafond ─────────────────────────────────
    "Gypse régulier ½″ (4x8)":                 { low: 0.45, high: 0.70 },   // pi²
    "Gypse hydrofuge vert ½″ (4x8)":           { low: 0.65, high: 0.95 },   // pi²
    "Gypse plafond ⅝″ (4x8)":                  { low: 0.75, high: 1.10 },   // pi²
    "Cementboard ½″ zone humide":              { low: 1.50, high: 2.20 },   // pi²
    "Cementboard murs douche (pi²)":           { low: 1.50, high: 2.20 },   // pi²
    "Céramique murale autour bain":            { low: 3.50, high: 9.00 },   // pi²
    "Céramique dosseret cuisine":              { low: 4.20, high: 12.00 },  // pi²
    "Membrane RedGard (3,8 L)":                { low: 78, high: 120 },      // u
    "Vis à gypse 1¼″":                         { low: 12, high: 18 },       // boîte
    "Vis à gypse 1⅝″":                         { low: 13, high: 20 },       // boîte
    "Composé à joints (boîte 17L)":            { low: 20, high: 30 },       // boîte
    "Composé à joints plafond (boîte 17L)":    { low: 20, high: 30 },       // boîte
    "Plâtre de finition (boîte 17L)":          { low: 24, high: 36 },       // boîte
    "Plâtre de finition plafond (boîte 17L)":  { low: 24, high: 36 },       // boîte
    "Ruban à joints papier":                   { low: 6, high: 12 },        // rouleau
    "Ruban à joints papier (plafond)":         { low: 6, high: 12 },        // rouleau
    "Coins métalliques":                       { low: 1.80, high: 3.20 },   // u
    // Corner bead métallique 8 pi (extérieur) — généralement
    // baguette aluminium ou galvanisée à enrouler autour de l'arête.
    "Coin métallique extérieur (corner bead 8 pi)": { low: 4.50, high: 7.50 }, // u
    // Coin intérieur paper-faced metal (No-Coat L 8 pi) — plus cher
    // qu'un simple ruban papier car renforcé d'une bande métallique.
    "Coin métallique intérieur (paper-faced 8 pi)": { low: 6.00, high: 10.00 }, // u
    // Fourrure 1x3 × 8 pi : prix par pièce (0,55–0,85 $/pi × 8 pi).
    "Fourrure 1x3 (8′)":                      { low: 4.40, high: 6.80 },   // mcx
    "Ruban à masquer + bâche de protection":   { low: 22, high: 38 },       // u
    // ── Isolation / Pare-vapeur ────────────────────────────────
    "Laine R-20 (2x6) — sac":                  { low: 0.90, high: 1.45 },   // pi²
    "Laine R-12 acoustique (2x4)":             { low: 0.85, high: 1.30 },   // pi²
    "Laine R-31 plafond (natte)":              { low: 1.05, high: 1.55 },   // pi²
    "Laine R-40 plafond (natte)":              { low: 1.25, high: 1.80 },   // pi²
    "Laine R-14 acoustique plafond (natte)":   { low: 0.95, high: 1.40 },   // pi²
    "Panneau Iso-Clad 1″ (4x8 = 32 pi²)":      { low: 1.60, high: 2.30 },   // pi²
    "Foam rigide XPS 1″ (4x8 = 32 pi²)":       { low: 1.55, high: 2.20 },   // pi²
    "Foam rigide XPS 1″ contre béton (4x8)":   { low: 1.55, high: 2.20 },   // pi²
    "Foam rigide XPS 1″ (4x8)":                { low: 1.55, high: 2.20 },   // pi²
    "Foam rigide XPS 2″ sous dalle (4x8)":     { low: 2.95, high: 4.10 },   // pi²
    "Polythène 6 mil (10x100)":                { low: 0.08, high: 0.14 },   // pi²
    "Acoustical sealant Tremco (300mL)":       { low: 8, high: 12 },        // tube
    "Calfeutrant acoustique Tremco (tube 300mL)": { low: 8, high: 12 },     // tube
    "Ruban Tuck (sceau pare-vapeur)":          { low: 14, high: 22 },       // rouleau
    // ── Charpente / Quincaillerie ──────────────────────────────
    "2x4x8 SPF montants @ 16″ o.c.":           { low: 4.50, high: 7.50 },   // u
    "2x4x8 SPF lisses + sablières":            { low: 4.50, high: 7.50 },   // u
    "2x3x8 SPF entremises et fond de clouage": { low: 3.50, high: 5.50 },   // u
    "Linteau 2x10x6 (porte)":                  { low: 14, high: 22 },       // u
    "Linteau 2x10x8 (fenêtre)":                { low: 18, high: 28 },       // u
    "Montants principaux 2x4x8 (porte)":       { low: 4.50, high: 7.50 },   // u
    "Montants d'appui 2x4x8 (porte)":          { low: 4.50, high: 7.50 },   // u
    "Montants principaux 2x4x8 (fenêtre)":     { low: 4.50, high: 7.50 },   // u
    "Montants d'appui 2x4x8 (fenêtre)":        { low: 4.50, high: 7.50 },   // u
    "Montants de tête 2x4 (au-dessus linteau)": { low: 3.50, high: 5.50 },   // u
    "Montants d'allège 2x4 (sous allège)":      { low: 3.50, high: 5.50 },   // u
    "Allège 2x4 (sill fenêtre)":                { low: 4.50, high: 7.50 },   // u
    "Connecteurs Simpson H1 (anti-soulèvement)": { low: 1.20, high: 2.20 }, // u
    "Connecteurs Simpson H1 (fenêtre)":        { low: 1.20, high: 2.20 },   // u
    "Clous charpente 3¼″ galvanisés (boîte 2,5 kg)": { low: 18, high: 28 },// boîte
    "Vis structurelles GRK 3″ (boîte 100)":    { low: 22, high: 38 },       // boîte
    // ── Divers chantier ─────────────────────────────────────────
    "Bâche de protection 9x12":                { low: 8, high: 18 },        // u
    "Sacs à débris contractor 42 gal (paquet 20)": { low: 22, high: 38 },   // paquet
    "Ruban à masquer 1,5″ × 60 m":             { low: 6, high: 12 },        // u
    "Papier de protection plancher (rouleau)": { low: 28, high: 48 },       // rouleau
    "Mèches à béton + à bois Diablo (jeu assorti)": { low: 35, high: 65 },  // jeu
    "Clous à bardeau galvanisés 1¼″ (boîte 1 lb)": { low: 8, high: 14 },    // boîte
    // ── Démolition ──────────────────────────────────────────────
    "Lames scie réciproque démolition 9″ bois+clous (paquet 5)": { low: 22, high: 38 },
    "Lames scie réciproque coupe métal 9″ (paquet 5)": { low: 24, high: 40 },
    "Lame scie circulaire démolition carbure 7¼″": { low: 18, high: 32 },
    "Lame couteau utilitaire rétractable (paquet 10)": { low: 8, high: 16 },
    "Disque coupe béton/céramique 4½″ (paquet 5)": { low: 22, high: 38 },
    "Sacs à débris contractor 3-mil 42 gal (paquet 20)": { low: 28, high: 45 },
    "Sacs à gravats renforcés 70 lb (paquet 10)": { low: 18, high: 30 },
    "Big-bag à débris 1 vg³ (sac jumbo)":      { low: 28, high: 55 },
    "Bâche pare-poussière polyéthylène 6 mil 10x25": { low: 22, high: 38 },
    "Ruban adhésif sheathing tape (zip wall)": { low: 14, high: 22 },
    "Filtre pré-moteur HEPA pour aspirateur chantier": { low: 35, high: 65 },
    "Masque N95 jetable (boîte 10)":           { low: 22, high: 38 },
    "Lunettes de protection anti-impact":      { low: 8, high: 16 },
    "Gants cuir démolition (paire)":           { low: 12, high: 22 },
    "Location conteneur démolition 12 vg³ (livraison + retrait)": { low: 420, high: 650 },
    "Transport supplémentaire au site (camion 5 vg)": { low: 180, high: 280 },
    "Disposition à l'écocentre — débris construction (tonne)": { low: 90, high: 145 },
    "Frais de tri matières recyclables (bois/métal/gypse)": { low: 60, high: 110 },
    "Sacs étanches matériaux moisis (paquet 10)": { low: 32, high: 55 },
    "Disposition matières contaminées (tonne)": { low: 180, high: 320 }
};

/* Pour les items absents du BOOK, on déduit un prix très conservateur
 * basé sur l'unité. C'est volontairement large : l'utilisateur édite. */
const UNIT_FALLBACK_PRICES = {
    "pi²":     { low: 1.50, high: 4.00 },
    "pi":      { low: 1.20, high: 3.50 },
    "u":       { low: 6.00, high: 18.00 },
    "sac":     { low: 14, high: 28 },
    "paquet":  { low: 18, high: 38 },
    "boîte":   { low: 14, high: 28 },
    "rouleau": { low: 16, high: 35 },
    "panneau": { low: 18, high: 32 },
    "tube":    { low: 6, high: 12 },
    "jeu":     { low: 25, high: 60 },
    "tonne":   { low: 100, high: 180 },
    "voyage":  { low: 180, high: 320 },
    "forfait": { low: 80, high: 220 },
    "paire":   { low: 10, high: 25 }
};

export function priceUnitFallback(unit) {
    return UNIT_FALLBACK_PRICES[unit] || { low: 5, high: 20 };
}

/* Lookup priorité : 1) catalogue retail QC seedé (~190 variantes
 * bomVariants.js), 2) BOM_PRICE_BOOK historique, 3) fallback unité. */
export function getBomItemPriceRange(name, unit) {
    if (name) {
        const retail = getRetailPriceForVariant(name);
        if (retail) return retail;
        if (BOM_PRICE_BOOK[name]) return BOM_PRICE_BOOK[name];
    }
    return priceUnitFallback(unit);
}

/* Prix labor (CAD$/heure) — Québec 2026, entrepreneur sans gestion. */
export const LABOR_RATE_RANGES = {
    demolition:  { low: 55, high: 75 },   // démolisseur
    framing:     { low: 60, high: 85 },   // charpentier
    drywall:     { low: 60, high: 85 },   // poseur/tireur de joints
    insulation:  { low: 55, high: 75 },   // poseur d'isolant
    flooring:    { low: 65, high: 95 },   // poseur de plancher
    tile:        { low: 70, high: 110 },  // tuilier (céramique)
    painting:    { low: 50, high: 75 },   // peintre
    electrical:  { low: 95, high: 145 },  // électricien (RBQ)
    plumbing:    { low: 95, high: 145 },  // plombier (RBQ)
    concrete:    { low: 65, high: 95 },   // cimentier / finisseur béton
    general:     { low: 55, high: 80 }    // homme à tout faire
};

/* Productivité (heures par unité de surface ou par symbole). Sert à
 * convertir BOM → heures → coût main d'oeuvre. */
export const LABOR_PRODUCTIVITY = {
    demolitionPerSqFt:   { low: 0.04, high: 0.08 },  // h/pi² strip-out intérieur
    framingPerSqFt:      { low: 0.05, high: 0.10 },  // h/pi² mur
    drywallPerSqFt:      { low: 0.04, high: 0.07 },  // h/pi² gypse posé+joints
    ceilingPerSqFt:      { low: 0.05, high: 0.08 },  // h/pi² gypse plafond
    insulationPerSqFt:   { low: 0.02, high: 0.04 },  // h/pi²
    flooringPerSqFt:     { low: 0.05, high: 0.10 },  // h/pi²
    tilePerSqFt:         { low: 0.18, high: 0.30 },  // h/pi² céramique
    paintingPerSqFt:     { low: 0.0225, high: 0.0375 },// h/pi² (3 couches : 1 apprêt + 2 finition)
    perElectricalSymbol: { low: 0.40, high: 0.80 },  // h par prise/luminaire/interrupteur
    perPlumbingSymbol:   { low: 1.20, high: 2.20 },  // h par appareil sanitaire
    perVentilationSymbol:{ low: 1.20, high: 2.00 },  // h par extracteur/hotte (rough-in + duct + connect)
    perHeatingSymbol:    { low: 0.80, high: 1.50 },  // h par plinthe/convectair/radiateur
    /* Dalle de béton sous-sol (refaire) — productivités séparées
     * démo / reconstruction. La démo couvre sciage + marteau-piqueur
     * + sortie des débris. La reconstruction couvre compaction
     * granulaire + pose treillis + coulée + règle + truellage +
     * joints de contrôle + cure. Pas de chevauchement avec les
     * buckets demolitionPerSqFt (gypse/plancher fini) ni
     * flooringPerSqFt (revêtement final).
     *
     * Calibration QC 2026 (mai) : pour une dalle 4″ de 1 400 pi²
     * faite par une équipe de 3 hommes, démolition typique = 1,5
     * jour × 3 × 8 h ≈ 36 h → 0,025 h/pi² (bas) ; reconstruction
     * (granulaire + poly + treillis + coulée + finition + joints +
     * cure) ≈ 2-2,5 jours × 3 × 8 h ≈ 48-60 h → 0,035 h/pi² (bas).
     * Les bornes hautes couvrent dalle plus épaisse, accès difficile,
     * sciage de joints supplémentaires, attente entre coulées. Combiné
     * avec le taux concrete 65-95 $/h, donne ~5-7 $/pi² de main
     * d'œuvre, conforme à la part labor d'un forfait clé en main
     * 13-17 $/pi² (le reste = matériaux + équipement + disposal). */
    slabDemoPerSqFt:     { low: 0.025, high: 0.05 },  // h/pi² démo dalle 4″
    slabRebuildPerSqFt:  { low: 0.035, high: 0.065 }  // h/pi² coulée + finition
};
