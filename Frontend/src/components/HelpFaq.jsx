/* HelpFaq.jsx — Comprehensive FAQ & how-to center.
   - Search-as-you-type across question, answer, tags
   - Category navigation
   - Bilingual (FR/EN)
   - Optional illustration (emoji or image) and optional video URL per entry
   - Glassmorphic dark theme matching the rest of the app
*/

import { memo, useEffect, useMemo, useState } from "react";

const OVERLAY_STYLE = {
    position: "fixed",
    inset: 0,
    zIndex: 9700,
    background: "rgba(8,12,18,0.62)",
    backdropFilter: "blur(6px)",
    WebkitBackdropFilter: "blur(6px)",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    padding: "24px"
};

const PANEL_STYLE = {
    background: "linear-gradient(180deg, rgba(22,26,34,0.96), rgba(14,17,22,0.96))",
    border: "1px solid rgba(255,255,255,0.08)",
    borderRadius: "18px",
    maxWidth: "1100px",
    width: "100%",
    maxHeight: "92vh",
    overflow: "hidden",
    display: "flex",
    flexDirection: "column",
    boxShadow: "0 20px 60px rgba(0,0,0,0.55)",
    fontFamily: '"Segoe UI", system-ui, sans-serif',
    color: "#e7eaf0"
};

const HEADER_STYLE = {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    padding: "18px 22px",
    borderBottom: "1px solid rgba(255,255,255,0.08)",
    flexShrink: 0,
    gap: "18px"
};

const TITLE_STYLE = { fontSize: "18px", fontWeight: 700, margin: 0, letterSpacing: "0.2px" };

const SEARCH_INPUT_STYLE = {
    flex: 1,
    maxWidth: "420px",
    padding: "10px 14px",
    borderRadius: "10px",
    border: "1px solid rgba(255,255,255,0.12)",
    background: "rgba(255,255,255,0.04)",
    color: "#fff",
    fontSize: "14px",
    outline: "none"
};

const CLOSE_STYLE = {
    background: "rgba(255,255,255,0.06)",
    border: "1px solid rgba(255,255,255,0.1)",
    color: "#fff",
    fontSize: "18px",
    cursor: "pointer",
    width: "34px",
    height: "34px",
    borderRadius: "10px",
    lineHeight: 1,
    display: "flex",
    alignItems: "center",
    justifyContent: "center"
};

const BODY_STYLE = {
    display: "flex",
    flex: 1,
    minHeight: 0
};

const SIDEBAR_STYLE = {
    width: "240px",
    borderRight: "1px solid rgba(255,255,255,0.08)",
    padding: "14px 10px",
    overflowY: "auto",
    flexShrink: 0,
    background: "rgba(0,0,0,0.18)"
};

const SIDEBAR_BUTTON = (active) => ({
    display: "block",
    width: "100%",
    textAlign: "left",
    padding: "10px 12px",
    borderRadius: "10px",
    border: "1px solid transparent",
    background: active ? "rgba(110,140,200,0.18)" : "transparent",
    color: active ? "#cfe0ff" : "#c9cdd6",
    cursor: "pointer",
    fontSize: "13px",
    fontWeight: active ? 600 : 500,
    marginBottom: "4px"
});

const CONTENT_STYLE = {
    flex: 1,
    overflowY: "auto",
    padding: "18px 22px 28px"
};

const ENTRY_CARD = {
    background: "rgba(255,255,255,0.03)",
    border: "1px solid rgba(255,255,255,0.07)",
    borderRadius: "12px",
    padding: "14px 16px",
    marginBottom: "12px"
};

const QUESTION_ROW = {
    display: "flex",
    alignItems: "center",
    gap: "10px",
    cursor: "pointer",
    userSelect: "none"
};

const ICON_BOX = {
    width: "32px",
    height: "32px",
    borderRadius: "8px",
    background: "rgba(255,255,255,0.05)",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    fontSize: "18px",
    flexShrink: 0
};

const QUESTION_TEXT = { fontWeight: 600, fontSize: "14px", flex: 1, color: "#f3f5f9" };

const CHEVRON = (open) => ({
    width: "20px",
    height: "20px",
    transform: open ? "rotate(180deg)" : "rotate(0deg)",
    transition: "transform 0.18s ease",
    opacity: 0.7
});

const ANSWER_STYLE = {
    marginTop: "10px",
    paddingTop: "10px",
    borderTop: "1px solid rgba(255,255,255,0.06)",
    fontSize: "13.5px",
    lineHeight: 1.65,
    color: "#d8dde6"
};

const TAG_STYLE = {
    display: "inline-block",
    padding: "2px 8px",
    background: "rgba(120,150,210,0.15)",
    color: "#a8c0e6",
    borderRadius: "999px",
    fontSize: "11px",
    marginRight: "6px",
    marginTop: "8px"
};

const VIDEO_BUTTON_STYLE = {
    display: "inline-flex",
    alignItems: "center",
    gap: "6px",
    padding: "6px 12px",
    background: "rgba(220,60,80,0.18)",
    color: "#ff9aa9",
    border: "1px solid rgba(220,60,80,0.3)",
    borderRadius: "8px",
    fontSize: "12px",
    fontWeight: 600,
    textDecoration: "none",
    marginTop: "10px"
};

/* ------------------------------------------------------------------
   CATEGORIES
   ------------------------------------------------------------------ */
const CATEGORIES = [
    { id: "all", fr: "Tout", en: "All", icon: "📚" },
    { id: "start", fr: "Démarrer", en: "Getting started", icon: "🚀" },
    { id: "planner", fr: "Planificateur 2D / 3D", en: "Planner (2D / 3D)", icon: "📐" },
    { id: "fixtures", fr: "Catalogue & meubles", en: "Catalog & fixtures", icon: "🪑" },
    { id: "retouches", fr: "Retouches IA", en: "AI retouches", icon: "✨" },
    { id: "analysis", fr: "Analyse photo & soumission", en: "Photo analysis", icon: "🔍" },
    { id: "materials", fr: "Matériaux & budget", en: "Materials & budget", icon: "🎨" },
    { id: "studio", fr: "Dossier Studio", en: "Studio dossier", icon: "📁" },
    { id: "submission", fr: "Soumissions PDF", en: "Quote PDFs", icon: "📄" },
    { id: "projects", fr: "Projets & versions", en: "Projects & versions", icon: "💾" },
    { id: "account", fr: "Compte & crédits", en: "Account & credits", icon: "👤" },
    { id: "shortcuts", fr: "Raccourcis & gestes", en: "Shortcuts & gestures", icon: "⌨️" },
    { id: "troubleshoot", fr: "Dépannage", en: "Troubleshooting", icon: "🛠️" }
];

/* ------------------------------------------------------------------
   FAQ ENTRIES
   Each entry:
     { id, category, icon, fr: { q, a, tags? }, en: { q, a, tags? }, video? }
   - `a` accepts simple inline HTML (paragraphs, lists, <strong>)
   - `video` is optional — paste a YouTube/Loom URL anytime to add a video
   ------------------------------------------------------------------ */
const ENTRIES = [
    /* ── DÉMARRER ─────────────────────────────────────────────── */
    {
        id: "start-flow",
        category: "start",
        icon: "🚀",
        fr: {
            q: "Comment commencer un projet de rénovation ?",
            a: `<p>Suis ces 5 étapes dans l'ordre :</p>
                <ol>
                    <li><strong>Plan</strong> — trace ta pièce en 2D (murs, portes, fenêtres) puis valide le volume 3D.</li>
                    <li><strong>Retouches</strong> — génère des concepts IA ou retouche une photo réelle de ta pièce.</li>
                    <li><strong>Budget</strong> — ajoute tes matériaux à la planche et choisis ton niveau de prix.</li>
                    <li><strong>Estimé</strong> — assemble ton dossier avec photos, matériaux, échéancier.</li>
                    <li><strong>Soumission</strong> — génère le PDF professionnel pour ton client.</li>
                </ol>
                <p>Tu peux sauter à n'importe quelle étape et revenir plus tard. Tout est sauvegardé automatiquement.</p>`,
            tags: ["workflow", "étapes", "commencer", "débuter", "première fois"]
        },
        en: {
            q: "How do I start a renovation project?",
            a: `<p>Follow these 5 steps in order:</p>
                <ol>
                    <li><strong>Plan</strong> — draw your room in 2D (walls, doors, windows) then validate the 3D volume.</li>
                    <li><strong>Retouch</strong> — generate AI concepts or edit a real photo of your room.</li>
                    <li><strong>Budget</strong> — add materials to the board and pick your price tier.</li>
                    <li><strong>Studio</strong> — assemble your dossier with photos, materials, schedule.</li>
                    <li><strong>Quote</strong> — export the professional PDF for your client.</li>
                </ol>
                <p>You can skip ahead and come back. Everything saves automatically.</p>`,
            tags: ["workflow", "getting started", "first time"]
        }
    },
    {
        id: "start-credits",
        category: "start",
        icon: "💳",
        fr: {
            q: "À quoi servent les crédits ?",
            a: `<p>Chaque génération IA consomme des crédits :</p>
                <ul>
                    <li><strong>Concept IA</strong> — 1 crédit par image générée</li>
                    <li><strong>Retouche IA</strong> — 1 crédit par modification</li>
                    <li><strong>Analyse photo</strong> — 1 crédit par photo analysée</li>
                </ul>
                <p>Le planificateur 2D/3D, la planche de matériaux, l'estimé et l'export PDF sont <strong>gratuits</strong>. Tu peux acheter des crédits depuis le menu « Acheter des crédits ».</p>`,
            tags: ["crédits", "coût", "prix", "achat", "consommation"]
        },
        en: {
            q: "What are credits used for?",
            a: `<p>Each AI generation consumes credits:</p>
                <ul>
                    <li><strong>AI concept</strong> — 1 credit per image</li>
                    <li><strong>AI retouch</strong> — 1 credit per edit</li>
                    <li><strong>Photo analysis</strong> — 1 credit per photo</li>
                </ul>
                <p>The 2D/3D planner, material board, estimate and PDF export are <strong>free</strong>. Buy credits from the "Buy credits" menu.</p>`,
            tags: ["credits", "cost", "pricing", "purchase"]
        }
    },

    /* ── PLANIFICATEUR ────────────────────────────────────────── */
    {
        id: "planner-draw",
        category: "planner",
        icon: "📐",
        fr: {
            q: "Comment tracer ma pièce en 2D ?",
            a: `<ol>
                    <li>Onglet <strong>Plan</strong>, sélectionne l'outil <strong>Mur</strong>.</li>
                    <li>Tape la longueur du mur en pieds (ex. 12) puis clique sur le canevas pour placer le point de départ.</li>
                    <li>Bouge la souris dans la direction voulue et clique pour fixer la fin du mur.</li>
                    <li>Continue : les murs se collent automatiquement aux extrémités existantes (snap à ~1 pi).</li>
                    <li>Pour fermer la pièce, ramène le dernier mur sur le tout premier point.</li>
                </ol>
                <p>Astuce : tu peux aussi utiliser <strong>Démarrage rapide</strong> pour partir d'une pièce préfaite (cuisine compacte, sdb alcôve, etc.).</p>`,
            tags: ["mur", "tracer", "dessiner", "plan 2d", "pièce", "snap"]
        },
        en: {
            q: "How do I draw my room in 2D?",
            a: `<ol>
                    <li><strong>Plan</strong> tab, pick the <strong>Wall</strong> tool.</li>
                    <li>Type the wall length in feet (e.g., 12) then click the canvas for the start point.</li>
                    <li>Move the mouse and click to set the wall end.</li>
                    <li>Walls auto-snap to existing endpoints (~1 ft tolerance).</li>
                    <li>Close the room by returning the last wall to the first point.</li>
                </ol>
                <p>Tip: use <strong>Quick start</strong> for a preset room (compact kitchen, alcove bath, etc.).</p>`,
            tags: ["wall", "draw", "trace", "2d plan", "room", "snap"]
        }
    },
    {
        id: "planner-3d",
        category: "planner",
        icon: "🧊",
        fr: {
            q: "Comment passer en mode 3D et tourner la vue ?",
            a: `<ul>
                    <li>Clique sur <strong>Volume 3D</strong> dans le panneau du planificateur.</li>
                    <li><strong>Clic gauche + glisser</strong> — orbite la caméra autour de la pièce.</li>
                    <li><strong>Shift + glisser</strong> ou <strong>clic molette + glisser</strong> — panoramique (déplace le centre de la caméra dans la pièce).</li>
                    <li><strong>Molette</strong> — zoom avant / arrière.</li>
                    <li>Le bouton <strong>Vue intérieure</strong> place la caméra à hauteur des yeux pour marcher dans la pièce.</li>
                </ul>`,
            tags: ["3d", "volume", "caméra", "orbite", "rotation", "shift", "panoramique"]
        },
        en: {
            q: "How do I switch to 3D and orbit the camera?",
            a: `<ul>
                    <li>Click <strong>Volume 3D</strong> in the planner panel.</li>
                    <li><strong>Left-click + drag</strong> — orbit around the room.</li>
                    <li><strong>Shift + drag</strong> or <strong>middle mouse + drag</strong> — pan (move the camera target inside the room).</li>
                    <li><strong>Mouse wheel</strong> — zoom in/out.</li>
                    <li>The <strong>Interior view</strong> button puts the camera at eye level to walk through.</li>
                </ul>`,
            tags: ["3d", "volume", "camera", "orbit", "pan", "shift", "rotate"]
        }
    },
    {
        id: "planner-pdf",
        category: "planner",
        icon: "📄",
        fr: {
            q: "Comment générer un PDF du plan ?",
            a: `<ol>
                    <li>Ouvre le panneau du planificateur et passe en <strong>Volume 3D</strong> au moins une fois (cela capture les angles).</li>
                    <li>Clique sur le bouton <strong>📄 PDF du plan</strong> dans la barre du planificateur.</li>
                    <li>Le PDF contient : plan 2D avec cotes + 4 vues 3D (dessus, perspective, face, côté droit).</li>
                </ol>
                <p>Si les vues 3D semblent dépassées, ouvre Volume 3D, attends que tout s'affiche, puis relance l'export.</p>`,
            tags: ["pdf", "export", "plan", "mesures", "vues 3d", "imprimer"]
        },
        en: {
            q: "How do I generate a PDF of the plan?",
            a: `<ol>
                    <li>Open the planner panel and switch to <strong>Volume 3D</strong> at least once (this captures the angles).</li>
                    <li>Click <strong>📄 Plan PDF</strong> in the planner toolbar.</li>
                    <li>The PDF contains: 2D plan with measurements + 4 3D views (top, perspective, front, right).</li>
                </ol>
                <p>If the 3D views look stale, open Volume 3D, wait for it to render, then export again.</p>`,
            tags: ["pdf", "export", "plan", "measurements", "3d views", "print"]
        }
    },
    {
        id: "planner-doors",
        category: "planner",
        icon: "🚪",
        fr: {
            q: "Comment ajouter une porte ou une fenêtre ?",
            a: `<ol>
                    <li>Sélectionne l'outil <strong>Porte</strong> ou <strong>Fenêtre</strong>.</li>
                    <li>Clique sur le mur où tu veux la placer — elle s'aligne automatiquement.</li>
                    <li>Glisse le long du mur pour ajuster la position.</li>
                    <li>Clique sur l'élément pour modifier sa largeur, sa hauteur ou son côté de charnière.</li>
                </ol>
                <p>Les portes coupent le mur dans le volume 3D et le PDF, pour un rendu réaliste.</p>`,
            tags: ["porte", "fenêtre", "ouverture", "ajouter"]
        },
        en: {
            q: "How do I add a door or window?",
            a: `<ol>
                    <li>Pick the <strong>Door</strong> or <strong>Window</strong> tool.</li>
                    <li>Click on the wall — it auto-aligns.</li>
                    <li>Drag along the wall to fine-tune position.</li>
                    <li>Click the element to edit width, height or hinge side.</li>
                </ol>`,
            tags: ["door", "window", "opening", "add"]
        }
    },
    {
        id: "planner-measures",
        category: "planner",
        icon: "📏",
        fr: {
            q: "Comment voir / modifier les mesures exactes ?",
            a: `<p>Clique sur le bouton <strong>Mesures</strong> de la barre du planificateur. Tu peux :</p>
                <ul>
                    <li>Verrouiller les dimensions de chaque mur en pieds/pouces</li>
                    <li>Saisir une superficie cible (la pièce s'ajuste automatiquement)</li>
                    <li>Voir le périmètre, l'aire au plancher et au plafond, le volume total</li>
                </ul>
                <p>Ces valeurs alimentent directement l'estimé.</p>`,
            tags: ["mesures", "dimensions", "superficie", "aire", "verrouiller"]
        },
        en: {
            q: "How do I see / edit exact measurements?",
            a: `<p>Click the <strong>Measurements</strong> button in the planner toolbar. You can:</p>
                <ul>
                    <li>Lock each wall length in feet/inches</li>
                    <li>Set a target area (the room auto-fits)</li>
                    <li>View perimeter, floor area, ceiling area, total volume</li>
                </ul>`,
            tags: ["measurements", "dimensions", "area", "lock"]
        }
    },

    /* ── NOUVEAUTÉS 2026 ─────────────────────────────────────── */
    {
        id: "planner-basement",
        category: "planner",
        icon: "🏚️",
        fr: {
            q: "Comment activer le mode sous-sol pour les fenêtres ?",
            a: `<p>Dans le rail à droite du planificateur, clique sur l'icône <strong>🏚️ Sous-sol</strong>.</p>
                <ul>
                    <li>Les fenêtres deviennent automatiquement des <strong>hublots de sous-sol</strong> : courtes (≈ 1,5 pi), placées en haut du mur, plus étroites.</li>
                    <li>Conforme aux exigences typiques du Code pour les sous-sols (sortie de secours mise à part).</li>
                    <li>Désactive le mode pour revenir aux dimensions standard.</li>
                </ul>`,
            tags: ["sous-sol", "basement", "fenêtre", "hublot", "code"]
        },
        en: {
            q: "How do I enable basement window mode?",
            a: `<p>In the right rail of the planner, click the <strong>🏚️ Basement</strong> icon.</p>
                <ul>
                    <li>Windows become <strong>basement hoppers</strong>: short (~1.5 ft), high on the wall, narrower.</li>
                    <li>Matches typical code expectations for below-grade rooms (egress aside).</li>
                    <li>Toggle off to return to standard window dimensions.</li>
                </ul>`,
            tags: ["basement", "basement window", "hopper", "code"]
        }
    },
    {
        id: "planner-sun-hour",
        category: "planner",
        icon: "☀️",
        fr: {
            q: "Comment changer l'heure du soleil dans la 3D ?",
            a: `<p>Dans le rail à droite, ouvre le <strong>panneau Soleil ☀️</strong>. Tu peux :</p>
                <ul>
                    <li>Glisser le curseur 0 h → 24 h.</li>
                    <li>Choisir un preset : Aube, Matin, Midi, Fin de journée, Crépuscule, Nuit.</li>
                </ul>
                <p>L'éclairage 3D s'adapte (intensité, couleur, ombres) pour visualiser la pièce à différents moments.</p>`,
            tags: ["soleil", "heure", "lumière", "éclairage", "aube", "midi", "crépuscule", "nuit"]
        },
        en: {
            q: "How do I change the sun hour in 3D?",
            a: `<p>In the right rail, open the <strong>Sun panel ☀️</strong>. You can:</p>
                <ul>
                    <li>Drag the slider 0 h → 24 h.</li>
                    <li>Pick a preset: Dawn, Morning, Noon, Late afternoon, Dusk, Night.</li>
                </ul>
                <p>3D lighting adapts (intensity, color, shadows) so you can preview the room at different times.</p>`,
            tags: ["sun", "hour", "light", "lighting", "dawn", "noon", "dusk", "night"]
        }
    },
    {
        id: "planner-symbols",
        category: "planner",
        icon: "⏚",
        fr: {
            q: "Comment placer des symboles électriques ou de plomberie ?",
            a: `<ol>
                    <li>Sélectionne l'outil <strong>Symboles (Y)</strong> dans la barre du planificateur.</li>
                    <li>Une palette s'ouvre avec deux catégories : <strong>Électricité</strong> (prises, interrupteurs, luminaires, thermostat, détecteur de fumée, Ethernet…) et <strong>Plomberie</strong> (évier, toilette, drain de douche, drain de plancher, point d'eau, ventilation).</li>
                    <li>Choisis un symbole puis clique sur le plan pour le placer. Les symboles sont sauvegardés avec le projet.</li>
                    <li>Pour supprimer : passe en mode <strong>Éditer</strong>, clique le symbole puis appuie sur Suppr.</li>
                </ol>`,
            tags: ["symboles", "électricité", "plomberie", "prise", "interrupteur", "drain", "luminaire", "mep"]
        },
        en: {
            q: "How do I place electrical or plumbing symbols?",
            a: `<ol>
                    <li>Select the <strong>Symbols (Y)</strong> tool in the planner toolbar.</li>
                    <li>A palette opens with two sections: <strong>Electrical</strong> (outlets, switches, lights, thermostat, smoke detector, Ethernet…) and <strong>Plumbing</strong> (sink, toilet, shower drain, floor drain, water supply, vent).</li>
                    <li>Pick a symbol then click the plan to place it. Symbols persist with the project.</li>
                    <li>To delete: switch to <strong>Edit</strong> mode, click the symbol then press Delete.</li>
                </ol>`,
            tags: ["symbols", "electrical", "plumbing", "outlet", "switch", "drain", "light", "mep"]
        }
    },
    {
        id: "planner-exterior-dims",
        category: "planner",
        icon: "⊢⊣",
        fr: {
            q: "Comment afficher la cotation extérieure type architecte ?",
            a: `<p>Dans la barre du planificateur, active le bouton <strong>⊢⊣ Cotation</strong>.</p>
                <ul>
                    <li>Des <strong>chaînes de cotation</strong> apparaissent à l'extérieur du plan : largeur totale (en haut) et hauteur totale (à gauche).</li>
                    <li>Une <strong>échelle</strong> est imprimée en bas (1 pi = N px à l'écran).</li>
                    <li>Quand tu exportes le PDF avec ce mode actif, l'échelle finale en mm/pied est ajoutée à la légende.</li>
                </ul>
                <p>Pratique pour soumettre une demande de permis ou pour donner un référentiel clair à l'entrepreneur.</p>`,
            tags: ["cotation", "permis", "architecte", "dimensions", "extérieur", "chaîne"]
        },
        en: {
            q: "How do I show architect-style exterior dimensions?",
            a: `<p>In the planner toolbar, toggle <strong>⊢⊣ Outer dims</strong>.</p>
                <ul>
                    <li><strong>Dimension chains</strong> appear outside the plan: total width (top) and total height (left).</li>
                    <li>A <strong>scale legend</strong> is printed at the bottom (1 ft = N px on screen).</li>
                    <li>When you export the PDF with this on, the final mm-per-foot scale is added to the caption.</li>
                </ul>`,
            tags: ["dimensions", "permit", "architect", "exterior", "chain", "scale"]
        }
    },
    {
        id: "planner-auto-furnish",
        category: "planner",
        icon: "✨",
        fr: {
            q: "Comment laisser l'IA aménager une pièce automatiquement ?",
            a: `<p>Deux façons d'aménager une pièce automatiquement en 3D :</p>
                <ol>
                    <li>Dans la carte <strong>Layout intelligent</strong>, choisis une pièce (Pièce 1, 2, 3…) + un type (cuisine, salle de bain, chambre, salon, buanderie, vestibule, cuisinette) puis clique <strong>Aménager</strong>.</li>
                    <li>Ou tape directement dans le champ <strong>Génération de plan IA</strong> : <em>« fais-moi une cuisine dans la pièce 3 »</em>. La phrase est interprétée et l'aménagement est appliqué dans la bonne pièce.</li>
                </ol>
                <p>L'IA place armoires, électros, accessoires et finitions de façon logique et pratique en volume 3D. L'action est annulable (Ctrl+Z) en un seul coup.</p>`,
            tags: ["ia", "ai", "aménager", "auto", "cuisine", "salle de bain", "layout", "pièce"]
        },
        en: {
            q: "How do I let AI auto-furnish a room?",
            a: `<p>Two ways to auto-furnish a room in 3D:</p>
                <ol>
                    <li>In the <strong>Layout intelligence</strong> card, pick a room (Room 1, 2, 3…) + a type (kitchen, bathroom, bedroom, living room, laundry, mudroom, kitchenette) and click <strong>Auto-furnish</strong>.</li>
                    <li>Or type directly in the <strong>AI plan generator</strong> field: <em>"make a kitchen in room 3"</em>. The sentence is parsed and the layout is applied in the right room.</li>
                </ol>
                <p>The AI places cabinets, appliances, accessories and finishes in a logical 3D layout. A single Ctrl+Z reverts the whole action.</p>`,
            tags: ["ai", "auto-furnish", "kitchen", "bathroom", "layout", "room"]
        }
    },
    {
        id: "planner-trade-filter",
        category: "planner",
        icon: "🔧",
        fr: {
            q: "Comment filtrer les symboles par corps de métier (élec / plomb / chauffage) ?",
            a: `<p>Dans la barre du haut du planificateur, à côté du bouton Symboles, un sélecteur <strong>Tous / Élec / Chauff / Plomb</strong> filtre l'affichage à l'écran.</p>
                <ul>
                    <li>« Tous » montre tout (par défaut).</li>
                    <li>Les autres options masquent les symboles des autres métiers — utile pour communiquer un plan à un seul sous-traitant.</li>
                    <li>L'export PDF inclut automatiquement une <strong>page Liste par pièce</strong> regroupant les symboles par corps de métier.</li>
                </ul>`,
            tags: ["filtre", "métier", "élec", "plomberie", "chauffage", "symboles", "sous-traitant"]
        },
        en: {
            q: "How do I filter symbols by trade (electrical / plumbing / heating)?",
            a: `<p>In the planner top toolbar, next to the Symbols button, a <strong>All / Elec / Heat / Plumb</strong> selector filters what's shown on screen.</p>
                <ul>
                    <li>"All" shows everything (default).</li>
                    <li>The other options hide symbols from other trades — handy when sharing a plan with a single sub.</li>
                    <li>The PDF export automatically includes a <strong>List per room</strong> page grouping symbols by trade.</li>
                </ul>`,
            tags: ["filter", "trade", "electrical", "plumbing", "heating", "symbols", "sub-contractor"]
        }
    },

    /* ── CATALOGUE & MEUBLES ──────────────────────────────────── */
    {
        id: "fixtures-add",
        category: "fixtures",
        icon: "🪑",
        fr: {
            q: "Comment ajouter des meubles, armoires, lavabos ?",
            a: `<ol>
                    <li>En mode 3D, ouvre le <strong>Catalogue</strong> (icône à droite ou bouton rapide selon la pièce).</li>
                    <li>Choisis une catégorie : armoires, comptoirs, baignoire, douche, toilette, robinetterie, éclairage, mobilier, etc.</li>
                    <li>Sélectionne un modèle puis clique sur le sol 3D pour le placer.</li>
                    <li>Sélectionne l'élément placé pour : déplacer, tourner (±15°), changer le style ou la couleur.</li>
                </ol>
                <p>Plus de 79 modèles disponibles, regroupés par pièce.</p>`,
            tags: ["catalogue", "meubles", "ajouter", "armoires", "lavabo", "baignoire", "douche"]
        },
        en: {
            q: "How do I add furniture, cabinets, sinks?",
            a: `<ol>
                    <li>In 3D mode, open the <strong>Catalog</strong> (right-side icon or quick-button).</li>
                    <li>Pick a category: cabinets, counters, tub, shower, toilet, faucet, lighting, furniture, etc.</li>
                    <li>Pick a model, then click on the 3D floor to place.</li>
                    <li>Click the placed element to move, rotate (±15°), restyle or recolor.</li>
                </ol>
                <p>79+ models available, grouped by room.</p>`,
            tags: ["catalog", "fixtures", "cabinets", "sink", "tub", "shower"]
        }
    },
    {
        id: "fixtures-customize",
        category: "fixtures",
        icon: "🎨",
        fr: {
            q: "Puis-je changer la couleur ou le style d'un meuble ?",
            a: `<p>Oui. Clique sur l'élément placé pour ouvrir son panneau :</p>
                <ul>
                    <li><strong>Variante de style</strong> — ex. armoire shaker / plate / vitrée</li>
                    <li><strong>Couleur</strong> — 14 presets (blanc, ivoire, taupe, charbon, etc.)</li>
                    <li><strong>Finition</strong> — mat, satin, lustré selon le modèle</li>
                </ul>`,
            tags: ["couleur", "style", "variante", "finition", "personnaliser"]
        },
        en: {
            q: "Can I change a fixture's color or style?",
            a: `<p>Yes. Click the placed element to open its panel:</p>
                <ul>
                    <li><strong>Style variant</strong> — e.g., shaker / flat / glass cabinet</li>
                    <li><strong>Color</strong> — 14 presets (white, ivory, taupe, charcoal, …)</li>
                    <li><strong>Finish</strong> — matte, satin, gloss depending on model</li>
                </ul>`,
            tags: ["color", "style", "variant", "finish", "customize"]
        }
    },
    {
        id: "fixtures-surfaces",
        category: "fixtures",
        icon: "🖌️",
        fr: {
            q: "Comment appliquer un fini sur les murs, le plancher ou le plafond ?",
            a: `<ol>
                    <li>Ouvre le panneau <strong>🎨 Surfaces</strong> du planificateur.</li>
                    <li>Choisis la surface : Murs, Plancher ou Plafond.</li>
                    <li>Sélectionne un matériau (peinture, tuile, bois, vinyle, pierre…) puis une couleur.</li>
                </ol>
                <p>Tu peux aussi appliquer un <strong>style preset</strong> (Nordique, Spa, Loft, Luxe, Moderne, Bistro) qui applique en un clic un fini cohérent pour toutes les surfaces.</p>`,
            tags: ["surface", "mur", "plancher", "plafond", "peinture", "tuile", "fini", "style", "preset"]
        },
        en: {
            q: "How do I apply a finish to walls, floor or ceiling?",
            a: `<ol>
                    <li>Open the <strong>🎨 Surfaces</strong> panel.</li>
                    <li>Pick Walls, Floor or Ceiling.</li>
                    <li>Select a material (paint, tile, wood, vinyl, stone…) then a color.</li>
                </ol>
                <p>Or apply a <strong>style preset</strong> (Nordic, Spa, Loft, Luxury, Modern, Bistro) for a coherent finish set in one click.</p>`,
            tags: ["surface", "wall", "floor", "ceiling", "paint", "tile", "finish", "preset"]
        }
    },

    /* ── RETOUCHES IA ─────────────────────────────────────────── */
    {
        id: "ia-modes",
        category: "retouches",
        icon: "✨",
        fr: {
            q: "Quelle est la différence entre Concept, Retouche et Analyse ?",
            a: `<ul>
                    <li><strong>Concept</strong> — l'IA crée 3 directions de design à partir d'un brief texte. Idéal pour explorer.</li>
                    <li><strong>Retouche</strong> — tu pars d'une photo réelle de ta pièce et l'IA modifie une zone précise (armoires, dosseret, plancher, etc.).</li>
                    <li><strong>Analyse</strong> — tu fournis une photo Avant + une photo Après. L'IA décrit les travaux, le coût et les surprises probables.</li>
                </ul>`,
            tags: ["concept", "retouche", "analyse", "modes", "ia", "génération"]
        },
        en: {
            q: "What's the difference between Concept, Retouch and Analysis?",
            a: `<ul>
                    <li><strong>Concept</strong> — AI creates 3 design directions from a text brief. Great for exploration.</li>
                    <li><strong>Retouch</strong> — start from a real photo and AI edits a specific zone (cabinets, backsplash, floor, …).</li>
                    <li><strong>Analysis</strong> — provide a Before + After photo. AI describes the work, cost and likely surprises.</li>
                </ul>`,
            tags: ["concept", "retouch", "analysis", "modes", "ai"]
        }
    },
    {
        id: "ia-good-instruction",
        category: "retouches",
        icon: "💬",
        fr: {
            q: "Comment écrire une bonne instruction de retouche ?",
            a: `<p>Sois précis. Mauvais : "change le dosseret". Bon : <em>"Dosseret subway blanc 3×6, coulis gris foncé, posé en pattern brick standard sur le mur derrière la cuisinière."</em></p>
                <p>Inclus systématiquement :</p>
                <ul>
                    <li><strong>Matériau</strong> (tuile céramique, quartz, bois, peinture…)</li>
                    <li><strong>Couleur</strong> exacte (blanc cassé, vert sauge, noir mat…)</li>
                    <li><strong>Format ou motif</strong> (subway 3×6, hexagone 4 po, planche large…)</li>
                    <li><strong>Zone cible</strong> (mur derrière la cuisinière, comptoir central…)</li>
                </ul>`,
            tags: ["instruction", "prompt", "rédiger", "qualité", "précision", "exemple"]
        },
        en: {
            q: "How do I write a good edit instruction?",
            a: `<p>Be specific. Bad: "change the backsplash". Good: <em>"White 3×6 subway tile backsplash, dark grey grout, brick-laid behind the stove."</em></p>
                <p>Always include:</p>
                <ul>
                    <li><strong>Material</strong> (ceramic tile, quartz, wood, paint…)</li>
                    <li><strong>Exact color</strong> (off-white, sage green, matte black…)</li>
                    <li><strong>Format or pattern</strong> (3×6 subway, 4-in hex, wide plank…)</li>
                    <li><strong>Target zone</strong> (wall behind stove, kitchen island…)</li>
                </ul>`,
            tags: ["instruction", "prompt", "quality", "precision"]
        }
    },
    {
        id: "ia-mask",
        category: "retouches",
        icon: "🎯",
        fr: {
            q: "Comment cibler une zone précise avec un masque ?",
            a: `<p>Si l'IA modifie trop de zones, active le <strong>masque manuel</strong> :</p>
                <ol>
                    <li>Dans la fenêtre de retouche, clique sur <strong>Masque</strong>.</li>
                    <li>Peint la zone à modifier (les autres parties resteront intactes au pixel près).</li>
                    <li>Lance la génération.</li>
                </ol>
                <p>Les zones non peintes seront 100% préservées.</p>`,
            tags: ["masque", "inpaint", "cibler", "zone", "précision", "pixel"]
        },
        en: {
            q: "How do I target a precise zone with a mask?",
            a: `<p>If AI changes too much, enable the <strong>manual mask</strong>:</p>
                <ol>
                    <li>In the retouch window, click <strong>Mask</strong>.</li>
                    <li>Paint the zone to edit (everything outside stays pixel-perfect).</li>
                    <li>Run the generation.</li>
                </ol>`,
            tags: ["mask", "inpaint", "target", "zone", "precision"]
        }
    },
    {
        id: "ia-quality-stable",
        category: "retouches",
        icon: "🔒",
        fr: {
            q: "Pourquoi la qualité ou le fini change à chaque retouche ?",
            a: `<p>Une passe de raffinement IA optionnelle (nano-banana) pouvait repasser sur chaque retouche pour « polir » les textures. Elle a été <strong>désactivée par défaut</strong> car elle modifiait trop le rendu original.</p>
                <p>Pour la réactiver (au risque que la photo change davantage entre versions), ajoute dans <code>Backend/.env</code> :<br/><code>INPAINT_REFERENCE_REFINEMENT_ENABLED=true</code></p>`,
            tags: ["qualité", "fini", "stable", "raffinement", "polish", "rendu", "consistance"]
        },
        en: {
            q: "Why does the finish/quality change with every retouch?",
            a: `<p>An optional AI refinement pass used to re-render every retouch to "polish" textures. It's now <strong>disabled by default</strong> because it changed the original look too much.</p>
                <p>To re-enable (at the cost of more drift between versions), add to <code>Backend/.env</code>:<br/><code>INPAINT_REFERENCE_REFINEMENT_ENABLED=true</code></p>`,
            tags: ["quality", "finish", "stability", "refinement", "polish", "consistency"]
        }
    },
    {
        id: "ia-reference",
        category: "retouches",
        icon: "🖼️",
        fr: {
            q: "Comment utiliser une photo d'inspiration comme référence ?",
            a: `<ol>
                    <li>Dans la zone de retouche, dépose une image dans le slot <strong>Référence</strong>.</li>
                    <li>L'IA utilisera son style (matériau, motif, couleur) tout en respectant la géométrie de ta pièce originale.</li>
                    <li>Combine avec une instruction texte pour guider plus précisément.</li>
                </ol>`,
            tags: ["référence", "inspiration", "modèle", "style", "imiter"]
        },
        en: {
            q: "How do I use an inspiration photo as reference?",
            a: `<ol>
                    <li>Drop an image into the <strong>Reference</strong> slot in the retouch zone.</li>
                    <li>AI will mimic its style (material, pattern, color) while respecting your original room geometry.</li>
                    <li>Combine with a text instruction to guide more precisely.</li>
                </ol>`,
            tags: ["reference", "inspiration", "style", "imitate"]
        }
    },

    /* ── ANALYSE PHOTO ────────────────────────────────────────── */
    {
        id: "analysis-photo-quality",
        category: "analysis",
        icon: "📷",
        fr: {
            q: "Quelle qualité de photo pour l'analyse IA ?",
            a: `<ul>
                    <li>Résolution minimum <strong>1024×1024 px</strong> (idéalement 2000+)</li>
                    <li>Cadrage de face, pas trop grand-angle</li>
                    <li>Bonne lumière, pas de contre-jour, pas de reflets</li>
                    <li>Une seule pièce par photo</li>
                    <li>Idéalement vide ou avec un minimum de personnes/objets</li>
                </ul>`,
            tags: ["photo", "qualité", "résolution", "cadrage", "lumière", "analyse"]
        },
        en: {
            q: "What photo quality for AI analysis?",
            a: `<ul>
                    <li>Minimum <strong>1024×1024 px</strong> (2000+ ideal)</li>
                    <li>Straight-on framing, avoid extreme wide-angle</li>
                    <li>Good light, no backlight, no glare</li>
                    <li>One room per photo</li>
                    <li>Empty or minimal clutter</li>
                </ul>`,
            tags: ["photo", "quality", "resolution", "framing", "light"]
        }
    },
    {
        id: "analysis-output",
        category: "analysis",
        icon: "🧾",
        fr: {
            q: "Que produit l'analyse Avant / Après ?",
            a: `<p>L'IA livre :</p>
                <ul>
                    <li>Description détaillée des travaux par phase (démolition, adaptation, reconstruction, finitions)</li>
                    <li>Fourchette de coût (intégrant l'incertitude des quantités)</li>
                    <li>Matériaux inférés depuis la photo Après</li>
                    <li>Drapeaux de confiance (🟢 mesuré, 🟠 estimé, 🔴 à valider sur site)</li>
                    <li>Surprises probables (travaux cachés, plomberie, électrique, dommages d'eau)</li>
                </ul>`,
            tags: ["analyse", "résultat", "rapport", "coût", "phases", "confiance"]
        },
        en: {
            q: "What does Before/After analysis produce?",
            a: `<p>AI delivers:</p>
                <ul>
                    <li>Detailed work description by phase (demo, adapt, rebuild, finishes)</li>
                    <li>Cost range (absorbs quantity uncertainty)</li>
                    <li>Materials inferred from the After photo</li>
                    <li>Confidence flags (🟢 measured, 🟠 estimated, 🔴 needs site check)</li>
                    <li>Likely surprises (hidden work, plumbing, electrical, water damage)</li>
                </ul>`,
            tags: ["analysis", "result", "report", "cost", "phases", "confidence"]
        }
    },

    /* ── MATÉRIAUX & BUDGET ───────────────────────────────────── */
    {
        id: "budget-vs-soumission",
        category: "materials",
        icon: "🛣️",
        fr: {
            q: "Budget ou Soumission : quelle étape utiliser ?",
            a: `<p>Deux parcours différents arrivent au même document client signable :</p>
                <ol>
                    <li><strong>Parcours client / propriétaire</strong> — Tu veux comprendre les coûts avant d'engager un entrepreneur. Commence par <em>Budget</em> : analyse photo avant/après, planche de matériaux, fourchette d'estimé. Le résultat alimente automatiquement la <em>Soumission</em>.</li>
                    <li><strong>Parcours entrepreneur expert</strong> — Tu connais déjà ton métier et tes prix. Saute Budget et va directement à <em>Soumission</em> pour saisir tes propres lignes (main-d'œuvre, matériaux, suppléments).</li>
                </ol>
                <p>La planche de matériaux verrouillée se construit uniquement dans Budget, mais Soumission peut l'inclure dans le PDF final.</p>`,
            tags: ["budget", "soumission", "parcours", "entrepreneur", "client", "estimé"]
        },
        en: {
            q: "Budget or Soumission: which step should I use?",
            a: `<p>Two different paths lead to the same signable client document:</p>
                <ol>
                    <li><strong>Owner / client path</strong> — You want to understand costs before hiring a contractor. Start with <em>Budget</em>: before/after photo analysis, material board, estimate range. The result auto-feeds the <em>Soumission</em>.</li>
                    <li><strong>Expert contractor path</strong> — You already know your trade and prices. Skip Budget and go straight to <em>Soumission</em> to enter your own lines (labour, materials, supplements).</li>
                </ol>
                <p>The locked material board lives only in Budget, but Soumission can include it in the final PDF.</p>`,
            tags: ["budget", "quote", "path", "contractor", "client", "estimate"]
        }
    },
    {
        id: "materials-board",
        category: "materials",
        icon: "🎨",
        fr: {
            q: "Comment fonctionne la planche de matériaux ?",
            a: `<p>La planche centralise tes choix de finis par catégorie (armoires, comptoirs, dosseret, plancher, peinture, etc.). Pour chaque entrée, tu peux :</p>
                <ul>
                    <li>Décrire le matériau, la couleur, le format</li>
                    <li>Joindre une photo de référence (capture d'écran d'un site marchand par ex.)</li>
                    <li>Lier un produit marchand avec son prix et ses dimensions</li>
                </ul>
                <p>Ces choix alimentent ensuite l'estimé et la soumission PDF.</p>`,
            tags: ["planche", "matériaux", "finis", "moodboard", "choix"]
        },
        en: {
            q: "How does the material board work?",
            a: `<p>The board centralizes your finish choices by category (cabinets, counters, backsplash, floor, paint, …). For each entry you can:</p>
                <ul>
                    <li>Describe material, color, format</li>
                    <li>Attach a reference photo (merchant screenshot etc.)</li>
                    <li>Link a merchant product with price and dimensions</li>
                </ul>
                <p>These choices feed the estimate and the quote PDF.</p>`,
            tags: ["board", "materials", "finishes", "moodboard"]
        }
    },
    {
        id: "materials-merchant",
        category: "materials",
        icon: "🛒",
        fr: {
            q: "Comment lier un produit marchand ?",
            a: `<ol>
                    <li>Capture une image de la page produit (RONA, Home Depot, Centura, Ciot, etc.).</li>
                    <li>Dépose l'image dans la zone <strong>Référence marchand</strong> de la planche.</li>
                    <li>L'IA extrait automatiquement : nom, prix, dimensions, matériau, couleur, marchand.</li>
                    <li>Le prix alimente directement l'estimé.</li>
                </ol>`,
            tags: ["marchand", "produit", "prix", "rona", "home depot", "extraction", "ocr"]
        },
        en: {
            q: "How do I link a merchant product?",
            a: `<ol>
                    <li>Screenshot a product page (RONA, Home Depot, Centura, Ciot, …).</li>
                    <li>Drop it in the <strong>Merchant reference</strong> slot.</li>
                    <li>AI extracts: name, price, dimensions, material, color, merchant.</li>
                    <li>Price feeds the estimate directly.</li>
                </ol>`,
            tags: ["merchant", "product", "price", "extraction", "ocr"]
        }
    },
    {
        id: "materials-tiers",
        category: "materials",
        icon: "💰",
        fr: {
            q: "Quels sont les niveaux de budget ?",
            a: `<ul>
                    <li><strong>Bas de gamme</strong> — matériaux d'entrée, finis standards</li>
                    <li><strong>Milieu de gamme</strong> — qualité courante</li>
                    <li><strong>Haut de gamme</strong> — finis premium, matériaux custom</li>
                </ul>
                <p>Repères Québec 2026 :</p>
                <ul>
                    <li>Cuisine : 8–18 k$ (bas) → 35–65 k$ (haut)</li>
                    <li>Salle de bain : 6–12 k$ → 22–45 k$</li>
                    <li>Salle d'eau : 2–5 k$ → 10–18 k$</li>
                </ul>`,
            tags: ["budget", "niveau", "prix", "fourchette", "bas", "haut", "milieu"]
        },
        en: {
            q: "What are the budget tiers?",
            a: `<ul>
                    <li><strong>Economical</strong> — entry materials, basic finishes</li>
                    <li><strong>Mid-range</strong> — standard quality</li>
                    <li><strong>Premium</strong> — high-end finishes, custom materials</li>
                </ul>
                <p>Quebec 2026 benchmarks:</p>
                <ul>
                    <li>Kitchen: $8–18 k (low) → $35–65 k (high)</li>
                    <li>Bathroom: $6–12 k → $22–45 k</li>
                    <li>Powder room: $2–5 k → $10–18 k</li>
                </ul>`,
            tags: ["budget", "tier", "pricing", "range"]
        }
    },
    {
        id: "materials-confidence",
        category: "materials",
        icon: "🚦",
        fr: {
            q: "Que signifient les drapeaux de confiance ?",
            a: `<ul>
                    <li>🟢 <strong>Vert</strong> — donnée mesurée directement (cote, choix client confirmé)</li>
                    <li>🟠 <strong>Orange</strong> — estimé avec hypothèses raisonnables</li>
                    <li>🔴 <strong>Rouge</strong> — incertain, validation sur site requise (souvent travaux cachés, plomberie, structure)</li>
                </ul>
                <p>Le dossier Studio résume ces drapeaux pour que tu identifies vite ce qui doit être confirmé.</p>`,
            tags: ["confiance", "vert", "orange", "rouge", "drapeau", "fiabilité"]
        },
        en: {
            q: "What do the confidence flags mean?",
            a: `<ul>
                    <li>🟢 <strong>Green</strong> — directly measured</li>
                    <li>🟠 <strong>Orange</strong> — estimated with reasonable assumptions</li>
                    <li>🔴 <strong>Red</strong> — uncertain, needs site validation</li>
                </ul>`,
            tags: ["confidence", "green", "orange", "red", "flag", "reliability"]
        }
    },

    /* ── DOSSIER STUDIO ───────────────────────────────────────── */
    {
        id: "studio-content",
        category: "studio",
        icon: "📁",
        fr: {
            q: "Que contient un dossier Studio ?",
            a: `<ul>
                    <li>Résumé du projet (pièce, type de travaux, équipe)</li>
                    <li>Comparaisons visuelles avant/après</li>
                    <li>Planche de matériaux avec photos et prix</li>
                    <li>Estimé détaillé avec drapeaux de confiance</li>
                    <li>Notes de site (validation, travaux cachés, permis)</li>
                    <li>Programmes de subvention Québec applicables</li>
                    <li>Séquence des travaux (phases, niveau de perturbation)</li>
                </ul>`,
            tags: ["dossier", "studio", "contenu", "livrable", "subvention"]
        },
        en: {
            q: "What's in a Studio dossier?",
            a: `<ul>
                    <li>Project summary (room, scope, team)</li>
                    <li>Before/after visual comparisons</li>
                    <li>Material board with photos & prices</li>
                    <li>Detailed estimate with confidence flags</li>
                    <li>Site notes (validation, hidden work, permits)</li>
                    <li>Applicable Quebec rebate programs</li>
                    <li>Work sequencing (phases, disruption level)</li>
                </ul>`,
            tags: ["dossier", "studio", "content", "deliverable", "rebate"]
        }
    },
    {
        id: "studio-export",
        category: "studio",
        icon: "📤",
        fr: {
            q: "Comment exporter le dossier en PDF ?",
            a: `<ol>
                    <li>Ouvre l'onglet <strong>Estimé</strong> et finalise les sections.</li>
                    <li>Clique sur <strong>Exporter PDF</strong> en haut à droite.</li>
                    <li>Le PDF est mis en page A4 / 8.5×11, prêt pour impression ou envoi par courriel.</li>
                </ol>`,
            tags: ["export", "pdf", "dossier", "imprimer", "envoyer"]
        },
        en: {
            q: "How do I export the dossier to PDF?",
            a: `<ol>
                    <li>Open the <strong>Studio</strong> tab and finalize the sections.</li>
                    <li>Click <strong>Export PDF</strong> top right.</li>
                    <li>PDF is laid out in A4 / 8.5×11, ready to print or email.</li>
                </ol>`,
            tags: ["export", "pdf", "dossier", "print", "email"]
        }
    },

    /* ── SOUMISSIONS ──────────────────────────────────────────── */
    {
        id: "submission-build",
        category: "submission",
        icon: "📄",
        fr: {
            q: "Comment créer une soumission professionnelle ?",
            a: `<ol>
                    <li>Ouvre l'onglet <strong>Soumission</strong>.</li>
                    <li>L'app récupère automatiquement la description, l'estimé, les photos et la planche depuis le dossier Studio.</li>
                    <li>Ajuste les lignes : quantité, prix unitaire, options, rabais entrepreneur.</li>
                    <li>Choisis ton thème (14 styles d'entête, 11 couleurs).</li>
                    <li>Active TPS/TVQ selon ton statut.</li>
                    <li>Clique <strong>Imprimer / PDF</strong> pour livrer.</li>
                </ol>`,
            tags: ["soumission", "devis", "quote", "créer", "professionnel", "client"]
        },
        en: {
            q: "How do I build a professional quote?",
            a: `<ol>
                    <li>Open the <strong>Quote</strong> tab.</li>
                    <li>The app auto-pulls description, estimate, photos and board from Studio.</li>
                    <li>Tune line items: qty, unit price, options, contractor discount.</li>
                    <li>Pick your theme (14 header styles, 11 colors).</li>
                    <li>Toggle GST/QST per your status.</li>
                    <li>Click <strong>Print / PDF</strong> to deliver.</li>
                </ol>`,
            tags: ["quote", "submission", "create", "professional", "client"]
        }
    },
    {
        id: "submission-options",
        category: "submission",
        icon: "🔀",
        fr: {
            q: "Comment ajouter des options de prix sur une ligne ?",
            a: `<p>Clique sur <strong>+ Option</strong> à la fin d'une ligne. Tu peux ajouter jusqu'à 3 alternatives :</p>
                <ul>
                    <li>Option 1 (Premium) / Option 2 (Standard) / Option 3 (Économique)</li>
                    <li>Chaque option a son prix</li>
                    <li>Le PDF affiche des ☐ cases à cocher pour le client</li>
                    <li>Le total calcule automatiquement la fourchette du projet</li>
                </ul>`,
            tags: ["option", "alternative", "prix", "case", "cocher", "client", "choix"]
        },
        en: {
            q: "How do I add price options on a line?",
            a: `<p>Click <strong>+ Option</strong> at the end of a row. Up to 3 alternatives:</p>
                <ul>
                    <li>Option 1 (Premium) / 2 (Standard) / 3 (Economy)</li>
                    <li>Each option has its own price</li>
                    <li>PDF shows ☐ checkboxes for the client</li>
                    <li>Total auto-computes the project range</li>
                </ul>`,
            tags: ["option", "alternative", "price", "checkbox", "client"]
        }
    },
    {
        id: "submission-hide-prices",
        category: "submission",
        icon: "🙈",
        fr: {
            q: "À quoi sert le mode 🙈 « cacher les prix » ?",
            a: `<p>Activé, ce mode retire tous les montants du PDF. Utile pour :</p>
                <ul>
                    <li>Présenter un cahier de charges à un locataire sans dévoiler le coût</li>
                    <li>Faire valider la portée par le client avant la version finale</li>
                    <li>Comparer plusieurs scénarios sans biais financier</li>
                </ul>`,
            tags: ["cacher", "prix", "masquer", "locataire", "portée", "scope"]
        },
        en: {
            q: "What does 🙈 (hide prices) do?",
            a: `<p>Removes all $ from the PDF. Useful to:</p>
                <ul>
                    <li>Show scope to a tenant without revealing cost</li>
                    <li>Validate scope with the client before final version</li>
                    <li>Compare scenarios without financial bias</li>
                </ul>`,
            tags: ["hide", "prices", "tenant", "scope"]
        }
    },
    {
        id: "submission-discount",
        category: "submission",
        icon: "🏷️",
        fr: {
            q: "Comment appliquer un rabais entrepreneur ?",
            a: `<p>Sur chaque ligne, le champ rabais accepte :</p>
                <ul>
                    <li>Un pourcentage (ex. <code>10%</code>)</li>
                    <li>Un montant fixe (ex. <code>150$</code>)</li>
                </ul>
                <p>Le PDF affiche le prix original barré et le nouveau prix en vert.</p>`,
            tags: ["rabais", "discount", "réduction", "promotion", "entrepreneur"]
        },
        en: {
            q: "How do I apply a contractor discount?",
            a: `<p>Per line, the discount field accepts:</p>
                <ul>
                    <li>A percentage (e.g., <code>10%</code>)</li>
                    <li>A fixed amount (e.g., <code>$150</code>)</li>
                </ul>
                <p>PDF shows the original struck-through and the new price in green.</p>`,
            tags: ["discount", "reduction", "promotion"]
        }
    },
    {
        id: "submission-tax",
        category: "submission",
        icon: "🧮",
        fr: {
            q: "Comment activer TPS / TVQ ?",
            a: `<p>Dans la barre d'outils de la soumission, coche TPS (5%) et/ou TVQ (9,975%). Les taxes s'appliquent au sous-total après rabais et apparaissent dans le pied du PDF.</p>`,
            tags: ["tps", "tvq", "gst", "qst", "taxes", "5%", "9,975%"]
        },
        en: {
            q: "How do I enable GST / QST?",
            a: `<p>In the quote toolbar, toggle GST (5%) and/or QST (9.975%). Taxes apply to the after-discount subtotal and appear in the PDF footer.</p>`,
            tags: ["gst", "qst", "tps", "tvq", "tax"]
        }
    },

    /* ── PROJETS & VERSIONS ───────────────────────────────────── */
    {
        id: "projects-save",
        category: "projects",
        icon: "💾",
        fr: {
            q: "Mes projets sont-ils sauvegardés automatiquement ?",
            a: `<p>Oui :</p>
                <ul>
                    <li>Sauvegarde locale instantanée à chaque modification</li>
                    <li>Sauvegarde cloud (Supabase) versionnée si tu es connecté</li>
                    <li>Historique des versions consultable depuis le menu Projets</li>
                </ul>`,
            tags: ["sauvegarde", "autosave", "cloud", "supabase", "historique"]
        },
        en: {
            q: "Are my projects auto-saved?",
            a: `<p>Yes:</p>
                <ul>
                    <li>Instant local save on every change</li>
                    <li>Versioned cloud save (Supabase) when logged in</li>
                    <li>Version history accessible from the Projects menu</li>
                </ul>`,
            tags: ["save", "autosave", "cloud", "history"]
        }
    },
    {
        id: "projects-versions",
        category: "projects",
        icon: "🗂️",
        fr: {
            q: "Comment créer une version sauvegardée manuellement ?",
            a: `<ol>
                    <li>Menu <strong>Projets</strong> → ouvre le projet courant.</li>
                    <li>Clique sur <strong>Créer une version</strong>.</li>
                    <li>Nomme la version (ex. « Scénario A — Cuisine ouverte »).</li>
                    <li>Tu peux y revenir, créer une branche alternative, ou exporter en JSON.</li>
                </ol>`,
            tags: ["version", "snapshot", "branche", "scénario", "alternative"]
        },
        en: {
            q: "How do I save a manual version?",
            a: `<ol>
                    <li><strong>Projects</strong> menu → open the current project.</li>
                    <li>Click <strong>Create version</strong>.</li>
                    <li>Name it (e.g., "Scenario A — Open kitchen").</li>
                    <li>Restore it later, branch from it, or export as JSON.</li>
                </ol>`,
            tags: ["version", "snapshot", "branch", "scenario"]
        }
    },
    {
        id: "projects-recover",
        category: "projects",
        icon: "⟲",
        fr: {
            q: "J'ai perdu un projet, comment le récupérer ?",
            a: `<ol>
                    <li>Menu <strong>Projets</strong> → onglet <strong>Récupération</strong>.</li>
                    <li>Tu y trouveras les brouillons locaux et cloud des dernières sessions.</li>
                    <li>Clique sur celui qui correspond pour le restaurer.</li>
                </ol>
                <p>Si tu utilises Soumission, le bouton ⟲ dans la barre d'outils liste aussi les soumissions sauvegardées.</p>`,
            tags: ["récupérer", "perdu", "brouillon", "restaurer", "récup"]
        },
        en: {
            q: "I lost a project, how do I recover it?",
            a: `<ol>
                    <li><strong>Projects</strong> menu → <strong>Recovery</strong> tab.</li>
                    <li>Local & cloud drafts from recent sessions are listed.</li>
                    <li>Click the one you want to restore.</li>
                </ol>
                <p>In Quote, the ⟲ toolbar button also lists saved drafts.</p>`,
            tags: ["recover", "lost", "draft", "restore"]
        }
    },

    /* ── COMPTE ───────────────────────────────────────────────── */
    {
        id: "account-info",
        category: "account",
        icon: "🏢",
        fr: {
            q: "Où renseigner ma RBQ, NEQ, logo, coordonnées ?",
            a: `<ol>
                    <li>Clique sur l'icône <strong>Réglages</strong> de la barre latérale.</li>
                    <li>Section <strong>Profil entreprise</strong> : RBQ, NEQ, raison sociale, adresse, téléphone, courriel, site web.</li>
                    <li>Téléverse ton logo (PNG transparent recommandé).</li>
                </ol>
                <p>Ces infos apparaissent automatiquement dans le bandeau des soumissions PDF.</p>`,
            tags: ["rbq", "neq", "logo", "entreprise", "profil", "compte", "coordonnées"]
        },
        en: {
            q: "Where do I set my RBQ, NEQ, logo, contact info?",
            a: `<ol>
                    <li>Click <strong>Settings</strong> in the sidebar.</li>
                    <li><strong>Company profile</strong> section: RBQ, NEQ, business name, address, phone, email, website.</li>
                    <li>Upload your logo (transparent PNG recommended).</li>
                </ol>
                <p>This info appears automatically in the quote PDF header.</p>`,
            tags: ["rbq", "neq", "logo", "company", "profile", "contact"]
        }
    },
    {
        id: "account-language",
        category: "account",
        icon: "🌐",
        fr: {
            q: "Comment changer la langue FR / EN ?",
            a: `<p>Bouton de bascule en haut de la barre latérale (FR / EN). La langue est persistée pour toutes tes prochaines sessions et tous tes PDFs.</p>`,
            tags: ["langue", "français", "anglais", "english", "fr", "en", "bascule"]
        },
        en: {
            q: "How do I switch FR / EN language?",
            a: `<p>Toggle button at the top of the sidebar (FR / EN). The setting is persisted across sessions and PDFs.</p>`,
            tags: ["language", "french", "english", "toggle"]
        }
    },

    /* ── RACCOURCIS ───────────────────────────────────────────── */
    {
        id: "shortcuts-3d",
        category: "shortcuts",
        icon: "⌨️",
        fr: {
            q: "Quels raccourcis dans le mode 3D ?",
            a: `<ul>
                    <li><strong>Clic gauche + glisser</strong> — orbiter</li>
                    <li><strong>Shift + clic gauche + glisser</strong> — panoramique (déplacer la cible)</li>
                    <li><strong>Clic molette + glisser</strong> — panoramique aussi</li>
                    <li><strong>Molette</strong> — zoom</li>
                    <li><strong>R</strong> — réinitialiser la vue (sur certaines pièces)</li>
                </ul>`,
            tags: ["raccourcis", "shift", "molette", "orbiter", "pan", "zoom", "3d"]
        },
        en: {
            q: "3D mode shortcuts?",
            a: `<ul>
                    <li><strong>Left-drag</strong> — orbit</li>
                    <li><strong>Shift + left-drag</strong> — pan target</li>
                    <li><strong>Middle-mouse drag</strong> — pan too</li>
                    <li><strong>Wheel</strong> — zoom</li>
                    <li><strong>R</strong> — reset view</li>
                </ul>`,
            tags: ["shortcuts", "shift", "wheel", "orbit", "pan", "zoom"]
        }
    },
    {
        id: "shortcuts-planner",
        category: "shortcuts",
        icon: "🖱️",
        fr: {
            q: "Quels raccourcis dans le plan 2D ?",
            a: `<ul>
                    <li><strong>Clic</strong> — placer un point / sélectionner</li>
                    <li><strong>Glisser</strong> sur un élément — déplacer</li>
                    <li><strong>Suppr / Delete</strong> — supprimer l'élément sélectionné</li>
                    <li><strong>Esc</strong> — annuler le tracé en cours</li>
                </ul>`,
            tags: ["raccourcis", "plan 2d", "suppr", "delete", "esc"]
        },
        en: {
            q: "2D plan shortcuts?",
            a: `<ul>
                    <li><strong>Click</strong> — place point / select</li>
                    <li><strong>Drag</strong> on an element — move</li>
                    <li><strong>Delete</strong> — remove selected</li>
                    <li><strong>Esc</strong> — cancel current trace</li>
                </ul>`,
            tags: ["shortcuts", "2d plan", "delete", "esc"]
        }
    },

    /* ── DÉPANNAGE ────────────────────────────────────────────── */
    {
        id: "trouble-no-3d",
        category: "troubleshoot",
        icon: "🛠️",
        fr: {
            q: "Le mode 3D est vide ou tout noir, que faire ?",
            a: `<ul>
                    <li>Assure-toi que le plan 2D est <strong>fermé</strong> (les murs forment un anneau).</li>
                    <li>Vérifie qu'il y a au moins une <strong>hauteur sous plafond</strong> > 0 (panneau Mesures).</li>
                    <li>Recharge la page (Ctrl + F5).</li>
                    <li>Si le problème persiste, ouvre une nouvelle session et réimporte le projet via le menu Projets.</li>
                </ul>`,
            tags: ["3d", "vide", "noir", "bug", "problème", "fermé", "anneau"]
        },
        en: {
            q: "3D view is empty or black, what to do?",
            a: `<ul>
                    <li>Make sure the 2D plan is <strong>closed</strong> (walls form a loop).</li>
                    <li>Confirm ceiling height > 0 in the Measurements panel.</li>
                    <li>Reload (Ctrl+F5).</li>
                    <li>If still broken, start a fresh session and re-import the project from Projects menu.</li>
                </ul>`,
            tags: ["3d", "empty", "black", "bug", "issue", "closed", "loop"]
        }
    },
    {
        id: "trouble-pdf-stale",
        category: "troubleshoot",
        icon: "📄",
        fr: {
            q: "Le PDF du plan affiche de vieilles vues 3D",
            a: `<p>Les vues 3D sont capturées en arrière-plan. Pour forcer une nouvelle capture :</p>
                <ol>
                    <li>Ferme et rouvre le <strong>Volume 3D</strong>.</li>
                    <li>Attends 2-3 secondes que la scène finisse de charger.</li>
                    <li>Clique à nouveau sur <strong>📄 PDF du plan</strong>.</li>
                </ol>
                <p>Une mise à jour récente force désormais la recapture automatique à chaque export.</p>`,
            tags: ["pdf", "vieux", "stale", "cache", "vues 3d", "obsolète"]
        },
        en: {
            q: "Plan PDF shows old 3D views",
            a: `<p>3D views are captured in the background. To force a fresh capture:</p>
                <ol>
                    <li>Close and reopen <strong>Volume 3D</strong>.</li>
                    <li>Wait 2-3 seconds for the scene to load.</li>
                    <li>Click <strong>📄 Plan PDF</strong> again.</li>
                </ol>
                <p>A recent update now forces an automatic recapture on every export.</p>`,
            tags: ["pdf", "stale", "cache", "3d views"]
        }
    },
    {
        id: "trouble-slow-ai",
        category: "troubleshoot",
        icon: "🐢",
        fr: {
            q: "Les générations IA sont lentes",
            a: `<ul>
                    <li>Vérifie ta connexion internet (les générations envoient les images au serveur).</li>
                    <li>Réduis la résolution de tes photos source à environ 1500–2000 px de côté avant import.</li>
                    <li>En mode Retouche, active <strong>Optimiser pour la vitesse</strong> dans les options avancées si disponible.</li>
                    <li>Les heures de pointe sur les fournisseurs IA peuvent ajouter du délai — réessaie plus tard.</li>
                </ul>`,
            tags: ["lent", "slow", "lenteur", "ia", "génération", "vitesse"]
        },
        en: {
            q: "AI generations are slow",
            a: `<ul>
                    <li>Check your internet (images upload to the server).</li>
                    <li>Resize source photos to ~1500–2000 px before import.</li>
                    <li>In Retouch, enable <strong>Optimize for speed</strong> in advanced options if available.</li>
                    <li>Peak hours on AI providers can add latency — retry later.</li>
                </ul>`,
            tags: ["slow", "lag", "ai", "generation", "speed"]
        }
    },
    {
        id: "trouble-mobile",
        category: "troubleshoot",
        icon: "📱",
        fr: {
            q: "Comment accéder à l'app depuis mon téléphone ?",
            a: `<p>Trois options :</p>
                <ol>
                    <li><strong>WiFi local</strong> — lance le serveur sur ton PC avec <code>npm run dev -- --host 0.0.0.0</code> puis ouvre <code>http://IP-DU-PC:5174</code> sur ton mobile (même réseau).</li>
                    <li><strong>Déploiement web</strong> — déploie le Frontend sur Vercel et le Backend sur Render. L'app devient accessible partout.</li>
                    <li><strong>Ajouter à l'écran d'accueil</strong> — depuis le navigateur mobile, ajoute l'URL comme raccourci pour un look quasi-natif.</li>
                </ol>`,
            tags: ["mobile", "téléphone", "cellulaire", "wifi", "déploiement", "vercel", "render"]
        },
        en: {
            q: "How do I use the app on my phone?",
            a: `<p>Three options:</p>
                <ol>
                    <li><strong>Local WiFi</strong> — run <code>npm run dev -- --host 0.0.0.0</code> on your PC then visit <code>http://PC-IP:5174</code> from your phone (same network).</li>
                    <li><strong>Web deployment</strong> — deploy Frontend to Vercel and Backend to Render for anywhere access.</li>
                    <li><strong>Add to Home Screen</strong> — from the mobile browser, save the URL as a shortcut for a near-native feel.</li>
                </ol>`,
            tags: ["mobile", "phone", "wifi", "deploy", "vercel"]
        }
    },
    {
        id: "support-contact",
        category: "troubleshoot",
        icon: "📞",
        fr: {
            q: "Comment contacter le support client ?",
            a: `<p>Pour toute demande, bogue ou problème avec l'application, contacte notre service client :</p>
                <ul>
                    <li>✉️ <strong>Courriel :</strong> <a href="mailto:info@renovactionprevost.com?subject=Support%20DesIAgn">info@renovactionprevost.com</a></li>
                    <li>☎️ <strong>Téléphone :</strong> <a href="tel:+14384395843">438-439-5843</a></li>
                </ul>
                <p>Pour accélérer la résolution, inclus :</p>
                <ul>
                    <li>L'étape précise où le problème se produit (planificateur, retouches, soumission…)</li>
                    <li>Une capture d'écran si possible</li>
                    <li>Le message d'erreur exact</li>
                    <li>Le navigateur utilisé (Chrome, Edge, Safari…)</li>
                </ul>`,
            tags: ["support", "contact", "courriel", "téléphone", "aide", "bogue", "problème", "service client"]
        },
        en: {
            q: "How do I contact customer support?",
            a: `<p>For any request, bug, or issue with the app, contact our customer service:</p>
                <ul>
                    <li>✉️ <strong>Email:</strong> <a href="mailto:info@renovactionprevost.com?subject=Support%20DesIAgn">info@renovactionprevost.com</a></li>
                    <li>☎️ <strong>Phone:</strong> <a href="tel:+14384395843">438-439-5843</a></li>
                </ul>
                <p>To speed up resolution, include:</p>
                <ul>
                    <li>The exact step where the issue happens (planner, retouches, quote…)</li>
                    <li>A screenshot if possible</li>
                    <li>The exact error message</li>
                    <li>The browser used (Chrome, Edge, Safari…)</li>
                </ul>`,
            tags: ["support", "contact", "email", "phone", "help", "bug", "issue", "customer service"]
        }
    }
];

/* ------------------------------------------------------------------
   COMPONENT
   ------------------------------------------------------------------ */
function HelpFaq({ open, onClose, language = "fr" }) {
    const [query, setQuery] = useState("");
    const [activeCategory, setActiveCategory] = useState("all");
    const [openEntryId, setOpenEntryId] = useState(null);

    /* Esc closes modal */
    useEffect(() => {
        if (!open) return undefined;
        function handleKey(e) {
            if (e.key === "Escape") onClose?.();
        }
        window.addEventListener("keydown", handleKey);
        return () => window.removeEventListener("keydown", handleKey);
    }, [open, onClose]);

    /* Reset on open */
    useEffect(() => {
        if (open) {
            setQuery("");
            setActiveCategory("all");
            setOpenEntryId(null);
        }
    }, [open]);

    const lang = language === "en" ? "en" : "fr";
    const isFR = lang === "fr";

    const filtered = useMemo(() => {
        const q = query.trim().toLowerCase();
        return ENTRIES.filter((entry) => {
            if (activeCategory !== "all" && entry.category !== activeCategory) return false;
            if (!q) return true;
            const block = entry[lang] || entry.fr;
            const hay = [
                block.q,
                block.a,
                (block.tags || []).join(" "),
                entry.category
            ].join(" ").toLowerCase();
            return hay.includes(q);
        });
    }, [query, activeCategory, lang]);

    if (!open) return null;

    return (
        <div style={OVERLAY_STYLE} onClick={onClose} role="dialog" aria-modal="true">
            <div style={PANEL_STYLE} onClick={(e) => e.stopPropagation()}>
                <div style={HEADER_STYLE}>
                    <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                        <span style={{ fontSize: "22px" }}>❓</span>
                        <h2 style={TITLE_STYLE}>
                            {isFR ? "Centre d'aide & FAQ" : "Help center & FAQ"}
                        </h2>
                    </div>
                    <input
                        autoFocus
                        type="text"
                        value={query}
                        onChange={(e) => setQuery(e.target.value)}
                        placeholder={isFR
                            ? "Rechercher (ex. 3D, dosseret, soumission, mesures…)"
                            : "Search (e.g., 3D, backsplash, quote, measurements…)"}
                        style={SEARCH_INPUT_STYLE}
                    />
                    <button onClick={onClose} style={CLOSE_STYLE} aria-label={isFR ? "Fermer" : "Close"} type="button">✕</button>
                </div>

                <div style={BODY_STYLE}>
                    <aside style={SIDEBAR_STYLE}>
                        {CATEGORIES.map((cat) => {
                            const count = cat.id === "all"
                                ? ENTRIES.length
                                : ENTRIES.filter((e) => e.category === cat.id).length;
                            const active = activeCategory === cat.id;
                            return (
                                <button
                                    key={cat.id}
                                    type="button"
                                    onClick={() => setActiveCategory(cat.id)}
                                    style={SIDEBAR_BUTTON(active)}
                                >
                                    <span style={{ marginRight: "8px" }}>{cat.icon}</span>
                                    {isFR ? cat.fr : cat.en}
                                    <span style={{
                                        float: "right",
                                        opacity: 0.6,
                                        fontSize: "11px",
                                        marginTop: "2px"
                                    }}>{count}</span>
                                </button>
                            );
                        })}
                    </aside>

                    <main style={CONTENT_STYLE}>
                        {filtered.length === 0 ? (
                            <div style={{
                                padding: "40px 12px",
                                textAlign: "center",
                                opacity: 0.7
                            }}>
                                <div style={{ fontSize: "36px", marginBottom: "10px" }}>🔍</div>
                                <p>{isFR
                                    ? "Aucun résultat. Essaie un mot-clé plus court (ex. \"3d\", \"prix\", \"pdf\")."
                                    : "No results. Try a shorter keyword (e.g., \"3d\", \"price\", \"pdf\")."}</p>
                            </div>
                        ) : (
                            filtered.map((entry) => {
                                const block = entry[lang] || entry.fr;
                                const isOpen = openEntryId === entry.id;
                                return (
                                    <div key={entry.id} style={ENTRY_CARD}>
                                        <div
                                            style={QUESTION_ROW}
                                            onClick={() => setOpenEntryId(isOpen ? null : entry.id)}
                                        >
                                            <span style={ICON_BOX}>{entry.icon}</span>
                                            <span style={QUESTION_TEXT}>{block.q}</span>
                                            <svg style={CHEVRON(isOpen)} viewBox="0 0 20 20" fill="none">
                                                <path d="M5 8l5 5 5-5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                                            </svg>
                                        </div>
                                        {isOpen ? (
                                            <div style={ANSWER_STYLE}>
                                                <div dangerouslySetInnerHTML={{ __html: block.a }} />
                                                {entry.video ? (
                                                    <a
                                                        href={entry.video}
                                                        target="_blank"
                                                        rel="noopener noreferrer"
                                                        style={VIDEO_BUTTON_STYLE}
                                                    >
                                                        ▶ {isFR ? "Voir la vidéo" : "Watch video"}
                                                    </a>
                                                ) : null}
                                                <div>
                                                    {(block.tags || []).slice(0, 6).map((t) => (
                                                        <span key={t} style={TAG_STYLE}>#{t}</span>
                                                    ))}
                                                </div>
                                            </div>
                                        ) : null}
                                    </div>
                                );
                            })
                        )}

                        <div style={{
                            marginTop: "20px",
                            padding: "14px",
                            background: "rgba(120,150,210,0.08)",
                            border: "1px solid rgba(120,150,210,0.15)",
                            borderRadius: "10px",
                            fontSize: "12.5px",
                            lineHeight: 1.6,
                            color: "#a8c0e6"
                        }}>
                            {isFR
                                ? "💡 Tu ne trouves pas ta réponse ? Utilise l'assistant IA (icône en bas à droite dans le planificateur) — il connaît l'état exact de ton projet et peut répondre en contexte."
                                : "💡 Can't find your answer? Use the AI advisor (bottom-right icon in the planner) — it knows your project state and answers in context."}
                        </div>

                        <div style={{
                            marginTop: "14px",
                            padding: "16px",
                            background: "linear-gradient(180deg, rgba(80,140,90,0.12), rgba(60,110,70,0.08))",
                            border: "1px solid rgba(120,200,140,0.25)",
                            borderRadius: "10px",
                            fontSize: "13px",
                            lineHeight: 1.6,
                            color: "#cfe8d6"
                        }}>
                            <div style={{ fontWeight: 700, fontSize: "14px", marginBottom: "8px", color: "#e6f4ea" }}>
                                {isFR ? "📞 Support client — un problème avec l'app ?" : "📞 Customer support — issue with the app?"}
                            </div>
                            <div style={{ marginBottom: "6px" }}>
                                {isFR
                                    ? "Pour toute demande, bogue ou question technique, contacte-nous :"
                                    : "For any request, bug, or technical question, contact us:"}
                            </div>
                            <div style={{ display: "flex", flexDirection: "column", gap: "6px", marginTop: "8px" }}>
                                <a
                                    href="mailto:info@renovactionprevost.com?subject=Support%20DesIAgn"
                                    style={{ color: "#a8e6b8", textDecoration: "none", fontWeight: 600 }}
                                >
                                    ✉️ info@renovactionprevost.com
                                </a>
                                <a
                                    href="tel:+14384395843"
                                    style={{ color: "#a8e6b8", textDecoration: "none", fontWeight: 600 }}
                                >
                                    ☎️ 438-439-5843
                                </a>
                            </div>
                            <div style={{ marginTop: "10px", fontSize: "11.5px", opacity: 0.8 }}>
                                {isFR
                                    ? "Décris ton problème en détail (étape, capture d'écran, message d'erreur) pour une réponse plus rapide."
                                    : "Describe your issue in detail (step, screenshot, error message) for a faster reply."}
                            </div>
                        </div>
                    </main>
                </div>
            </div>
        </div>
    );
}

export default memo(HelpFaq);
